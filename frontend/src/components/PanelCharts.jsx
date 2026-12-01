import React from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

// Charts for the sales person, sales manager and telecaller panels.

const INK = "#0f172a";
const GRID = "#eef0f4";
const AXIS = { fontSize: 11, fill: "#94a3b8" };

/** ₹ in Indian short units for axes: 3L, 50K, 1.2Cr. */
const shortINR = (v) => {
  const n = Math.abs(Number(v) || 0);
  if (n >= 1e7) return `₹${+(v / 1e7).toFixed(1)}Cr`;
  if (n >= 1e5) return `₹${+(v / 1e5).toFixed(1)}L`;
  if (n >= 1e3) return `₹${+(v / 1e3).toFixed(0)}K`;
  return `₹${Math.round(v || 0)}`;
};
const fullINR = (v) => `₹${Math.round(v || 0).toLocaleString("en-IN")}`;

function DarkTooltip({ active, payload, label, money }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: INK, color: "#fff", borderRadius: 10, padding: "8px 11px", fontSize: 12, boxShadow: "0 10px 24px rgba(0,0,0,.2)" }}>
      {label && <div style={{ fontWeight: 700, marginBottom: 4 }}>{label}</div>}
      {payload.map((p) => (
        <div key={p.dataKey || p.name} style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ width: 8, height: 8, borderRadius: 99, background: p.color || p.payload?.fill }} />
          {p.name}: <strong>{money ? fullINR(p.value) : p.value}</strong>
        </div>
      ))}
    </div>
  );
}

/** Card wrapper used by every chart here. */
export function ChartBox({ title, subtitle, children, height = 240, right }) {
  return (
    <div className="pc-box" style={{ background: "#fff", border: "1px solid #e8eaf0", borderRadius: 18, padding: "16px 18px", minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 10 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 15, color: INK }}>{title}</div>
          {subtitle && <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>{subtitle}</div>}
        </div>
        {right}
      </div>
      <div style={{ height }}>{children}</div>
    </div>
  );
}

/**
 * Grouped bars: data [{ label, a, b }], series [{ key, name, color }].
 * `money` formats the axis / tooltip as ₹.
 */
export function GroupedBars({ data, series, money = false, stacked = false }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 6, right: 6, left: money ? 4 : -10, bottom: 0 }} barCategoryGap="26%" barGap={3}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} interval={0} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} tickFormatter={money ? shortINR : undefined} width={money ? 52 : 46} />
        <Tooltip cursor={{ fill: "rgba(15,23,42,.04)" }} content={<DarkTooltip money={money} />} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} stackId={stacked ? "s" : undefined}
            radius={stacked ? (i === series.length - 1 ? [6, 6, 0, 0] : [0, 0, 0, 0]) : [6, 6, 0, 0]} maxBarSize={34} isAnimationActive={false} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Donut with a centre total and a legend: items [{ name, value, color }]. */
export function Donut({ items, centerLabel = "Total", money = false }) {
  const shown = items.filter((i) => i.value > 0);
  const total = shown.reduce((s, i) => s + i.value, 0);
  const fmt = (v) => (money ? shortINR(v) : v);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, height: "100%", flexWrap: "wrap" }}>
      <div style={{ position: "relative", width: 168, height: 168, flexShrink: 0, margin: "0 auto" }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={total ? shown : [{ name: "none", value: 1, color: "#eef0f4" }]} dataKey="value" nameKey="name"
              innerRadius={56} outerRadius={80} paddingAngle={total && shown.length > 1 ? 2 : 0} stroke="none" isAnimationActive={false}>
              {(total ? shown : [{ color: "#eef0f4" }]).map((d, i) => <Cell key={i} fill={d.color} />)}
            </Pie>
            {total > 0 && <Tooltip content={<DarkTooltip money={money} />} />}
          </PieChart>
        </ResponsiveContainer>
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center", pointerEvents: "none" }}>
          <div>
            <div style={{ fontSize: 20, fontWeight: 800, color: INK }}>{fmt(total)}</div>
            <div style={{ fontSize: 11, color: "#94a3b8" }}>{centerLabel}</div>
          </div>
        </div>
      </div>
      <div style={{ flex: 1, minWidth: 150, display: "grid", gap: 7 }}>
        {items.map((i) => (
          <div key={i.name} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
            <span style={{ width: 9, height: 9, borderRadius: 99, background: i.color, flexShrink: 0 }} />
            <span style={{ color: "#475569", flex: 1, minWidth: 0 }}>{i.name}</span>
            <strong style={{ color: INK }}>{fmt(i.value)}</strong>
            <span style={{ color: "#94a3b8", width: 36, textAlign: "right" }}>{total ? Math.round((i.value / total) * 100) : 0}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Two-column chart row that stacks on narrow screens. */
export function ChartRow({ children, cols = "minmax(0, 3fr) minmax(0, 2fr)" }) {
  return <div className="pc-row" style={{ display: "grid", gridTemplateColumns: cols, gap: 18, marginTop: 18 }}>{children}</div>;
}
