import React, { useEffect, useState } from "react";
import { Target as TargetIcon, ChevronLeft, ChevronRight } from "lucide-react";
import API from "../services/api";
import { addMonths, currentMonthKey, monthLabel } from "../utils/taskPeriods";

const fmtINR = (v) => `₹${Math.round(v || 0).toLocaleString("en-IN")}`;

/**
 * The sales person's / sales manager's / telecaller's own monthly target
 * (set by the sales manager or super admin) and how far they've got — on their dashboard.
 */
export default function MyTargetCard() {
  const [period, setPeriod] = useState(currentMonthKey());
  const [data, setData] = useState(null);

  useEffect(() => {
    let alive = true;
    API.get("/targets/mine", { params: { period } })
      .then(({ data: res }) => { if (alive) setData(res); })
      .catch(() => { if (alive) setData({ error: true }); });
    return () => { alive = false; };
  }, [period]);

  const isSales = data?.kind === "sales";
  const target = data?.target?.value || 0;
  const done = isSales ? data?.booked || 0 : data?.meetings || 0;
  const pct = target > 0 ? Math.round((done / target) * 100) : 0;
  const left = Math.max(0, target - done);
  const color = pct >= 100 ? "#16a34a" : pct >= 60 ? "#d97706" : "#dc2626";
  const fmt = (v) => (isSales ? fmtINR(v) : `${v} meeting${v === 1 ? "" : "s"}`);

  return (
    <div data-my-target style={{ background: "#fff", border: "1px solid #e8eaf0", borderRadius: 18, padding: 18, marginBottom: 18 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: "#fff4e6", display: "grid", placeItems: "center", color: "#f7931e" }}>
            <TargetIcon size={17} />
          </div>
          <div>
            <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 15, color: "#0f172a" }}>My Target</div>
            <div style={{ fontSize: 12, color: "#94a3b8" }}>{isSales ? "Sales booked this month" : "Client meetings booked this month"}</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button type="button" onClick={() => setPeriod((p) => addMonths(p, -1))} aria-label="Previous month" style={navBtn}><ChevronLeft size={14} /></button>
          <span style={{ minWidth: 112, textAlign: "center", fontSize: 13, fontWeight: 700, color: "#0f172a" }}>{monthLabel(period, true)}</span>
          <button type="button" onClick={() => setPeriod((p) => addMonths(p, 1))} aria-label="Next month" style={navBtn}><ChevronRight size={14} /></button>
        </div>
      </div>

      {!data ? (
        <div style={{ fontSize: 13, color: "#94a3b8" }}>Loading…</div>
      ) : data.error ? (
        <div style={{ fontSize: 13, color: "#dc2626" }}>Couldn&apos;t load your target.</div>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12 }}>
            <Stat label="Target" value={target > 0 ? fmt(target) : "Not set yet"} muted={!target} />
            <Stat label="Achieved" value={fmt(done)} color="#16a34a" />
            {isSales && <Stat label="Collected" value={fmtINR(data.collected)} />}
            {!isSales && <Stat label="Completed" value={`${data.completed || 0}`} />}
            <Stat label="Remaining" value={target > 0 ? fmt(left) : "—"} color={left > 0 ? "#d97706" : "#16a34a"} />
          </div>
          {target > 0 && (
            <div style={{ marginTop: 14 }}>
              <div style={{ height: 9, borderRadius: 99, background: "#eef2f6", overflow: "hidden" }}>
                <div style={{ width: `${Math.min(100, pct)}%`, height: "100%", background: color }} />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 12 }}>
                <span style={{ fontWeight: 700, color }}>{pct}%{pct >= 100 ? " · target achieved 🎉" : ""}</span>
                {data.target?.setByName && <span style={{ color: "#94a3b8" }}>set by {data.target.setByName}</span>}
              </div>
            </div>
          )}
          {!target && (
            <div style={{ marginTop: 10, fontSize: 12, color: "#94a3b8" }}>
              {["salesmanager", "manager"].includes(data.user?.role)
                ? "No target set for this month yet — set yours in Targets."
                : "Your branch manager hasn't set a target for this month."}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const navBtn = { display: "grid", placeItems: "center", width: 28, height: 28, border: "1px solid #e8eaf0", borderRadius: 8, background: "#fff", cursor: "pointer", color: "#475569" };

function Stat({ label, value, color = "#0f172a", muted = false }) {
  return (
    <div style={{ padding: "10px 12px", borderRadius: 12, background: "#f8fafc", border: "1px solid #f1f5f9" }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8", textTransform: "uppercase", letterSpacing: 0.5 }}>{label}</div>
      <div style={{ marginTop: 4, fontSize: muted ? 13 : 18, fontWeight: 700, color: muted ? "#94a3b8" : color }}>{value}</div>
    </div>
  );
}
