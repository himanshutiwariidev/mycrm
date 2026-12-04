import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { FileText, Mail, Trash2, Eye, Plus, Download } from "lucide-react";
import API from "../../services/api";
import { ConfirmModal, FormField, IconBtn, Modal, T, baseInpNoIcon, fmtShortDate } from "./shared";
import { NAVY, ORANGE, STAFF_EXCLUDED, LETTERS, dateOnly, btn, th, td, openPdf } from "./hrDocs";

// HR letters (super admin + HR): offer, relieving, internship offer and
// internship certificate — generated as PDFs on the company letterhead,
// numbered, kept, and downloadable / emailable any time.

// ── Letters ─────────────────────────────────────────────────────────────────

const DEFAULTS = {
  probationMonths: "6",
  workingHours: "10:00 AM to 6:30 PM, Monday to Saturday",
  workLocation: "Pitampura, Delhi",
  noticePeriod: "15 days during probation, 30 days after confirmation",
};

function formFor(type, employee) {
  const e = employee || {};
  return {
    type,
    userId: e._id || "",
    salutation: "",
    name: e.name || "",
    email: e.email || "",
    address: e.address || "",
    designation: e.designation || "",
    department: e.department || "",
    joiningDate: dateOnly(e.doj),
    relievingDate: "",
    startDate: "",
    endDate: "",
    monthlySalary: e.salary ? String(e.salary) : "",
    stipend: "",
    acceptBy: "",
    reportingTo: "",
    responsibilities: "",
    notes: "",
    duesCleared: true,
    issueDate: new Date().toISOString().slice(0, 10),
    sendEmail: false,
    ...DEFAULTS,
  };
}

function LetterModal({ users, initialType, employee, onClose, onIssued }) {
  const [form, setForm] = useState(() => formFor(initialType || "offer", employee));
  const [busy, setBusy] = useState("");
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const type = form.type;
  const isInternship = type === "internship_offer" || type === "internship_completion";
  const staff = useMemo(() => (users || []).filter((u) => !STAFF_EXCLUDED.has(u.role)).sort((a, b) => a.name.localeCompare(b.name)), [users]);

  const pickEmployee = (id) => {
    const emp = staff.find((u) => u._id === id);
    setForm((f) => ({ ...formFor(f.type, emp), salutation: f.salutation, issueDate: f.issueDate }));
  };
  const switchType = (t) => setForm((f) => ({ ...f, type: t }));

  const payload = () => ({ ...form, duesCleared: form.duesCleared });

  // busyRef blocks a second click in the same instant (state updates too late for that).
  const busyRef = useRef("");
  const start = (key) => { if (busyRef.current) return false; busyRef.current = key; setBusy(key); return true; };
  const stop = () => { busyRef.current = ""; setBusy(""); };

  const preview = async () => {
    if (!start("preview")) return;
    try {
      await openPdf(() => API.post("/letters/preview", payload(), { responseType: "blob" }));
    } finally {
      stop();
    }
  };
  const issue = async (e) => {
    e.preventDefault();
    if (!start("issue")) return;
    try {
      const { data } = await API.post("/letters", payload());
      toast.success(data.message);
      onIssued(data.letter);
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't issue the letter");
    } finally {
      stop();
    }
  };

  const field = (k, label, props = {}) => (
    <FormField label={label}>
      <input className="inp" style={baseInpNoIcon} value={form[k]} onChange={set(k)} data-letter-field={k} {...props} />
    </FormField>
  );
  const grid2 = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 };

  return (
    <Modal title="Issue a letter" onClose={onClose} width={760}>
      <form onSubmit={issue} style={{ display: "grid", gap: 16 }} data-letter-form>
        {/* Type */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 8 }}>
          {Object.entries(LETTERS).map(([k, m]) => (
            <button key={k} type="button" onClick={() => switchType(k)} data-letter-type={k} aria-pressed={type === k}
              style={{ textAlign: "left", padding: "10px 12px", borderRadius: 12, cursor: "pointer", fontFamily: "inherit", background: type === k ? m.bg : "#fff",
                border: `1.5px solid ${type === k ? m.color : T.border}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7, fontWeight: 700, fontSize: 12.5, color: type === k ? m.color : T.textPrimary }}><m.Icon size={14} /> {m.label}</div>
              <div style={{ fontSize: 11, color: T.textMuted, marginTop: 3, lineHeight: 1.35 }}>{m.hint}</div>
            </button>
          ))}
        </div>

        {/* Person */}
        <div style={{ padding: 14, borderRadius: 14, background: "#f8fafc", border: `1px solid ${T.border}`, display: "grid", gap: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: T.textMuted, letterSpacing: ".07em" }}>PERSON</div>
          <FormField label="Employee (fills the details) — or leave empty for a new candidate">
            <select className="inp" style={{ ...baseInpNoIcon, appearance: "auto" }} value={form.userId} onChange={(e) => pickEmployee(e.target.value)} data-letter-employee>
              <option value="">New candidate / not in the CRM</option>
              {staff.map((u) => <option key={u._id} value={u._id}>{u.name}{u.empCode ? ` · ${u.empCode}` : ""}{u.isActive === false ? " (inactive)" : ""}</option>)}
            </select>
          </FormField>
          <div style={{ display: "grid", gridTemplateColumns: "110px 1fr 1fr", gap: 12 }}>
            <FormField label="Title">
              <select className="inp" style={{ ...baseInpNoIcon, appearance: "auto" }} value={form.salutation} onChange={set("salutation")} data-letter-field="salutation">
                <option value="">—</option><option>Mr.</option><option>Ms.</option><option>Mrs.</option>
              </select>
            </FormField>
            {field("name", "Full name *", { required: true })}
            {field("email", "Email", { type: "email", placeholder: "to email the letter" })}
          </div>
          <div style={grid2}>
            {field("designation", isInternship ? "Internship role *" : "Designation *", { required: true, placeholder: isInternship ? "e.g. Graphic Design Intern" : "e.g. Digital Marketing Manager" })}
            {field("department", "Department", { placeholder: "e.g. Digital & Operations" })}
          </div>
          {(type === "offer" || type === "internship_offer") && field("address", "Address (optional)")}
        </div>

        {/* Details per type */}
        <div style={{ display: "grid", gap: 12 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: T.textMuted, letterSpacing: ".07em" }}>DETAILS</div>
          {type === "offer" && (
            <>
              <div style={grid2}>
                {field("joiningDate", "Date of joining *", { type: "date", required: true })}
                {field("monthlySalary", "Monthly salary (₹)", { type: "number", min: 0, placeholder: "e.g. 45000" })}
                {field("probationMonths", "Probation (months)", { type: "number", min: 0 })}
                {field("acceptBy", "Accept by", { type: "date" })}
              </div>
              <div style={grid2}>
                {field("workingHours", "Working hours")}
                {field("workLocation", "Work location")}
                {field("reportingTo", "Reporting to", { placeholder: "e.g. Head – Digital" })}
                {field("noticePeriod", "Notice period")}
              </div>
            </>
          )}
          {type === "relieving" && (
            <div style={grid2}>
              {field("joiningDate", "Date of joining *", { type: "date", required: true })}
              {field("relievingDate", "Relieving date *", { type: "date", required: true })}
            </div>
          )}
          {isInternship && (
            <div style={grid2}>
              {field("startDate", "Start date *", { type: "date", required: true })}
              {field("endDate", "End date *", { type: "date", required: true })}
              {type === "internship_offer" && field("stipend", "Stipend / month (₹, 0 = unpaid)", { type: "number", min: 0 })}
              {type === "internship_offer" && field("acceptBy", "Accept by", { type: "date" })}
            </div>
          )}
          {type === "internship_offer" && (
            <div style={grid2}>
              {field("workingHours", "Working hours")}
              {field("workLocation", "Work location")}
              {field("reportingTo", "Mentor / reporting to")}
            </div>
          )}
          {type !== "offer" && (
            <FormField label={type === "relieving" ? "Responsibilities (one per line)" : "Work / projects (one per line)"}>
              <textarea className="inp" style={{ ...baseInpNoIcon, minHeight: 76, paddingTop: 10, resize: "vertical" }} value={form.responsibilities} onChange={set("responsibilities")} data-letter-field="responsibilities"
                placeholder={type === "relieving" ? "Planning digital campaigns\nManaging social media" : "Social media creatives\nResearch & content"} />
            </FormField>
          )}
          {type === "relieving" && (
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: T.textSecondary, cursor: "pointer" }}>
              <input type="checkbox" checked={form.duesCleared} onChange={set("duesCleared")} /> Has returned all company property and cleared all dues
            </label>
          )}
          <FormField label="Additional paragraph (optional)">
            <textarea className="inp" style={{ ...baseInpNoIcon, minHeight: 56, paddingTop: 10, resize: "vertical" }} value={form.notes} onChange={set("notes")} placeholder="Anything else to include in the letter" />
          </FormField>
          <div style={grid2}>
            {field("issueDate", "Letter date", { type: "date" })}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", paddingTop: 4, borderTop: `1px solid ${T.borderLight}` }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: form.email ? T.textSecondary : T.textMuted, cursor: form.email ? "pointer" : "default" }}>
            <input type="checkbox" checked={form.sendEmail && Boolean(form.email)} disabled={!form.email} onChange={set("sendEmail")} data-letter-send-email />
            Email the PDF to {form.email || "the person (add an email)"}
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" style={btn()} onClick={onClose} disabled={busy === "issue"}>Cancel</button>
            <button type="button" style={{ ...btn(), opacity: busy ? 0.6 : 1, cursor: busy ? "wait" : "pointer" }} onClick={preview} disabled={Boolean(busy)} data-letter-preview><Eye size={13} /> {busy === "preview" ? "Opening…" : "Preview PDF"}</button>
            <button type="submit" style={{ ...btn("navy"), opacity: busy ? 0.6 : 1 }} disabled={Boolean(busy)} data-letter-issue><FileText size={13} /> {busy === "issue" ? (form.sendEmail && form.email ? "Issuing & emailing…" : "Issuing…") : "Issue letter"}</button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function Letters({ refreshKey, onNew }) {
  const [letters, setLetters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState("");
  const [deleting, setDeleting] = useState(null);
  const [mailing, setMailing] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await API.get("/letters");
      setLetters(data.letters || []);
    } catch {
      setLetters([]);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load, refreshKey]);

  const shown = type ? letters.filter((l) => l.type === type) : letters;
  const pdfName = (l) => `${LETTERS[l.type].label.replace(/\s+/g, "-")}-${l.recipientName.replace(/\s+/g, "-")}.pdf`;

  const email = async (l) => {
    setMailing(l._id);
    try {
      const { data } = await API.post(`/letters/${l._id}/email`);
      toast.success(data.message);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't send");
    } finally {
      setMailing("");
    }
  };
  const remove = async () => {
    const l = deleting;
    setDeleting(null);
    try {
      const { data } = await API.delete(`/letters/${l._id}`);
      toast.success(data.message);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't delete");
    }
  };

  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12, marginBottom: 16 }}>
        {Object.entries(LETTERS).map(([k, m]) => (
          <button key={k} type="button" onClick={() => onNew(k)} data-new-letter={k}
            style={{ textAlign: "left", padding: "16px 18px", borderRadius: 16, cursor: "pointer", fontFamily: "inherit", background: "#fff", border: `1px solid ${T.border}`, boxShadow: "0 1px 3px rgba(15,23,42,.04)", display: "flex", gap: 12, alignItems: "center" }}>
            <div style={{ width: 42, height: 42, borderRadius: 12, display: "grid", placeItems: "center", background: m.bg, color: m.color, flexShrink: 0 }}><m.Icon size={19} /></div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, color: T.textPrimary, display: "flex", alignItems: "center", gap: 6 }}>{m.label} <Plus size={13} color={m.color} /></div>
              <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 2 }}>{m.hint}</div>
            </div>
          </button>
        ))}
      </div>

      <div style={{ background: "#fff", border: `1px solid ${T.border}`, borderRadius: 18, overflow: "hidden", boxShadow: "0 1px 3px rgba(15,23,42,.04)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "14px 16px", borderBottom: `1px solid ${T.border}` }}>
          <div>
            <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 15, color: T.textPrimary }}>Issued letters</div>
            <div style={{ fontSize: 12, color: T.textMuted, marginTop: 2 }}>{shown.length} letter{shown.length === 1 ? "" : "s"} · download or email again any time</div>
          </div>
          <select className="inp" style={{ ...baseInpNoIcon, width: "auto", minWidth: 190, appearance: "auto" }} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All letter types</option>
            {Object.entries(LETTERS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
          </select>
        </div>
        {!loading && shown.length === 0 ? (
          <div style={{ textAlign: "center", padding: "50px 0", color: T.textMuted }}>
            <FileText size={40} strokeWidth={1.2} style={{ margin: "0 auto 10px", display: "block" }} />
            <div style={{ fontSize: 14, fontWeight: 600, color: T.textSecondary }}>No letters issued yet</div>
            <div style={{ fontSize: 12.5, marginTop: 4 }}>Pick a letter type above to create one.</div>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 860 }} data-letters-table>
              <thead><tr><th style={th}>Letter</th><th style={th}>Issued to</th><th style={th}>Ref. No.</th><th style={th}>Date</th><th style={th}>Issued by</th><th style={{ ...th, textAlign: "right" }}>Actions</th></tr></thead>
              <tbody>
                {shown.map((l) => {
                  const m = LETTERS[l.type];
                  return (
                    <tr key={l._id} data-letter-row={l.refNo}>
                      <td style={td}><span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11.5, fontWeight: 700, padding: "4px 10px", borderRadius: 99, color: m.color, background: m.bg }}><m.Icon size={12} /> {m.label}</span></td>
                      <td style={td}>
                        <div style={{ fontWeight: 700 }}>{l.recipientName}</div>
                        <div style={{ fontSize: 11.5, color: T.textMuted }}>{l.data?.designation}{l.recipientEmail ? ` · ${l.recipientEmail}` : ""}</div>
                      </td>
                      <td style={{ ...td, fontSize: 12, color: T.textSecondary }}>{l.refNo}</td>
                      <td style={{ ...td, color: T.textSecondary, whiteSpace: "nowrap" }}>
                        {fmtShortDate(l.issueDate)}
                        {l.emailedAt && <div style={{ fontSize: 11, color: T.green, display: "flex", alignItems: "center", gap: 4 }}><Mail size={11} /> emailed</div>}
                      </td>
                      <td style={{ ...td, color: T.textSecondary }}>{l.issuedByName || "—"}</td>
                      <td style={{ ...td, textAlign: "right" }}>
                        <div style={{ display: "inline-flex", gap: 6 }}>
                          <IconBtn icon={Eye} color={T.textSecondary} bg="#f1f5f9" hoverBg="#e2e8f0" title="View" onClick={() => openPdf(() => API.get(`/letters/${l._id}/pdf`, { params: { inline: 1 }, responseType: "blob" }))} />
                          <IconBtn icon={Download} color={NAVY} bg="#e8eef8" hoverBg="#d5e0f2" title="Download PDF" onClick={() => openPdf(() => API.get(`/letters/${l._id}/pdf`, { responseType: "blob" }), { download: true, name: pdfName(l) })} />
                          {l.recipientEmail && <IconBtn icon={Mail} color="#2563eb" bg="#eff6ff" hoverBg="#dbeafe" title={mailing === l._id ? "Sending…" : `Email to ${l.recipientEmail}`} onClick={() => mailing || email(l)} />}
                          <IconBtn icon={Trash2} color={T.red} bg={T.redBg} hoverBg={T.redBorder} title="Delete" onClick={() => setDeleting(l)} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {deleting && (
        <ConfirmModal title="Delete letter" message={`Delete the ${LETTERS[deleting.type].label.toLowerCase()} for ${deleting.recipientName} (${deleting.refNo})? This can't be undone.`} onConfirm={remove} onClose={() => setDeleting(null)} />
      )}
    </>
  );
}

// ── Section ─────────────────────────────────────────────────────────────────

export default function LettersSection({ users }) {
  const [letter, setLetter] = useState(null); // letter type being issued
  const [lettersKey, setLettersKey] = useState(0);
  return (
    <div className="fade-up" data-letters-section>
      <div style={{ position: "relative", overflow: "hidden", borderRadius: 20, padding: "22px 24px", marginBottom: 16, color: "#fff",
        background: `linear-gradient(120deg, ${NAVY} 0%, #123a70 70%, #1d4f91 100%)`, boxShadow: "0 12px 30px -16px rgba(13,43,85,.6)" }}>
        <div style={{ position: "absolute", right: -40, top: -40, width: 180, height: 180, borderRadius: "50%", background: "rgba(247,147,30,.18)" }} />
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 4, background: ORANGE }} />
        <div style={{ position: "relative" }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: ".12em", color: ORANGE }}>HR DOCUMENTS</div>
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 22, margin: "6px 0 4px" }}>Letters</h2>
          <p style={{ fontSize: 13, color: "#c9d4e6", margin: 0 }}>Issue offer, relieving and internship letters on the company letterhead.</p>
        </div>
      </div>
      <Letters refreshKey={lettersKey} onNew={(t) => setLetter(t)} />
      {letter && (
        <LetterModal
          users={users}
          initialType={letter}
          onClose={() => setLetter(null)}
          onIssued={() => { setLetter(null); setLettersKey((k) => k + 1); }}
        />
      )}
    </div>
  );
}
