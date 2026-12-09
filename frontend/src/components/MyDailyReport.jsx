import React, { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { NotebookPen, Plus, Trash2, Paperclip, ChevronLeft, ChevronRight, FileText, X, Save, Clock } from "lucide-react";
import API from "../services/api";
import { TASK_STATUS, todayIST, prettyDate, shiftDate, totalHours, openAttachment } from "./dailyReportShared";
import DateInput from "./DateInput";

// An employee's "Daily Report": what they worked on today (or an earlier day)
// — tasks with a status and hours, a short summary and screenshots / PDFs —
// plus their reports so far this month. Only the super admin can see these.

const emptyTask = () => ({ title: "", status: "done", hours: "" });
const card = { background: "#fff", border: "1px solid #e8eaf0", borderRadius: 16, padding: 18, boxShadow: "0 1px 3px rgba(15,23,42,.04)" };
const input = { width: "100%", boxSizing: "border-box", border: "1px solid #e2e6ef", borderRadius: 10, padding: "9px 11px", fontSize: 13, fontFamily: "inherit", background: "#f8f9fc", color: "#0f172a", outline: "none" };
const btn = (primary) => ({
  display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 13px", borderRadius: 10, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
  ...(primary ? { border: "none", color: "#fff", background: "linear-gradient(135deg, #f7931e, #e8590c)" } : { border: "1px solid #e8eaf0", color: "#475569", background: "#fff" }),
});

export default function MyDailyReport() {
  const [date, setDate] = useState(todayIST());
  const [reports, setReports] = useState([]);
  const [tasks, setTasks] = useState([emptyTask()]);
  const [summary, setSummary] = useState("");
  const [existing, setExisting] = useState(null); // the saved report for `date`
  const [removeFiles, setRemoveFiles] = useState([]);
  const [newFiles, setNewFiles] = useState([]);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const fileInput = useRef(null);
  const month = date.slice(0, 7);
  const today = todayIST();

  const loadMonth = useCallback(async () => {
    try {
      const { data } = await API.get("/daily-reports/mine", { params: { month } });
      setReports(data.reports || []);
      return data.reports || [];
    } catch {
      setReports([]);
      return [];
    }
  }, [month]);

  // Fill the form with the saved report for the chosen day (or a blank one).
  const fillFrom = useCallback((list, day) => {
    const r = list.find((x) => x.date === day) || null;
    setExisting(r);
    setTasks(r?.tasks?.length ? r.tasks.map((t) => ({ title: t.title, status: t.status, hours: t.hours ?? "" })) : [emptyTask()]);
    setSummary(r?.summary || "");
    setRemoveFiles([]);
    setNewFiles([]);
  }, []);

  useEffect(() => {
    let alive = true;
    loadMonth().then((list) => { if (alive) fillFrom(list, date); });
    return () => { alive = false; };
  }, [loadMonth, fillFrom, date]);

  const setTask = (i, key, value) => setTasks((list) => list.map((t, idx) => (idx === i ? { ...t, [key]: value } : t)));
  const keptFiles = (existing?.attachments || []).filter((a) => !removeFiles.includes(a.filename));

  const addFiles = (e) => {
    const picked = [...(e.target.files || [])];
    e.target.value = "";
    const bad = picked.find((f) => !/^image\/(jpeg|png|webp)$|^application\/pdf$/.test(f.type));
    if (bad) return toast.error(`"${bad.name}" — only JPG, PNG, WebP images and PDFs`);
    const big = picked.find((f) => f.size > 10 * 1024 * 1024);
    if (big) return toast.error(`"${big.name}" is over 10 MB`);
    if (keptFiles.length + newFiles.length + picked.length > 10) return toast.error("At most 10 files per day");
    setNewFiles((list) => [...list, ...picked]);
    return undefined;
  };

  const save = async (e) => {
    e.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("date", date);
      fd.append("tasks", JSON.stringify(tasks.filter((t) => t.title.trim())));
      fd.append("summary", summary);
      fd.append("removeFiles", JSON.stringify(removeFiles));
      newFiles.forEach((f) => fd.append("files", f));
      const { data } = await API.post("/daily-reports", fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success(data.message);
      const list = await loadMonth();
      fillFrom(list, date);
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't save your report");
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };

  const open = (r, f) => openAttachment(r._id, f).catch((err) => toast.error(err.message));
  const hours = totalHours(tasks);

  return (
    <div className="fade-up" data-my-daily-report>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, display: "grid", placeItems: "center", background: "#eff6ff", color: "#2563eb" }}><NotebookPen size={19} /></div>
          <div>
            <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 19, color: "#0f172a", margin: 0 }}>Daily Report</h2>
            <p style={{ fontSize: 12.5, color: "#94a3b8", margin: "3px 0 0" }}>Add what you worked on each day. Only the super admin can see your reports.</p>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button type="button" style={{ ...btn(), padding: 8 }} onClick={() => setDate((d) => shiftDate(d, -1))} aria-label="Previous day"><ChevronLeft size={15} /></button>
          <DateInput value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value > today ? today : e.target.value)} style={{ ...input, width: 150, background: "#fff" }} data-daily-date />
          <button type="button" style={{ ...btn(), padding: 8, opacity: date >= today ? 0.4 : 1 }} disabled={date >= today} onClick={() => setDate((d) => shiftDate(d, 1))} aria-label="Next day"><ChevronRight size={15} /></button>
          {date !== today && <button type="button" style={btn()} onClick={() => setDate(today)}>Today</button>}
        </div>
      </div>

      <form onSubmit={save} style={{ ...card, display: "grid", gap: 14 }} data-daily-form>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <div style={{ fontWeight: 700, fontSize: 14.5, color: "#0f172a" }}>{prettyDate(date)}{date === today ? " · Today" : ""}</div>
          <div style={{ fontSize: 12, color: existing ? "#16a34a" : "#94a3b8", fontWeight: 600 }}>
            {existing ? `Submitted · last updated ${new Date(existing.updatedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : "Not submitted yet"}
          </div>
        </div>

        <div style={{ display: "grid", gap: 8 }}>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 140px 90px 34px", gap: 8, fontSize: 11, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: ".06em" }}>
            <span>Task / work done</span><span>Status</span><span>Hours</span><span />
          </div>
          {tasks.map((t, i) => (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 140px 90px 34px", gap: 8 }} data-daily-task>
              <input style={input} value={t.title} onChange={(e) => setTask(i, "title", e.target.value)} placeholder={i === 0 ? "e.g. Designed 5 social media posts for Rizak Industries" : "Another task"} maxLength={300} />
              <select style={{ ...input, appearance: "auto" }} value={t.status} onChange={(e) => setTask(i, "status", e.target.value)}>
                {Object.entries(TASK_STATUS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
              </select>
              <input style={input} type="number" min="0" max="24" step="0.5" value={t.hours} onChange={(e) => setTask(i, "hours", e.target.value)} placeholder="Hrs" />
              <button type="button" onClick={() => setTasks((list) => (list.length > 1 ? list.filter((_, idx) => idx !== i) : [emptyTask()]))} title="Remove" style={{ ...btn(), padding: 0, justifyContent: "center", color: "#dc2626" }}><Trash2 size={14} /></button>
            </div>
          ))}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <button type="button" style={btn()} onClick={() => setTasks((list) => [...list, emptyTask()])} data-daily-add-task><Plus size={14} /> Add task</button>
            {hours > 0 && <span style={{ fontSize: 12.5, color: "#475569", display: "flex", alignItems: "center", gap: 5 }}><Clock size={13} /> {hours} hour{hours === 1 ? "" : "s"} total</span>}
          </div>
        </div>

        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: ".06em", marginBottom: 6 }}>Summary / notes (optional)</div>
          <textarea style={{ ...input, minHeight: 70, resize: "vertical" }} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Anything else — blockers, plan for tomorrow…" maxLength={4000} data-daily-summary />
        </div>

        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: ".06em" }}>Attachments (screenshots / PDFs, optional)</div>
            <button type="button" style={btn()} onClick={() => fileInput.current?.click()}><Paperclip size={14} /> Attach files</button>
            <input ref={fileInput} type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={addFiles} style={{ display: "none" }} data-daily-files />
          </div>
          {keptFiles.length + newFiles.length === 0 ? (
            <div style={{ fontSize: 12.5, color: "#94a3b8" }}>No files attached.</div>
          ) : (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {keptFiles.map((f) => (
                <span key={f.filename} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 10px", borderRadius: 9, background: "#f1f5f9", fontSize: 12.5 }}>
                  <FileText size={13} color="#2563eb" />
                  <button type="button" onClick={() => open(existing, f)} style={{ border: "none", background: "none", padding: 0, color: "#2563eb", cursor: "pointer", fontFamily: "inherit", fontSize: 12.5 }}>{f.originalName || "file"}</button>
                  <button type="button" onClick={() => setRemoveFiles((l) => [...l, f.filename])} title="Remove" style={{ border: "none", background: "none", padding: 0, cursor: "pointer", color: "#94a3b8", display: "flex" }}><X size={13} /></button>
                </span>
              ))}
              {newFiles.map((f, i) => (
                <span key={`${f.name}-${i}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 10px", borderRadius: 9, background: "#fff4e6", fontSize: 12.5, color: "#9a3412" }}>
                  <Paperclip size={13} /> {f.name} <em style={{ fontStyle: "normal", color: "#c2410c" }}>(new)</em>
                  <button type="button" onClick={() => setNewFiles((l) => l.filter((_, idx) => idx !== i))} title="Remove" style={{ border: "none", background: "none", padding: 0, cursor: "pointer", color: "#c2410c", display: "flex" }}><X size={13} /></button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="submit" disabled={saving} style={{ ...btn(true), padding: "10px 18px", fontSize: 13.5, opacity: saving ? 0.7 : 1, cursor: saving ? "wait" : "pointer" }} data-daily-save>
            <Save size={15} /> {saving ? "Saving…" : existing ? "Update Report" : "Submit Report"}
          </button>
        </div>
      </form>

      <div style={{ ...card, marginTop: 16 }}>
        <div style={{ fontWeight: 700, fontSize: 14.5, color: "#0f172a", marginBottom: 10 }}>
          My reports · {new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
          <span style={{ fontWeight: 500, color: "#94a3b8", fontSize: 12.5 }}> · {reports.length} day{reports.length === 1 ? "" : "s"}</span>
        </div>
        {reports.length === 0 ? (
          <div style={{ fontSize: 13, color: "#94a3b8" }}>No reports this month yet.</div>
        ) : (
          <div style={{ display: "grid", gap: 8 }} data-daily-history>
            {reports.map((r) => (
              <button key={r._id} type="button" onClick={() => setDate(r.date)}
                style={{ textAlign: "left", fontFamily: "inherit", cursor: "pointer", padding: "10px 12px", borderRadius: 12, border: `1px solid ${r.date === date ? "#f7931e" : "#e8eaf0"}`, background: r.date === date ? "#fff8ef" : "#fff" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 13, color: "#0f172a" }}>{prettyDate(r.date)}</strong>
                  <span style={{ fontSize: 12, color: "#64748b" }}>
                    {r.tasks.length} task{r.tasks.length === 1 ? "" : "s"}{totalHours(r.tasks) ? ` · ${totalHours(r.tasks)} h` : ""}{r.attachments.length ? ` · ${r.attachments.length} file${r.attachments.length === 1 ? "" : "s"}` : ""}
                  </span>
                </div>
                <div style={{ fontSize: 12.5, color: "#475569", marginTop: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {r.tasks.map((t) => t.title).join(" · ") || r.summary}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
