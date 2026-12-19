import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, ArrowRight, Briefcase, Building2, Calendar, CalendarClock, CheckCircle2, ChevronDown, ClipboardList,
  FileBarChart2, FileText, Filter, MoreVertical, Pencil, Plus, Search, Trash2, User,
} from "lucide-react";
import { ProofButton, ProofDialog, proofsForTaskItem, useDeliverableProofs } from "../../components/DeliverableProofs";
import MonthFilter from "../../components/MonthFilter";
import { ClientReportsDialog } from "../../components/ClientMonthlyReports";
import { currentMonthKey, monthLabel, monthsForTasks, proofPeriod, taskMonthView } from "../../utils/taskPeriods";
import { PRIORITY, STATUS, T } from "./shared";
import { resolveDeliverableVisual } from "../../config/serviceVisuals";
import { columnsForUnit, formatDeliverableProgress, summarizeTaskDeliverables } from "../../config/deliverableUnits";
import { groupDeliverableRows } from "../../utils/mergeDeliverables";
import { taskServiceTitle } from "../../utils/taskTitle";

/** Small round brand icons side by side (a merged row's platforms). */
function PlatformStack({ platforms, size = 26 }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center" }} data-platform-stack>
      {platforms.map((p, i) => (
        <span key={p.id} title={p.label} style={{ width: size, height: size, borderRadius: "50%", background: p.bg, display: "grid", placeItems: "center", border: "2px solid #fff", marginLeft: i ? -7 : 0, boxShadow: "0 1px 2px rgba(15,23,42,.15)", position: "relative", zIndex: platforms.length - i }}>
          <p.Icon size={size * 0.48} color="#fff" />
        </span>
      ))}
    </span>
  );
}

// Work-proof data for every task on the page, "open the proof dialog for this
// item", and the month being viewed — shared with the cards and deliverables
// tables without prop-drilling.
const ProofsContext = createContext({ proofs: [], openProofs: () => {}, month: "", setMonth: () => {} });

const fmtDay = (v) => (v ? new Date(v).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null);

const AVATAR_PALETTE = ["#e8590c", "#0d9488", "#7c3aed", "#2563eb", "#db2777", "#ca8a04"];
const ROW_PALETTE = ["#2563eb", "#16a34a", "#7c3aed", "#ea580c", "#db2777", "#0d9488"];

function hashColor(str = "") {
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

function initials(str = "") {
  return str.trim().slice(0, 2) || "??";
}

// STATUS.pending in shared.jsx points at undefined T.slate/T.slateBg tokens
// (a pre-existing gap there), which renders as an invisible badge — patched
// locally here rather than in shared.jsx to avoid touching every other page
// that imports STATUS.
function statusStyle(status) {
  const base = STATUS[status] || STATUS.pending;
  if (!status || status === "pending") {
    return { ...base, color: "#c2410c", bg: "#ffedd5", border: "#fed7aa" };
  }
  return base;
}

const FILTERS = [
  { id: "all", label: "All Statuses" },
  { id: "pending", label: "Pending" },
  { id: "in-progress", label: "In Progress" },
  { id: "completed", label: "Completed" },
];

function FilterMenu({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function handler(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button
        onClick={() => setOpen((o) => !o)}
        style={{ display: "flex", alignItems: "center", gap: 7, padding: "9px 16px", background: "#fff", border: `1.5px solid ${T.border}`, borderRadius: 10, fontSize: 13, fontWeight: 600, color: T.textSecondary, cursor: "pointer" }}
      >
        <Filter size={14} strokeWidth={2} /> Filter <ChevronDown size={13} strokeWidth={2} />
      </button>
      {open && (
        <div style={{ position: "absolute", top: "calc(100% + 6px)", right: 0, background: "#fff", border: `1.5px solid ${T.border}`, borderRadius: 12, boxShadow: "0 12px 32px rgba(0,0,0,.12)", padding: 6, minWidth: 170, zIndex: 20 }}>
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => { onChange(f.id); setOpen(false); }}
              style={{ display: "block", width: "100%", textAlign: "left", padding: "8px 10px", borderRadius: 8, border: "none", background: value === f.id ? T.brandLight : "transparent", color: value === f.id ? T.brand : T.textSecondary, fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * What's still pending on a set of tasks for `month`: contract deliverables
 * left this month + overdue from earlier months, and open manual tasks.
 */
function pendencyOf(tasks, month) {
  let pending = 0; let overdue = 0; let openManual = 0; let services = 0;
  tasks.forEach((t) => {
    if (t.deliverables?.length) {
      services += 1;
      const v = taskMonthView(t, month);
      if (v.inRange || v.items.some((r) => r.whole)) pending += Math.max(0, v.target - v.done) + v.items.filter((r) => r.whole).reduce((n, r) => n + r.pending, 0);
      overdue += v.backlogTotal || 0;
    } else if (t.status !== "completed") {
      openManual += 1;
    }
  });
  return { pending, overdue, openManual, services, total: pending + overdue + openManual };
}

/** "Assigned to" picker with each person's pendency for the month. */
function AssigneeMenu({ value, onChange, people, unassigned }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    function handler(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);
  const current = value === "all" ? "All people" : value === "unassigned" ? "Unassigned" : people.find((p) => p.id === value)?.name || "All people";
  const row = (id, name, stats, extra) => {
    const on = value === id;
    return (
      <button key={id} type="button" onClick={() => { onChange(id); setOpen(false); }} data-assignee-option={name}
        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, width: "100%", textAlign: "left", padding: "8px 10px", borderRadius: 8, border: "none", background: on ? T.brandLight : "transparent", color: on ? T.brand : T.textSecondary, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
        <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}{extra}</span>
        {stats && (
          <span style={{ display: "inline-flex", gap: 6, flexShrink: 0, fontSize: 11 }}>
            {stats.total === 0
              ? <span style={{ color: "#15803d", background: "#f0fdf4", padding: "2px 7px", borderRadius: 99 }}>All done</span>
              : <>
                {stats.pending + stats.openManual > 0 && <span style={{ color: "#b45309", background: "#fffbeb", padding: "2px 7px", borderRadius: 99 }} title="Pending this month (deliverables + open manual tasks)">{stats.pending + stats.openManual} pending</span>}
                {stats.overdue > 0 && <span style={{ color: T.red, background: T.redBg, padding: "2px 7px", borderRadius: 99 }} title="Deliverables pending from earlier months">{stats.overdue} overdue</span>}
              </>}
          </span>
        )}
      </button>
    );
  };
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button type="button" onClick={() => setOpen((o) => !o)} data-assignee-filter
        style={{ display: "flex", alignItems: "center", gap: 7, padding: "9px 16px", background: value !== "all" ? T.brandLight : "#fff", border: `1.5px solid ${value !== "all" ? T.brand : T.border}`, borderRadius: 10, fontSize: 13, fontWeight: 600, color: value !== "all" ? T.brand : T.textSecondary, cursor: "pointer", fontFamily: "inherit", maxWidth: 220 }}>
        <User size={14} strokeWidth={2} />
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{current}</span>
        <ChevronDown size={13} strokeWidth={2} />
      </button>
      {open && (
        <div style={{ position: "absolute", top: "calc(100% + 6px)", right: 0, background: "#fff", border: `1.5px solid ${T.border}`, borderRadius: 12, boxShadow: "0 12px 32px rgba(0,0,0,.12)", padding: 6, width: 340, maxHeight: 380, overflowY: "auto", zIndex: 20 }}>
          <div style={{ padding: "6px 10px 8px", fontSize: 11, fontWeight: 700, color: T.textMuted, letterSpacing: ".05em", textTransform: "uppercase" }}>Pendency by person</div>
          {row("all", "All people")}
          {unassigned.count > 0 && row("unassigned", "Unassigned", unassigned.stats, <span style={{ fontWeight: 500, color: T.textMuted }}> · {unassigned.count}</span>)}
          {people.map((p) => row(p.id, p.name, p.stats, <span style={{ fontWeight: 500, color: T.textMuted }}> · {p.count} task{p.count === 1 ? "" : "s"}</span>))}
          {people.length === 0 && <div style={{ padding: "8px 10px", fontSize: 12, color: T.textMuted }}>No tasks assigned to anyone yet</div>}
        </div>
      )}
    </div>
  );
}

function KebabMenu({ onDelete }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function handler(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={ref} style={{ position: "absolute", top: 14, right: 14 }}>
      <button
        onClick={() => setOpen((o) => !o)}
        title="More actions"
        style={{ width: 28, height: 28, borderRadius: 7, border: "none", background: open ? T.inputBg : "transparent", color: T.textMuted, display: "grid", placeItems: "center", cursor: "pointer" }}
      >
        <MoreVertical size={15} strokeWidth={2} />
      </button>
      {open && (
        <div style={{ position: "absolute", top: 32, right: 0, background: "#fff", border: `1.5px solid ${T.border}`, borderRadius: 10, boxShadow: "0 12px 32px rgba(0,0,0,.14)", padding: 5, minWidth: 120, zIndex: 20 }}>
          <button onClick={() => { onDelete(); setOpen(false); }} style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", padding: "7px 9px", borderRadius: 7, border: "none", background: "transparent", color: T.red, fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}>
            <Trash2 size={13} strokeWidth={2} /> Delete
          </button>
        </div>
      )}
    </div>
  );
}

// A summary card at the top of All Tasks; clicking it filters the list below.
function StatCard({ Icon, label, value, sub, color, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="task-stat"
      data-task-stat={label}
      style={{
        textAlign: "left", fontFamily: "inherit", cursor: "pointer", width: "100%",
        background: active ? `color-mix(in srgb, ${color} 5%, #fff)` : "#fff",
        border: `1.5px solid ${active ? color : T.border}`,
        boxShadow: active ? `0 0 0 3px color-mix(in srgb, ${color} 14%, transparent)` : "0 1px 2px rgba(15,23,42,.04)",
        borderRadius: 16, padding: "16px 18px", display: "flex", flexDirection: "column", gap: 12,
        transition: "border-color .15s, box-shadow .15s, transform .15s",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, width: "100%" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
          <span style={{ width: 38, height: 38, borderRadius: 11, display: "grid", placeItems: "center", background: `color-mix(in srgb, ${color} 12%, #fff)`, color, flexShrink: 0 }}>
            <Icon size={18} strokeWidth={2.1} />
          </span>
          <span style={{ fontSize: 13, fontWeight: 600, color: T.textSecondary }}>{label}</span>
        </span>
        {active ? (
          <span style={{ fontSize: 10.5, fontWeight: 700, color, background: `color-mix(in srgb, ${color} 12%, #fff)`, padding: "3px 8px", borderRadius: 99 }}>Showing</span>
        ) : (
          <ArrowRight size={15} color={T.textMuted} className="task-stat-arrow" />
        )}
      </div>
      <div>
        <div style={{ fontSize: 28, fontWeight: 700, color: T.textPrimary, fontFamily: "'Inter', sans-serif", lineHeight: 1 }}>{value}</div>
        <div style={{ fontSize: 12, color: T.textMuted, marginTop: 6 }}>{sub}</div>
      </div>
    </button>
  );
}

// Extra (non-Deliverable/Platform/Progress) column cell renderers, keyed by
// the column label columnsForUnit() can produce for a given unit.
function extraCell(col, d) {
  const meta = d.metadata || {};
  const fmtBudget = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
  switch (col) {
    case "Budget":
      return meta.budget ? fmtBudget(meta.budget) : "—";
    case "Campaigns":
      return meta.campaigns ?? d.quantity;
    case "Pages":
      return meta.pages ?? d.quantity;
    case "Screens":
      return meta.screens ?? d.quantity;
    case "Keywords":
      return meta.keywords ?? d.quantity;
    case "Quantity":
      return `${d.quantity}${d.frequency && d.frequency !== "one-time" ? `/${d.frequency}` : ""}`;
    default:
      return null;
  }
}

/**
 * One row for the same deliverable on several platforms (e.g. Shooted Reels ×4
 * on Facebook, Instagram and LinkedIn): platform icons together, combined
 * progress, and each platform's own count and proofs underneath.
 */
function MergedDeliverableRow({ g, task, deliverables, extraColumns, isPast }) {
  const { proofs, openProofs } = useContext(ProofsContext);
  const first = g.rows[0].item;
  const rowColor = ROW_PALETTE[deliverables.indexOf(first) % ROW_PALETTE.length];
  const pct = g.target ? Math.min(100, Math.round((g.delivered / g.target) * 100)) : 0;
  const perPlatform = g.rows.map((r, i) => ({ r, p: g.platforms[i], proofs: proofsForTaskItem(proofs, r.item._id).filter((pr) => proofPeriod(pr, r.item) === r.period) }));
  const withProofs = perPlatform.filter((x) => x.proofs.length);
  return (
    <tr style={{ borderTop: `1px solid ${T.borderLight}` }} data-merged-deliverable={g.title}>
      <td style={{ padding: "10px 14px" }}>
        {/* Platform icons are in the Platform column — just the name here. */}
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: T.textPrimary, whiteSpace: "nowrap" }}>{g.title}</div>
          <div style={{ fontSize: 10.5, color: T.textMuted, marginTop: 1 }}>{g.platforms.map((p) => p.label).join(" · ")}</div>
        </div>
      </td>
      <td style={{ padding: "10px 14px", textAlign: "center" }}>
        <PlatformStack platforms={g.platforms} size={24} />
      </td>
      {extraColumns.filter((c) => c !== "Quantity").map((col) => (
        <td key={col} style={{ padding: "10px 14px" }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: rowColor, background: `${rowColor}1a`, borderRadius: 6, padding: "3px 10px", whiteSpace: "nowrap" }}>{extraCell(col, first)}</span>
        </td>
      ))}
      <td style={{ padding: "10px 14px", minWidth: 190 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ flex: 1, height: 6, background: T.inputBg, borderRadius: 99, overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${pct}%`, background: rowColor, borderRadius: 99 }} />
          </div>
          <span style={{ fontSize: 11, color: T.textMuted, whiteSpace: "nowrap" }}>{g.delivered}/{g.target} done</span>
        </div>
        {(g.whole || g.pending > 0) && (
          <div style={{ fontSize: 10.5, marginTop: 3, color: g.pending > 0 && isPast && !g.whole ? T.red : T.textMuted, fontWeight: g.pending > 0 && isPast && !g.whole ? 700 : 500 }}>
            {g.whole ? "Whole contract" : `${g.pending} ${isPast ? "pending" : "left"}`}
          </div>
        )}
      </td>
      {extraColumns.includes("Quantity") && (
        <td style={{ padding: "10px 14px" }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: rowColor, background: `${rowColor}1a`, borderRadius: 6, padding: "3px 10px", whiteSpace: "nowrap" }}>{extraCell("Quantity", first)}</span>
        </td>
      )}
      <td style={{ padding: "10px 14px" }}>
        {withProofs.length === 0 ? (
          <span style={{ fontSize: 11.5, color: T.textMuted, whiteSpace: "nowrap" }}>No proof</span>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {withProofs.map(({ r, p, proofs: list }) => (
              <button key={p.id} type="button" onClick={() => openProofs(task, r.item, r)} title={`${p.label} proofs`} data-merged-proof={p.id}
                style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 8px 3px 3px", borderRadius: 8, border: `1px solid ${T.border}`, background: "#fff", cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap", width: "fit-content" }}>
                <span style={{ width: 20, height: 20, borderRadius: "50%", background: p.bg, display: "grid", placeItems: "center" }}><p.Icon size={10} color="#fff" /></span>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: "#2563eb" }}>{list.length} proof{list.length === 1 ? "" : "s"}</span>
              </button>
            ))}
          </div>
        )}
      </td>
    </tr>
  );
}

function DeliverablesTable({ task, deliverables, view }) {
  const { proofs, openProofs, month } = useContext(ProofsContext);
  const isPast = month < currentMonthKey();
  // Rows for the selected month; outside the contract period only one-time items remain.
  const rows = view.items.filter((r) => view.inRange || r.whole);
  const columns = [...columnsForUnit(deliverables[0]?.unit), "Proof"];
  const extraColumns = columns.filter((c) => !["Deliverable", "Platform", "Progress", "Proof"].includes(c));

  return (
    <div style={{ marginTop: 14, marginBottom: 14, border: `1px solid ${T.borderLight}`, borderRadius: 12, overflow: "hidden" }}>
      <div style={{ padding: "10px 14px 0" }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: T.textPrimary, marginBottom: 8 }}>Deliverables Overview</div>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 480 }}>
          <thead>
            <tr>
              {columns.map((h) => (
                <th key={h} style={{ textAlign: h === "Platform" ? "center" : "left", padding: "6px 14px", fontSize: 10.5, fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: 0.4 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groupDeliverableRows(rows).map((g) => {
              if (g.merged) return <MergedDeliverableRow key={g.key} g={g} task={task} deliverables={deliverables} extraColumns={extraColumns} isPast={isPast} />;
              const row = g.row;
              const d = row.item;
              const visual = resolveDeliverableVisual(d.title, d.categoryId);
              const VisualIcon = visual.Icon;
              const rowColor = ROW_PALETTE[deliverables.indexOf(d) % ROW_PALETTE.length];
              const delivered = row.delivered;
              const quantity = row.target;
              const pct = quantity ? Math.min(100, Math.round((delivered / quantity) * 100)) : 0;
              return (
                <tr key={d._id} style={{ borderTop: `1px solid ${T.borderLight}` }}>
                  <td style={{ padding: "10px 14px" }}>
                    {/* The icon is in the Platform column — just the name here. */}
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: T.textPrimary, whiteSpace: "nowrap" }}>{d.title}</span>
                  </td>
                  <td style={{ padding: "10px 14px", textAlign: "center" }}>
                    <div style={{ width: 26, height: 26, borderRadius: "50%", background: visual.bg, display: "grid", placeItems: "center", margin: "0 auto" }}>
                      <VisualIcon size={13} color="#fff" />
                    </div>
                  </td>
                  {extraColumns.filter((c) => c !== "Quantity").map((col) => (
                    <td key={col} style={{ padding: "10px 14px" }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: rowColor, background: `${rowColor}1a`, borderRadius: 6, padding: "3px 10px", whiteSpace: "nowrap" }}>
                        {extraCell(col, d)}
                      </span>
                    </td>
                  ))}
                  <td style={{ padding: "10px 14px", minWidth: 150 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <div style={{ flex: 1, height: 6, background: T.inputBg, borderRadius: 99, overflow: "hidden" }}>
                        <div style={{ height: "100%", width: `${pct}%`, background: rowColor, borderRadius: 99 }} />
                      </div>
                      <span style={{ fontSize: 11, color: T.textMuted, whiteSpace: "nowrap" }}>{formatDeliverableProgress({ ...d, delivered, quantity })}</span>
                    </div>
                    {(row.whole || row.pending > 0) && (
                      <div style={{ fontSize: 10.5, marginTop: 3, color: row.pending > 0 && isPast && !row.whole ? T.red : T.textMuted, fontWeight: row.pending > 0 && isPast && !row.whole ? 700 : 500 }}>
                        {row.whole ? "Whole contract" : `${row.pending} ${isPast ? "pending" : "left"}`}
                      </div>
                    )}
                  </td>
                  {extraColumns.includes("Quantity") && (
                    <td style={{ padding: "10px 14px" }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: rowColor, background: `${rowColor}1a`, borderRadius: 6, padding: "3px 10px", whiteSpace: "nowrap" }}>
                        {extraCell("Quantity", d)}
                      </span>
                    </td>
                  )}
                  <td style={{ padding: "10px 14px" }}>
                    {/* View only here — proof is added by the assignee from their My Tasks page. */}
                    <ProofButton proofs={proofsForTaskItem(proofs, d._id).filter((p) => proofPeriod(p, d) === row.period)} onClick={() => openProofs(task, d, row)} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const BACKLOG_SHOWN = 4;

/** "N pending from earlier months" — a tidy callout; click a month to open it. */
function BacklogStrip({ backlog, total, onOpen }) {
  const [all, setAll] = useState(false);
  const months = [...backlog].sort((x, y) => (x.key < y.key ? 1 : -1)); // newest first
  const shown = all ? months : months.slice(0, BACKLOG_SHOWN);
  const hidden = months.length - shown.length;
  const short = (key) => { const [y, m] = key.split("-"); return `${new Date(+y, +m - 1, 1).toLocaleString("en-US", { month: "short" })} '${y.slice(2)}`; };
  return (
    <div data-backlog style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", margin: "2px 0 4px", padding: "10px 12px", borderRadius: 12, background: "#fff7f7", border: "1px solid #fde2e2" }}>
      <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
        <span style={{ width: 30, height: 30, borderRadius: 9, background: "#fee2e2", color: T.red, display: "grid", placeItems: "center", flexShrink: 0 }}><AlertTriangle size={15} strokeWidth={2.2} /></span>
        <span>
          <span style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#991b1b" }}>{total} pending from earlier months</span>
          <span style={{ display: "block", fontSize: 11, color: "#b4534f" }}>Across {months.length} month{months.length === 1 ? "" : "s"} · click a month to open it</span>
        </span>
      </span>
      <span style={{ flex: 1 }} />
      <span style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
        {shown.map((b) => (
          <button key={b.key} type="button" onClick={() => onOpen(b.key)} title={`Open ${monthLabel(b.key, true)} — ${b.pending} pending`} className="tk-backlog-chip"
            style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 4px 3px 9px", borderRadius: 8, border: "1px solid #fbd5d5", background: "#fff", color: T.textSecondary, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
            {short(b.key)}
            <span style={{ minWidth: 20, padding: "1px 6px", borderRadius: 6, background: "#fee2e2", color: T.red, fontSize: 11, fontWeight: 700, textAlign: "center" }}>{b.pending}</span>
          </button>
        ))}
        {(hidden > 0 || all) && months.length > BACKLOG_SHOWN && (
          <button type="button" onClick={() => setAll((v) => !v)} data-backlog-more
            style={{ padding: "4px 9px", borderRadius: 8, border: "none", background: "transparent", color: T.red, fontSize: 11.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
            {all ? "Show less" : `+${hidden} more`}
          </button>
        )}
      </span>
      <style>{`.tk-backlog-chip:hover { border-color: #f87171 !important; background: #fff5f5 !important; }`}</style>
    </div>
  );
}

/** The month's deliverables table + "not running" note + earlier-month backlog. */
function TaskBody({ task, view }) {
  const { month, setMonth } = useContext(ProofsContext);
  if (!view) return null;
  return (
    <>
      {!view.inRange && view.items.some((r) => !r.whole) && (
        <div style={{ marginTop: 12, fontSize: 12, color: T.textMuted, background: T.inputBg, borderRadius: 9, padding: "8px 12px" }}>
          This contract&apos;s monthly work doesn&apos;t run in {monthLabel(month, true)}.
        </div>
      )}
      {view.items.some((r) => view.inRange || r.whole) && <DeliverablesTable task={task} deliverables={task.deliverables} view={view} />}
      {view.backlogTotal > 0 && <BacklogStrip backlog={view.backlog} total={view.backlogTotal} onOpen={setMonth} />}
    </>
  );
}

/** Assignee · started · due · monthly reports (+ optional delete). */
function TaskMeta({ task, startedOn, clientName, showAssignee = true, onDelete, style }) {
  const { openReports } = useContext(ProofsContext);
  const isContractTask = !!task.contractId;
  const item = { display: "inline-flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" };
  return (
    <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12, color: T.textMuted, alignItems: "center", marginTop: 12, ...style }}>
      {showAssignee && <span style={item}><User size={12} strokeWidth={1.8} />{task.assignedTo?.name || "Unassigned"}</span>}
      {startedOn && (
        <span style={item} title={isContractTask ? "Contract start date" : "Task created on"}>
          <CalendarClock size={12} strokeWidth={1.8} />{isContractTask ? "Started" : "Created"} {fmtDay(startedOn)}
        </span>
      )}
      <span style={item}><Calendar size={12} strokeWidth={1.8} />{task.dueDate ? `Due ${fmtDay(task.dueDate)}` : "No due date"}</span>
      {(isContractTask && task.clientId?._id) || onDelete ? <span style={{ flex: 1 }} /> : null}
      {isContractTask && task.clientId?._id && (
        <button type="button" data-reports-btn onClick={() => openReports({ clientId: task.clientId._id, clientName })} title="View or add this client's monthly service reports"
          style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "5px 10px", borderRadius: 8, border: `1px solid ${T.border}`, background: "#fff", color: T.textSecondary, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
          <FileBarChart2 size={12} color={T.brand} strokeWidth={2} />Monthly reports
        </button>
      )}
      {onDelete && (
        <button type="button" onClick={onDelete} title="Delete this task" data-task-delete
          style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "5px 10px", borderRadius: 8, border: `1px solid ${T.redBorder}`, background: "#fff", color: T.red, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
          <Trash2 size={12} strokeWidth={2} />Delete
        </button>
      )}
    </div>
  );
}

/**
 * A service opened inside its client group: the row above it already shows the
 * name, assignee, status, progress and Edit — so only the details live here.
 */
function TaskDetails({ task, setDeleteTask }) {
  const { month } = useContext(ProofsContext);
  const view = task.deliverables?.length ? taskMonthView(task, month) : null;
  const clientName = task.clientId?.companyName || task.clientId?.clientName || "";
  const startedOn = task.contractId?.contractStartDate || task.contractId?.createdAt || task.createdAt;
  return (
    <div data-task-details style={{ borderTop: `1px dashed ${T.border}`, padding: "4px 14px 12px", background: "#fcfcfd" }}>
      {view?.inRange && view.count && (
        <div style={{ marginTop: 10, fontSize: 11.5, color: T.textMuted }}>
          <span style={{ fontWeight: 700, color: "#2563eb", background: "#eff6ff", padding: "2px 8px", borderRadius: 99 }}>{monthLabel(month)} · Month {view.index} of {view.count}</span>
        </div>
      )}
      <TaskBody task={task} view={view} />
      <TaskMeta task={task} startedOn={startedOn} clientName={clientName} showAssignee={false} onDelete={() => setDeleteTask(task)} style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${T.borderLight}` }} />
    </div>
  );
}

function TaskCard({ task, openEditTask, setDeleteTask }) {
  const sm = statusStyle(task.status);
  const StatusIcon = sm.Icon;
  const isContractTask = !!task.contractId;
  const contactName = task.clientId?.clientName || "";
  const clientName = task.clientId?.companyName || contactName;
  const contractName = task.contractId?.projectName || "";
  const avatarLabel = isContractTask ? (clientName || task.title) : task.title;
  const color = hashColor(avatarLabel);
  const displayTitle = taskServiceTitle(task);
  const { month } = useContext(ProofsContext);
  const { count, label: totalsLabel, amount: totalsAmount } = summarizeTaskDeliverables(task.deliverables);
  // The selected month: its target / done for monthly items, plus what's
  // still pending from earlier months (utils/taskPeriods.js).
  const view = task.deliverables?.length ? taskMonthView(task, month) : null;
  const done = view?.done || 0;
  const total = view?.target || 0;
  const donePct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  // When the work started: the contract's start date (or when the contract was
  // made) for contract tasks; when the task was created for manual ones.
  const startedOn = isContractTask ? (task.contractId?.contractStartDate || task.contractId?.createdAt || task.createdAt) : task.createdAt;
  const pm = PRIORITY[task.priority] || PRIORITY.medium;

  return (
    <div style={{ position: "relative", background: T.card, border: `1.5px solid ${T.border}`, borderRadius: 14, boxShadow: "0 1px 3px rgba(0,0,0,.04)", overflow: "hidden" }}>
      <div style={{ display: "flex" }}>
        <div style={{ width: 4, background: color, flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0, display: "flex", gap: 16, padding: "18px 44px 18px 18px", flexWrap: "wrap" }}>
          <div style={{ width: 42, height: 42, borderRadius: 11, background: color, color: "#fff", display: "grid", placeItems: "center", fontSize: 14, fontWeight: 700, fontFamily: "'Syne', sans-serif", flexShrink: 0 }}>
            {initials(avatarLabel)}
          </div>

          <div style={{ flex: 1, minWidth: 260 }}>
            {isContractTask && clientName && (
              <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 15, color: T.textPrimary }}>{clientName}</div>
            )}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: isContractTask ? 2 : 0 }}>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: isContractTask ? T.textSecondary : T.textPrimary, fontFamily: isContractTask ? "inherit" : "'Syne', sans-serif" }}>{displayTitle}</span>
              {!isContractTask && (
                <span style={{ fontSize: 10, fontWeight: 700, padding: "3px 9px", borderRadius: 5, color: pm.color, background: pm.bg, border: `1px solid ${pm.border}`, letterSpacing: ".07em", textTransform: "uppercase" }}>{pm.label}</span>
              )}
            </div>

            {isContractTask && (
              <div style={{ fontSize: 11.5, marginTop: 5, color: T.textMuted }}>
                Contract: <span style={{ color: T.brand, fontWeight: 600 }}>{clientName}</span>
                {contractName && <> &middot; <span style={{ color: T.brand, fontWeight: 600 }}>{contractName}</span></>}
                {view?.inRange && view.count && (
                  <span style={{ marginLeft: 8, fontSize: 10.5, fontWeight: 700, color: "#2563eb", background: "#eff6ff", padding: "2px 8px", borderRadius: 99 }}>
                    {monthLabel(month)} · Month {view.index} of {view.count}
                  </span>
                )}
              </div>
            )}
            {!isContractTask && task.description && (
              <p style={{ fontSize: 12.5, color: T.textMuted, lineHeight: 1.6, marginTop: 5 }}>{task.description}</p>
            )}

          </div>

          <div style={{ width: 158, flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "stretch", gap: 8 }}>
            <span style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 11, fontWeight: 600, padding: "6px 10px", borderRadius: 8, color: sm.color, background: sm.bg, border: `1px solid ${sm.border}` }}>
              <StatusIcon size={12} strokeWidth={2} />{sm.label}
            </span>

            {count > 0 && (
              <div style={{ textAlign: "right", marginTop: 2 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: T.textPrimary }}>{count} Package{count !== 1 ? "s" : ""}</div>
                <div style={{ fontSize: 10.5, color: T.textMuted }}>Total Deliverables</div>
                <div style={{ fontSize: 15, fontWeight: 700, color, marginTop: 8 }} title={`${done} of ${total} completed`}>
                  {done}<span style={{ color: T.textMuted, fontWeight: 600 }}>/{total}</span>
                </div>
                <div style={{ fontSize: 10.5, color: T.textMuted }}>{view?.inRange ? `Completed in ${monthLabel(month)}` : `Not running in ${monthLabel(month)}`}</div>
                <div style={{ height: 5, borderRadius: 99, background: T.inputBg, marginTop: 5, overflow: "hidden" }}>
                  <div style={{ width: `${donePct}%`, height: "100%", background: color, borderRadius: 99 }} />
                </div>
                {totalsLabel === "Total Budget" && (
                  <>
                    <div style={{ fontSize: 13, fontWeight: 700, color: T.textPrimary, marginTop: 8 }}>{totalsAmount}</div>
                    <div style={{ fontSize: 10.5, color: T.textMuted }}>{totalsLabel}</div>
                  </>
                )}
              </div>
            )}

            <div style={{ marginTop: "auto", paddingTop: 6 }}>
              <button
                onClick={() => openEditTask(task)}
                style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%", padding: "9px 12px", borderRadius: 9, border: `1.5px solid ${T.border}`, background: "#fff", color: T.textSecondary, fontSize: 12.5, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" }}
              >
                <Pencil size={13} strokeWidth={2} /> Edit Task
              </button>
            </div>
          </div>

          {/* Deliverables + footer span the card's full width (below the header and the side panel). */}
          <div style={{ flexBasis: "100%", minWidth: 0 }} data-task-body>
            <TaskBody task={task} view={view} />
            <TaskMeta task={task} startedOn={startedOn} clientName={clientName} />
          </div>
        </div>
      </div>
      <KebabMenu onDelete={() => setDeleteTask(task)} />
    </div>
  );
}

const PAGE_SIZE = 5;

function TaskGroup({ icon: Icon, iconColor, iconBg, title, subtitle, tasks, openEditTask, setDeleteTask, emptyMessage, linkLabel }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? tasks : tasks.slice(0, PAGE_SIZE);

  return (
    <div style={{ marginBottom: 28 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
        <div style={{ width: 34, height: 34, borderRadius: 10, background: iconBg, display: "grid", placeItems: "center", flexShrink: 0 }}>
          <Icon size={16} strokeWidth={2} color={iconColor} />
        </div>
        <h3 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 16, color: T.textPrimary }}>{title}</h3>
        <div style={{ flex: 1 }} />
        <span style={{ fontSize: 11.5, color: T.textSecondary, fontWeight: 700, background: T.inputBg, padding: "4px 12px", borderRadius: 99 }}>{tasks.length} Task{tasks.length !== 1 ? "s" : ""}</span>
      </div>
      {subtitle && <p style={{ fontSize: 12, color: T.textMuted, marginLeft: 46, marginBottom: 14 }}>{subtitle}</p>}

      {tasks.length === 0 ? (
        <div style={{ padding: "24px 0", textAlign: "center", fontSize: 12.5, color: T.textMuted, border: `1.5px dashed ${T.border}`, borderRadius: 12 }}>
          {emptyMessage}
        </div>
      ) : (
        <>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {visible.map((task) => (
              <TaskCard key={task._id} task={task} openEditTask={openEditTask} setDeleteTask={setDeleteTask} />
            ))}
          </div>
          {tasks.length > PAGE_SIZE && (
            <button
              onClick={() => setExpanded((e) => !e)}
              style={{ display: "block", margin: "16px auto 0", background: "none", border: "none", color: T.brand, fontSize: 13, fontWeight: 700, cursor: "pointer" }}
            >
              {expanded ? "Show less" : linkLabel} {!expanded && <ChevronDown size={13} strokeWidth={2.5} style={{ display: "inline", verticalAlign: "-2px" }} />}
            </button>
          )}
        </>
      )}
    </div>
  );
}

// ── Contract tasks, client-wise ─────────────────────────────────────────────
// One compact row per client; open it to see that client's services (each
// service stays its own task, so each can be assigned to a different person);
// open a service to see its full card (deliverables, proof, edit).

const CLIENTS_PER_PAGE = 24;
const SORTS = [
  { id: "attention", label: "Needs attention" },
  { id: "name", label: "Client name (A–Z)" },
  { id: "services", label: "Most services" },
];

const serviceTitle = taskServiceTitle;

function ProgressBar({ done, total, color = "#16a34a" }) {
  const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
      <div style={{ flex: 1, height: 6, borderRadius: 99, background: "#eef1f6", overflow: "hidden", minWidth: 50 }}>
        <div style={{ width: `${pct}%`, height: "100%", background: pct >= 100 ? "#16a34a" : color, borderRadius: 99 }} />
      </div>
      <span style={{ fontSize: 12, fontWeight: 700, color: T.textPrimary, whiteSpace: "nowrap" }}>{done}/{total}</span>
    </div>
  );
}

const SVC_GRID = "minmax(0, 2.2fr) minmax(120px, 1fr) minmax(110px, 1fr) minmax(130px, 1.1fr) 84px";

function ServiceRow({ task, open, onToggle, openEditTask, setDeleteTask }) {
  const { month } = useContext(ProofsContext);
  const view = task.deliverables?.length ? taskMonthView(task, month) : null;
  const sm = statusStyle(task.status);
  const StatusIcon = sm.Icon;
  return (
    <div data-service-row={serviceTitle(task)} style={{ border: `1px solid ${open ? "#fcd9b0" : T.border}`, borderRadius: 12, background: "#fff", overflow: "hidden" }}>
      <div style={{ display: "grid", gridTemplateColumns: SVC_GRID, gap: 12, alignItems: "center", padding: "11px 14px" }} className="svc-row">
        <button type="button" onClick={onToggle} style={{ display: "flex", alignItems: "center", gap: 9, border: "none", background: "none", padding: 0, cursor: "pointer", fontFamily: "inherit", textAlign: "left", minWidth: 0 }} aria-expanded={open}>
          <ChevronDown size={15} color={T.textMuted} style={{ transform: open ? "none" : "rotate(-90deg)", transition: "transform .15s", flexShrink: 0 }} />
          <span style={{ minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 13.5, fontWeight: 700, color: T.textPrimary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{serviceTitle(task)}</span>
            <span style={{ display: "block", fontSize: 11.5, color: T.textMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Contract: {task.contractId?.projectName || "—"}</span>
          </span>
        </button>
        <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, color: task.assignedTo ? T.textPrimary : "#b45309", fontWeight: 600, minWidth: 0 }}>
          <User size={13} color={task.assignedTo ? T.textMuted : "#d97706"} />
          <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{task.assignedTo?.name || "Unassigned"}</span>
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, fontSize: 11, fontWeight: 600, padding: "4px 9px", borderRadius: 8, color: sm.color, background: sm.bg, border: `1px solid ${sm.border}`, justifySelf: "start" }}>
          <StatusIcon size={11} strokeWidth={2} />{sm.label}
        </span>
        <div style={{ minWidth: 0 }}>
          {view ? (view.inRange || view.items.some((r) => r.whole) ? <ProgressBar done={view.done} total={view.target} /> : <span style={{ fontSize: 12, color: T.textMuted }}>Not running in {monthLabel(month)}</span>) : <span style={{ fontSize: 12, color: T.textMuted }}>—</span>}
          {view?.backlogTotal > 0 && <div style={{ fontSize: 11, color: T.red, fontWeight: 600, marginTop: 3 }}>{view.backlogTotal} pending earlier</div>}
        </div>
        <button type="button" onClick={() => openEditTask(task)} title={task.assignedTo ? "Edit / reassign" : "Assign"}
          style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, padding: "6px 10px", borderRadius: 8, border: `1px solid ${task.assignedTo ? T.border : "#fcd9b0"}`, background: task.assignedTo ? "#fff" : "#fff8ef", color: task.assignedTo ? T.textSecondary : "#c2410c", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
          <Pencil size={12} /> {task.assignedTo ? "Edit" : "Assign"}
        </button>
      </div>
      {open && <TaskDetails task={task} setDeleteTask={setDeleteTask} />}
    </div>
  );
}

function ClientTaskGroups({ tasks, openEditTask, setDeleteTask }) {
  const { month } = useContext(ProofsContext);
  const [sort, setSort] = useState("attention");
  const [page, setPage] = useState(1);
  const [openClients, setOpenClients] = useState({});
  const [openService, setOpenService] = useState({}); // clientKey -> taskId

  const clients = useMemo(() => {
    const map = new Map();
    tasks.forEach((t) => {
      const key = t.clientId?._id || "no-client";
      if (!map.has(key)) map.set(key, { key, name: t.clientId?.companyName || t.clientId?.clientName || "No client", contact: t.clientId?.companyName ? t.clientId?.clientName : "", tasks: [] });
      map.get(key).tasks.push(t);
    });
    return [...map.values()].map((c) => {
      let done = 0; let target = 0; let backlog = 0;
      c.tasks.forEach((t) => {
        if (!t.deliverables?.length) return;
        const v = taskMonthView(t, month);
        if (v.inRange || v.items.some((r) => r.whole)) { done += v.done; target += v.target; }
        backlog += v.backlogTotal || 0;
      });
      const unassigned = c.tasks.filter((t) => !t.assignedTo).length;
      const people = [...new Set(c.tasks.map((t) => t.assignedTo?.name).filter(Boolean))];
      const tasksSorted = [...c.tasks].sort((a, b) => serviceTitle(a).localeCompare(serviceTitle(b)));
      return { ...c, tasks: tasksSorted, done, target, backlog, unassigned, people, left: Math.max(0, target - done) + backlog };
    });
  }, [tasks, month]);

  const sorted = useMemo(() => {
    const list = [...clients];
    if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === "services") list.sort((a, b) => b.tasks.length - a.tasks.length || a.name.localeCompare(b.name));
    else list.sort((a, b) => (b.unassigned > 0) - (a.unassigned > 0) || b.left - a.left || a.name.localeCompare(b.name));
    return list;
  }, [clients, sort]);

  const pages = Math.max(1, Math.ceil(sorted.length / CLIENTS_PER_PAGE));
  const current = Math.min(page, pages);
  const pageClients = sorted.slice((current - 1) * CLIENTS_PER_PAGE, current * CLIENTS_PER_PAGE);
  const totalUnassigned = clients.reduce((n, c) => n + c.unassigned, 0);

  return (
    <div style={{ marginBottom: 28 }} data-client-groups>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4, flexWrap: "wrap" }}>
        <div style={{ width: 34, height: 34, borderRadius: 10, background: "#fff4e6", display: "grid", placeItems: "center", flexShrink: 0 }}>
          <Briefcase size={16} strokeWidth={2} color="#e8590c" />
        </div>
        <h3 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 16, color: T.textPrimary }}>Contract Tasks — by client</h3>
        <div style={{ flex: 1 }} />
        {totalUnassigned > 0 && <span style={{ fontSize: 11.5, fontWeight: 700, color: "#b45309", background: "#fffbeb", border: "1px solid #fde68a", padding: "4px 10px", borderRadius: 99 }}>{totalUnassigned} service{totalUnassigned === 1 ? "" : "s"} unassigned</span>}
        <span style={{ fontSize: 11.5, color: T.textSecondary, fontWeight: 700, background: T.inputBg, padding: "4px 12px", borderRadius: 99 }}>{clients.length} client{clients.length === 1 ? "" : "s"} · {tasks.length} service{tasks.length === 1 ? "" : "s"}</span>
        <select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} aria-label="Sort clients" data-client-sort
          style={{ border: `1px solid ${T.border}`, borderRadius: 9, padding: "6px 10px", fontSize: 12.5, fontFamily: "inherit", background: "#fff", color: T.textSecondary }}>
          {SORTS.map((o) => <option key={o.id} value={o.id}>Sort: {o.label}</option>)}
        </select>
      </div>
      <p style={{ fontSize: 12, color: T.textMuted, marginLeft: 46, marginBottom: 14 }}>Open a client to see its services — each service is a separate task you can assign to a different person.</p>

      {tasks.length === 0 ? (
        <div style={{ padding: "24px 0", textAlign: "center", fontSize: 12.5, color: T.textMuted, border: `1.5px dashed ${T.border}`, borderRadius: 12 }}>No contract-generated tasks</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(300px, 100%), 1fr))", gap: 16, alignItems: "start" }} data-client-grid>
          {pageClients.map((c) => {
            const isOpen = Boolean(openClients[c.key]);
            const color = hashColor(c.name);
            const pct = c.target ? Math.min(100, Math.round((c.done / c.target) * 100)) : 0;
            const chip = (fg, bg, bd) => ({ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 700, color: fg, background: bg, border: `1px solid ${bd}`, padding: "3px 9px", borderRadius: 99, whiteSpace: "nowrap" });
            const dot = (col) => <span style={{ width: 6, height: 6, borderRadius: "50%", background: col, flexShrink: 0 }} />;
            const barColor = pct >= 100 ? "#16a34a" : color;
            return (
              <div key={c.key} data-client-group={c.name} className={`tk-client-card${isOpen ? " is-open" : ""}`}
                style={{ gridColumn: isOpen ? "1 / -1" : "auto", position: "relative", background: "#fff", border: `1px solid ${isOpen ? "#fcd9b0" : "#e6e9ef"}`, borderRadius: 18, boxShadow: isOpen ? "0 12px 32px -12px rgba(15,23,42,.18)" : "0 1px 2px rgba(15,23,42,.04), 0 4px 14px -6px rgba(15,23,42,.08)", overflow: "hidden", transition: "box-shadow .2s, border-color .2s, transform .2s" }}>
                {/* Thin accent line in the client's colour */}
                <span aria-hidden style={{ position: "absolute", inset: "0 0 auto 0", height: 3, background: `linear-gradient(90deg, ${color}, color-mix(in srgb, ${color} 35%, #fff))` }} />
                <button type="button" onClick={() => setOpenClients((m) => ({ ...m, [c.key]: !isOpen }))} aria-expanded={isOpen} data-client-toggle
                  style={{ width: "100%", height: isOpen ? "auto" : 208, display: "flex", flexDirection: "column", padding: 0, border: "none", background: isOpen ? `linear-gradient(180deg, color-mix(in srgb, ${color} 5%, #fff), #fff)` : "#fff", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
                  {/* Name */}
                  <span style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", minWidth: 0, padding: "18px 18px 0" }}>
                    <span style={{ width: 44, height: 44, borderRadius: 13, background: `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 70%, #000))`, color: "#fff", display: "grid", placeItems: "center", fontSize: 15, fontWeight: 700, flexShrink: 0, boxShadow: `0 6px 14px -6px ${color}`, textTransform: "uppercase", letterSpacing: ".02em" }}>{initials(c.name)}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 15.5, fontWeight: 700, color: T.textPrimary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", letterSpacing: "-.01em" }} title={c.name}>{c.name}</span>
                      <span style={{ display: "block", fontSize: 12, color: T.textMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginTop: 1 }}>
                        {c.tasks.length} service{c.tasks.length === 1 ? "" : "s"}{c.contact ? ` · ${c.contact}` : ""}
                      </span>
                    </span>
                    <span style={{ width: 30, height: 30, borderRadius: 9, border: `1px solid ${isOpen ? "#fcd9b0" : "#e6e9ef"}`, background: isOpen ? "#fff4e6" : "#fff", display: "grid", placeItems: "center", flexShrink: 0 }}>
                      <ChevronDown size={16} color={isOpen ? "#e8590c" : T.textMuted} style={{ transform: isOpen ? "rotate(180deg)" : "none", transition: "transform .2s" }} />
                    </span>
                  </span>

                  {/* This month's progress */}
                  <span style={{ display: "block", width: "100%", padding: "16px 18px 0" }}>
                    <span style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 8 }}>
                      <span>
                        <span style={{ display: "block", fontSize: 10.5, color: T.textMuted, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".06em" }}>{monthLabel(month)}</span>
                        <span style={{ display: "block", fontSize: 22, fontWeight: 800, color: c.target ? T.textPrimary : T.textMuted, lineHeight: 1.15, marginTop: 2, letterSpacing: "-.02em" }}>{c.target ? `${pct}%` : "—"}</span>
                      </span>
                      <span style={{ fontSize: 12, color: T.textMuted, fontWeight: 600, paddingBottom: 3 }}>
                        {c.target ? <><strong style={{ color: T.textPrimary }}>{c.done}</strong> of {c.target} done</> : "Nothing due this month"}
                      </span>
                    </span>
                    <span style={{ display: "block", height: 6, borderRadius: 99, background: "#eef1f5", overflow: "hidden", marginTop: 8 }}>
                      <span style={{ display: "block", width: `${pct}%`, height: "100%", background: `linear-gradient(90deg, color-mix(in srgb, ${barColor} 70%, #fff), ${barColor})`, borderRadius: 99, transition: "width .3s" }} />
                    </span>
                  </span>

                  {/* Footer: health + team */}
                  <span style={{ marginTop: isOpen ? 16 : "auto", display: "flex", alignItems: "center", gap: 8, width: "100%", padding: "11px 18px", borderTop: "1px solid #f0f2f6", background: isOpen ? "transparent" : "#fbfcfd", minWidth: 0 }}>
                    <span style={{ display: "flex", gap: 6, minWidth: 0, overflow: "hidden", flex: 1 }}>
                      {c.unassigned > 0 && <span style={chip("#b45309", "#fffbeb", "#fde68a")}>{dot("#f59e0b")}{c.unassigned} unassigned</span>}
                      {c.backlog > 0 && <span style={chip(T.red, T.redBg, T.redBorder)} title={`${c.backlog} deliverables pending from earlier months`}>{dot(T.red)}{c.backlog} overdue</span>}
                      {!c.unassigned && !c.backlog && <span style={chip("#15803d", "#f0fdf4", "#bbf7d0")}>{dot("#16a34a")}On track</span>}
                    </span>
                    {c.people.length > 0 ? (
                      <span style={{ display: "inline-flex", alignItems: "center", flexShrink: 0 }} title={c.people.join(", ")}>
                        {c.people.slice(0, 3).map((n, i) => (
                          <span key={n} style={{ width: 26, height: 26, borderRadius: "50%", background: hashColor(n), color: "#fff", fontSize: 10, fontWeight: 700, display: "grid", placeItems: "center", border: "2px solid #fff", marginLeft: i ? -8 : 0, textTransform: "uppercase", boxShadow: "0 1px 2px rgba(15,23,42,.15)" }}>{initials(n)}</span>
                        ))}
                        {c.people.length > 3 && <span style={{ fontSize: 11, color: T.textMuted, fontWeight: 600, marginLeft: 4 }}>+{c.people.length - 3}</span>}
                      </span>
                    ) : (
                      <span style={{ fontSize: 11.5, color: T.textMuted, flexShrink: 0 }}>No one assigned</span>
                    )}
                  </span>
                </button>
                {isOpen && (
                  <div style={{ padding: "4px 14px 14px", display: "grid", gap: 8, borderTop: `1px solid ${T.borderLight}`, background: "#fcfcfd" }} data-client-services>
                    <div className="svc-head" style={{ display: "grid", gridTemplateColumns: SVC_GRID, gap: 12, padding: "8px 14px 0", fontSize: 10.5, fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: ".05em" }}>
                      <span style={{ paddingLeft: 24 }}>Service</span><span>Assigned to</span><span>Status</span><span>{monthLabel(month)} progress</span><span />
                    </div>
                    {c.tasks.map((t) => (
                      <ServiceRow key={t._id} task={t} open={openService[c.key] === t._id}
                        onToggle={() => setOpenService((m) => ({ ...m, [c.key]: m[c.key] === t._id ? null : t._id }))}
                        openEditTask={openEditTask} setDeleteTask={setDeleteTask} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {sorted.length > CLIENTS_PER_PAGE && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 12, fontSize: 12.5, color: T.textMuted }}>
          <span>Clients {(current - 1) * CLIENTS_PER_PAGE + 1}–{Math.min(current * CLIENTS_PER_PAGE, sorted.length)} of {sorted.length}</span>
          <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <button type="button" disabled={current <= 1} onClick={() => setPage(current - 1)} style={{ border: `1px solid ${T.border}`, background: "#fff", borderRadius: 8, padding: "5px 10px", cursor: "pointer", opacity: current <= 1 ? 0.4 : 1, fontFamily: "inherit" }}>Prev</button>
            <strong style={{ color: T.textPrimary }}>{current} / {pages}</strong>
            <button type="button" disabled={current >= pages} onClick={() => setPage(current + 1)} style={{ border: `1px solid ${T.border}`, background: "#fff", borderRadius: 8, padding: "5px 10px", cursor: "pointer", opacity: current >= pages ? 0.4 : 1, fontFamily: "inherit" }} data-client-next>Next</button>
          </span>
        </div>
      )}
      <style>{`
        .tk-client-card:not(.is-open):hover { transform: translateY(-2px); border-color: #fcd9b0 !important; box-shadow: 0 14px 30px -12px rgba(15,23,42,.22) !important; }
        .tk-client-card [data-client-toggle]:focus-visible { outline: 2px solid #f7931e; outline-offset: -2px; border-radius: 18px; }
        @media (max-width: 900px) {
          .svc-head { display: none !important; }
          .svc-row { grid-template-columns: 1fr auto !important; }
          .svc-row > *:nth-child(2), .svc-row > *:nth-child(3), .svc-row > *:nth-child(4) { grid-column: 1 / -1; }
        }
      `}</style>
    </div>
  );
}

export default function TasksSection({ tasks, clients = [], setTab, openEditTask, setDeleteTask }) {
  const [statusFilter, setStatusFilter] = useState("all");
  // "all" | "unassigned" | a user id — whose tasks to show.
  const [assignee, setAssignee] = useState("all");
  // Which summary card is selected: all | contract | manual | completed.
  const [view, setView] = useState("all");
  const listRef = useRef(null);
  const pickView = (v) => {
    setView((cur) => (cur === v ? "all" : v));
    setTimeout(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };
  const [searchTerm, setSearchTerm] = useState("");
  // Work proof (screenshots / live links) on every contract task's deliverables.
  const { proofs, remove: removeProof } = useDeliverableProofs({
    taskIds: tasks.filter((t) => t.deliverables?.length).map((t) => t._id),
  });
  const [proofTarget, setProofTarget] = useState(null); // { task, item, row }
  const [month, setMonth] = useState(() => currentMonthKey());
  const [reportsFor, setReportsFor] = useState(null); // { clientId, clientName }
  const proofsContext = { proofs, openProofs: (task, item, row) => setProofTarget({ task, item, row }), month, setMonth, openReports: setReportsFor };

  const assigneeId = (t) => t.assignedTo?._id || t.assignedTo || null;
  // Everyone who has tasks, with their pendency for the selected month (most pending first).
  const people = useMemo(() => {
    const map = new Map();
    tasks.forEach((t) => {
      const id = assigneeId(t);
      if (!id) return;
      if (!map.has(id)) map.set(id, { id, name: t.assignedTo?.name || "Unknown", tasks: [] });
      map.get(id).tasks.push(t);
    });
    return [...map.values()]
      .map((p) => ({ id: p.id, name: p.name, count: p.tasks.length, stats: pendencyOf(p.tasks, month) }))
      .sort((a, b) => b.stats.total - a.stats.total || a.name.localeCompare(b.name));
  }, [tasks, month]);
  const unassignedTasks = tasks.filter((t) => !assigneeId(t));
  const unassignedInfo = { count: unassignedTasks.length, stats: pendencyOf(unassignedTasks, month) };
  const byAssignee = assignee === "all" ? tasks
    : assignee === "unassigned" ? unassignedTasks
      : tasks.filter((t) => assigneeId(t) === assignee);
  const selectedPerson = people.find((p) => p.id === assignee);

  const byStatus = statusFilter === "all" ? byAssignee : byAssignee.filter((t) => (t.status || "pending") === statusFilter);
  const search = searchTerm.trim().toLowerCase();
  const filtered = !search
    ? byStatus
    : byStatus.filter((t) => {
        const company = (t.clientId?.companyName || "").toLowerCase();
        const contact = (t.clientId?.clientName || "").toLowerCase();
        const title = (t.title || "").toLowerCase();
        return company.includes(search) || contact.includes(search) || title.includes(search);
      });
  const now = new Date();
  const isCompletedThisMonth = (t) => {
    if (t.status !== "completed") return false;
    const d = new Date(t.updatedAt || t.createdAt);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  };
  const inView = view === "completed" ? filtered.filter(isCompletedThisMonth) : filtered;
  const contractTasks = view === "manual" ? [] : inView.filter((t) => t.contractId);
  const manualTasks = view === "contract" ? [] : inView.filter((t) => !t.contractId);

  // The task cards follow the person picked in "Assigned to".
  const totalCount = byAssignee.length;
  const contractCount = byAssignee.filter((t) => t.contractId).length;
  const manualCount = byAssignee.filter((t) => !t.contractId).length;
  const completedThisMonth = byAssignee.filter(isCompletedThisMonth).length;
  const VIEW_LABEL = { contract: "Contract tasks", manual: "Manual tasks", completed: "Completed this month" };
  // Same count as the Clients section (converted clients only; the branch
  // manager's list already leaves out the super admin's own clients).
  const totalClients = clients.filter((c) => c.status === "converted").length;
  const clientsWithTasks = new Set(tasks.filter((t) => t.contractId && t.clientId?._id).map((t) => t.clientId._id)).size;

  return (
    <ProofsContext.Provider value={proofsContext}>
    <div className="fade-up">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 21, color: T.textPrimary }}>All Tasks</h2>
          <p style={{ fontSize: 12.5, color: T.textMuted, marginTop: 3 }}>Track and manage all your tasks in one place</p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <div style={{ position: "relative" }}>
            <Search size={14} strokeWidth={2} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: T.textMuted, pointerEvents: "none" }} />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by company name..."
              style={{ width: 220, padding: "9px 12px 9px 34px", border: `1.5px solid ${T.border}`, borderRadius: 10, fontSize: 13, fontFamily: "inherit", color: T.textPrimary, background: "#fff" }}
            />
          </div>
          {tasks.some((t) => t.deliverables?.length) && (
            <MonthFilter value={month} onChange={setMonth} months={monthsForTasks(tasks.filter((t) => t.deliverables?.length))} />
          )}
          <AssigneeMenu value={assignee} onChange={setAssignee} people={people} unassigned={unassignedInfo} />
          <FilterMenu value={statusFilter} onChange={setStatusFilter} />
          <button className="pri-btn" onClick={() => setTab("createTask")} style={{ display: "flex", alignItems: "center", gap: 7, padding: "9px 18px", background: "linear-gradient(135deg, #f7931e, #e8590c)", color: "#fff", borderRadius: 10, fontSize: 13, fontWeight: 600 }}>
            <Plus size={15} strokeWidth={2.5} /> New Task
          </button>
        </div>
      </div>

      <style>{`
        .task-stat:hover { transform: translateY(-1px); box-shadow: 0 6px 18px rgba(15,23,42,.08) !important; }
        .task-stat:hover .task-stat-arrow { transform: translateX(2px); }
        .task-stat-arrow { transition: transform .15s; }
        .task-stat:focus-visible { outline: 2px solid #f7931e; outline-offset: 2px; }
      `}</style>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 22 }}>
        <StatCard Icon={Building2} label="Total Clients" value={totalClients} sub={`${clientsWithTasks} with contract tasks`} color="#0891b2" active={false} onClick={() => setTab("clients")} />
        <StatCard Icon={ClipboardList} label="Total Tasks" value={totalCount} sub="All tasks" color="#7c3aed" active={view === "all"} onClick={() => pickView("all")} />
        <StatCard Icon={Briefcase} label="Contract Tasks" value={contractCount} sub="Auto-generated from contracts" color="#e8590c" active={view === "contract"} onClick={() => pickView("contract")} />
        <StatCard Icon={FileText} label="Manual Tasks" value={manualCount} sub="Created manually" color="#2563eb" active={view === "manual"} onClick={() => pickView("manual")} />
        <StatCard Icon={CheckCircle2} label="Completed Tasks" value={completedThisMonth} sub="Completed this month" color="#16a34a" active={view === "completed"} onClick={() => pickView("completed")} />
      </div>

      {assignee !== "all" && (
        <div data-assignee-summary style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, padding: "12px 16px", marginBottom: 14, borderRadius: 12, background: "#fff", border: `1.5px solid ${T.brand}`, fontSize: 13, color: T.textSecondary }}>
          {(() => {
            const st = assignee === "unassigned" ? unassignedInfo.stats : selectedPerson?.stats;
            const name = assignee === "unassigned" ? "Unassigned tasks" : selectedPerson?.name || "This person";
            const n = assignee === "unassigned" ? unassignedInfo.count : selectedPerson?.count || 0;
            return (
              <span style={{ display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                <strong style={{ color: T.textPrimary, fontSize: 14 }}>{name}</strong>
                <span>· {n} task{n === 1 ? "" : "s"} ({st?.services || 0} contract services) · {monthLabel(month, true)}:</span>
                <span style={{ fontWeight: 700, color: "#b45309", background: "#fffbeb", padding: "3px 9px", borderRadius: 99 }}>{st?.pending || 0} deliverables pending</span>
                <span style={{ fontWeight: 700, color: T.red, background: T.redBg, padding: "3px 9px", borderRadius: 99 }}>{st?.overdue || 0} overdue</span>
                {(st?.openManual || 0) > 0 && <span style={{ fontWeight: 700, color: "#2563eb", background: "#eff6ff", padding: "3px 9px", borderRadius: 99 }}>{st.openManual} open manual task{st.openManual === 1 ? "" : "s"}</span>}
              </span>
            );
          })()}
          <button type="button" onClick={() => setAssignee("all")} style={{ border: `1px solid ${T.border}`, background: "#fff", borderRadius: 8, padding: "5px 10px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", color: T.textSecondary }}>Show everyone</button>
        </div>
      )}

      <div ref={listRef} style={{ scrollMarginTop: 80 }} />
      {view !== "all" && (
        <div data-task-view-chip style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "9px 14px", marginBottom: 14, borderRadius: 12, background: "#fff", border: `1px solid ${T.border}`, fontSize: 13, color: T.textSecondary }}>
          <span>Showing <strong style={{ color: T.textPrimary }}>{VIEW_LABEL[view]}</strong> · {contractTasks.length + manualTasks.length} task{contractTasks.length + manualTasks.length === 1 ? "" : "s"}</span>
          <button type="button" onClick={() => setView("all")} style={{ border: `1px solid ${T.border}`, background: "#fff", borderRadius: 8, padding: "5px 10px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", color: T.textSecondary }}>Show all</button>
        </div>
      )}

      {totalCount === 0 ? (
        <div style={{ textAlign: "center", padding: "80px 0" }}>
          <ClipboardList size={48} strokeWidth={1} color={T.textMuted} style={{ margin: "0 auto 16px", display: "block" }} />
          <p style={{ fontFamily: "'Syne', sans-serif", fontSize: 17, color: T.textSecondary }}>No tasks yet</p>
          <p style={{ fontSize: 13, color: T.textMuted, marginTop: 6 }}>Create your first task to get started</p>
        </div>
      ) : (
        <>
          {view !== "manual" && <ClientTaskGroups tasks={contractTasks} openEditTask={openEditTask} setDeleteTask={setDeleteTask} />}
          {view !== "contract" && <TaskGroup
            icon={FileText}
            iconColor="#7c3aed"
            iconBg="#ede9fe"
            title="Manual Tasks"
            subtitle="Tasks created directly on the Tasks page"
            tasks={manualTasks}
            openEditTask={openEditTask}
            setDeleteTask={setDeleteTask}
            emptyMessage="No manual tasks yet"
            linkLabel="View all manual tasks"
          />}
        </>
      )}
    </div>
    {proofTarget && (
      <ProofDialog
        title={`${proofTarget.task.clientId?.companyName || proofTarget.task.clientId?.clientName || ""}${proofTarget.task.clientId ? " · " : ""}${proofTarget.item.title}`}
        subtitle={`${proofTarget.row.whole ? "Whole contract" : monthLabel(proofTarget.row.period, true)} · ${proofTarget.row.delivered}/${proofTarget.row.target} done${proofTarget.task.assignedTo?.name ? ` · assigned to ${proofTarget.task.assignedTo.name}` : ""}`}
        proofs={proofsForTaskItem(proofs, proofTarget.item._id).filter((p) => proofPeriod(p, proofTarget.item) === proofTarget.row.period)}
        onRemoved={removeProof}
        onClose={() => setProofTarget(null)}
      />
    )}
    {reportsFor && (
      <ClientReportsDialog clientId={reportsFor.clientId} clientName={reportsFor.clientName} onClose={() => setReportsFor(null)} />
    )}
    </ProofsContext.Provider>
  );
}
