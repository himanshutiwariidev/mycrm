import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Smartphone, Wifi, Zap, Plus, Search, Pencil, Trash2, RefreshCw, ChevronLeft, ChevronRight, Calendar, AlertTriangle,
} from "lucide-react";
import API from "../../services/api";
import { ConfirmModal, FormField, IconBtn, Modal, T, baseInpNoIcon, fmtCurrency, fmtShortDate } from "./shared";
import { addMonths, currentMonthKey, monthKey, monthLabel } from "../../utils/taskPeriods";
import DateInput from "../../components/DateInput";

// HR & Super Admin tracker for company SIM recharges, office WiFi / broadband
// bills, and other recurring connectivity/utility recharges.

const ALL = "all";

const TYPES = {
  sim: {
    label: "SIM Recharge",
    short: "SIM",
    Icon: Smartphone,
    color: "#0891b2",
    bg: "#e0f7fb",
    idLabel: "Mobile number",
    idPh: "e.g. 9876543210",
    providers: ["Jio", "Airtel", "Vi", "BSNL", "Other"],
  },
  wifi: {
    label: "WiFi / Broadband",
    short: "WiFi",
    Icon: Wifi,
    color: "#0284c7",
    bg: "#e0f2fe",
    idLabel: "Account / Router ID",
    idPh: "e.g. 1029384756 or Office Main WiFi",
    providers: ["JioFiber", "Airtel Xstream", "ACT Fibernet", "Excitel", "Tata Play Fiber", "BSNL Fiber", "Other"],
  },
  other: {
    label: "Other Utility",
    short: "Other",
    Icon: Zap,
    color: "#7c3aed",
    bg: "#f1ebff",
    idLabel: "Service / Account ID",
    idPh: "e.g. Dongle / Toll-Free / Data Card",
    providers: ["Jio", "Airtel", "Tata", "Other"],
  },
};

const PAYMENT_MODES = ["UPI", "Company Card", "Bank Transfer", "Net Banking", "Auto-Pay", "Cash"];

const today = () => new Date().toISOString().slice(0, 10);
const dateInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

const navBtn = {
  display: "grid",
  placeItems: "center",
  width: 32,
  height: 32,
  border: `1px solid ${T.border}`,
  borderRadius: 9,
  background: "#fff",
  cursor: "pointer",
  color: T.textSecondary,
};

const btn = (variant = "ghost") => ({
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "8px 14px",
  borderRadius: 9,
  fontSize: 12.5,
  fontWeight: 600,
  cursor: "pointer",
  fontFamily: "inherit",
  whiteSpace: "nowrap",
  ...(variant === "primary"
    ? { border: "none", color: "#fff", background: "linear-gradient(135deg, #f7931e, #e8590c)" }
    : { border: `1px solid ${T.border}`, color: T.textSecondary, background: "#fff" }),
});

const th = {
  textAlign: "left",
  padding: "10px 12px",
  fontSize: 11,
  fontWeight: 700,
  color: T.textMuted,
  textTransform: "uppercase",
  letterSpacing: ".06em",
  borderBottom: `1px solid ${T.border}`,
  whiteSpace: "nowrap",
};

const td = {
  padding: "11px 12px",
  fontSize: 13,
  color: T.textPrimary,
  borderBottom: `1px solid ${T.borderLight}`,
  verticalAlign: "middle",
};

function validityStatus(validTill) {
  if (!validTill) return null;
  const end = new Date(validTill);
  if (Number.isNaN(end.getTime())) return null;
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startEnd = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  const diffDays = Math.round((startEnd - startToday) / 86400000);
  if (diffDays < 0) return { key: "expired", label: "Expired", color: "#dc2626", bg: "#fee2e2" };
  if (diffDays === 0) return { key: "due", label: "Due today", color: "#d97706", bg: "#fef3c7" };
  if (diffDays <= 7) return { key: "soon", label: `${diffDays}d left`, color: "#d97706", bg: "#fef3c7" };
  return { key: "active", label: "Active", color: "#16a34a", bg: "#dcfce7" };
}

function employeeOptions(users) {
  return (users || [])
    .filter((u) => u.role !== "client")
    .sort((a, b) => (a.isActive === false) - (b.isActive === false) || a.name.localeCompare(b.name));
}

function RechargeFormModal({ initial, isRenew, users, onClose, onSaved }) {
  const editing = Boolean(initial?._id && !isRenew);
  const [form, setForm] = useState({
    type: initial?.type || "sim",
    numberOrId: initial?.numberOrId || "",
    provider: initial?.provider || "",
    planName: initial?.planName || "",
    amount: initial?.amount !== undefined ? String(initial.amount) : "",
    rechargeDate: isRenew ? today() : dateInput(initial?.rechargeDate) || today(),
    validTill: isRenew ? "" : dateInput(initial?.validTill),
    assignedTo: initial?.assignedTo?._id || initial?.assignedTo || "",
    location: initial?.location || "",
    paymentMode: initial?.paymentMode || "UPI",
    transactionId: isRenew ? "" : initial?.transactionId || "",
    notes: initial?.notes || "",
  });
  const [saving, setSaving] = useState(false);

  const meta = TYPES[form.type] || TYPES.sim;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        type: form.type,
        numberOrId: form.numberOrId,
        provider: form.provider,
        planName: form.planName,
        amount: Number(form.amount),
        rechargeDate: form.rechargeDate,
        validTill: form.validTill || null,
        assignedTo: form.assignedTo || "",
        location: form.location,
        paymentMode: form.paymentMode,
        transactionId: form.transactionId,
        notes: form.notes,
      };
      const { data } = editing
        ? await API.put(`/recharges/${initial._id}`, payload)
        : await API.post("/recharges", payload);
      toast.success(data.message);
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't save recharge");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      onClose={onClose}
      title={editing ? "Edit Recharge Record" : isRenew ? "Renew Recharge" : "Add Recharge / Bill"}
      subtitle={editing ? "Update connection, plan, or validity details" : "Log a SIM, WiFi / broadband, or utility recharge"}
      maxWidth={540}
    >
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 13 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          {Object.entries(TYPES).map(([key, t]) => {
            const active = form.type === key;
            const Icon = t.Icon;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setForm((f) => ({ ...f, type: key }))}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 7,
                  padding: "9px 10px",
                  borderRadius: 10,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  fontSize: 12.5,
                  fontWeight: active ? 700 : 600,
                  border: `1.5px solid ${active ? t.color : T.border}`,
                  background: active ? t.bg : "#fff",
                  color: active ? t.color : T.textSecondary,
                }}
              >
                <Icon size={14} /> {t.short}
              </button>
            );
          })}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <FormField label={meta.idLabel} required>
            <input className="inp" style={baseInpNoIcon} value={form.numberOrId} onChange={set("numberOrId")} placeholder={meta.idPh} required />
          </FormField>
          <FormField label="Provider / Operator">
            <input className="inp" list="recharge-providers" style={baseInpNoIcon} value={form.provider} onChange={set("provider")} placeholder="Select or type provider" />
            <datalist id="recharge-providers">
              {meta.providers.map((p) => <option key={p} value={p} />)}
            </datalist>
          </FormField>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <FormField label="Amount (₹)" required>
            <input className="inp" type="number" min="0" step="0.01" style={baseInpNoIcon} value={form.amount} onChange={set("amount")} placeholder="e.g. 299" required />
          </FormField>
          <FormField label="Plan / Pack">
            <input className="inp" style={baseInpNoIcon} value={form.planName} onChange={set("planName")} placeholder="e.g. 28 Days · 1.5GB/day" />
          </FormField>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <FormField label="Recharge Date" required>
            <DateInput className="inp" style={baseInpNoIcon} value={form.rechargeDate} onChange={set("rechargeDate")} required />
          </FormField>
          <FormField label="Valid Till / Next Due">
            <DateInput className="inp" style={baseInpNoIcon} value={form.validTill} onChange={set("validTill")} />
          </FormField>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <FormField label="Assigned Employee (optional)">
            <select className="inp" style={{ ...baseInpNoIcon, appearance: "auto" }} value={form.assignedTo} onChange={set("assignedTo")}>
              <option value="">Office / Unassigned</option>
              {employeeOptions(users).map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name}{u.empCode ? ` · ${u.empCode}` : ""}{u.isActive === false ? " (inactive)" : ""}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Office / Location (optional)">
            <input className="inp" style={baseInpNoIcon} value={form.location} onChange={set("location")} placeholder="e.g. Main Office, Floor 2" />
          </FormField>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <FormField label="Payment Mode">
            <select className="inp" style={{ ...baseInpNoIcon, appearance: "auto" }} value={form.paymentMode} onChange={set("paymentMode")}>
              {PAYMENT_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </FormField>
          <FormField label="Transaction / Bill ID">
            <input className="inp" style={baseInpNoIcon} value={form.transactionId} onChange={set("transactionId")} placeholder="UTR / Ref no. (optional)" />
          </FormField>
        </div>

        <FormField label="Notes">
          <input className="inp" style={baseInpNoIcon} value={form.notes} onChange={set("notes")} placeholder="Any remarks, billing cycle, etc." />
        </FormField>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
          <button type="button" style={btn()} onClick={onClose}>Cancel</button>
          <button type="submit" style={btn("primary")} disabled={saving}>
            {saving ? "Saving…" : editing ? "Save Changes" : "Save Recharge"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function RechargesSection({ users }) {
  const [recharges, setRecharges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState(ALL);
  const [month, setMonth] = useState(ALL);
  const [dueOnly, setDueOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [modalState, setModalState] = useState(null); // { initial, isRenew }
  const [deleteItem, setDeleteItem] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await API.get("/recharges");
      setRecharges(data.recharges || []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't load recharge records");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const monthFiltered = useMemo(
    () => (month === ALL ? recharges : recharges.filter((r) => r.rechargeDate && monthKey(r.rechargeDate) === month)),
    [recharges, month]
  );

  const summary = useMemo(() => {
    let total = 0;
    let simAmt = 0;
    let simCount = 0;
    let wifiAmt = 0;
    let wifiCount = 0;
    let dueCount = 0;

    monthFiltered.forEach((r) => {
      const amt = Number(r.amount) || 0;
      total += amt;
      if (r.type === "sim") { simAmt += amt; simCount += 1; }
      if (r.type === "wifi") { wifiAmt += amt; wifiCount += 1; }
    });

    recharges.forEach((r) => {
      const st = validityStatus(r.validTill);
      if (st && (st.key === "expired" || st.key === "due" || st.key === "soon")) {
        dueCount += 1;
      }
    });

    return { total, simAmt, simCount, wifiAmt, wifiCount, dueCount };
  }, [monthFiltered, recharges]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return monthFiltered.filter((r) => {
      if (typeFilter !== ALL && r.type !== typeFilter) return false;
      if (dueOnly) {
        const st = validityStatus(r.validTill);
        if (!st || st.key === "active") return false;
      }
      if (!q) return true;
      return [
        r.numberOrId,
        r.provider,
        r.planName,
        r.location,
        r.paymentMode,
        r.transactionId,
        r.assignedTo?.name,
        r.assignedTo?.empCode,
        r.notes,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [monthFiltered, typeFilter, dueOnly, query]);

  const confirmDelete = async () => {
    if (!deleteItem) return;
    setDeleting(true);
    try {
      const { data } = await API.delete(`/recharges/${deleteItem._id}`);
      toast.success(data.message);
      setDeleteItem(null);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't delete record");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fade-up">
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 19, color: T.textPrimary }}>
            Recharges &amp; Bills
          </h2>
          <p style={{ fontSize: 12.5, color: T.textMuted, marginTop: 3 }}>
            Keep records of company SIM recharges, office WiFi / broadband bills, and renewal dates
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button type="button" style={navBtn} onClick={() => setMonth((m) => addMonths(m === ALL ? currentMonthKey() : m, -1))} aria-label="Previous month">
            <ChevronLeft size={15} />
          </button>
          <span style={{ minWidth: 110, textAlign: "center", fontWeight: 700, fontSize: 13, color: T.textPrimary }}>
            {month === ALL ? "All time" : monthLabel(month, true)}
          </span>
          <button type="button" style={navBtn} onClick={() => setMonth((m) => addMonths(m === ALL ? currentMonthKey() : m, 1))} aria-label="Next month">
            <ChevronRight size={15} />
          </button>
          <button
            type="button"
            onClick={() => setMonth(month === ALL ? currentMonthKey() : ALL)}
            style={{ ...navBtn, width: "auto", padding: "0 11px", fontSize: 12, fontWeight: 600, fontFamily: "inherit" }}
          >
            {month === ALL ? "This month" : "All time"}
          </button>
          <button type="button" style={btn("primary")} onClick={() => setModalState({ initial: null, isRenew: false })}>
            <Plus size={15} strokeWidth={2.5} /> Add Recharge
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12, marginBottom: 18 }}>
        <div style={{ background: "#fff", border: `1px solid ${T.border}`, borderRadius: 14, padding: "14px 16px" }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: ".06em" }}>
            Total Recharges ({month === ALL ? "All Time" : monthLabel(month, true)})
          </div>
          <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 22, fontWeight: 700, color: T.textPrimary, marginTop: 6 }}>
            {fmtCurrency(summary.total)}
          </div>
          <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 2 }}>{monthFiltered.length} record{monthFiltered.length !== 1 ? "s" : ""}</div>
        </div>

        <div style={{ background: "#fff", border: `1px solid ${T.border}`, borderRadius: 14, padding: "14px 16px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#0891b2", textTransform: "uppercase", letterSpacing: ".06em" }}>SIM Recharges</span>
            <Smartphone size={15} color="#0891b2" />
          </div>
          <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 22, fontWeight: 700, color: T.textPrimary, marginTop: 6 }}>
            {fmtCurrency(summary.simAmt)}
          </div>
          <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 2 }}>{summary.simCount} recharge{summary.simCount !== 1 ? "s" : ""}</div>
        </div>

        <div style={{ background: "#fff", border: `1px solid ${T.border}`, borderRadius: 14, padding: "14px 16px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#0284c7", textTransform: "uppercase", letterSpacing: ".06em" }}>WiFi / Broadband</span>
            <Wifi size={15} color="#0284c7" />
          </div>
          <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 22, fontWeight: 700, color: T.textPrimary, marginTop: 6 }}>
            {fmtCurrency(summary.wifiAmt)}
          </div>
          <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 2 }}>{summary.wifiCount} bill{summary.wifiCount !== 1 ? "s" : ""}</div>
        </div>

        <button
          type="button"
          onClick={() => setDueOnly((d) => !d)}
          style={{
            textAlign: "left",
            cursor: "pointer",
            fontFamily: "inherit",
            background: dueOnly ? "#fffbeb" : "#fff",
            border: `1.5px solid ${dueOnly ? "#f59e0b" : T.border}`,
            borderRadius: 14,
            padding: "14px 16px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#d97706", textTransform: "uppercase", letterSpacing: ".06em" }}>Due / Expiring</span>
            <AlertTriangle size={15} color="#d97706" />
          </div>
          <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 22, fontWeight: 700, color: T.textPrimary, marginTop: 6 }}>
            {summary.dueCount}
          </div>
          <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 2 }}>
            {dueOnly ? "Showing due only (click to clear)" : "Click to filter expiring / expired"}
          </div>
        </button>
      </div>

      {/* Filters + Search */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {[
            { id: ALL, label: "All" },
            ...Object.entries(TYPES).map(([id, t]) => ({ id, label: t.label })),
          ].map((pill) => {
            const active = typeFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setTypeFilter(pill.id)}
                style={{
                  padding: "7px 13px",
                  borderRadius: 999,
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  border: `1px solid ${active ? T.brand : T.border}`,
                  background: active ? T.brandLight : "#fff",
                  color: active ? T.brand : T.textSecondary,
                }}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <div style={{ position: "relative", minWidth: 240, flex: "0 1 300px" }}>
          <Search size={14} color={T.textMuted} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
          <input
            className="inp"
            style={{ ...baseInpNoIcon, paddingLeft: 32, height: 36, fontSize: 12.5 }}
            placeholder="Search number, provider, employee, UTR…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Table */}
      <div style={{ background: "#fff", border: `1px solid ${T.border}`, borderRadius: 16, overflow: "hidden" }}>
        {loading ? (
          <div style={{ padding: 48, textAlign: "center", color: T.textMuted, fontSize: 13 }}>Loading recharge records…</div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: "64px 20px", textAlign: "center" }}>
            <Wifi size={42} strokeWidth={1.2} color={T.textMuted} style={{ margin: "0 auto 12px", display: "block" }} />
            <p style={{ fontFamily: "'Syne', sans-serif", fontSize: 16, color: T.textSecondary }}>No recharge records found</p>
            <p style={{ fontSize: 12.5, color: T.textMuted, marginTop: 4 }}>
              Add your SIM, WiFi, or broadband recharges with &ldquo;Add Recharge&rdquo;.
            </p>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "#f8fafc" }}>
                  <th style={th}>Type &amp; Connection</th>
                  <th style={th}>Plan &amp; Assigned To</th>
                  <th style={th}>Amount &amp; Mode</th>
                  <th style={th}>Recharge Date</th>
                  <th style={th}>Valid Till</th>
                  <th style={{ ...th, textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => {
                  const meta = TYPES[r.type] || TYPES.other;
                  const Icon = meta.Icon;
                  const st = validityStatus(r.validTill);
                  return (
                    <tr key={r._id} className="data-row">
                      <td style={td}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div style={{ width: 34, height: 34, borderRadius: 10, background: meta.bg, display: "grid", placeItems: "center", flexShrink: 0 }}>
                            <Icon size={16} color={meta.color} />
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, color: T.textPrimary }}>{r.numberOrId}</div>
                            <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 1 }}>
                              <span style={{ color: meta.color, fontWeight: 600 }}>{meta.short}</span>
                              {r.provider ? ` · ${r.provider}` : ""}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td style={td}>
                        <div style={{ fontWeight: 500, color: T.textPrimary }}>{r.planName || "—"}</div>
                        <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 2 }}>
                          {[r.assignedTo?.name, r.location].filter(Boolean).join(" · ") || "Office / General"}
                        </div>
                      </td>

                      <td style={td}>
                        <div style={{ fontWeight: 700, color: T.textPrimary }}>{fmtCurrency(r.amount)}</div>
                        <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 2 }}>
                          {[r.paymentMode, r.transactionId].filter(Boolean).join(" · ") || "—"}
                        </div>
                      </td>

                      <td style={td}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5 }}>
                          <Calendar size={13} color={T.textMuted} />
                          {fmtShortDate(r.rechargeDate)}
                        </div>
                      </td>

                      <td style={td}>
                        {r.validTill ? (
                          <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                            <span style={{ fontSize: 12.5 }}>{fmtShortDate(r.validTill)}</span>
                            {st && (
                              <span style={{ fontSize: 10.5, fontWeight: 700, padding: "2px 8px", borderRadius: 999, color: st.color, background: st.bg }}>
                                {st.label}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: T.textMuted }}>—</span>
                        )}
                      </td>

                      <td style={{ ...td, textAlign: "right" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <IconBtn
                            icon={RefreshCw}
                            title="Renew / Log next recharge"
                            onClick={() => setModalState({ initial: r, isRenew: true })}
                            color="#0891b2"
                            bg="#e0f7fb"
                            hoverBg="#bae6fd"
                          />
                          <IconBtn
                            icon={Pencil}
                            title="Edit record"
                            onClick={() => setModalState({ initial: r, isRenew: false })}
                            color={T.brand}
                            bg={T.brandLight}
                            hoverBg="#fde68a"
                          />
                          <IconBtn
                            icon={Trash2}
                            title="Delete record"
                            onClick={() => setDeleteItem(r)}
                            color={T.red}
                            bg={T.redBg}
                            hoverBg="#fecaca"
                          />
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

      {modalState && (
        <RechargeFormModal
          initial={modalState.initial}
          isRenew={modalState.isRenew}
          users={users}
          onClose={() => setModalState(null)}
          onSaved={() => {
            setModalState(null);
            load();
          }}
        />
      )}

      {deleteItem && (
        <ConfirmModal
          title="Delete Recharge Record"
          message={`Remove ${deleteItem.numberOrId}${deleteItem.provider ? ` (${deleteItem.provider})` : ""} recharge record?`}
          confirmText={deleting ? "Deleting…" : "Delete"}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteItem(null)}
        />
      )}
    </div>
  );
}
