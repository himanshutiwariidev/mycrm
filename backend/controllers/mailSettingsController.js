const MailAccount = require("../models/MailAccount");
const { HrMailAccount } = require("../models/MailAccount");
const User = require("../models/User");
const { encrypt, decrypt } = require("../utils/secretBox");
const { PROVIDERS, assertSafeHost, transportFor, friendlyError } = require("../services/mailer");

// The company mailbox (Gmail, Google Workspace, Zoho, Outlook, domain mail…)
// that every CRM email goes from. Super admin only. The password is never sent
// back to the browser. Not used for the super admin recovery email.
//
// The same handlers also manage the separate HR mailbox (/api/mail-settings/hr),
// used only for HR emails: salary slips, offer / relieving / other letters.

const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const unxss = (v) => String(v ?? "").replace(/&lt;/g, "<").replace(/&gt;/g, ">"); // undo xss-clean
const str = (v, max = 200) => unxss(v).trim().slice(0, max);

const shape = (a) => a && ({
  provider: a.provider, fromName: a.fromName || "", email: a.email, replyTo: a.replyTo || "",
  host: a.host, port: a.port, secure: a.secure, username: a.username, enabled: a.enabled,
  hasPassword: Boolean(a.passwordEnc), verifiedAt: a.verifiedAt, lastTestAt: a.lastTestAt, lastError: a.lastError || "",
  updatedAt: a.updatedAt,
});

const providerList = () => Object.entries(PROVIDERS).map(([id, p]) => ({ id, ...p }));

/** Validate the form; returns { data } or { error }. Uses the saved password when none is typed. */
async function readForm(body, existing) {
  const provider = str(body.provider, 40);
  const preset = PROVIDERS[provider];
  if (!preset) return { error: "Choose your mail provider" };
  const email = str(body.email).toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: "Enter a valid email address" };
  const replyTo = str(body.replyTo).toLowerCase();
  if (replyTo && !EMAIL_RE.test(replyTo)) return { error: "Reply-to must be a valid email address" };
  const host = provider === "custom" ? str(body.host).toLowerCase() : preset.host;
  const port = provider === "custom" ? Number(body.port) : Number(body.port) || preset.port;
  const secure = provider === "custom" ? Boolean(body.secure) : port === 465;
  const username = str(body.username) || email;
  // Google shows app passwords as "abcd efgh ijkl mnop" — the spaces aren't part of it.
  const raw = unxss(body.password ?? "").slice(0, 300);
  const typed = provider === "gmail" || provider === "workspace" ? raw.replace(/\s+/g, "") : raw;
  const password = typed.trim() ? typed : (existing ? decrypt(existing.passwordEnc) : "");
  if (!password) return { error: existing ? "Enter the password again" : "Enter the password (or app password)" };
  try {
    await assertSafeHost(host, port);
  } catch (e) {
    return { error: e.message };
  }
  return { data: { provider, fromName: str(body.fromName, 120), email, replyTo: replyTo || undefined, host, port, secure, username, password } };
}

/** Wording for the two mailboxes. */
const TEXT = {
  company: {
    connected: (email) => `Connected — all CRM emails will now go from ${email}`,
    on: (email) => `All CRM emails will go from ${email}`,
    off: "CRM emails will go from the default server mail",
    removed: "Mailbox removed — CRM emails will go from the default server mail",
    testSubject: "Test email from Bharat Bizmart CRM",
    testTitle: "Company mailbox connected",
    testBody: "All emails the CRM sends (contracts, reminders, reports, letters, salary slips…) will now go from",
  },
  hr: {
    connected: (email) => `Connected — HR emails (salary slips, letters) will now go from ${email}`,
    on: (email) => `HR emails will go from ${email}`,
    off: "HR emails will go from the company mailbox (or the default server mail)",
    removed: "HR mailbox removed — HR emails will go from the company mailbox (or the default server mail)",
    testSubject: "Test email from Bharat Bizmart HR",
    testTitle: "HR mailbox connected",
    testBody: "HR emails from the CRM (salary slips, offer letters, relieving letters and other HR letters) will now go from",
  },
};

/** Route handlers for one mailbox: `Model` is the collection, `text` its wording. */
function handlersFor(Model, text) {
  const h = {};

  /** GET /api/mail-settings/me — my mailbox (if any) and the provider presets. */
  h.getMine = async (req, res) => {
    try {
      const account = await Model.findOne({ user: req.user.id }).lean();
      return res.json({ account: shape(account), providers: providerList() });
    } catch (error) {
      console.error("Error loading mail settings:", error);
      return res.status(500).json({ message: "Couldn't load mail settings" });
    }
  };

  /** PUT /api/mail-settings/me — check the login with the mail server, then save. */
  h.saveMine = async (req, res) => {
    try {
      const existing = await Model.findOne({ user: req.user.id });
      const form = await readForm(req.body, existing);
      if (form.error) return res.status(400).json({ message: form.error });
      const d = form.data;
      try {
        await transportFor(d).verify();
      } catch (err) {
        return res.status(400).json({ message: friendlyError(err, d.provider) });
      }
      const doc = existing || new Model({ user: req.user.id });
      Object.assign(doc, {
        provider: d.provider, fromName: d.fromName, email: d.email, replyTo: d.replyTo, host: d.host, port: d.port, secure: d.secure,
        username: d.username, passwordEnc: encrypt(d.password), enabled: req.body.enabled === undefined ? true : Boolean(req.body.enabled),
        verifiedAt: new Date(), lastError: "",
      });
      await doc.save();
      return res.json({ message: text.connected(d.email), account: shape(doc.toObject()) });
    } catch (error) {
      console.error("Error saving mail settings:", error);
      return res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : "Couldn't save mail settings" });
    }
  };

  /** PATCH /api/mail-settings/me { enabled } — switch between my mailbox and the company mail. */
  h.setEnabled = async (req, res) => {
    try {
      const doc = await Model.findOneAndUpdate({ user: req.user.id }, { enabled: Boolean(req.body.enabled) }, { new: true }).lean();
      if (!doc) return res.status(404).json({ message: "Set up your mailbox first" });
      return res.json({ message: doc.enabled ? text.on(doc.email) : text.off, account: shape(doc) });
    } catch (error) {
      console.error("Error updating mail settings:", error);
      return res.status(500).json({ message: "Couldn't update mail settings" });
    }
  };

  /** POST /api/mail-settings/me/test — send a test email from my mailbox to myself. */
  h.testMine = async (req, res) => {
    try {
      const doc = await Model.findOne({ user: req.user.id });
      if (!doc) return res.status(404).json({ message: "Set up your mailbox first" });
      const password = decrypt(doc.passwordEnc);
      if (!password) return res.status(400).json({ message: "Your saved password can't be read any more — enter it again and save." });
      await assertSafeHost(doc.host, doc.port);
      const me = await User.findById(req.user.id).select("name").lean();
      const to = doc.email;
      try {
        await transportFor({ ...doc.toObject(), password }).sendMail({
          from: `"${String(doc.fromName || me?.name || doc.email).replace(/["\\\r\n]/g, "")}" <${doc.email}>`,
          to,
          ...(doc.replyTo ? { replyTo: doc.replyTo } : {}),
          subject: text.testSubject,
          html: `<div style="font-family:Arial,sans-serif;padding:20px;color:#0f172a"><h2 style="margin:0 0 8px">${text.testTitle} ✅</h2><p style="margin:0;color:#475569;font-size:14px;line-height:1.6">Hi ${String(me?.name || "").replace(/</g, "&lt;")}, this is a test from the CRM. ${text.testBody} <strong>${doc.email}</strong>.</p></div>`,
        });
      } catch (err) {
        doc.lastError = friendlyError(err, doc.provider).slice(0, 500);
        doc.lastTestAt = new Date();
        await doc.save();
        return res.status(400).json({ message: doc.lastError });
      }
      doc.lastTestAt = new Date();
      doc.lastError = "";
      await doc.save();
      return res.json({ message: `Test email sent to ${to} — check your inbox`, account: shape(doc.toObject()) });
    } catch (error) {
      console.error("Error sending test mail:", error);
      return res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : "Couldn't send the test email" });
    }
  };

  /** DELETE /api/mail-settings/me — remove my mailbox (back to the company mail). */
  h.removeMine = async (req, res) => {
    try {
      await Model.deleteOne({ user: req.user.id });
      return res.json({ message: text.removed });
    } catch (error) {
      console.error("Error removing mail settings:", error);
      return res.status(500).json({ message: "Couldn't remove the mailbox" });
    }
  };

  return h;
}

const company = handlersFor(MailAccount, TEXT.company);
Object.assign(exports, company);
exports.hr = handlersFor(HrMailAccount, TEXT.hr);
