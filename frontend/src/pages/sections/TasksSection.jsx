import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight, Briefcase, Calendar, CalendarClock, CheckCircle2, ChevronDown, ClipboardList,
  FileBarChart2, FileText, Filter, MoreVertical, Pencil, Plus, Search, Trash2, User,
} from "lucide-react";
import { ProofButton, ProofDialog, proofsForTaskItem, useDeliverableProofs } from "../../components/DeliverableProofs";
import MonthFilter from "../../components/MonthFilter";
import { ClientReportsDialog } from "../../components/ClientMonthlyReports";
import { currentMonthKey, monthLabel, monthsForTasks, proofPeriod, taskMonthView } from "../../utils/taskPeriods";
import { PRIORITY, STATUS, T } from "./shared";
import { resolveDeliverableVisual } from "../../config/serviceVisuals";
import { columnsForUnit, formatDeliverableProgress, summarizeTaskDeliverables } from "../../config/deliverableUnits";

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
            {rows.map((row) => {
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
                    <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                      <div style={{ width: 28, height: 28, borderRadius: 8, background: `${visual.bg}`.startsWith("linear") ? visual.bg : `${visual.bg}22`, display: "grid", placeItems: "center", flexShrink: 0 }}>
                        <VisualIcon size={13} color={visual.bg.startsWith("linear") ? "#fff" : visual.bg} />
                      </div>
                      <span style={{ fontSize: 12.5, fontWeight: 600, color: T.textPrimary, whiteSpace: "nowrap" }}>{d.title}</span>
                    </div>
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

function TaskCard({ task, openEditTask, setDeleteTask }) {
  const sm = statusStyle(task.status);
  const StatusIcon = sm.Icon;
  const isContractTask = !!task.contractId;
  const contactName = task.clientId?.clientName || "";
  const clientName = task.clientId?.companyName || contactName;
  const contractName = task.contractId?.projectName || "";
  const avatarLabel = isContractTask ? (clientName || task.title) : task.title;
  const color = hashColor(avatarLabel);
  const displayTitle = contactName && task.title?.startsWith(`${contactName}: `) ? task.title.slice(contactName.length + 2) : task.title;
  const { month, setMonth, openReports } = useContext(ProofsContext);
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

            {view && !view.inRange && view.items.some((r) => !r.whole) && (
              <div style={{ marginTop: 12, fontSize: 12, color: T.textMuted, background: T.inputBg, borderRadius: 9, padding: "8px 12px" }}>
                This contract&apos;s monthly work doesn&apos;t run in {monthLabel(month, true)}.
              </div>
            )}
            {view && view.items.some((r) => view.inRange || r.whole) && <DeliverablesTable task={task} deliverables={task.deliverables} view={view} />}
            {view?.backlogTotal > 0 && (
              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 6, fontSize: 11.5, color: T.red, fontWeight: 600 }}>
                {view.backlogTotal} pending from earlier months:
                {view.backlog.map((b) => (
                  <button key={b.key} type="button" onClick={() => setMonth(b.key)} title={`Open ${monthLabel(b.key, true)}`}
                    style={{ padding: "2px 8px", borderRadius: 99, border: `1px solid ${T.redBorder}`, background: T.redBg, color: T.red, fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                    {monthLabel(b.key)} · {b.pending}
                  </button>
                ))}
              </div>
            )}

            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12, color: T.textMuted, alignItems: "center", marginTop: 12 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 5 }}><User size={12} strokeWidth={1.8} />{task.assignedTo?.name || "Unassigned"}</span>
              {startedOn && (
                <span style={{ display: "flex", alignItems: "center", gap: 5 }} title={isContractTask ? "Contract start date" : "Task created on"}>
                  <CalendarClock size={12} strokeWidth={1.8} />{isContractTask ? "Started" : "Created"} {fmtDay(startedOn)}
                </span>
              )}
              <span style={{ display: "flex", alignItems: "center", gap: 5 }}><Calendar size={12} strokeWidth={1.8} />{task.dueDate ? `Due ${fmtDay(task.dueDate)}` : "No due date"}</span>
              {isContractTask && task.clientId?._id && (
                <button
                  type="button"
                  data-reports-btn
                  onClick={() => openReports({ clientId: task.clientId._id, clientName })}
                  title="View or add this client's monthly service reports"
                  style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "4px 10px", borderRadius: 8, border: `1px solid ${T.border}`, background: "#fff", color: T.textSecondary, fontSize: 11.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}
                >
                  <FileBarChart2 size={12} color={T.brand} strokeWidth={2} />Monthly reports
                </button>
              )}
            </div>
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

const CLIENTS_PER_PAGE = 20;
const SORTS = [
  { id: "attention", label: "Needs attention" },
  { id: "name", label: "Client name (A–Z)" },
  { id: "services", label: "Most services" },
];

const serviceTitle = (task) => {
  const contact = task.clientId?.clientName || "";
  return contact && task.title?.startsWith(`${contact}: `) ? task.title.slice(contact.length + 2) : task.title;
};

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

function ServiceRow({ task, open, onToggle, openEditTask, setDeleteTask }) {
  const { month } = useContext(ProofsContext);
  const view = task.deliverables?.length ? taskMonthView(task, month) : null;
  const sm = statusStyle(task.status);
  const StatusIcon = sm.Icon;
  return (
    <div data-service-row={serviceTitle(task)} style={{ border: `1px solid ${open ? "#fcd9b0" : T.border}`, borderRadius: 12, background: "#fff", overflow: "hidden" }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2.2fr) minmax(120px, 1fr) minmax(110px, 1fr) minmax(130px, 1.1fr) auto", gap: 12, alignItems: "center", padding: "11px 14px" }} className="svc-row">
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
          style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "6px 10px", borderRadius: 8, border: `1px solid ${task.assignedTo ? T.border : "#fcd9b0"}`, background: task.assignedTo ? "#fff" : "#fff8ef", color: task.assignedTo ? T.textSecondary : "#c2410c", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
          <Pencil size={12} /> {task.assignedTo ? "Edit" : "Assign"}
        </button>
      </div>
      {open && (
        <div style={{ padding: "0 12px 12px" }}>
          <TaskCard task={task} openEditTask={openEditTask} setDeleteTask={setDeleteTask} />
        </div>
      )}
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
        <div style={{ display: "grid", gap: 10 }}>
          {pageClients.map((c) => {
            const isOpen = Boolean(openClients[c.key]);
            const color = hashColor(c.name);
            return (
              <div key={c.key} data-client-group={c.name} style={{ background: "#fff", border: `1.5px solid ${isOpen ? "#fcd9b0" : T.border}`, borderRadius: 14, boxShadow: "0 1px 2px rgba(15,23,42,.04)", overflow: "hidden" }}>
                <button type="button" onClick={() => setOpenClients((m) => ({ ...m, [c.key]: !isOpen }))} aria-expanded={isOpen} data-client-toggle
                  style={{ width: "100%", display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(150px, 1.2fr) minmax(0, 1.2fr) auto", gap: 14, alignItems: "center", padding: "13px 16px", border: "none", background: isOpen ? "#fffaf3" : "#fff", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }} className="client-row">
                  <span style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
                    <span style={{ width: 38, height: 38, borderRadius: 10, background: color, color: "#fff", display: "grid", placeItems: "center", fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{initials(c.name)}</span>
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 14.5, fontWeight: 700, color: T.textPrimary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.name}</span>
                      <span style={{ display: "block", fontSize: 12, color: T.textMuted }}>{c.tasks.length} service{c.tasks.length === 1 ? "" : "s"}{c.contact ? ` · ${c.contact}` : ""}</span>
                    </span>
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 11, color: T.textMuted, marginBottom: 3 }}>{monthLabel(month)} progress</span>
                    {c.target ? <ProgressBar done={c.done} total={c.target} color={color} /> : <span style={{ fontSize: 12, color: T.textMuted }}>Nothing due this month</span>}
                  </span>
                  <span style={{ display: "flex", gap: 6, flexWrap: "wrap", minWidth: 0 }}>
                    {c.unassigned > 0 && <span style={{ fontSize: 11, fontWeight: 700, color: "#b45309", background: "#fffbeb", border: "1px solid #fde68a", padding: "2px 8px", borderRadius: 99 }}>{c.unassigned} unassigned</span>}
                    {c.backlog > 0 && <span style={{ fontSize: 11, fontWeight: 700, color: T.red, background: T.redBg, border: `1px solid ${T.redBorder}`, padding: "2px 8px", borderRadius: 99 }}>{c.backlog} pending earlier</span>}
                    {c.people.slice(0, 2).map((n) => <span key={n} style={{ fontSize: 11, fontWeight: 600, color: T.textSecondary, background: "#f1f5f9", padding: "2px 8px", borderRadius: 99, display: "inline-flex", alignItems: "center", gap: 4 }}><User size={10} />{n}</span>)}
                    {c.people.length > 2 && <span style={{ fontSize: 11, color: T.textMuted }}>+{c.people.length - 2}</span>}
                  </span>
                  <ChevronDown size={18} color={T.textMuted} style={{ transform: isOpen ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
                </button>
                {isOpen && (
                  <div style={{ padding: "4px 14px 14px", display: "grid", gap: 8, borderTop: `1px solid ${T.borderLight}`, background: "#fcfcfd" }} data-client-services>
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
        .client-row:hover { background: #fffaf3 !important; }
        @media (max-width: 900px) {
          .client-row { grid-template-columns: 1fr auto !important; }
          .client-row > span:nth-child(2), .client-row > span:nth-child(3) { grid-column: 1 / -1; }
          .svc-row { grid-template-columns: 1fr auto !important; }
          .svc-row > *:nth-child(2), .svc-row > *:nth-child(3), .svc-row > *:nth-child(4) { grid-column: 1 / -1; }
        }
      `}</style>
    </div>
  );
}

export default function TasksSection({ tasks, setTab, openEditTask, setDeleteTask }) {
  const [statusFilter, setStatusFilter] = useState("all");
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

  const byStatus = statusFilter === "all" ? tasks : tasks.filter((t) => (t.status || "pending") === statusFilter);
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

  const totalCount = tasks.length;
  const contractCount = tasks.filter((t) => t.contractId).length;
  const manualCount = tasks.filter((t) => !t.contractId).length;
  const completedThisMonth = tasks.filter(isCompletedThisMonth).length;
  const VIEW_LABEL = { contract: "Contract tasks", manual: "Manual tasks", completed: "Completed this month" };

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
        <StatCard Icon={ClipboardList} label="Total Tasks" value={totalCount} sub="All tasks" color="#7c3aed" active={view === "all"} onClick={() => pickView("all")} />
        <StatCard Icon={Briefcase} label="Contract Tasks" value={contractCount} sub="Auto-generated from contracts" color="#e8590c" active={view === "contract"} onClick={() => pickView("contract")} />
        <StatCard Icon={FileText} label="Manual Tasks" value={manualCount} sub="Created manually" color="#2563eb" active={view === "manual"} onClick={() => pickView("manual")} />
        <StatCard Icon={CheckCircle2} label="Completed Tasks" value={completedThisMonth} sub="Completed this month" color="#16a34a" active={view === "completed"} onClick={() => pickView("completed")} />
      </div>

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
