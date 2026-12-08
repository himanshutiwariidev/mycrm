import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { UserPlus, Pencil, AlertTriangle, Info, Loader2 } from "lucide-react";
import { checkLeadPhone, createLead, updateLead } from "../../services/telecallingApi";
import { LEAD_SOURCES } from "../../config/telecalling";
import { Modal, Field, Btn } from "./teleUi";

const EMPTY = { name: "", phone: "", company: "", email: "", city: "", source: "cold list", requirement: "" };

/** Add a lead to the calling list, or edit one (pass `lead`). */
export default function LeadFormModal({ lead, onClose, onSaved }) {
  const editing = !!lead;
  const [form, setForm] = useState(() => (lead ? { ...EMPTY, ...lead } : EMPTY));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  // Live check: is this number already a lead (anyone's) or a client?
  const [dup, setDup] = useState({ phone: "", result: null, checking: false });
  const digits = form.phone.replace(/\D/g, "");
  const unchanged = editing && digits === String(lead.phone || "").replace(/\D/g, "");
  useEffect(() => {
    if (digits.length < 7 || unchanged) return undefined;
    let alive = true;
    const timer = setTimeout(() => {
      setDup({ phone: digits, result: null, checking: true });
      checkLeadPhone(form.phone, editing ? lead._id : undefined)
        .then(({ data }) => { if (alive) setDup({ phone: digits, result: data.duplicate || null, checking: false }); })
        .catch(() => { if (alive) setDup({ phone: digits, result: null, checking: false }); });
    }, 450);
    return () => { alive = false; clearTimeout(timer); };
  }, [digits, unchanged, editing, lead?._id, form.phone]);
  // Only trust a result for the number currently typed.
  const current = !unchanged && digits.length >= 7 && dup.phone === digits ? dup : { result: null, checking: false };
  const duplicate = current.result;
  const blocked = !!duplicate?.blocking;

  const submit = async (e) => {
    e?.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) {
      setError("Name and phone number are required");
      return;
    }
    if (blocked) {
      toast.error(duplicate.message);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const payload = { name: form.name, phone: form.phone, company: form.company, email: form.email, city: form.city, source: form.source, requirement: form.requirement };
      const { data } = editing ? await updateLead(lead._id, payload) : await createLead(payload);
      toast.success(editing ? "Lead updated" : "Lead added to your list");
      onSaved?.(data.lead);
    } catch (err) {
      const d = err.response?.data?.duplicate;
      if (d) setDup({ phone: digits, result: d, checking: false });
      else setError(err.response?.data?.message || "Couldn't save the lead");
      if (d) toast.error(d.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={editing ? "Edit lead" : "Add a new lead"}
      subtitle={editing ? lead.name : "Add someone to your calling list"}
      Icon={editing ? Pencil : UserPlus}
      tone="#f7931e"
      onClose={onClose}
      width={600}
      footer={
        <>
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn onClick={submit} disabled={saving || blocked}>{saving ? "Saving…" : editing ? "Save changes" : "Add lead"}</Btn>
        </>
      }
    >
      <form className="tc-form-grid" onSubmit={submit}>
        <Field label="Full name" required>
          <input className="tc-input" value={form.name} onChange={set("name")} placeholder="e.g. Anil Mehta" autoFocus maxLength={120} />
        </Field>
        <Field label="Phone number" required>
          <input className="tc-input" value={form.phone} onChange={set("phone")} placeholder="98765 43210" inputMode="tel" maxLength={20}
            aria-invalid={blocked} data-lead-phone style={blocked ? { borderColor: "#f87171", boxShadow: "0 0 0 3px rgba(248,113,113,.15)" } : undefined} />
          {current.checking && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 6, fontSize: 12, color: "#64748b" }}>
              <Loader2 size={12} className="tc-spin" style={{ animation: "tcSpin 1s linear infinite" }} /> Checking number…
              <style>{"@keyframes tcSpin { to { transform: rotate(360deg) } }"}</style>
            </div>
          )}
        </Field>
        {duplicate && (
          <div role="alert" data-duplicate={duplicate.kind}
            style={{ gridColumn: "1 / -1", display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 12px", borderRadius: 10,
              background: blocked ? "#fef2f2" : "#fffbeb", border: `1px solid ${blocked ? "#fecaca" : "#fde68a"}`, color: blocked ? "#991b1b" : "#92400e" }}>
            {blocked ? <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} /> : <Info size={16} style={{ flexShrink: 0, marginTop: 1 }} />}
            <div style={{ fontSize: 13, lineHeight: 1.5 }}>
              <div style={{ fontWeight: 700 }}>{blocked ? "Already existing lead" : "Existing client"}</div>
              <div>{duplicate.message.replace(/^Already existing lead — (.)/, (_, c) => c.toUpperCase())}</div>
              {blocked && <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>{duplicate.kind === "mine" ? "Search for it in your Leads list instead of adding it again." : "Ask them (or your branch manager) before calling this number."}</div>}
              {!blocked && <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>You can still add the lead.</div>}
            </div>
          </div>
        )}
        <Field label="Company / business">
          <input className="tc-input" value={form.company} onChange={set("company")} placeholder="e.g. Mehta Traders" maxLength={160} />
        </Field>
        <Field label="City">
          <input className="tc-input" value={form.city} onChange={set("city")} placeholder="e.g. Pune" maxLength={80} />
        </Field>
        <Field label="Email">
          <input className="tc-input" type="email" value={form.email} onChange={set("email")} placeholder="optional" maxLength={160} />
        </Field>
        <Field label="Lead source">
          <select className="tc-input" value={form.source} onChange={set("source")}>
            {LEAD_SOURCES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Requirement" span2 hint="What are they looking for? Helps the sales team prepare.">
          <textarea className="tc-input" value={form.requirement} onChange={set("requirement")} placeholder="e.g. New website + Google ads for 2 outlets" maxLength={1000} />
        </Field>
        {error && <div role="alert" style={{ gridColumn: "1 / -1", color: "#dc2626", fontSize: 13, background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 10, padding: "9px 12px" }}>{error}</div>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
