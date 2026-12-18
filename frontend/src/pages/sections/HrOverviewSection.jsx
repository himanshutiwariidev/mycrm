import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Smartphone, Wifi, Sparkles, Server, Globe, Layers, AlertTriangle, CheckCircle2,
  Users, CalendarClock, ArrowRight, RefreshCw, Zap,
} from "lucide-react";
import API from "../../services/api";
import { T, fmtCurrency, fmtShortDate } from "./shared";

// HR Control Center Dashboard: surfaces all upcoming & overdue SIM recharges,
// WiFi / broadband bills, AI tool renewals, server / domain renewals, plus
// quick employee & leave counts.

const RECHARGE_META = {
  sim: { label: "SIM", Icon: Smartphone, color: "#0891b2", bg: "#e0f7fb" },
  wifi: { label: "WiFi", Icon: Wifi, color: "#0284c7", bg: "#e0f2fe" },
  other: { label: "Utility", Icon: Zap, color: "#7c3aed", bg: "#f1ebff" },
};

const SUB_META = {
  ai_tool: { label: "AI Tool", Icon: Sparkles, color: "#7c3aed", bg: "#f1ebff" },
  server: { label: "Server", Icon: Server, color: "#0284c7", bg: "#e0f2fe" },
  domain: { label: "Domain", Icon: Globe, color: "#0f766e", bg: "#ccfbf1" },
  saas: { label: "SaaS", Icon: Layers, color: "#2563eb", bg: "#dbeafe" },
  marketing: { label: "Marketing", Icon: Layers, color: "#f7931e", bg: "#fff4e6" },
  other: { label: "Tool", Icon: Layers, color: "#64748b", bg: "#f1f5f9" },
};

function daysUntil(dateValue) {
  if (!dateValue) return null;
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((startTarget - startToday) / 86400000);
}

function dueBadge(diffDays) {
  if (diffDays === null) return null;
  if (diffDays < 0) return { label: `Overdue ${Math.abs(diffDays)}d`, color: "#dc2626", bg: "#fee2e2" };
  if (diffDays === 0) return { label: "Due today", color: "#dc2626", bg: "#fee2e2" };
  if (diffDays <= 7) return { label: `${diffDays}d left`, color: "#d97706", bg: "#fef3c7" };
  if (diffDays <= 30) return { label: `${diffDays}d left`, color: "#0284c7", bg: "#e0f2fe" };
  return { label: "Active", color: "#16a34a", bg: "#dcfce7" };
}

function fmtSubCost(amount, currency) {
  if (currency === "USD") {
    return `$${Number(amount || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  }
  return fmtCurrency(amount || 0);
}

export default function HrOverviewSection({ users = [], leaves = [], setTab }) {
  const [recharges, setRecharges] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, sRes] = await Promise.all([
        API.get("/recharges").catch(() => ({ data: { recharges: [] } })),
        API.get("/subscriptions").catch(() => ({ data: { subscriptions: [] } })),
      ]);
      setRecharges(rRes.data?.recharges || []);
      setSubscriptions(sRes.data?.subscriptions || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const stats = useMemo(() => {
    const activeEmployees = users.filter((u) => u.role !== "client" && u.isActive !== false).length;
    const pendingLeaves = leaves.filter((l) => l.status === "pending").length;

    const dueRecharges = recharges
      .map((r) => ({ ...r, diff: daysUntil(r.validTill) }))
      .filter((r) => r.diff !== null && r.diff <= 15)
      .sort((a, b) => a.diff - b.diff);

    const simDue = dueRecharges.filter((r) => r.type === "sim").length;
    const wifiDue = dueRecharges.filter((r) => r.type === "wifi").length;

    const dueSubscriptions = subscriptions
      .filter((s) => s.status === "active")
      .map((s) => ({ ...s, diff: daysUntil(s.renewalDate) }))
      .filter((s) => s.diff !== null && s.diff <= 30)
      .sort((a, b) => a.diff - b.diff);

    const aiDue = dueSubscriptions.filter((s) => s.category === "ai_tool").length;
    const serverDomainDue = dueSubscriptions.filter((s) => s.category === "server" || s.category === "domain").length;
    const otherSubDue = dueSubscriptions.filter((s) => !["ai_tool", "server", "domain"].includes(s.category)).length;

    return {
      activeEmployees,
      pendingLeaves,
      dueRecharges,
      simDue,
      wifiDue,
      dueSubscriptions,
      aiDue,
      serverDomainDue,
      otherSubDue,
    };
  }, [users, leaves, recharges, subscriptions]);

  const kpiCard = (title, value, sub, Icon, color, bg, onClick) => (
    <button
      type="button"
      onClick={onClick}
      className="card"
      style={{
        textAlign: "left",
        cursor: "pointer",
        fontFamily: "inherit",
        background: "#fff",
        border: `1px solid ${T.border}`,
        borderRadius: 15,
        padding: "16px 18px",
        display: "flex",
        flexDirection: "column",
        gap: 8,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: ".06em" }}>
          {title}
        </span>
        <div style={{ width: 30, height: 30, borderRadius: 9, background: bg, display: "grid", placeItems: "center" }}>
          <Icon size={15} color={color} />
        </div>
      </div>
      <div style={{ fontFamily: "'Syne', sans-serif", fontSize: 24, fontWeight: 700, color: T.textPrimary, lineHeight: 1 }}>
        {value}
      </div>
      <div style={{ fontSize: 11.5, color: value > 0 && color !== "#16a34a" ? color : T.textMuted, fontWeight: 500 }}>
        {sub}
      </div>
    </button>
  );

  return (
    <div className="fade-up" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 20, color: T.textPrimary }}>
            HR Dashboard
          </h2>
          <p style={{ fontSize: 12.5, color: T.textMuted, marginTop: 3 }}>
            Upcoming SIM &amp; WiFi recharges, AI tool &amp; server renewals, and team overview
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "8px 14px",
            borderRadius: 9,
            border: `1px solid ${T.border}`,
            background: "#fff",
            color: T.textSecondary,
            fontSize: 12.5,
            fontWeight: 600,
            cursor: "pointer",
            fontFamily: "inherit",
          }}
        >
          <RefreshCw size={13.5} /> Refresh
        </button>
      </div>

      {/* Top KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 12 }}>
        {kpiCard(
          "SIM Recharge Due",
          stats.simDue,
          stats.simDue > 0 ? "Expiring within 15 days" : "All SIMs active",
          Smartphone,
          stats.simDue > 0 ? "#d97706" : "#0891b2",
          stats.simDue > 0 ? "#fef3c7" : "#e0f7fb",
          () => setTab("recharges")
        )}
        {kpiCard(
          "WiFi / Broadband Due",
          stats.wifiDue,
          stats.wifiDue > 0 ? "Bills due within 15 days" : "All WiFi active",
          Wifi,
          stats.wifiDue > 0 ? "#dc2626" : "#0284c7",
          stats.wifiDue > 0 ? "#fee2e2" : "#e0f2fe",
          () => setTab("recharges")
        )}
        {kpiCard(
          "AI Tools Due",
          stats.aiDue,
          stats.aiDue > 0 ? "Renewing within 30 days" : "No AI renewals due",
          Sparkles,
          stats.aiDue > 0 ? "#7c3aed" : "#16a34a",
          stats.aiDue > 0 ? "#f1ebff" : "#dcfce7",
          () => setTab("subscriptions")
        )}
        {kpiCard(
          "Server & Domain Due",
          stats.serverDomainDue,
          stats.serverDomainDue > 0 ? "Renewing within 30 days" : "Servers & domains safe",
          Server,
          stats.serverDomainDue > 0 ? "#dc2626" : "#0f766e",
          stats.serverDomainDue > 0 ? "#fee2e2" : "#ccfbf1",
          () => setTab("subscriptions")
        )}
        {kpiCard(
          "Active Employees",
          stats.activeEmployees,
          `${stats.pendingLeaves} pending leave${stats.pendingLeaves !== 1 ? "s" : ""}`,
          Users,
          "#db2777",
          "#fce7f3",
          () => setTab("users") // the Attendance tab is switched off for now
        )}
      </div>

      {/* Due Lists: Recharges + Subscriptions */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16 }}>
        {/* Left: Recharges Due */}
        <div style={{ background: "#fff", border: `1px solid ${T.border}`, borderRadius: 16, overflow: "hidden", display: "flex", flexDirection: "column" }}>
          <div style={{ padding: "14px 18px", borderBottom: `1px solid ${T.border}`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <AlertTriangle size={16} color="#d97706" />
              <div>
                <h3 style={{ fontFamily: "'Syne', sans-serif", fontSize: 15, fontWeight: 700, color: T.textPrimary }}>
                  SIM &amp; WiFi Recharges Due
                </h3>
                <p style={{ fontSize: 11.5, color: T.textMuted }}>Expired or due within 15 days</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTab("recharges")}
              style={{ display: "inline-flex", alignItems: "center", gap: 4, border: "none", background: "transparent", color: T.brand, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}
            >
              Manage <ArrowRight size={13} />
            </button>
          </div>

          <div style={{ padding: 12, flex: 1 }}>
            {loading ? (
              <div style={{ padding: 32, textAlign: "center", color: T.textMuted, fontSize: 13 }}>Loading…</div>
            ) : stats.dueRecharges.length === 0 ? (
              <div style={{ padding: "36px 16px", textAlign: "center" }}>
                <CheckCircle2 size={32} color="#16a34a" style={{ margin: "0 auto 8px", display: "block" }} />
                <p style={{ fontSize: 13.5, fontWeight: 600, color: T.textPrimary }}>All SIM &amp; WiFi recharges are up to date</p>
                <p style={{ fontSize: 12, color: T.textMuted, marginTop: 3 }}>Nothing expiring in the next 15 days.</p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {stats.dueRecharges.map((r) => {
                  const meta = RECHARGE_META[r.type] || RECHARGE_META.other;
                  const Icon = meta.Icon;
                  const badge = dueBadge(r.diff);
                  return (
                    <div
                      key={r._id}
                      onClick={() => setTab("recharges")}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        padding: "10px 12px",
                        borderRadius: 12,
                        border: `1px solid ${T.borderLight}`,
                        background: "#fafbfd",
                        cursor: "pointer",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                        <div style={{ width: 34, height: 34, borderRadius: 9, background: meta.bg, display: "grid", placeItems: "center", flexShrink: 0 }}>
                          <Icon size={16} color={meta.color} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 13, color: T.textPrimary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {r.numberOrId}
                          </div>
                          <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 1 }}>
                            <span style={{ color: meta.color, fontWeight: 600 }}>{meta.label}</span>
                            {r.provider ? ` · ${r.provider}` : ""}
                            {r.assignedTo?.name ? ` · ${r.assignedTo.name}` : r.location ? ` · ${r.location}` : ""}
                          </div>
                        </div>
                      </div>
                      <div style={{ textAlign: "right", flexShrink: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 13, color: T.textPrimary }}>{fmtCurrency(r.amount)}</div>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                          <span style={{ fontSize: 11, color: T.textMuted }}>{fmtShortDate(r.validTill)}</span>
                          {badge && (
                            <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 999, color: badge.color, background: badge.bg }}>
                              {badge.label}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Tool, Server & AI Subscriptions Due */}
        <div style={{ background: "#fff", border: `1px solid ${T.border}`, borderRadius: 16, overflow: "hidden", display: "flex", flexDirection: "column" }}>
          <div style={{ padding: "14px 18px", borderBottom: `1px solid ${T.border}`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <CalendarClock size={16} color="#7c3aed" />
              <div>
                <h3 style={{ fontFamily: "'Syne', sans-serif", fontSize: 15, fontWeight: 700, color: T.textPrimary }}>
                  AI Tools, Servers &amp; SaaS Due
                </h3>
                <p style={{ fontSize: 11.5, color: T.textMuted }}>Overdue or renewing within 30 days</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTab("subscriptions")}
              style={{ display: "inline-flex", alignItems: "center", gap: 4, border: "none", background: "transparent", color: T.brand, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}
            >
              Manage <ArrowRight size={13} />
            </button>
          </div>

          <div style={{ padding: 12, flex: 1 }}>
            {loading ? (
              <div style={{ padding: 32, textAlign: "center", color: T.textMuted, fontSize: 13 }}>Loading…</div>
            ) : stats.dueSubscriptions.length === 0 ? (
              <div style={{ padding: "36px 16px", textAlign: "center" }}>
                <CheckCircle2 size={32} color="#16a34a" style={{ margin: "0 auto 8px", display: "block" }} />
                <p style={{ fontSize: 13.5, fontWeight: 600, color: T.textPrimary }}>No tool or server renewals due soon</p>
                <p style={{ fontSize: 12, color: T.textMuted, marginTop: 3 }}>Nothing renewing in the next 30 days.</p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {stats.dueSubscriptions.map((s) => {
                  const meta = SUB_META[s.category] || SUB_META.other;
                  const Icon = meta.Icon;
                  const badge = dueBadge(s.diff);
                  return (
                    <div
                      key={s._id}
                      onClick={() => setTab("subscriptions")}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        padding: "10px 12px",
                        borderRadius: 12,
                        border: `1px solid ${T.borderLight}`,
                        background: "#fafbfd",
                        cursor: "pointer",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                        <div style={{ width: 34, height: 34, borderRadius: 9, background: meta.bg, display: "grid", placeItems: "center", flexShrink: 0 }}>
                          <Icon size={16} color={meta.color} />
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 13, color: T.textPrimary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {s.toolName}
                          </div>
                          <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            <span style={{ color: meta.color, fontWeight: 600 }}>{meta.label}</span>
                            {s.provider ? ` · ${s.provider}` : ""}
                            {s.accountEmail ? ` · ${s.accountEmail}` : ""}
                          </div>
                        </div>
                      </div>
                      <div style={{ textAlign: "right", flexShrink: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 13, color: T.textPrimary }}>{fmtSubCost(s.amount, s.currency)}</div>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                          <span style={{ fontSize: 11, color: T.textMuted }}>{fmtShortDate(s.renewalDate)}</span>
                          {badge && (
                            <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 999, color: badge.color, background: badge.bg }}>
                              {badge.label}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
