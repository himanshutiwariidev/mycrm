import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Briefcase, ChevronLeft, ChevronRight, Search, Users, CheckCircle2, Clock3, Wallet, Download, History, RefreshCw, IndianRupee,
} from "lucide-react";
import API from "../../services/api";
import { IconBtn, Modal, T, baseInpNoIcon, fmtCurrency, fmtShortDate } from "./shared";
import { addMonths, currentMonthKey, monthLabel } from "../../utils/taskPeriods";
import { NAVY, ORANGE, STAFF_EXCLUDED, ROLE_LABEL, initials, btn, th, td, openPdf } from "./hrDocs";

// Salary (super admin + HR): monthly payroll — who's been paid for the month,
// pay & email slips, and each employee's slip history. HR letters live in
// their own section (LettersSection.jsx).

function Kpi({ Icon, label, value, sub, color, bg }) {
  return (
    <div style={{ background: "#fff", border: `1px solid ${T.border}`, borderRadius: 16, padding: "16px 18px", display: "flex", gap: 14, alignItems: "center", boxShadow: "0 1px 3px rgba(15,23,42,.04)" }}>
      <div style={{ width: 44, height: 44, borderRadius: 12, display: "grid", placeItems: "center", background: bg, color, flexShrink: 0 }}><Icon size={20} /></div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: T.textMuted, textTransform: "uppercase", letterSpacing: ".05em" }}>{label}</div>
        <div style={{ fontSize: 21, fontWeight: 800, color: T.textPrimary, fontFamily: "'Inter', sans-serif", fontVariantNumeric: "tabular-nums", marginTop: 2, whiteSpace: "nowrap" }}>{value}</div>
        {sub && <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 1 }}>{sub}</div>}
      </div>
    </div>
  );
}

function Avatar({ user }) {
  return (
    <div style={{ width: 38, height: 38, borderRadius: 12, flexShrink: 0, display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13, color: "#fff",
      background: user.isActive === false ? "#94a3b8" : `linear-gradient(135deg, ${NAVY}, #1d4f91)`, overflow: "hidden" }}>
      {initials(user.name)}
    </div>
  );
}

// ── Payroll ─────────────────────────────────────────────────────────────────

function SlipHistoryModal({ user, onClose }) {
  const [slips, setSlips] = useState(null);
  useEffect(() => {
    API.get("/salary/slips", { params: { userId: user._id } })
      .then(({ data }) => setSlips(data.slips || []))
      .catch(() => setSlips([]));
  }, [user._id]);
  return (
    <Modal title={`Salary history · ${user.name}`} onClose={onClose} width={600}>
      {!slips ? <p style={{ fontSize: 13, color: T.textMuted }}>Loading…</p> : slips.length === 0 ? (
        <p style={{ fontSize: 13, color: T.textMuted }}>No salary paid yet.</p>
      ) : (
        <div style={{ border: `1px solid ${T.border}`, borderRadius: 12, overflow: "hidden" }} data-slip-history>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Month</th><th style={th}>Paid on</th><th style={{ ...th, textAlign: "right" }}>In hand</th><th style={{ ...th, textAlign: "right" }}>Slip</th></tr></thead>
            <tbody>
              {slips.map((s) => (
                <tr key={s._id}>
                  <td style={td}><strong>{/^\d{4}-\d{2}$/.test(s.salaryMonth) ? monthLabel(s.salaryMonth, true) : s.salaryMonth}</strong><div style={{ fontSize: 11, color: T.textMuted }}>{s.slipNumber}</div></td>
                  <td style={{ ...td, color: T.textSecondary }}>{fmtShortDate(s.paidAt)}</td>
                  <td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{fmtCurrency(s.inHand)}</td>
                  <td style={{ ...td, textAlign: "right" }}>
                    <button type="button" style={btn()} onClick={() => openPdf(() => API.get(`/salary/slips/${s._id}/pdf`, { responseType: "blob" }), { download: true, name: `SalarySlip-${s.salaryMonth}-${user.name}.pdf` })}><Download size={13} /> PDF</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

function Payroll({ users, openPaySalary, refreshKey }) {
  const [month, setMonth] = useState(currentMonthKey());
  const [slips, setSlips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all"); // all | paid | pending
  const [history, setHistory] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await API.get("/salary/slips", { params: { month } });
      setSlips(data.slips || []);
    } catch {
      setSlips([]);
    } finally {
      setLoading(false);
    }
  }, [month]);
  useEffect(() => { load(); }, [load, refreshKey]);

  const slipOf = useMemo(() => {
    const map = new Map();
    slips.forEach((s) => { if (!map.has(String(s.userId))) map.set(String(s.userId), s); });
    return map;
  }, [slips]);

  // Every staff member (not super admins / client logins); inactive ones only if paid this month.
  const staff = useMemo(() => (users || [])
    .filter((u) => !STAFF_EXCLUDED.has(u.role))
    .filter((u) => u.isActive !== false || slipOf.has(String(u._id)))
    .sort((a, b) => a.name.localeCompare(b.name)), [users, slipOf]);

  const paidCount = staff.filter((u) => slipOf.has(String(u._id))).length;
  const paidTotal = slips.reduce((s, x) => s + (Number(x.inHand) || 0), 0);
  const payroll = staff.reduce((s, u) => s + (Number(u.salary) || 0), 0);

  const rows = staff.filter((u) => {
    const paid = slipOf.has(String(u._id));
    if (status === "paid" && !paid) return false;
    if (status === "pending" && paid) return false;
    const q = query.trim().toLowerCase();
    return !q || [u.name, u.email, u.empCode, u.designation, u.department].some((v) => String(v || "").toLowerCase().includes(q));
  });

  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12, marginBottom: 16 }}>
        <Kpi Icon={Users} label="Employees" value={staff.length} sub="on payroll" color={NAVY} bg="#e8eef8" />
        <Kpi Icon={CheckCircle2} label="Paid" value={paidCount} sub={monthLabel(month, true)} color={T.green} bg={T.greenBg} />
        <Kpi Icon={Clock3} label="Pending" value={Math.max(0, staff.length - paidCount)} sub="slips still to send" color="#d97706" bg="#fef3c7" />
        <Kpi Icon={Wallet} label="Paid out" value={fmtCurrency(paidTotal)} sub={payroll ? `of ${fmtCurrency(payroll)} monthly payroll` : "in-hand total"} color={ORANGE} bg="#fff4e6" />
      </div>

      <div style={{ background: "#fff", border: `1px solid ${T.border}`, borderRadius: 18, overflow: "hidden", boxShadow: "0 1px 3px rgba(15,23,42,.04)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "14px 16px", borderBottom: `1px solid ${T.border}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <button type="button" style={{ ...btn(), padding: 8 }} onClick={() => setMonth((m) => addMonths(m, -1))} aria-label="Previous month"><ChevronLeft size={15} /></button>
            <span data-payroll-month style={{ minWidth: 128, textAlign: "center", fontWeight: 700, fontSize: 14, color: T.textPrimary }}>{monthLabel(month, true)}</span>
            <button type="button" style={{ ...btn(), padding: 8 }} onClick={() => setMonth((m) => addMonths(m, 1))} aria-label="Next month"><ChevronRight size={15} /></button>
          </div>
          <div style={{ position: "relative", flex: "1 1 220px" }}>
            <Search size={14} color={T.textMuted} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)" }} />
            <input className="inp" style={{ ...baseInpNoIcon, paddingLeft: 32 }} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, emp code, designation" />
          </div>
          <div style={{ display: "flex", gap: 3, background: "#f1f5f9", padding: 3, borderRadius: 10 }}>
            {[["all", "All"], ["pending", "Pending"], ["paid", "Paid"]].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setStatus(k)}
                style={{ border: "none", borderRadius: 8, padding: "6px 12px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
                  background: status === k ? "#fff" : "transparent", color: status === k ? T.textPrimary : T.textSecondary, boxShadow: status === k ? "0 1px 3px rgba(0,0,0,.08)" : "none" }}>{l}</button>
            ))}
          </div>
          <button type="button" style={btn()} onClick={load} disabled={loading}><RefreshCw size={13} /> Refresh</button>
        </div>

        {staff.length === 0 ? (
          <div style={{ textAlign: "center", padding: "60px 0", color: T.textMuted }}>
            <Briefcase size={42} strokeWidth={1.2} style={{ margin: "0 auto 10px", display: "block" }} />
            <div style={{ fontSize: 14, fontWeight: 600, color: T.textSecondary }}>No employees yet</div>
            <div style={{ fontSize: 12.5, marginTop: 4 }}>Add employees under Users to start paying salaries.</div>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 900 }} data-payroll-table>
              <thead>
                <tr>
                  <th style={th}>Employee</th>
                  <th style={th}>Emp Code</th>
                  <th style={th}>Designation</th>
                  <th style={{ ...th, textAlign: "right" }}>Monthly Salary</th>
                  <th style={th}>{monthLabel(month)} Status</th>
                  <th style={{ ...th, textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => {
                  const slip = slipOf.get(String(u._id));
                  return (
                    <tr key={u._id} data-payroll-row={u.name} style={{ opacity: u.isActive === false ? 0.7 : 1 }}>
                      <td style={td}>
                        <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
                          <Avatar user={u} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 700 }}>{u.name}{u.isActive === false && <span style={{ marginLeft: 6, fontSize: 10.5, color: T.textMuted }}>(inactive)</span>}</div>
                            <div style={{ fontSize: 11.5, color: T.textMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 220 }}>{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ ...td, fontSize: 12.5, color: T.textSecondary }}>{u.empCode || "—"}</td>
                      <td style={td}>
                        <div style={{ fontWeight: 600 }}>{u.designation || ROLE_LABEL[u.role] || u.role}</div>
                        {u.department && <div style={{ fontSize: 11.5, color: T.textMuted }}>{u.department}</div>}
                      </td>
                      <td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{u.salary ? fmtCurrency(u.salary) : <span style={{ color: T.textMuted, fontWeight: 500 }}>—</span>}</td>
                      <td style={td}>
                        {slip ? (
                          <div>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 700, padding: "4px 10px", borderRadius: 99, color: T.green, background: T.greenBg }}><CheckCircle2 size={12} /> Paid</span>
                            <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 4 }}>{fmtCurrency(slip.inHand)} · {fmtShortDate(slip.paidAt)}</div>
                          </div>
                        ) : (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 700, padding: "4px 10px", borderRadius: 99, color: "#b45309", background: "#fef3c7" }}><Clock3 size={12} /> Pending</span>
                        )}
                      </td>
                      <td style={{ ...td, textAlign: "right" }}>
                        <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                          {slip ? (
                            <button type="button" style={btn()} onClick={() => openPdf(() => API.get(`/salary/slips/${slip._id}/pdf`, { responseType: "blob" }), { download: true, name: `SalarySlip-${slip.salaryMonth}-${u.name}.pdf` })} data-slip-download><Download size={13} /> Slip</button>
                          ) : (
                            <button type="button" style={btn("primary")} onClick={() => openPaySalary(u, month)} data-pay-salary><IndianRupee size={13} /> Pay Salary</button>
                          )}
                          <IconBtn icon={History} color={T.textSecondary} bg="#f1f5f9" hoverBg="#e2e8f0" onClick={() => setHistory(u)} title="Salary history" />
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr><td colSpan={6} style={{ ...td, textAlign: "center", color: T.textMuted, padding: 30 }}>Nobody matches this filter.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {history && <SlipHistoryModal user={history} onClose={() => setHistory(null)} />}
    </>
  );
}

// ── Section ─────────────────────────────────────────────────────────────────

export default function SalarySection({ users, openPaySalary, salaryPaidCount = 0 }) {
  return (
    <div className="fade-up" data-salary-section>
      <div style={{ position: "relative", overflow: "hidden", borderRadius: 20, padding: "22px 24px", marginBottom: 16, color: "#fff",
        background: `linear-gradient(120deg, ${NAVY} 0%, #123a70 70%, #1d4f91 100%)`, boxShadow: "0 12px 30px -16px rgba(13,43,85,.6)" }}>
        <div style={{ position: "absolute", right: -40, top: -40, width: 180, height: 180, borderRadius: "50%", background: "rgba(247,147,30,.18)" }} />
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 4, background: ORANGE }} />
        <div style={{ position: "relative" }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: ".12em", color: ORANGE }}>PAYROLL</div>
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 22, margin: "6px 0 4px" }}>Salary Management</h2>
          <p style={{ fontSize: 13, color: "#c9d4e6", margin: 0 }}>Pay salaries, email salary slips and see who has been paid each month.</p>
        </div>
      </div>
      <Payroll users={users} openPaySalary={openPaySalary} refreshKey={salaryPaidCount} />
    </div>
  );
}
