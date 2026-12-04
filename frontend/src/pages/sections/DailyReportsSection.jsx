import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { NotebookPen, ChevronLeft, ChevronRight, RefreshCw, UserX, CheckCircle2, Clock, FileText, Download, Search } from "lucide-react";
import API from "../../services/api";
import { T } from "./shared";
import { TASK_STATUS, todayIST, prettyDate, shiftDate, totalHours, openAttachment } from "../../components/dailyReportShared";

// Super admin only: every employee's daily work report for a day, and who
// hasn't submitted one yet.

const ROLE_LABEL = { user: "Team Member", hr: "HR", sales: "Sales", salesmanager: "Sales Manager", telecaller: "Telecaller", manager: "Manager" };
const btn = { display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 12px", borderRadius: 10, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", border: `1px solid ${T.border}`, color: T.textSecondary, background: "#fff" };
const card = { background: "#fff", border: `1px solid ${T.border}`, borderRadius: 16, boxShadow: "0 1px 3px rgba(15,23,42,.04)" };

export default function DailyReportsSection() {
  const [date, setDate] = useState(todayIST());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const today = todayIST();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data: res } = await API.get("/daily-reports", { params: { date } });
      setData(res);
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't load daily reports");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [date]);
  useEffect(() => { load(); }, [load]);

  const reports = (data?.reports || []).filter((r) => {
    const q = query.trim().toLowerCase();
    return !q || [r.userName, r.summary, ...r.tasks.map((t) => t.title)].some((v) => String(v || "").toLowerCase().includes(q));
  });
  const submittedCount = data?.reports?.length || 0;
  const open = (r, f, download) => openAttachment(r._id, f, download).catch((err) => toast.error(err.message));

  return (
    <div className="fade-up" data-daily-admin>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, display: "grid", placeItems: "center", background: "#eff6ff", color: "#2563eb" }}><NotebookPen size={19} /></div>
          <div>
            <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 19, color: T.textPrimary, margin: 0 }}>Daily Reports</h2>
            <p style={{ fontSize: 12.5, color: T.textMuted, margin: "3px 0 0" }}>What each employee worked on. Only you (super admin) can see these.</p>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <button type="button" style={{ ...btn, padding: 8 }} onClick={() => setDate((d) => shiftDate(d, -1))} aria-label="Previous day"><ChevronLeft size={15} /></button>
          <input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ border: `1px solid ${T.border}`, borderRadius: 10, padding: "7px 10px", fontFamily: "inherit", fontSize: 13 }} data-daily-admin-date />
          <button type="button" style={{ ...btn, padding: 8, opacity: date >= today ? 0.4 : 1 }} disabled={date >= today} onClick={() => setDate((d) => shiftDate(d, 1))} aria-label="Next day"><ChevronRight size={15} /></button>
          {date !== today && <button type="button" style={btn} onClick={() => setDate(today)}>Today</button>}
          <button type="button" style={btn} onClick={load} disabled={loading}><RefreshCw size={13} /> Refresh</button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 16 }}>
        {[
          { Icon: CheckCircle2, label: "Submitted", value: submittedCount, sub: prettyDate(date), color: T.green, bg: T.greenBg },
          { Icon: UserX, label: "Not submitted", value: data?.notSubmitted?.length || 0, sub: `of ${data?.staffCount || 0} active employees`, color: "#d97706", bg: "#fef3c7" },
          { Icon: Clock, label: "Hours logged", value: (data?.reports || []).reduce((s, r) => s + totalHours(r.tasks), 0), sub: "total across reports", color: "#2563eb", bg: "#eff6ff" },
        ].map((k) => (
          <div key={k.label} style={{ ...card, padding: "14px 16px", display: "flex", gap: 12, alignItems: "center" }}>
            <div style={{ width: 42, height: 42, borderRadius: 12, display: "grid", placeItems: "center", background: k.bg, color: k.color }}><k.Icon size={19} /></div>
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 600, color: T.textMuted, textTransform: "uppercase", letterSpacing: ".05em" }}>{k.label}</div>
              <div style={{ fontSize: 21, fontWeight: 800, color: T.textPrimary }}>{k.value}</div>
              <div style={{ fontSize: 11.5, color: T.textMuted }}>{k.sub}</div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 3fr) minmax(240px, 1fr)", gap: 16, alignItems: "start" }} className="pc-row">
        <div style={{ display: "grid", gap: 12 }}>
          <div style={{ position: "relative" }}>
            <Search size={14} color={T.textMuted} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)" }} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search employee or task" style={{ width: "100%", boxSizing: "border-box", border: `1px solid ${T.border}`, borderRadius: 10, padding: "9px 11px 9px 32px", fontFamily: "inherit", fontSize: 13, background: "#fff" }} />
          </div>
          {!loading && reports.length === 0 && (
            <div style={{ ...card, padding: "40px 20px", textAlign: "center", color: T.textMuted, fontSize: 13 }}>No daily reports {query ? "match your search" : `for ${prettyDate(date)}`}.</div>
          )}
          {reports.map((r) => (
            <div key={r._id} style={{ ...card, padding: 16 }} data-daily-report-card={r.userName}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14.5, color: T.textPrimary }}>{r.userName}</div>
                  <div style={{ fontSize: 12, color: T.textMuted }}>{ROLE_LABEL[r.role] || r.role} · submitted {new Date(r.updatedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</div>
                </div>
                {totalHours(r.tasks) > 0 && <span style={{ alignSelf: "flex-start", fontSize: 12, fontWeight: 700, color: "#2563eb", background: "#eff6ff", padding: "4px 10px", borderRadius: 99 }}>{totalHours(r.tasks)} h</span>}
              </div>
              {r.tasks.length > 0 && (
                <div style={{ display: "grid", gap: 6, marginBottom: r.summary || r.attachments.length ? 10 : 0 }}>
                  {r.tasks.map((t, i) => {
                    const st = TASK_STATUS[t.status] || TASK_STATUS.done;
                    return (
                      <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, color: T.textPrimary }}>
                        <span style={{ fontSize: 10.5, fontWeight: 700, padding: "3px 8px", borderRadius: 99, color: st.color, background: st.bg, flexShrink: 0, minWidth: 66, textAlign: "center" }}>{st.label}</span>
                        <span style={{ flex: 1, minWidth: 0 }}>{t.title}</span>
                        {t.hours ? <span style={{ fontSize: 12, color: T.textMuted, flexShrink: 0 }}>{t.hours} h</span> : null}
                      </div>
                    );
                  })}
                </div>
              )}
              {r.summary && <div style={{ fontSize: 13, color: T.textSecondary, background: "#f8fafc", borderRadius: 10, padding: "9px 11px", whiteSpace: "pre-wrap", marginBottom: r.attachments.length ? 10 : 0 }}>{r.summary}</div>}
              {r.attachments.length > 0 && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {r.attachments.map((f) => (
                    <span key={f.filename} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 10px", borderRadius: 9, background: "#f1f5f9", fontSize: 12.5 }}>
                      <FileText size={13} color="#2563eb" />
                      <button type="button" onClick={() => open(r, f)} style={{ border: "none", background: "none", padding: 0, color: "#2563eb", cursor: "pointer", fontFamily: "inherit", fontSize: 12.5 }} data-daily-file>{f.originalName || "file"}</button>
                      <button type="button" onClick={() => open(r, f, true)} title="Download" style={{ border: "none", background: "none", padding: 0, cursor: "pointer", color: T.textMuted, display: "flex" }}><Download size={13} /></button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <div style={{ ...card, padding: 14 }}>
          <div style={{ fontWeight: 700, fontSize: 13.5, color: T.textPrimary, marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}><UserX size={15} color="#d97706" /> Not submitted</div>
          {(data?.notSubmitted || []).length === 0 ? (
            <div style={{ fontSize: 12.5, color: T.green }}>Everyone has submitted 🎉</div>
          ) : (
            <div style={{ display: "grid", gap: 6 }} data-daily-missing>
              {data.notSubmitted.map((u) => (
                <div key={u._id} style={{ fontSize: 12.5, color: T.textSecondary, display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ color: T.textPrimary, fontWeight: 600 }}>{u.name}</span>
                  <span>{ROLE_LABEL[u.role] || u.role}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
