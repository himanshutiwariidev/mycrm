import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { NotebookPen, ChevronLeft, ChevronRight, RefreshCw, UserX, CheckCircle2, Clock, FileText, Download, Search, Trash2 } from "lucide-react";
import API from "../../services/api";
import { ConfirmModal, T } from "./shared";
import { TASK_STATUS, todayIST, prettyDate, shiftDate, totalHours, openAttachment } from "../../components/dailyReportShared";
import DateInput from "../../components/DateInput";

// Super admin only: every employee's daily work report for a day, and who
// hasn't submitted one yet.

const ROLE_LABEL = { user: "Team Member", hr: "HR", sales: "Sales", salesmanager: "Branch Manager", bsm: "Branch Sales Manager", telecaller: "Telecaller", manager: "Branch Manager" };
const btn = { display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 12px", borderRadius: 10, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", border: `1px solid ${T.border}`, color: T.textSecondary, background: "#fff" };
const card = { background: "#fff", border: `1px solid ${T.border}`, borderRadius: 16, boxShadow: "0 1px 3px rgba(15,23,42,.04)" };

const ROLE_TONE = {
  user: { color: "#475569", bg: "#f1f5f9" },
  hr: { color: "#be185d", bg: "#fdf2f8" },
  sales: { color: "#047857", bg: "#ecfdf5" },
  salesmanager: { color: "#6d28d9", bg: "#f5f3ff" },
  telecaller: { color: "#0369a1", bg: "#f0f9ff" },
  manager: { color: "#b45309", bg: "#fffbeb" },
};
const AVATAR_TONES = ["#2563eb", "#7c3aed", "#db2777", "#0891b2", "#059669", "#d97706", "#dc2626", "#4f46e5"];
const avatarTone = (name = "") => AVATAR_TONES[[...name].reduce((s, ch) => s + ch.charCodeAt(0), 0) % AVATAR_TONES.length];
const initialsOf = (name = "") => name.trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";

const ROW_H = 48;
const VISIBLE_ROWS = 7; // employees visible at once; the rest scroll

/** Right-hand panel: who hasn't sent today's report, with a completion bar, role filter and search. */
function NotSubmittedPanel({ list, staffCount, submitted, date }) {
  const [role, setRole] = useState("all");
  const [q, setQ] = useState("");
  const pct = staffCount ? Math.round((submitted / staffCount) * 100) : 0;
  const roleCounts = list.reduce((m, u) => ({ ...m, [u.role]: (m[u.role] || 0) + 1 }), {});
  const roles = Object.keys(roleCounts).sort((a, b) => roleCounts[b] - roleCounts[a]);
  const activeRole = role === "all" || roleCounts[role] ? role : "all";
  const shown = list.filter((u) => (activeRole === "all" || u.role === activeRole)
    && (!q.trim() || `${u.name} ${u.designation || ""} ${u.empCode || ""}`.toLowerCase().includes(q.trim().toLowerCase())));
  const chip = (key, label, count) => {
    const on = activeRole === key;
    return (
      <button key={key} type="button" onClick={() => setRole(key)}
        style={{ border: `1px solid ${on ? "#0f172a" : T.border}`, background: on ? "#0f172a" : "#fff", color: on ? "#fff" : T.textSecondary, borderRadius: 99, padding: "4px 10px", fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", display: "inline-flex", gap: 5, alignItems: "center", flexShrink: 0, whiteSpace: "nowrap" }}>
        {label}<span style={{ opacity: 0.7, fontWeight: 700 }}>{count}</span>
      </button>
    );
  };

  return (
    <div style={{ ...card, padding: 0, position: "sticky", top: 16, overflow: "hidden" }} data-daily-missing-panel>
      <div style={{ padding: "16px 16px 14px", borderBottom: `1px solid ${T.border}` }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
            <div style={{ width: 32, height: 32, borderRadius: 9, display: "grid", placeItems: "center", background: "#fef3c7", color: "#d97706" }}><UserX size={16} /></div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14, color: T.textPrimary }}>Pending reports</div>
              <div style={{ fontSize: 11.5, color: T.textMuted }}>{prettyDate(date)}</div>
            </div>
          </div>
          <span style={{ fontSize: 12, fontWeight: 700, color: list.length ? "#b45309" : T.green, background: list.length ? "#fef3c7" : T.greenBg, borderRadius: 99, padding: "3px 10px" }}>{list.length}</span>
        </div>
        <div style={{ marginTop: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: T.textMuted, marginBottom: 6 }}>
            <span><b style={{ color: T.textPrimary }}>{submitted}</b> of {staffCount} submitted</span>
            <span style={{ fontWeight: 700, color: T.textPrimary }}>{pct}%</span>
          </div>
          <div style={{ height: 6, borderRadius: 99, background: "#f1f5f9", overflow: "hidden" }}>
            <div style={{ width: `${pct}%`, height: "100%", borderRadius: 99, background: pct >= 80 ? "#16a34a" : pct >= 40 ? "#f59e0b" : "#ef4444", transition: "width .3s" }} />
          </div>
        </div>
      </div>

      {list.length === 0 ? (
        <div style={{ padding: "28px 16px", textAlign: "center" }}>
          <div style={{ width: 40, height: 40, borderRadius: "50%", margin: "0 auto 10px", display: "grid", placeItems: "center", background: T.greenBg, color: T.green }}><CheckCircle2 size={20} /></div>
          <div style={{ fontWeight: 700, fontSize: 13, color: T.textPrimary }}>All caught up</div>
          <div style={{ fontSize: 12, color: T.textMuted, marginTop: 2 }}>Everyone has submitted their report.</div>
        </div>
      ) : (
        <>
          <div style={{ padding: "12px 16px 10px", display: "grid", gap: 10 }}>
            {list.length > 6 && (
              <div style={{ position: "relative" }}>
                <Search size={13} color={T.textMuted} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }} />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find employee"
                  style={{ width: "100%", boxSizing: "border-box", border: `1px solid ${T.border}`, borderRadius: 9, padding: "7px 10px 7px 29px", fontFamily: "inherit", fontSize: 12.5, background: "#f8fafc" }} />
              </div>
            )}
            {roles.length > 1 && (
              <div className="dr-chip-row" style={{ display: "flex", gap: 6, flexWrap: "nowrap", overflowX: "auto", margin: "0 -16px", padding: "0 16px 4px", scrollbarWidth: "thin" }}>
                {chip("all", "All", list.length)}
                {roles.map((r) => chip(r, ROLE_LABEL[r] || r, roleCounts[r]))}
              </div>
            )}
          </div>
          <div className="dr-missing-list" style={{ maxHeight: ROW_H * VISIBLE_ROWS, overflowY: "auto", padding: "0 8px", marginBottom: 10, scrollbarWidth: "thin" }} data-daily-missing>
            {shown.length === 0 && <div style={{ fontSize: 12.5, color: T.textMuted, padding: "12px 8px", textAlign: "center" }}>No one matches.</div>}
            {shown.map((u) => {
              const tone = ROLE_TONE[u.role] || ROLE_TONE.user;
              const sub = [u.designation, u.empCode].filter(Boolean).join(" · ");
              return (
                <div key={u._id} className="dr-missing-row" style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 8px", height: ROW_H, boxSizing: "border-box", borderRadius: 10 }}>
                  <span style={{ width: 32, height: 32, borderRadius: "50%", flexShrink: 0, display: "grid", placeItems: "center", fontSize: 11.5, fontWeight: 700, color: avatarTone(u.name), background: `color-mix(in srgb, ${avatarTone(u.name)} 12%, #fff)` }}>{initialsOf(u.name)}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: T.textPrimary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{u.name}</div>
                    {sub && <div style={{ fontSize: 11.5, color: T.textMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{sub}</div>}
                  </div>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: tone.color, background: tone.bg, borderRadius: 6, padding: "3px 7px", flexShrink: 0, whiteSpace: "nowrap" }}>{ROLE_LABEL[u.role] || u.role}</span>
                </div>
              );
            })}
          </div>
          <style>{`.dr-missing-row:hover { background: #f8fafc; } .dr-chip-row::-webkit-scrollbar { height: 4px; } .dr-missing-list::-webkit-scrollbar { width: 5px; } .dr-missing-list::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 4px; } .dr-chip-row::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 4px; }`}</style>
        </>
      )}
    </div>
  );
}

export default function DailyReportsSection() {
  const [date, setDate] = useState(todayIST());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [deleting, setDeleting] = useState(null);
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
  const remove = async () => {
    const r = deleting;
    setDeleting(null);
    try {
      const { data: res } = await API.delete(`/daily-reports/${r._id}`);
      toast.success(res.message);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't delete the report");
    }
  };

  return (
    <div className="fade-up" data-daily-admin>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, display: "grid", placeItems: "center", background: "#eff6ff", color: "#2563eb" }}><NotebookPen size={19} /></div>
          <div>
            <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 19, color: T.textPrimary, margin: 0 }}>Daily Reports</h2>
            <p style={{ fontSize: 12.5, color: T.textMuted, margin: "3px 0 0" }}>What each employee worked on. Only the super admin and branch manager can see these.</p>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <button type="button" style={{ ...btn, padding: 8 }} onClick={() => setDate((d) => shiftDate(d, -1))} aria-label="Previous day"><ChevronLeft size={15} /></button>
          <DateInput value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ border: `1px solid ${T.border}`, borderRadius: 10, padding: "7px 10px", fontFamily: "inherit", fontSize: 13 }} data-daily-admin-date />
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

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2.3fr) minmax(320px, 1fr)", gap: 16, alignItems: "start" }} className="pc-row">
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
                <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                  {totalHours(r.tasks) > 0 && <span style={{ fontSize: 12, fontWeight: 700, color: "#2563eb", background: "#eff6ff", padding: "4px 10px", borderRadius: 99 }}>{totalHours(r.tasks)} h</span>}
                  <button type="button" onClick={() => setDeleting(r)} title="Delete report" aria-label={`Delete ${r.userName}'s report`} data-daily-delete
                    style={{ width: 30, height: 30, borderRadius: 8, border: `1px solid ${T.border}`, background: "#fff", color: "#dc2626", display: "grid", placeItems: "center", cursor: "pointer" }}>
                    <Trash2 size={14} />
                  </button>
                </div>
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

        <NotSubmittedPanel list={data?.notSubmitted || []} staffCount={data?.staffCount || 0} submitted={submittedCount} date={date} />
      </div>
      {deleting && (
        <ConfirmModal
          title="Delete daily report"
          message={`Delete ${deleting.userName}'s report for ${prettyDate(deleting.date)}${deleting.attachments?.length ? ` and its ${deleting.attachments.length} attached file${deleting.attachments.length === 1 ? "" : "s"}` : ""}? This can't be undone.`}
          onConfirm={remove}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
