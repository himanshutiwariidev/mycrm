import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Mail, CheckCircle2, AlertTriangle, Eye, EyeOff, Send, Trash2, Pencil, Info, ShieldCheck, ExternalLink, Building2, BriefcaseBusiness } from "lucide-react";
import API from "../services/api";

// "Mail Settings" (super admin only): connect the company mailbox (Gmail,
// Google Workspace, Zoho, Outlook, domain mail…). Every email the CRM sends —
// whoever triggers it — goes from it. Without one, the server's default mail
// (.env) is used. The super admin recovery email is never affected.
//
// A second, separate "HR mail" mailbox is used only for HR emails (salary
// slips, offer / relieving / other letters). Without it, HR emails follow the
// company mailbox rule above.

const INK = "#0f172a";
const MUTED = "#64748b";
const LINE = "#e5e7eb";
const ACCENT = "#2563eb";
const card = { background: "#fff", border: `1px solid ${LINE}`, borderRadius: 16, boxShadow: "0 1px 2px rgba(15,23,42,.04)" };
const input = { width: "100%", boxSizing: "border-box", border: `1px solid ${LINE}`, borderRadius: 10, padding: "10px 12px", fontSize: 13.5, fontFamily: "inherit", color: INK, background: "#fff", outline: "none" };
const label = { display: "block", fontSize: 12.5, fontWeight: 600, color: "#334155", marginBottom: 6 };
const btn = (primary) => ({
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, padding: "9px 15px", borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
  border: primary ? "none" : `1px solid ${LINE}`, background: primary ? ACCENT : "#fff", color: primary ? "#fff" : "#334155",
});

// Badge colours / letters for each provider (no third-party logos).
const BADGE = {
  gmail: { bg: "#fdecea", color: "#d93025", text: "G" },
  workspace: { bg: "#e8f0fe", color: "#1a73e8", text: "GW" },
  zoho: { bg: "#fff4e5", color: "#e37400", text: "Z" },
  zoho_in: { bg: "#fff4e5", color: "#e37400", text: "Z.in" },
  outlook: { bg: "#e6f1fb", color: "#0a66c2", text: "O" },
  yahoo: { bg: "#f3e8ff", color: "#6d28d9", text: "Y" },
  hostinger: { bg: "#ede9fe", color: "#5b21b6", text: "H" },
  godaddy: { bg: "#e6f7f2", color: "#047857", text: "GD" },
  custom: { bg: "#f1f5f9", color: "#334155", text: "@" },
};
const APP_PASSWORD_LINK = { gmail: "https://myaccount.google.com/apppasswords", workspace: "https://myaccount.google.com/apppasswords" };

const DEFAULT_SENDER = "Bharat Bizmart";

/** The two mailboxes: API path and wording. */
const KINDS = {
  company: {
    tab: "Company mail",
    Icon: Building2,
    base: "/mail-settings/me",
    intro: "Every email the CRM sends, by any user (contracts, payment reminders, reports…), goes from this address. HR emails use the HR mailbox when one is connected.",
    toggleTitle: "Send all CRM emails from this mailbox",
    on: "On: every CRM email goes from this address.",
    off: "Off: CRM emails go from the server's default mail.",
    removeAsk: "Remove this mailbox? CRM emails will go from the server's default mail.",
    empty: <>No mailbox connected yet. Right now CRM emails go from the <strong>server's default mail</strong>.</>,
    formTitle: (edit) => (edit ? "Update the company mailbox" : "Connect the company mailbox"),
    namePlaceholder: "e.g. Bharat Bizmart",
    defaultName: DEFAULT_SENDER,
  },
  hr: {
    tab: "HR mail",
    Icon: BriefcaseBusiness,
    base: "/mail-settings/hr",
    intro: "Used only for HR emails: salary slips, offer letters, relieving letters, internship and other HR letters. All other CRM emails keep using the company mailbox.",
    toggleTitle: "Send HR emails from this mailbox",
    on: "On: salary slips and HR letters go from this address.",
    off: "Off: HR emails go from the company mailbox (or the server's default mail).",
    removeAsk: "Remove the HR mailbox? HR emails will go from the company mailbox (or the server's default mail).",
    empty: <>No HR mailbox connected yet. Right now HR emails go from the <strong>company mailbox</strong> (or the server's default mail if none is set).</>,
    formTitle: (edit) => (edit ? "Update the HR mailbox" : "Connect the HR mailbox"),
    namePlaceholder: "e.g. Bharat Bizmart HR",
    defaultName: `${DEFAULT_SENDER} HR`,
  },
};
const emptyForm = (name = DEFAULT_SENDER) => ({ provider: "gmail", fromName: name, email: "", password: "", username: "", replyTo: "", host: "", port: 465, secure: true });
const fmt = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "");

function ProviderBadge({ id, size = 34 }) {
  const b = BADGE[id] || BADGE.custom;
  return <span style={{ width: size, height: size, borderRadius: 10, display: "grid", placeItems: "center", background: b.bg, color: b.color, fontWeight: 800, fontSize: b.text.length > 2 ? 10.5 : 13, flexShrink: 0 }}>{b.text}</span>;
}

export default function MailSettings() {
  const [kind, setKind] = useState("company");
  return (
    <div className="fade-up" style={{ maxWidth: 860 }} data-mail-settings>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
        <span style={{ width: 42, height: 42, borderRadius: 12, display: "grid", placeItems: "center", background: "#eff6ff", color: ACCENT }}><Mail size={20} /></span>
        <div>
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 20, color: INK, margin: 0 }}>Mail Settings</h2>
          <p style={{ fontSize: 13, color: MUTED, margin: "3px 0 0" }}>Connect the mailboxes the CRM sends from. The super admin recovery email is not affected.</p>
        </div>
      </div>

      {/* Mailbox tabs */}
      <div role="tablist" style={{ display: "inline-flex", gap: 4, padding: 4, borderRadius: 12, background: "#f1f5f9", marginBottom: 14 }}>
        {Object.entries(KINDS).map(([id, k]) => {
          const on = kind === id;
          return (
            <button key={id} type="button" role="tab" aria-selected={on} onClick={() => setKind(id)} data-mail-kind={id}
              style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "8px 14px", borderRadius: 9, border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 13, fontWeight: 700,
                background: on ? "#fff" : "transparent", color: on ? INK : MUTED, boxShadow: on ? "0 1px 2px rgba(15,23,42,.08)" : "none" }}>
              <k.Icon size={15} /> {k.tab}
            </button>
          );
        })}
      </div>
      <p style={{ fontSize: 13, color: MUTED, margin: "0 0 14px" }}>{KINDS[kind].intro}</p>

      <MailboxPanel key={kind} kind={kind} />
    </div>
  );
}

/** Status, test / switch / remove, and the connect form for one mailbox. */
function MailboxPanel({ kind }) {
  const cfg = KINDS[kind];
  const [data, setData] = useState(null); // { account, providers }
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(emptyForm(cfg.defaultName));
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(""); // "save" | "test" | "toggle" | "remove"
  const [formError, setFormError] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data: res } = await API.get(cfg.base);
      setData(res);
      setEditing(!res.account);
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't load mail settings");
    }
  }, [cfg.base]);
  useEffect(() => { load(); }, [load]);

  const account = data?.account;
  const providers = data?.providers || [];
  const preset = providers.find((p) => p.id === form.provider);
  const set = (patch) => { setFormError(""); setForm((f) => ({ ...f, ...patch })); };

  const pickProvider = (p) => set({ provider: p.id, ...(p.id === "custom" ? {} : { host: p.host, port: p.port, secure: p.secure }) });
  const startEdit = () => {
    setForm(account
      ? { provider: account.provider, fromName: account.fromName, email: account.email, password: "", username: account.username === account.email ? "" : account.username, replyTo: account.replyTo, host: account.host, port: account.port, secure: account.secure }
      : emptyForm(cfg.defaultName));
    setShowPw(false);
    setFormError("");
    setEditing(true);
  };

  const save = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy("save");
    setFormError("");
    try {
      const { data: res } = await API.put(cfg.base, { ...form, port: Number(form.port), enabled: account ? account.enabled : true });
      toast.success(res.message);
      setData((d) => ({ ...d, account: res.account }));
      setEditing(false);
      setForm((f) => ({ ...f, password: "" }));
    } catch (err) {
      setFormError(err.response?.data?.message || "Couldn't connect. Please check the details.");
    } finally {
      setBusy("");
    }
  };
  const test = async () => {
    if (busy) return;
    setBusy("test");
    try {
      const { data: res } = await API.post(`${cfg.base}/test`);
      toast.success(res.message);
      setData((d) => ({ ...d, account: res.account }));
    } catch (err) {
      toast.error(err.response?.data?.message || "Test email failed");
      load();
    } finally {
      setBusy("");
    }
  };
  const toggle = async () => {
    if (busy) return;
    setBusy("toggle");
    try {
      const { data: res } = await API.patch(cfg.base, { enabled: !account.enabled });
      toast.success(res.message);
      setData((d) => ({ ...d, account: res.account }));
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't update");
    } finally {
      setBusy("");
    }
  };
  const remove = async () => {
    if (busy) return;
    setBusy("remove");
    try {
      const { data: res } = await API.delete(cfg.base);
      toast.success(res.message);
      setConfirmRemove(false);
      setForm(emptyForm(cfg.defaultName));
      setData((d) => ({ ...d, account: null }));
      setEditing(true);
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't remove");
    } finally {
      setBusy("");
    }
  };

  if (!data) return <div style={{ padding: 30, color: MUTED, fontSize: 13 }}>Loading…</div>;

  const providerLabel = (id) => providers.find((p) => p.id === id)?.label || id;

  return (
    <div data-mail-panel={kind}>
      {/* Current status */}
      {account ? (
        <div style={{ ...card, padding: 18, marginBottom: 16 }} data-mail-status>
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            <ProviderBadge id={account.provider} size={44} />
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 15, fontWeight: 700, color: INK }}>{account.email}</span>
                {account.lastError ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, color: "#b91c1c", background: "#fef2f2", padding: "3px 8px", borderRadius: 99 }}><AlertTriangle size={11} /> Needs attention</span>
                ) : account.enabled ? (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, color: "#15803d", background: "#f0fdf4", padding: "3px 8px", borderRadius: 99 }}><CheckCircle2 size={11} /> Connected</span>
                ) : (
                  <span style={{ fontSize: 11, fontWeight: 700, color: MUTED, background: "#f1f5f9", padding: "3px 8px", borderRadius: 99 }}>Paused</span>
                )}
              </div>
              <div style={{ fontSize: 12.5, color: MUTED, marginTop: 3 }}>
                {providerLabel(account.provider)} · sends as “{account.fromName || account.email}”{account.replyTo ? ` · replies to ${account.replyTo}` : ""}
              </div>
              <div style={{ fontSize: 11.5, color: "#94a3b8", marginTop: 2 }}>
                Verified {fmt(account.verifiedAt)}{account.lastTestAt ? ` · last test ${fmt(account.lastTestAt)}` : ""}
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" style={btn(false)} onClick={test} disabled={!!busy} data-mail-test><Send size={14} /> {busy === "test" ? "Sending…" : "Send test email"}</button>
              {!editing && <button type="button" style={btn(false)} onClick={startEdit} data-mail-edit><Pencil size={14} /> Edit</button>}
              <button type="button" style={{ ...btn(false), color: "#dc2626" }} onClick={() => setConfirmRemove(true)} disabled={!!busy} aria-label="Remove mailbox" data-mail-remove><Trash2 size={14} /></button>
            </div>
          </div>
          {account.lastError && (
            <div style={{ marginTop: 12, fontSize: 12.5, color: "#991b1b", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 10, padding: "9px 12px" }}>{account.lastError}</div>
          )}
          <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 14, paddingTop: 14, borderTop: `1px solid ${LINE}`, cursor: "pointer" }}>
            <span>
              <span style={{ display: "block", fontSize: 13.5, fontWeight: 600, color: INK }}>{cfg.toggleTitle}</span>
              <span style={{ display: "block", fontSize: 12, color: MUTED, marginTop: 2 }}>{account.enabled ? cfg.on : cfg.off}</span>
            </span>
            <button type="button" role="switch" aria-checked={account.enabled} onClick={toggle} disabled={!!busy} data-mail-toggle
              style={{ width: 44, height: 24, borderRadius: 99, border: "none", padding: 2, cursor: "pointer", background: account.enabled ? "#16a34a" : "#cbd5e1", transition: "background .15s", flexShrink: 0 }}>
              <span style={{ display: "block", width: 20, height: 20, borderRadius: "50%", background: "#fff", transform: account.enabled ? "translateX(20px)" : "none", transition: "transform .15s", boxShadow: "0 1px 2px rgba(0,0,0,.2)" }} />
            </button>
          </label>
          {confirmRemove && (
            <div style={{ marginTop: 12, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 10, padding: "10px 12px" }}>
              <span style={{ fontSize: 13, color: "#991b1b" }}>{cfg.removeAsk}</span>
              <span style={{ display: "flex", gap: 8 }}>
                <button type="button" style={btn(false)} onClick={() => setConfirmRemove(false)}>Cancel</button>
                <button type="button" style={{ ...btn(true), background: "#dc2626" }} onClick={remove} disabled={!!busy} data-mail-remove-confirm>{busy === "remove" ? "Removing…" : "Remove"}</button>
              </span>
            </div>
          )}
        </div>
      ) : (
        <div style={{ ...card, padding: "14px 16px", marginBottom: 16, display: "flex", gap: 12, alignItems: "center", background: "#f8fafc" }}>
          <cfg.Icon size={18} color={MUTED} />
          <div style={{ fontSize: 13, color: "#334155" }}>{cfg.empty}</div>
        </div>
      )}

      {/* Form */}
      {editing && (
        <form onSubmit={save} style={{ ...card, padding: 20 }} data-mail-form>
          <div style={{ fontSize: 14.5, fontWeight: 700, color: INK }}>{cfg.formTitle(Boolean(account))}</div>
          <div style={{ fontSize: 12.5, color: MUTED, marginTop: 2, marginBottom: 14 }}>1. Choose your email provider</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(148px, 100%), 1fr))", gap: 8 }}>
            {providers.map((p) => {
              const on = form.provider === p.id;
              return (
                <button key={p.id} type="button" onClick={() => pickProvider(p)} aria-pressed={on} data-mail-provider={p.id}
                  style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 12, cursor: "pointer", fontFamily: "inherit", textAlign: "left",
                    border: `1.5px solid ${on ? ACCENT : LINE}`, background: on ? "#eff6ff" : "#fff" }}>
                  <ProviderBadge id={p.id} size={30} />
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: on ? "#1e3a8a" : "#334155", lineHeight: 1.3 }}>{p.label}</span>
                </button>
              );
            })}
          </div>

          {preset?.hint && (
            <div style={{ display: "flex", gap: 10, marginTop: 14, padding: "10px 12px", borderRadius: 10, background: "#fffbeb", border: "1px solid #fde68a" }}>
              <Info size={16} color="#b45309" style={{ flexShrink: 0, marginTop: 1 }} />
              <div style={{ fontSize: 12.5, color: "#78350f", lineHeight: 1.55 }}>
                {preset.hint}
                {APP_PASSWORD_LINK[form.provider] && (
                  <a href={APP_PASSWORD_LINK[form.provider]} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 3, marginLeft: 6, color: "#b45309", fontWeight: 700 }}>
                    Create app password <ExternalLink size={11} />
                  </a>
                )}
              </div>
            </div>
          )}

          <div style={{ fontSize: 12.5, color: MUTED, margin: "18px 0 10px" }}>2. Your login details</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
            <div>
              <label style={label} htmlFor="mail-email">Email address</label>
              <input id="mail-email" type="email" required value={form.email} onChange={(e) => set({ email: e.target.value })} placeholder="you@yourcompany.com" style={input} autoComplete="off" data-mail-email />
            </div>
            <div>
              <label style={label} htmlFor="mail-pass">{["gmail", "workspace", "yahoo"].includes(form.provider) ? "App password" : "Password"}</label>
              <div style={{ position: "relative" }}>
                <input id="mail-pass" type={showPw ? "text" : "password"} value={form.password} onChange={(e) => set({ password: e.target.value })}
                  placeholder={account?.hasPassword ? "Saved — leave blank to keep" : form.provider === "gmail" || form.provider === "workspace" ? "abcd efgh ijkl mnop" : "Mailbox password"}
                  style={{ ...input, paddingRight: 38 }} autoComplete="new-password" data-mail-password />
                <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? "Hide password" : "Show password"}
                  style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)", border: "none", background: "none", cursor: "pointer", color: MUTED, padding: 6, display: "flex" }}>
                  {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
            <div>
              <label style={label} htmlFor="mail-name">Sender name</label>
              <input id="mail-name" value={form.fromName} onChange={(e) => set({ fromName: e.target.value })} placeholder={cfg.namePlaceholder} maxLength={120} style={input} />
            </div>
            <div>
              <label style={label} htmlFor="mail-reply">Reply-to <span style={{ fontWeight: 400, color: MUTED }}>(optional)</span></label>
              <input id="mail-reply" type="email" value={form.replyTo} onChange={(e) => set({ replyTo: e.target.value })} placeholder="Where client replies should go" style={input} />
            </div>
          </div>

          {/* Server (editable only for domain/other mail) */}
          <div style={{ fontSize: 12.5, color: MUTED, margin: "18px 0 10px" }}>3. Mail server {form.provider !== "custom" && <span>— set automatically for {preset?.label}</span>}</div>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(90px, .7fr) minmax(140px, 1fr)", gap: 12 }} className="pc-row">
            <div>
              <label style={label} htmlFor="mail-host">SMTP server</label>
              <input id="mail-host" value={form.provider === "custom" ? form.host : preset?.host || ""} onChange={(e) => set({ host: e.target.value.trim() })} disabled={form.provider !== "custom"}
                placeholder="mail.yourdomain.com" style={{ ...input, background: form.provider === "custom" ? "#fff" : "#f8fafc", color: form.provider === "custom" ? INK : MUTED }} data-mail-host />
            </div>
            <div>
              <label style={label} htmlFor="mail-port">Port</label>
              <select id="mail-port" value={form.port} onChange={(e) => { const port = Number(e.target.value); set({ port, secure: port === 465 }); }} style={input} data-mail-port>
                {[465, 587, 25, 2525].map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div>
              <label style={label} htmlFor="mail-sec">Security</label>
              <select id="mail-sec" value={form.secure ? "ssl" : "starttls"} onChange={(e) => set({ secure: e.target.value === "ssl" })} disabled={form.provider !== "custom"}
                style={{ ...input, background: form.provider === "custom" ? "#fff" : "#f8fafc", color: form.provider === "custom" ? INK : MUTED }}>
                <option value="ssl">SSL / TLS</option>
                <option value="starttls">STARTTLS</option>
              </select>
            </div>
          </div>
          {form.provider === "custom" && (
            <div style={{ marginTop: 12, maxWidth: 360 }}>
              <label style={label} htmlFor="mail-user">SMTP username <span style={{ fontWeight: 400, color: MUTED }}>(if different from email)</span></label>
              <input id="mail-user" value={form.username} onChange={(e) => set({ username: e.target.value })} placeholder={form.email || "Usually your full email"} style={input} autoComplete="off" />
            </div>
          )}

          {formError && <div role="alert" style={{ marginTop: 16, fontSize: 13, color: "#991b1b", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 10, padding: "10px 12px", lineHeight: 1.5 }} data-mail-error>{formError}</div>}

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 18, flexWrap: "wrap" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: MUTED }}><ShieldCheck size={14} color="#16a34a" /> Your password is stored encrypted and never shown again.</span>
            <span style={{ display: "flex", gap: 8 }}>
              {account && <button type="button" style={btn(false)} onClick={() => { setEditing(false); setFormError(""); }} disabled={busy === "save"}>Cancel</button>}
              <button type="submit" style={{ ...btn(true), opacity: busy === "save" ? 0.75 : 1, cursor: busy === "save" ? "wait" : "pointer" }} disabled={busy === "save"} data-mail-save>
                {busy === "save" ? "Checking connection…" : account ? "Save changes" : "Connect mailbox"}
              </button>
            </span>
          </div>
        </form>
      )}
    </div>
  );
}
