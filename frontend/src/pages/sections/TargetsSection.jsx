import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Target as TargetIcon, ChevronLeft, ChevronRight, RefreshCw, IndianRupee, CalendarCheck, Save } from "lucide-react";
import API from "../../services/api";
import { T } from "./shared";
import { fmtINR, Card, Empty, th, td, linkBtn } from "./salesUi";
import { addMonths, currentMonthKey, monthLabel } from "../../utils/taskPeriods";
import { ChartBox, ChartRow, Donut, GroupedBars } from "../../components/PanelCharts";

const firstName = (n) => String(n || "").replace(/\s*\(.*?\)/g, "").split(" ")[0];

/** Overall achievement as a donut: achieved vs still to go (or over target). */
function AchievementDonut({ done, target, money, label }) {
  if (!(target > 0)) return <Empty Icon={TargetIcon}>No {label} targets set for this month.</Empty>;
  const over = Math.max(0, done - target);
  const items = over > 0
    ? [{ name: "Target met", value: target, color: "#16a34a" }, { name: "Above target", value: over, color: "#0ea5e9" }]
    : [{ name: "Achieved", value: done, color: "#16a34a" }, { name: "Remaining", value: Math.max(0, target - done), color: "#fde2c4" }];
  return <Donut money={money} centerLabel={`${pctOf(done, target)}% achieved`} items={items} />;
}

const pctOf = (done, target) => (target > 0 ? Math.round((done / target) * 100) : 0);

function Progress({ done, target }) {
  if (!(target > 0)) return <span style={{ fontSize: 12, color: T.textMuted }}>No target set</span>;
  const pct = pctOf(done, target);
  const color = pct >= 100 ? T.green : pct >= 60 ? "#d97706" : T.red;
  return (
    <div style={{ minWidth: 130 }}>
      <div style={{ height: 7, borderRadius: 99, background: "#eef2f6", overflow: "hidden" }}>
        <div style={{ width: `${Math.min(100, pct)}%`, height: "100%", background: color }} />
      </div>
      <div style={{ fontSize: 11.5, fontWeight: 700, color, marginTop: 4 }}>{pct}%{pct >= 100 ? " · achieved" : ""}</div>
    </div>
  );
}

/** Editable target cell: type a value and Save (empty removes it). */
function TargetInput({ row, kind, period, onSaved }) {
  const current = row.target?.value ?? "";
  const [value, setValue] = useState(String(current));
  const [saving, setSaving] = useState(false);
  const dirty = String(value) !== String(current);

  const save = async () => {
    setSaving(true);
    try {
      const { data } = await API.put("/targets", { userId: row.user._id, kind, period, value: value === "" ? "" : Number(value) });
      toast.success(data.message);
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't save the target");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <div style={{ display: "flex", alignItems: "center", border: `1px solid ${T.border}`, borderRadius: 9, background: "#fff", paddingLeft: kind === "sales" ? 9 : 0 }}>
        {kind === "sales" && <span style={{ color: T.textMuted, fontSize: 13 }}>₹</span>}
        <input
          type="number"
          min="0"
          step={kind === "sales" ? "1000" : "1"}
          value={value}
          placeholder={kind === "sales" ? "e.g. 500000" : "e.g. 40"}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && dirty) save(); }}
          data-target-input={`${kind}-${row.user._id}`}
          style={{ width: kind === "sales" ? 110 : 80, border: "none", outline: "none", padding: "7px 9px", fontFamily: "inherit", fontSize: 13, background: "transparent" }}
        />
      </div>
      <button type="button" onClick={save} disabled={!dirty || saving} style={{ ...linkBtn, opacity: !dirty || saving ? 0.45 : 1 }} data-target-save={`${kind}-${row.user._id}`}>
        <Save size={13} /> {saving ? "…" : "Save"}
      </button>
    </div>
  );
}

/**
 * Sales manager: set each month's targets — ₹ sales for sales people and
 * client meetings for telecallers — and see how far each person has got.
 */
export default function TargetsSection() {
  const [period, setPeriod] = useState(currentMonthKey());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const myId = localStorage.getItem("userId");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data: res } = await API.get("/targets", { params: { period } });
      setData(res);
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't load targets");
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => { load(); }, [load]);

  const salesTarget = (data?.sales || []).reduce((s, r) => s + (r.target?.value || 0), 0);
  const salesDone = (data?.sales || []).reduce((s, r) => s + r.booked, 0);
  const meetTarget = (data?.telecallers || []).reduce((s, r) => s + (r.target?.value || 0), 0);
  const meetDone = (data?.telecallers || []).reduce((s, r) => s + r.meetings, 0);

  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 6 }}>
        <div>
          <h1 style={{ fontFamily: "'Syne', sans-serif", fontSize: 22, fontWeight: 700, color: T.textPrimary, margin: 0 }}>Targets</h1>
          <p style={{ fontSize: 13, color: T.textSecondary, margin: "4px 0 0" }}>Set monthly targets — sales for the sales team (branch managers included), meetings for telecallers.</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button type="button" style={linkBtn} onClick={() => setPeriod((p) => addMonths(p, -1))} aria-label="Previous month"><ChevronLeft size={14} /></button>
          <div style={{ minWidth: 130, textAlign: "center", fontWeight: 700, color: T.textPrimary, fontSize: 14 }} data-target-month>{monthLabel(period, true)}</div>
          <button type="button" style={linkBtn} onClick={() => setPeriod((p) => addMonths(p, 1))} aria-label="Next month"><ChevronRight size={14} /></button>
          <button type="button" style={linkBtn} onClick={load} disabled={loading}><RefreshCw size={13} /> Refresh</button>
        </div>
      </div>

      {error && <div style={{ padding: "12px 14px", borderRadius: 12, background: T.redBg, border: `1px solid ${T.redBorder}`, color: T.red, fontSize: 13, marginTop: 12 }}>{error}</div>}
      {!data && loading && <Empty Icon={RefreshCw}>Loading targets…</Empty>}

      {data && (
        <>
          {/* ── Charts ── */}
          <ChartRow>
            <ChartBox title="Sales target vs booked" subtitle={`By sales person · ${monthLabel(period, true)}`} height={270}>
              {data.sales.length ? (
                <GroupedBars money data={data.sales.map((r) => ({ label: firstName(r.user.name), target: r.target?.value || 0, booked: r.booked, collected: r.collected }))}
                  series={[{ key: "target", name: "Target", color: "#cbd5e1" }, { key: "booked", name: "Booked", color: "#f7931e" }, { key: "collected", name: "Collected", color: "#16a34a" }]} />
              ) : <Empty Icon={TargetIcon}>No sales people yet.</Empty>}
            </ChartBox>
            <ChartBox title="Sales team achievement" subtitle={`${fmtINR(salesDone)} of ${fmtINR(salesTarget)} target`} height={270}>
              <AchievementDonut money done={salesDone} target={salesTarget} label="sales" />
            </ChartBox>
          </ChartRow>
          <ChartRow>
            <ChartBox title="Meetings target vs booked" subtitle={`By telecaller · ${monthLabel(period, true)}`} height={270}>
              {data.telecallers.length ? (
                <GroupedBars data={data.telecallers.map((r) => ({ label: firstName(r.user.name), target: r.target?.value || 0, booked: r.meetings, completed: r.completed }))}
                  series={[{ key: "target", name: "Target", color: "#cbd5e1" }, { key: "booked", name: "Booked", color: "#7c3aed" }, { key: "completed", name: "Completed", color: "#16a34a" }]} />
              ) : <Empty Icon={TargetIcon}>No telecallers yet.</Empty>}
            </ChartBox>
            <ChartBox title="Telecalling achievement" subtitle={`${meetDone} of ${meetTarget} meetings`} height={270}>
              <AchievementDonut done={meetDone} target={meetTarget} label="meetings" />
            </ChartBox>
          </ChartRow>

          <Card
            Icon={IndianRupee} iconColor={T.brand} iconBg={T.brandLight}
            title="Sales team — sales target"
            subtitle={`Contract value booked in ${monthLabel(period, true)} vs target · team ${fmtINR(salesDone)} of ${fmtINR(salesTarget)}`}
          >
            {!data.sales.length ? <Empty Icon={TargetIcon}>No sales people yet.</Empty> : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 760 }} data-sales-targets>
                  <thead>
                    <tr>
                      <th style={th()}>Sales person</th>
                      <th style={th()}>Target (₹)</th>
                      <th style={th("right")}>Booked</th>
                      <th style={th("right")}>Collected</th>
                      <th style={th()}>Progress</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.sales.map((r) => (
                      <tr key={r.user._id}>
                        <td style={td()}>
                          <div style={{ fontWeight: 600, color: T.textPrimary }}>
                            {r.user.name}
                            {r.user._id === myId && <span style={{ marginLeft: 6, fontSize: 11, color: T.textMuted }}>(you)</span>}
                            {["manager", "salesmanager"].includes(r.user.role) && <span data-sm-tag style={{ marginLeft: 6, fontSize: 10.5, fontWeight: 700, color: "#2563eb", background: "#e8efff", borderRadius: 99, padding: "2px 7px" }}>Branch Manager</span>}
                            {!r.user.isActive && <span style={{ marginLeft: 6, fontSize: 11, color: T.textMuted }}>(inactive)</span>}
                          </div>
                          {r.target?.setByName && <div style={{ fontSize: 11.5, color: T.textMuted }}>set by {r.target.setByName}</div>}
                        </td>
                        <td style={td()}><TargetInput key={`${period}-${r.target?.value ?? ""}`} row={r} kind="sales" period={period} onSaved={load} /></td>
                        <td style={td({ textAlign: "right", fontWeight: 700 })}>{fmtINR(r.booked)}</td>
                        <td style={td({ textAlign: "right", color: T.green, fontWeight: 600 })}>{fmtINR(r.collected)}</td>
                        <td style={td()}><Progress done={r.booked} target={r.target?.value} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card
            Icon={CalendarCheck} iconColor="#7c3aed" iconBg="#f5f3ff"
            title="Telecallers — meetings target"
            subtitle={`Client meetings booked in ${monthLabel(period, true)} vs target · team ${meetDone} of ${meetTarget}`}
          >
            {!data.telecallers.length ? <Empty Icon={TargetIcon}>No telecallers yet.</Empty> : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 680 }} data-meeting-targets>
                  <thead>
                    <tr>
                      <th style={th()}>Telecaller</th>
                      <th style={th()}>Target (meetings)</th>
                      <th style={th("right")}>Booked</th>
                      <th style={th("right")}>Completed</th>
                      <th style={th()}>Progress</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.telecallers.map((r) => (
                      <tr key={r.user._id}>
                        <td style={td()}>
                          <div style={{ fontWeight: 600, color: T.textPrimary }}>{r.user.name}{!r.user.isActive && <span style={{ marginLeft: 6, fontSize: 11, color: T.textMuted }}>(inactive)</span>}</div>
                          {r.target?.setByName && <div style={{ fontSize: 11.5, color: T.textMuted }}>set by {r.target.setByName}</div>}
                        </td>
                        <td style={td()}><TargetInput key={`${period}-${r.target?.value ?? ""}`} row={r} kind="meetings" period={period} onSaved={load} /></td>
                        <td style={td({ textAlign: "right", fontWeight: 700 })}>{r.meetings}</td>
                        <td style={td({ textAlign: "right", color: T.green, fontWeight: 600 })}>{r.completed}</td>
                        <td style={td()}><Progress done={r.meetings} target={r.target?.value} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
