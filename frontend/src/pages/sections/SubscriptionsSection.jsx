import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Sparkles, Server, Globe, Layers, Megaphone, Wrench, Plus, Search, Pencil, Trash2, RefreshCw, Calendar, AlertTriangle, CheckCircle2,
} from "lucide-react";
import API from "../../services/api";
import { ConfirmModal, FormField, IconBtn, Modal, T, baseInpNoIcon, fmtCurrency, fmtShortDate } from "./shared";
import DateInput from "../../components/DateInput";

// HR & Super Admin tracker for active tool subscriptions, server renewals,
// AI tools, domains, and SaaS licenses with renewal dates and costs.

const ALL = "all";

const CATEGORIES = {
  ai_tool: { label: "AI Tools", short: "AI Tool", Icon: Sparkles, color: "#7c3aed", bg: "#f1ebff", ph: "e.g. ChatGPT Plus, Cursor Pro, Claude" },
  server: { label: "Server / Cloud", short: "Server", Icon: Server, color: "#0284c7", bg: "#e0f2fe", ph: "e.g. AWS EC2, Hostinger VPS, MongoDB Atlas" },
  domain: { label: "Domain & SSL", short: "Domain", Icon: Globe, color: "#0f766e", bg: "#ccfbf1", ph: "e.g. cybertricksmedia.com, bharatbizmart.com" },
  saas: { label: "Software / SaaS", short: "SaaS", Icon: Layers, color: "#2563eb", bg: "#dbeafe", ph: "e.g. Google Workspace, Canva Pro, Zoho" },
  marketing: { label: "Marketing / Ads", short: "Marketing", Icon: Megaphone, color: "#f7931e", bg: "#fff4e6", ph: "e.g. Meta Ads, SEMrush, Mailchimp" },
  other: { label: "Other Tools", short: "Other", Icon: Wrench, color: "#64748b", bg: "#f1f5f9", ph: "e.g. Any other tool or service" },
};

const CYCLES = [
  { id: "monthly", label: "Monthly" },
  { id: "quarterly", label: "Quarterly" },
  { id: "yearly", label: "Yearly" },
  { id: "one_time", label: "One-Time" },
];

const STATUSES = [
  { id: "active", label: "Active" },
  { id: "paused", label: "Paused" },
  { id: "cancelled", label: "Cancelled" },
];

const PAYMENT_MODES = ["Company Card", "UPI", "Net Banking", "Auto-Pay", "PayPal", "Bank Transfer"];

const today = () => new Date().toISOString().slice(0, 10);
const dateInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

function addCycleDate(baseDateStr, cycle) {
  const base = baseDateStr ? new Date(baseDateStr) : new Date();
  if (Number.isNaN(base.getTime())) return today();
  const next = new Date(base);
  if (cycle === "monthly") next.setMonth(next.getMonth() + 1);
  else if (cycle === "quarterly") next.setMonth(next.getMonth() + 3);
  else if (cycle === "yearly") next.setFullYear(next.getFullYear() + 1);
  return next.toISOString().slice(0, 10);
}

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

function renewalBadge(item) {
  if (item.status === "paused") return { key: "paused", label: "Paused", color: "#64748b", bg: "#f1f5f9" };
  if (item.status === "cancelled") return { key: "cancelled", label: "Cancelled", color: "#dc2626", bg: "#fee2e2" };
  if (!item.renewalDate) return { key: "active", label: "Active", color: "#16a34a", bg: "#dcfce7" };

  const end = new Date(item.renewalDate);
  if (Number.isNaN(end.getTime())) return { key: "active", label: "Active", color: "#16a34a", bg: "#dcfce7" };
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startEnd = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  const diffDays = Math.round((startEnd - startToday) / 86400000);

  if (diffDays < 0) return { key: "overdue", label: `Overdue ${Math.abs(diffDays)}d`, color: "#dc2626", bg: "#fee2e2" };
  if (diffDays === 0) return { key: "due", label: "Due today", color: "#d97706", bg: "#fef3c7" };
  if (diffDays <= 15) return { key: "soon", label: `${diffDays}d left`, color: "#d97706", bg: "#fef3c7" };
  return { key: "active", label: "Active", color: "#16a34a", bg: "#dcfce7" };
}

function fmtCost(amount, currency) {
  if (currency === "USD") {
    return `$${Number(amount || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  }
  return fmtCurrency(amount || 0);
}

function employeeOptions(users) {
  return (users || [])
    .filter((u) => u.role !== "client")
    .sort((a, b) => (a.isActive === false) - (b.isActive === false) || a.name.localeCompare(b.name));
}

function SubscriptionModal({ initial, isRenew, users, onClose, onSaved }) {
  const editing = Boolean(initial?._id);
  const defaultStart = isRenew ? (dateInput(initial?.renewalDate) || today()) : (dateInput(initial?.startDate) || today());
  const defaultCycle = initial?.billingCycle || "monthly";
  const defaultRenewal = isRenew
    ? addCycleDate(defaultStart, defaultCycle)
    : (dateInput(initial?.renewalDate) || addCycleDate(defaultStart, defaultCycle));

  const [form, setForm] = useState({
    category: initial?.category || "ai_tool",
    toolName: initial?.toolName || "",
    provider: initial?.provider || "",
    planName: initial?.planName || "",
    billingCycle: defaultCycle,
    amount: initial?.amount !== undefined ? String(initial.amount) : "",
    currency: initial?.currency || "INR",
    startDate: defaultStart,
    renewalDate: defaultRenewal,
    autoRenew: Boolean(initial?.autoRenew),
    accountEmail: initial?.accountEmail || "",
    assignedTo: initial?.assignedTo?._id || initial?.assignedTo || "",
    paymentMode: initial?.paymentMode || "Company Card",
    status: isRenew ? "active" : (initial?.status || "active"),
    notes: initial?.notes || "",
  });
  const [renewalTouched, setRenewalTouched] = useState(Boolean(editing || isRenew));
  const [saving, setSaving] = useState(false);

  const meta = CATEGORIES[form.category] || CATEGORIES.ai_tool;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const onCycleOrStartChange = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (!renewalTouched) {
        next.renewalDate = addCycleDate(next.startDate, next.billingCycle);
      }
      return next;
    });
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        amount: Number(form.amount),
      };
      const { data } = editing
        ? await API.put(`/subscriptions/${initial._id}`, payload)
        : await API.post("/subscriptions", payload);
      toast.success(data.message);
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't save subscription");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      onClose={onClose}
      title={isRenew ? "Renew Subscription" : editing ? "Edit Subscription" : "Add Tool / Server Subscription"}
      subtitle={isRenew ? "Update the renewal date for the next billing cycle" : "Track active tools, servers, AI plans, domains & renewal dates"}
      maxWidth={580}
    >
      <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 13 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 7 }}>
          {Object.entries(CATEGORIES).map(([key, cat]) => {
            const active = form.category === key;
            const Icon = cat.Icon;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setForm((f) => ({ ...f, category: key }))}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  padding: "8px 9px",
                  borderRadius: 10,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  fontSize: 12,
                  fontWeight: active ? 700 : 600,
                  border: `1.5px solid ${active ? cat.color : T.border}`,
                  background: active ? cat.bg : "#fff",
                  color: active ? cat.color : T.textSecondary,
                }}
              >
                <Icon size={13.5} /> {cat.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <FormField label="Tool / Service Name" required>
            <input className="inp" style={baseInpNoIcon} value={form.toolName} onChange={set("toolName")} placeholder={meta.ph} required />
          </FormField>
          <FormField label="Provider / Vendor">
            <input className="inp" style={baseInpNoIcon} value={form.provider} onChange={set("provider")} placeholder="e.g. OpenAI, AWS, Hostinger, GoDaddy" />
          </FormField>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
          <FormField label="Plan / Tier">
            <input className="inp" style={baseInpNoIcon} value={form.planName} onChange={set("planName")} placeholder="e.g. Pro, Team, 4GB VPS" />
          </FormField>
          <FormField label="Billing Cycle">
            <select className="inp" style={{ ...baseInpNoIcon, appearance: "auto" }} value={form.billingCycle} onChange={(e) => onCycleOrStartChange("billingCycle", e.target.value)}>
              {CYCLES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </FormField>
          <FormField label="Cost" required>
            <div style={{ display: "flex", gap: 6 }}>
              <select className="inp" style={{ ...baseInpNoIcon, width: 70, padding: "0 6px", appearance: "auto" }} value={form.currency} onChange={set("currency")}>
                <option value="INR">₹</option>
                <option value="USD">$</option>
              </select>
              <input className="inp" type="number" min="0" step="0.01" style={{ ...baseInpNoIcon, flex: 1 }} value={form.amount} onChange={set("amount")} placeholder="0" required />
            </div>
          </FormField>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
          <FormField label="Start / Last Paid Date" required>
            <DateInput className="inp" style={baseInpNoIcon} value={form.startDate} onChange={(e) => onCycleOrStartChange("startDate", e.target.value)} required />
          </FormField>
          <FormField label="Next Renewal Date" required>
            <DateInput
              className="inp"
              style={baseInpNoIcon}
              value={form.renewalDate}
              onChange={(e) => { setRenewalTouched(true); set("renewalDate")(e); }}
              required
            />
          </FormField>
          <FormField label="Status">
            <select className="inp" style={{ ...baseInpNoIcon, appearance: "auto" }} value={form.status} onChange={set("status")}>
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </FormField>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <FormField label="Account Email / Login ID">
            <input className="inp" style={baseInpNoIcon} value={form.accountEmail} onChange={set("accountEmail")} placeholder="e.g. tech@cybertricksmedia.com" />
          </FormField>
          <FormField label="Managed By / Owner">
            <select className="inp" style={{ ...baseInpNoIcon, appearance: "auto" }} value={form.assignedTo} onChange={set("assignedTo")}>
              <option value="">Company / Shared</option>
              {employeeOptions(users).map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name}{u.empCode ? ` · ${u.empCode}` : ""}{u.isActive === false ? " (inactive)" : ""}
                </option>
              ))}
            </select>
          </FormField>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, alignItems: "end" }}>
          <FormField label="Payment Mode">
            <select className="inp" style={{ ...baseInpNoIcon, appearance: "auto" }} value={form.paymentMode} onChange={set("paymentMode")}>
              {PAYMENT_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </FormField>
          <label style={{ display: "flex", alignItems: "center", gap: 8, height: 38, padding: "0 12px", borderRadius: 9, border: `1px solid ${T.border}`, cursor: "pointer", fontSize: 13, color: T.textPrimary, fontWeight: 500 }}>
            <input type="checkbox" checked={form.autoRenew} onChange={(e) => setForm((f) => ({ ...f, autoRenew: e.target.checked }))} />
            Auto-Renewal Enabled
          </label>
        </div>

        <FormField label="Notes">
          <input className="inp" style={baseInpNoIcon} value={form.notes} onChange={set("notes")} placeholder="Server IP, seats count, billing remarks, etc." />
        </FormField>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
          <button type="button" style={btn()} onClick={onClose}>Cancel</button>
          <button type="submit" style={btn("primary")} disabled={saving}>
            {saving ? "Saving…" : isRenew ? "Confirm Renewal" : editing ? "Save Changes" : "Save Subscription"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function SubscriptionsSection({ users }) {
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [catFilter, setCatFilter] = useState(ALL);
  const [statusFilter, setStatusFilter] = useState(ALL);
  const [dueOnly, setDueOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [modalState, setModalState] = useState(null); // { initial, isRenew }
  const [deleteItem, setDeleteItem] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await API.get("/subscriptions");
      setSubscriptions(data.subscriptions || []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't load subscriptions");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const summary = useMemo(() => {
    let activeCount = 0;
    let inrTotal = 0;
    let usdTotal = 0;
    let dueCount = 0;
    let serverAiCount = 0;

    subscriptions.forEach((s) => {
      if (s.status === "active") {
        activeCount += 1;
        if (s.currency === "USD") usdTotal += Number(s.amount) || 0;
        else inrTotal += Number(s.amount) || 0;
      }
      if (s.category === "server" || s.category === "ai_tool") {
        serverAiCount += 1;
      }
      const st = renewalBadge(s);
      if (st.key === "overdue" || st.key === "due" || st.key === "soon") {
        dueCount += 1;
      }
    });

    return { activeCount, inrTotal, usdTotal, dueCount, serverAiCount };
  }, [subscriptions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return subscriptions.filter((s) => {
      if (catFilter !== ALL && s.category !== catFilter) return false;
      if (statusFilter !== ALL && s.status !== statusFilter) return false;
      if (dueOnly) {
        const st = renewalBadge(s);
        if (st.key !== "overdue" && st.key !== "due" && st.key !== "soon") return false;
      }
      if (!q) return true;
      return [
        s.toolName,
        s.provider,
        s.planName,
        s.accountEmail,
        s.paymentMode,
        s.assignedTo?.name,
        s.notes,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [subscriptions, catFilter, statusFilter, dueOnly, query]);

  const confirmDelete = async () => {
    if (!deleteItem) return;
    setDeleting(true);
    try {
      const { data } = await API.delete(`/subscriptions/${deleteItem._id}`);
      toast.success(data.message);
      setDeleteItem(null);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't delete subscription");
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
            Subscriptions &amp; Renewals
          </h2>
          <p style={{ fontSize: 12.5, color: T.textMuted, marginTop: 3 }}>
            Track running AI tools, servers, domains, and SaaS subscriptions with upcoming renewal dates
          </p>
        </div>
        <button type="button" style={btn("primary")} onClick={() => setModalState({ initial: null, isRenew: false })}>
          <Plus size={15} strokeWidth={2.5} /> Add Subscription
        </button>
      </div>

      {/* Summary Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))", gap: 12, marginBottom: 18 }}>
        <div style={{ background: "#fff", border: `1px solid ${T.border}`, borderRadius: 14, padding: "14px 16px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#16a34a", textTransform: "uppercase", letterSpacing: ".06em" }}>Active Tools</span>
            <CheckCircle2 size={15} color="#16a34a" />
          </div>
          <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 22, fontWeight: 700, color: T.textPrimary, marginTop: 6 }}>
            {summary.activeCount}
          </div>
          <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 2 }}>{subscriptions.length} total recorded</div>
        </div>

        <div style={{ background: "#fff", border: `1px solid ${T.border}`, borderRadius: 14, padding: "14px 16px" }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: ".06em" }}>
            Active Subscription Cost
          </div>
          <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 22, fontWeight: 700, color: T.textPrimary, marginTop: 6 }}>
            {fmtCurrency(summary.inrTotal)}
          </div>
          <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 2 }}>
            {summary.usdTotal > 0 ? `+ $${summary.usdTotal.toLocaleString("en-US")} USD tools` : "Across active plans"}
          </div>
        </div>

        <div style={{ background: "#fff", border: `1px solid ${T.border}`, borderRadius: 14, padding: "14px 16px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#7c3aed", textTransform: "uppercase", letterSpacing: ".06em" }}>Server &amp; AI Tools</span>
            <Server size={15} color="#7c3aed" />
          </div>
          <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 22, fontWeight: 700, color: T.textPrimary, marginTop: 6 }}>
            {summary.serverAiCount}
          </div>
          <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 2 }}>Infrastructure &amp; AI</div>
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
            <span style={{ fontSize: 11, fontWeight: 700, color: "#d97706", textTransform: "uppercase", letterSpacing: ".06em" }}>Renewal Due (≤15d)</span>
            <AlertTriangle size={15} color="#d97706" />
          </div>
          <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 22, fontWeight: 700, color: T.textPrimary, marginTop: 6 }}>
            {summary.dueCount}
          </div>
          <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 2 }}>
            {dueOnly ? "Showing due only (click to clear)" : "Click to filter upcoming / overdue"}
          </div>
        </button>
      </div>

      {/* Filters + Search */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {[
            { id: ALL, label: "All" },
            ...Object.entries(CATEGORIES).map(([id, c]) => ({ id, label: c.label })),
          ].map((pill) => {
            const active = catFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setCatFilter(pill.id)}
                style={{
                  padding: "6px 12px",
                  borderRadius: 999,
                  fontSize: 12,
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

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <select
            className="inp"
            style={{ ...baseInpNoIcon, width: 120, height: 36, fontSize: 12.5, appearance: "auto" }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value={ALL}>All Status</option>
            {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>

          <div style={{ position: "relative", minWidth: 220 }}>
            <Search size={14} color={T.textMuted} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }} />
            <input
              className="inp"
              style={{ ...baseInpNoIcon, paddingLeft: 32, height: 36, fontSize: 12.5 }}
              placeholder="Search tool, provider, email…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div style={{ background: "#fff", border: `1px solid ${T.border}`, borderRadius: 16, overflow: "hidden" }}>
        {loading ? (
          <div style={{ padding: 48, textAlign: "center", color: T.textMuted, fontSize: 13 }}>Loading subscriptions…</div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: "64px 20px", textAlign: "center" }}>
            <Layers size={42} strokeWidth={1.2} color={T.textMuted} style={{ margin: "0 auto 12px", display: "block" }} />
            <p style={{ fontFamily: "'Syne', sans-serif", fontSize: 16, color: T.textSecondary }}>No subscriptions recorded yet</p>
            <p style={{ fontSize: 12.5, color: T.textMuted, marginTop: 4 }}>
              Add your server, AI tool, domain, or SaaS subscriptions with &ldquo;Add Subscription&rdquo;.
            </p>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ background: "#f8fafc" }}>
                  <th style={th}>Tool / Service</th>
                  <th style={th}>Account &amp; Owner</th>
                  <th style={th}>Cost &amp; Cycle</th>
                  <th style={th}>Renewal Date</th>
                  <th style={th}>Status</th>
                  <th style={{ ...th, textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => {
                  const meta = CATEGORIES[s.category] || CATEGORIES.other;
                  const Icon = meta.Icon;
                  const st = renewalBadge(s);
                  const cycleLabel = CYCLES.find((c) => c.id === s.billingCycle)?.label || s.billingCycle;
                  return (
                    <tr key={s._id} className="data-row">
                      <td style={td}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <div style={{ width: 34, height: 34, borderRadius: 10, background: meta.bg, display: "grid", placeItems: "center", flexShrink: 0 }}>
                            <Icon size={16} color={meta.color} />
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, color: T.textPrimary }}>{s.toolName}</div>
                            <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 1 }}>
                              <span style={{ color: meta.color, fontWeight: 600 }}>{meta.short}</span>
                              {s.provider ? ` · ${s.provider}` : ""}
                              {s.planName ? ` · ${s.planName}` : ""}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td style={td}>
                        <div style={{ fontWeight: 500, color: T.textPrimary }}>{s.accountEmail || "—"}</div>
                        <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 2 }}>
                          {s.assignedTo?.name || "Company / Shared"}
                          {s.paymentMode ? ` · ${s.paymentMode}` : ""}
                        </div>
                      </td>

                      <td style={td}>
                        <div style={{ fontWeight: 700, color: T.textPrimary }}>{fmtCost(s.amount, s.currency)}</div>
                        <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 2, display: "flex", alignItems: "center", gap: 6 }}>
                          <span>{cycleLabel}</span>
                          {s.autoRenew && (
                            <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 6px", borderRadius: 999, background: "#eff6ff", color: "#2563eb" }}>
                              Auto
                            </span>
                          )}
                        </div>
                      </td>

                      <td style={td}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5, fontWeight: 600 }}>
                          <Calendar size={13} color={T.textMuted} />
                          {fmtShortDate(s.renewalDate)}
                        </div>
                        {s.startDate && (
                          <div style={{ fontSize: 11, color: T.textMuted, marginTop: 2 }}>
                            Since {fmtShortDate(s.startDate)}
                          </div>
                        )}
                      </td>

                      <td style={td}>
                        <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 999, color: st.color, background: st.bg, whiteSpace: "nowrap" }}>
                          {st.label}
                        </span>
                      </td>

                      <td style={{ ...td, textAlign: "right" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                          <IconBtn
                            icon={RefreshCw}
                            title="Renew for next cycle"
                            onClick={() => setModalState({ initial: s, isRenew: true })}
                            color="#16a34a"
                            bg="#dcfce7"
                            hoverBg="#bbf7d0"
                          />
                          <IconBtn
                            icon={Pencil}
                            title="Edit subscription"
                            onClick={() => setModalState({ initial: s, isRenew: false })}
                            color={T.brand}
                            bg={T.brandLight}
                            hoverBg="#fde68a"
                          />
                          <IconBtn
                            icon={Trash2}
                            title="Delete subscription"
                            onClick={() => setDeleteItem(s)}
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
        <SubscriptionModal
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
          title="Delete Subscription"
          message={`Remove ${deleteItem.toolName}${deleteItem.provider ? ` (${deleteItem.provider})` : ""} from subscriptions?`}
          confirmText={deleting ? "Deleting…" : "Delete"}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteItem(null)}
        />
      )}
    </div>
  );
}
