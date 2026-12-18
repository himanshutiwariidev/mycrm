import React, { useEffect, useState } from "react";
import {
  BadgeIndianRupee, CalendarDays, CircleAlert, Clock, Database, FileText, Handshake, MapPin, PackageCheck,
  RefreshCw, Target, TrendingUp, UserPlus, Users, Wallet, CalendarCheck, ChartColumnBig, PieChart as PieIcon, ArrowRight,
} from "lucide-react";
import API from "../../services/api";
import { T } from "./shared";
import { fmtINR } from "./dashboardFormat";
import { CardTitle, Change, Hero, MetricCard, Sparkline } from "./DashboardSection";
import { Donut, GroupedBars } from "../../components/PanelCharts";
import "./DashboardSection.css";

// The sales person's and sales manager's dashboards in the same design as the
// super admin dashboard (DashboardSection): hero cards with sparklines, chart
// row, metric cards and quick stats.

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const changeOf = (series, key) => {
  if (!series || series.length < 2) return 0;
  const last = series[series.length - 1][key] || 0;
  const prev = series[series.length - 2][key] || 0;
  return prev ? Math.round(((last - prev) / prev) * 100) : last ? 100 : 0;
};
const spark = (series, key) => (series || []).map((m) => ({ value: m[key] || 0 }));
const pctChange = (cur, prev) => (prev ? Math.round(((cur - prev) / prev) * 100) : cur ? 100 : 0);

const CLIENT_STATUS_META = [
  { key: "open", name: "Open leads", color: "#2563eb" },
  { key: "converted", name: "Converted", color: "#16a34a" },
  { key: "cold", name: "Cold", color: "#7c3aed" },
  { key: "ni", name: "Not interested", color: "#dc2626" },
];

function Header({ title, subtitle, right }) {
  return (
    <div className="sad-header">
      <div className="sad-title">
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      <div className="sad-header-actions">{right}</div>
    </div>
  );
}

function ChartCard({ Icon, color, bg, title, pill, children }) {
  return (
    <div className="sad-card sad-chart-card">
      <div className="sad-card-head">
        <CardTitle Icon={Icon} color={color} bg={bg}>{title}</CardTitle>
        {pill && <span className="sad-pill">{pill}</span>}
      </div>
      <div className="sad-chart-body">{children}</div>
    </div>
  );
}

function QuickStats({ title = "Quick Stats", items, note }) {
  return (
    <div className="sad-card sad-quick">
      <CardTitle Icon={Database} color="#f59e0b" bg="#ffe9c7">{title}</CardTitle>
      <div className="sad-quick-grid">
        {items.map((it) => (
          <div key={it.label} className="sad-quick-item">
            <it.Icon size={22} color={it.color} strokeWidth={2} style={{ margin: "0 auto" }} />
            <div className="sad-quick-label" title={it.label}>{it.label}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: it.valueColor || T.textPrimary, marginTop: 2 }}>{it.value}</div>
          </div>
        ))}
      </div>
      {note && <div style={{ fontSize: 10.5, color: T.textMuted, textAlign: "center" }}>{note}</div>}
    </div>
  );
}

function RefreshBtn({ onClick, loading }) {
  return (
    <button type="button" className="sad-link" onClick={onClick} disabled={loading}>
      <RefreshCw size={13} style={loading ? { animation: "spin 1s linear infinite" } : undefined} /> Refresh
    </button>
  );
}

/** Sales person (or one person's book seen by the manager). */
// `period` = { label, compare } when the dashboard's date filter is on (the
// server then sends data.period); without it everything is "this month".
export function SalesPersonTop({ data, title, subtitle, onRefresh, loading, showTarget, filter, period }) {
  const s = data.summary;
  const trend = data.trend || [];
  const thisMonth = trend[trend.length - 1] || { booked: 0, collected: 0 };
  const p = period && data.period ? data.period : null;
  const shown = p
    ? { label: period.label, compare: period.compare, collected: p.collected, booked: p.booked,
        collectedChange: pctChange(p.collected, p.prevCollected), bookedChange: pctChange(p.booked, p.prevBooked) }
    : { label: "This Month", compare: "from last month", collected: thisMonth.collected, booked: thisMonth.booked,
        collectedChange: changeOf(trend, "collected"), bookedChange: changeOf(trend, "booked") };
  const [target, setTarget] = useState(null);
  useEffect(() => {
    if (!showTarget) return undefined;
    let alive = true;
    API.get("/targets/mine").then(({ data: res }) => { if (alive) setTarget(res); }).catch(() => {});
    return () => { alive = false; };
  }, [showTarget]);
  const tVal = target?.target?.value || 0;
  const tPct = tVal ? Math.round(((target?.booked || 0) / tVal) * 100) : 0;
  const deliveredPct = s.totalDeliverables ? Math.round((s.completedDeliverables / s.totalDeliverables) * 100) : 0;

  return (
    <div className="sad-screen sad-free" style={{ marginBottom: 18 }}>
      <Header title={title} subtitle={subtitle} right={<>{filter}<RefreshBtn onClick={onRefresh} loading={loading} /></>} />

      <div className="sad-row sad-row-hero">
        <Hero
          tone="green" Icon={BadgeIndianRupee} iconColor="#16a34a" iconBg="#d3f5df"
          label="Collected" sub={shown.label} value={fmtINR(shown.collected)}
          meta={<Change percent={shown.collectedChange} compare={shown.compare} />}
          art={<Sparkline data={spark(trend, "collected")} color="#16a34a" id="spCollectedSpark" width={124} height={52} />}
        />
        <Hero
          tone="blue" Icon={RefreshCw} iconColor="#2563eb" iconBg="#d9e6fd"
          label={p ? `Renewals Due (${period.label})` : `Renewals Due (${s.renewalSoonDays} days)`} value={fmtINR(s.renewalsSoonAmount)}
          meta={<div className="sad-hero-meta"><CalendarDays size={13} color="#2563eb" /> {plural(s.renewalsSoonCount, "Renewal")}{s.overdueRenewalCount ? ` · ${s.overdueRenewalCount} overdue` : ""}</div>}
          art={<Clock size={36} color="#93b4f5" strokeWidth={1.6} />}
        />
        <Hero
          tone="orange" Icon={Wallet} iconColor="#ea580c" iconBg="#ffe2c7"
          label={p ? `Balance Due (${period.label})` : "Balance Payment Due"} value={fmtINR(s.totalBalanceDue)}
          meta={<div className="sad-hero-meta"><Users size={13} color="#ea580c" /> {s.overdueBalanceCount ? `${s.overdueBalanceCount} overdue` : "Nothing overdue"}</div>}
          art={<CircleAlert size={36} color="#f59e5b" strokeWidth={1.8} />}
        />
      </div>

      <div className="sad-row sad-row-charts">
        <ChartCard Icon={ChartColumnBig} color="#2563eb" bg="#e8efff" title="Sales Trend" pill="Last 6 Months">
          <GroupedBars money data={trend} series={[{ key: "booked", name: "Booked", color: "#f7931e" }, { key: "collected", name: "Collected", color: "#16a34a" }]} />
        </ChartCard>
        <ChartCard Icon={PieIcon} color="#7c3aed" bg="#f1ebff" title={p ? "Clients Added by Status" : "Clients by Status"} pill={plural(s.totalClients, "Client")}>
          <Donut centerLabel="Clients" items={CLIENT_STATUS_META.map((m) => ({ name: m.name, value: data.clientStatus?.[m.key] || 0, color: m.color }))} />
        </ChartCard>
      </div>

      <div className="sad-row sad-row-3">
        <MetricCard
          Icon={TrendingUp} iconColor="#ea580c" iconBg="#ffedd5" label={`Sales Booked (${shown.label})`} value={fmtINR(shown.booked)}
          change={<Change percent={shown.bookedChange} compare={shown.compare} />}
          sparkline={<Sparkline data={spark(trend, "booked")} color="#f7931e" id="spBookedSpark" width={130} height={50} />}
        />
        {showTarget ? (
          <MetricCard
            Icon={Target} iconColor="#7c3aed" iconBg="#f1ebff" label="My Target (This Month)"
            value={tVal ? `${tPct}%` : "Not set"}
            change={<span style={{ fontSize: 12, color: T.textSecondary }}>{tVal ? `${fmtINR(target.booked)} of ${fmtINR(tVal)} booked` : "Your branch manager hasn't set it yet"}</span>}
            sparkline={tVal ? <Ring pct={tPct} /> : null}
          />
        ) : (
          <MetricCard
            Icon={FileText} iconColor="#2563eb" iconBg="#e8efff" label="Active Contracts" value={String(s.activeContracts)}
            change={<span style={{ fontSize: 12, color: T.textSecondary }}>{plural(s.totalClients, "client")}</span>}
          />
        )}
        <MetricCard
          Icon={PackageCheck} iconColor="#16a34a" iconBg="#dcfce7" label="Deliverables Done" value={`${s.completedDeliverables}/${s.totalDeliverables}`}
          change={<span style={{ fontSize: 12, color: T.textSecondary }}>{deliveredPct}% complete</span>}
          sparkline={<Ring pct={deliveredPct} color="#16a34a" />}
        />
      </div>

      <QuickStats items={[
        { Icon: Database, color: "#2563eb", label: p ? "Clients Added" : "Total Clients", value: s.totalClients },
        { Icon: Handshake, color: "#16a34a", label: "Converted", value: s.convertedClients },
        { Icon: FileText, color: "#ea580c", label: "Active Contracts", value: s.activeContracts },
        { Icon: UserPlus, color: "#7c3aed", label: p ? "Renewals Due" : "Renewals Soon", value: s.renewalsSoonCount },
      ]} />
    </div>
  );
}

/** Small progress ring used in metric cards. */
function Ring({ pct, color = "#7c3aed" }) {
  const p = Math.max(0, Math.min(100, pct));
  const r = 20;
  const c = 2 * Math.PI * r;
  return (
    <svg width="54" height="54" viewBox="0 0 54 54" aria-hidden="true">
      <circle cx="27" cy="27" r={r} fill="none" stroke="#eef2f6" strokeWidth="6" />
      <circle cx="27" cy="27" r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round"
        strokeDasharray={`${(p / 100) * c} ${c}`} transform="rotate(-90 27 27)" />
      <text x="27" y="31" textAnchor="middle" fontSize={pct > 100 ? 9.5 : 11} fontWeight="800" fill={T.textPrimary}>{pct > 100 ? "100+%" : `${Math.round(pct)}%`}</text>
    </svg>
  );
}

const PERSON_COLORS = ["#f7931e", "#2563eb", "#16a34a", "#7c3aed", "#db2777", "#0891b2", "#d97706", "#dc2626"];

/** Sales manager: the whole team. */
export function SalesTeamTop({ data, trend, periodLabel, periodShort, periodControl, onRefresh, loading, onOpenMeetings }) {
  const s = data.summary;
  const short = (n) => n.replace(/\s*\(.*?\)/g, "").split(" ")[0];
  const people = data.team.map((r, i) => ({ ...r, label: short(r.salesPerson.name), color: PERSON_COLORS[i % PERSON_COLORS.length] }));

  return (
    <div className="sad-screen sad-free" style={{ marginBottom: 18 }}>
      <Header
        title="Sales Team Dashboard"
        subtitle={`Welcome back! Here's your team's sales overview for ${periodLabel}.`}
        right={<>{periodControl}<RefreshBtn onClick={onRefresh} loading={loading} /></>}
      />

      {s.unassignedMeetings > 0 && (
        <button type="button" className="tc-assign-banner" style={{ marginBottom: 0 }} onClick={onOpenMeetings} data-team-unassigned>
          <UserPlus size={17} />
          <span><strong>{plural(s.unassignedMeetings, "meeting")}</strong> booked by telecallers {s.unassignedMeetings === 1 ? "is" : "are"} waiting for a sales person</span>
          <span className="tc-assign-banner-cta">Assign now →</span>
        </button>
      )}

      <div className="sad-row sad-row-hero">
        <Hero
          tone="green" Icon={BadgeIndianRupee} iconColor="#16a34a" iconBg="#d3f5df"
          label="Collected" sub={periodShort} value={fmtINR(s.collected)}
          meta={<Change percent={changeOf(trend, "collected")} compare="month on month" />}
          art={<Sparkline data={spark(trend, "collected")} color="#16a34a" id="stCollectedSpark" width={124} height={52} />}
        />
        <Hero
          tone="blue" Icon={TrendingUp} iconColor="#2563eb" iconBg="#d9e6fd"
          label="Sales Booked" sub={periodShort} value={fmtINR(s.booked)}
          meta={<Change percent={changeOf(trend, "booked")} compare="month on month" />}
          art={<Sparkline data={spark(trend, "booked")} color="#2563eb" id="stBookedSpark" width={124} height={52} />}
        />
        <Hero
          tone="orange" Icon={Wallet} iconColor="#ea580c" iconBg="#ffe2c7"
          label="Outstanding" value={fmtINR(s.outstanding)}
          meta={<div className="sad-hero-meta"><CircleAlert size={13} color="#ea580c" /> {s.overdue ? `${s.overdue} overdue` : "Nothing overdue"}</div>}
          art={<CircleAlert size={36} color="#f59e5b" strokeWidth={1.8} />}
        />
      </div>

      <div className="sad-row sad-row-charts">
        <ChartCard Icon={ChartColumnBig} color="#2563eb" bg="#e8efff" title="Booked vs Collected" pill={periodShort}>
          <GroupedBars money data={people.map((p) => ({ label: p.label, booked: p.booked, collected: p.collected }))}
            series={[{ key: "booked", name: "Booked", color: "#f7931e" }, { key: "collected", name: "Collected", color: "#16a34a" }]} />
        </ChartCard>
        <ChartCard Icon={PieIcon} color="#ea580c" bg="#ffedd5" title="Outstanding by Sales Person">
          <Donut money centerLabel="Due" items={people.map((p) => ({ name: p.label, value: p.outstanding, color: p.color }))} />
        </ChartCard>
      </div>

      <div className="sad-row sad-row-3">
        <MetricCard
          Icon={CalendarCheck} iconColor="#7c3aed" iconBg="#f1ebff" label="Client Meetings" value={`${s.meetingsUpcoming} upcoming`}
          change={<span style={{ fontSize: 12, color: T.textSecondary }}>{s.meetingsCompleted} done · {s.meetingsConverted} converted</span>}
        />
        <MetricCard
          Icon={MapPin} iconColor="#dc2626" iconBg="#fee2e2" label={`Client Visits (${periodShort})`} value={String(s.visits)}
          change={<span style={{ fontSize: 12, color: T.textSecondary }}>by {plural(s.salesPeople, "sales person")}</span>}
        />
        <div className="sad-card">
          <div className="sad-card-head" style={{ marginBottom: 4 }}>
            <CardTitle Icon={CalendarDays} color="#2563eb" bg="#e8efff">Meetings to Assign</CardTitle>
            <button type="button" className="sad-link" onClick={onOpenMeetings}>Open <ArrowRight size={13} /></button>
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, color: s.unassignedMeetings ? "#ea580c" : T.green, marginTop: 6 }}>{s.unassignedMeetings}</div>
          <div style={{ fontSize: 12, color: T.textSecondary }}>{s.unassignedMeetings ? "waiting for a sales person" : "all meetings assigned"}</div>
        </div>
      </div>

      <div className="sad-row sad-row-bottom">
        <ChartCard Icon={ChartColumnBig} color="#16a34a" bg="#dcfce7" title="Team Sales Trend" pill="Last 6 Months">
          <GroupedBars money data={trend} series={[{ key: "booked", name: "Booked", color: "#f7931e" }, { key: "collected", name: "Collected", color: "#16a34a" }]} />
        </ChartCard>
        <QuickStats items={[
          { Icon: Users, color: "#2563eb", label: "Sales People", value: s.salesPeople },
          { Icon: Database, color: "#ea580c", label: "Clients", value: s.clients },
          { Icon: Handshake, color: "#16a34a", label: "Converted", value: s.meetingsConverted },
          { Icon: MapPin, color: "#dc2626", label: "Visits", value: s.visits },
        ]} note={`Converted = meetings converted · ${periodLabel}`} />
      </div>
    </div>
  );
}
