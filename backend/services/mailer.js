const dns = require("dns").promises;
const net = require("net");
const nodemailer = require("nodemailer");
const MailAccount = require("../models/MailAccount");
const { HrMailAccount } = require("../models/MailAccount");
const User = require("../models/User");
const { decrypt } = require("../utils/secretBox");

// Company mailbox. Only the super admin sets it up (Mail Settings); once set,
// EVERY email the CRM sends — whoever triggers it — goes out from it.
// Without one, the SMTP settings from .env are used, exactly as before.
// (The super admin recovery email does not use this — it always uses .env.)
//
// HR emails (salary slips, offer / relieving / other letters) are sent with
// purpose "hr": they go from the separate HR mailbox when the super admin has
// connected one (HR Mail Settings), otherwise they follow the rule above.

/** Known providers: SMTP host/port and a hint shown in the form. */
const PROVIDERS = {
  gmail: { label: "Gmail", host: "smtp.gmail.com", port: 465, secure: true, hint: "Use a 16-letter App Password (Google Account → Security → 2-Step Verification → App passwords), not your normal password." },
  workspace: { label: "Google Workspace", host: "smtp.gmail.com", port: 465, secure: true, hint: "Use an App Password for your work account. If App passwords aren't available, ask your Workspace admin to allow them." },
  zoho: { label: "Zoho Mail", host: "smtp.zoho.com", port: 465, secure: true, hint: "If 2-factor login is on, create an App-specific password in Zoho (My Account → Security)." },
  zoho_in: { label: "Zoho Mail (India — zoho.in)", host: "smtp.zoho.in", port: 465, secure: true, hint: "For accounts you log in to at mail.zoho.in. Use an App-specific password if 2-factor login is on." },
  outlook: { label: "Outlook / Microsoft 365", host: "smtp.office365.com", port: 587, secure: false, hint: "Your Microsoft 365 admin must allow 'Authenticated SMTP' for your mailbox. Use an App password if MFA is on." },
  yahoo: { label: "Yahoo Mail", host: "smtp.mail.yahoo.com", port: 465, secure: true, hint: "Generate an App password in Yahoo Account Security." },
  hostinger: { label: "Hostinger Email", host: "smtp.hostinger.com", port: 465, secure: true, hint: "Use your full email address and mailbox password." },
  godaddy: { label: "GoDaddy Email", host: "smtpout.secureserver.net", port: 465, secure: true, hint: "Use your full email address and mailbox password." },
  custom: { label: "Domain mail / Other (cPanel, etc.)", host: "", port: 465, secure: true, hint: "Enter the SMTP server from your hosting/email provider — usually mail.yourdomain.com, port 465 (SSL) or 587 (STARTTLS)." },
};
const ALLOWED_PORTS = [25, 465, 587, 2525];

const isPrivateIp = (ip) => {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return isPrivateIp(v.slice(7));
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
};

/**
 * Throws (statusCode 400) unless host/port point at a public mail server — so
 * the "custom server" option can't be used to make our server connect to
 * internal machines. MAIL_ALLOW_PRIVATE_HOSTS=true lifts this (local testing).
 */
async function assertSafeHost(host, port) {
  const fail = (m) => { const e = new Error(m); e.statusCode = 400; throw e; };
  if (!ALLOWED_PORTS.includes(Number(port))) fail(`Port must be one of ${ALLOWED_PORTS.join(", ")}`);
  if (!/^[a-z0-9.-]{3,200}$/i.test(host || "")) fail("Enter a valid SMTP server name, e.g. mail.yourdomain.com");
  if (process.env.MAIL_ALLOW_PRIVATE_HOSTS === "true") return;
  let addrs;
  try { addrs = await dns.lookup(host, { all: true }); } catch { fail(`Couldn't find the server "${host}". Check the SMTP server name.`); }
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) fail("That SMTP server address isn't allowed");
}

const transportFor = ({ host, port, secure, username, password }) => nodemailer.createTransport({
  host, port: Number(port), secure: Boolean(secure),
  // Never send the password unencrypted: without SSL, STARTTLS is required (local test servers excepted).
  requireTLS: !secure && process.env.MAIL_ALLOW_PRIVATE_HOSTS !== "true",
  auth: { user: username, pass: password },
  connectionTimeout: 12000, greetingTimeout: 12000, socketTimeout: 20000,
});

/** Turn an SMTP failure into something a non-technical user can act on. */
function friendlyError(err, provider) {
  const p = PROVIDERS[provider];
  const raw = String(err?.response || err?.message || "");
  if (err?.code === "EAUTH" || /\b535\b|\b534\b|Username and Password not accepted|authentication failed/i.test(raw)) {
    return `Login was rejected by ${p?.label || "the mail server"}. Check the email and password.${p?.hint ? ` ${p.hint}` : ""}`;
  }
  if (["ETIMEDOUT", "ECONNECTION", "ECONNREFUSED", "ESOCKET"].includes(err?.code) || /timeout|ECONNREFUSED/i.test(raw)) {
    return "Couldn't connect to the mail server. Check the SMTP server, port and SSL setting.";
  }
  if (/self.signed|certificate|wrong version number/i.test(raw)) {
    return "Secure connection failed. Try switching between SSL (port 465) and STARTTLS (port 587).";
  }
  return `Mail server error: ${raw.slice(0, 200) || "unknown error"}`;
}

const companyTransport = () => require("./clientService").createTransporter();
const companyFrom = (defaultName) => {
  const fromName = process.env.SMTP_FROM_NAME || defaultName || "Bharat Bizmart CRM";
  const fromEmail = process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER;
  return `"${fromName}" <${fromEmail}>`;
};
const quoteName = (s) => String(s || "").replace(/["\\\r\n]/g, "").trim();

/** The mailbox the super admin connected (and left switched on), if any. */
async function adminAccount(Model) {
  const admins = await User.find({ role: "admin" }).select("_id").lean();
  if (!admins.length) return null;
  return Model.findOne({ user: { $in: admins.map((a) => a._id) }, enabled: true }).sort({ updatedAt: -1 }).lean();
}
const companyAccount = () => adminAccount(MailAccount);

/**
 * How to send: { transporter, from, replyTo, personal } — for HR mail the HR
 * mailbox if connected; then the company mailbox if connected; else the .env SMTP.
 */
async function senderFor(_userId, defaultName, purpose = "general") {
  const hrAccount = purpose === "hr" ? await adminAccount(HrMailAccount) : null;
  const account = hrAccount || (await companyAccount());
  if (!account) return { transporter: companyTransport(), from: companyFrom(defaultName), personal: false };
  const password = decrypt(account.passwordEnc);
  if (!password) {
    const e = new Error(`The ${hrAccount ? "HR" : "company"} mailbox password can't be read any more. The super admin needs to enter it again in Mail Settings${hrAccount ? " → HR mail" : ""} (or switch the mailbox off).`);
    e.statusCode = 400;
    throw e;
  }
  await assertSafeHost(account.host, account.port);
  return {
    transporter: transportFor({ ...account, password }),
    from: `"${quoteName(account.fromName) || account.email}" <${account.email}>`,
    replyTo: account.replyTo || undefined,
    personal: true,
    account,
    Model: hrAccount ? HrMailAccount : MailAccount,
    kind: hrAccount ? "HR" : "company",
  };
}

/**
 * Send one CRM email. `userId` (who triggered it) only shapes the error text:
 * the super admin is told to fix Mail Settings, others to ask the super admin.
 */
async function sendAs(userId, mail, { defaultName, purpose } = {}) {
  const s = await senderFor(userId, defaultName, purpose);
  try {
    return await s.transporter.sendMail({ ...mail, from: s.from, ...(s.replyTo ? { replyTo: s.replyTo } : {}) });
  } catch (err) {
    if (!s.personal) throw err;
    await s.Model.updateOne({ _id: s.account._id }, { lastError: friendlyError(err, s.account.provider).slice(0, 500) }).catch(() => {});
    const isAdmin = userId && String(userId) === String(s.account.user);
    const where = s.kind === "HR" ? "Mail Settings → HR mail" : "Mail Settings";
    const e = new Error(`Couldn't send from the ${s.kind} mailbox (${s.account.email}): ${friendlyError(err, s.account.provider)} ${isAdmin ? `Fix it in ${where}.` : `Please ask the super admin to check ${where}.`}`);
    e.statusCode = 400;
    throw e;
  }
}

module.exports = { PROVIDERS, ALLOWED_PORTS, assertSafeHost, transportFor, friendlyError, senderFor, sendAs };
