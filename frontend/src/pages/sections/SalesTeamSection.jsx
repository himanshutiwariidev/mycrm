import React, { useCallback, useEffect, useState } from "react";
import { Users, IndianRupee, Wallet, CalendarCheck, MapPin, RefreshCw, UserPlus, ArrowLeft, TrendingUp, ChevronRight } from "lucide-react";
import { getSalesTeam, getSalesDashboard } from "../../services/clientApi";
import { SalesTeamTop } from "./SalesDashTop";

const PERSON_COLORS = ["#f7931e", "#2563eb", "#16a34a", "#7c3aed", "#db2777", "#0891b2", "#d97706", "#dc2626"];
import { T } from "./shared";
import { fmtINR, Card, Segmented, Empty, th, td, linkBtn } from "./salesUi";
import SalesOverviewSection from "./SalesOverviewSection";
import MyTargetCard from "../../components/MyTargetCard";
import "../telecaller/telecaller.css";

const PERIODS = [
  { value: "month", label: "This month" },
  { value: "last", label: "Last month" },
  { value: "quarter", label: "Last 3 months" },
  { value: "year", label: "This year" },
];

function periodRange(key) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const end = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
  if (key === "last") return { from: new Date(y, m - 1, 1), to: end(new Date(y, m, 0)) };
  if (key === "quarter") return { from: new Date(y, m - 2, 1), to: end(new Date(y, m + 1, 0)) };
  if (key === "year") return { from: new Date(y, 0, 1), to: end(new Date(y, 11, 31)) };
  return { from: new Date(y, m, 1), to: end(new Date(y, m + 1, 0)) };
}

/**
 * Sales manager's home: the whole sales team side by side — book, sales and
 * collections in the period, client meetings and visits. A row opens that
 * person's own dashboard (the same one they see); "Whole team" opens all of it.
 */
export default function SalesTeamSection({ onOpenMeetings }) {
  const [period, setPeriod] = useState("month");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // null = the team table; "" = whole team's book; an id = one sales person.
  const [focus, setFocus] = useState(null);
  // Whole team's last-6-months trend (same numbers as the team's book).
  const [trend, setTrend] = useState([]);
  useEffect(() => {
    let alive = true;
    getSalesDashboard({ scope: "team" }).then(({ data: res }) => { if (alive) setTrend(res.trend || []); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { from, to } = periodRange(period);
      const { data: res } = await getSalesTeam({ from: from.toISOString(), to: to.toISOString() });
      setData(res);
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't load the sales team");
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => { load(); }, [load]);

  if (focus !== null) {
    const person = data?.team.find((r) => r.salesPerson._id === focus)?.salesPerson;
    return (
      <div>
        <button type="button" style={{ ...linkBtn, marginBottom: 16 }} onClick={() => setFocus(null)} data-back-to-team>
          <ArrowLeft size={13} /> Sales team
        </button>
        <SalesOverviewSection
          key={focus}
          salesPersonId={focus}
          title={person ? `${person.name}'s book` : "Whole sales team"}
          subtitle={person ? `Renewals, payments and delivery for ${person.name}'s clients.` : "Renewals, payments and delivery across every sales person's clients."}
        />
      </div>
    );
  }

  const periodLabel = PERIODS.find((p) => p.value === period)?.label.toLowerCase();

  return (
    <div>
      {error && (
        <div style={{ padding: "12px 14px", borderRadius: 12, background: T.redBg, border: `1px solid ${T.redBorder}`, color: T.red, fontSize: 13, marginBottom: 14 }}>{error}</div>
      )}
      {!data && loading && <Empty Icon={RefreshCw}>Loading the sales team…</Empty>}

      {data && (
        <>
          {/* Same design as the super admin dashboard (SalesDashTop.jsx). */}
          <SalesTeamTop
            data={data}
            trend={trend}
            periodLabel={periodLabel}
            periodShort={PERIODS.find((p) => p.value === period)?.label}
            periodControl={<Segmented options={PERIODS} value={period} onChange={setPeriod} />}
            onRefresh={load}
            loading={loading}
            onOpenMeetings={onOpenMeetings}
          />

          {/* The sales manager sells too — their own monthly target. */}
          {["manager", "salesmanager"].includes(localStorage.getItem("role")) && <MyTargetCard />}

          <Card
            Icon={Users} iconColor={T.brand} iconBg={T.brandLight}
            title="Team performance"
            subtitle={`Sales and collections for ${periodLabel}; outstanding is everything still due. Click a person to open their book.`}
            right={<button type="button" style={linkBtn} onClick={() => setFocus("")} data-whole-team>Whole team&apos;s book <ChevronRight size={13} /></button>}
          >
            {data.team.length === 0 ? (
              <Empty Icon={Users}>{localStorage.getItem("role") === "bsm" ? "No sales people in your team yet — the branch manager adds them to your team." : "No sales people yet — the super admin can add them under New User."}</Empty>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 860 }} data-team-table>
                  <thead>
                    <tr>
                      <th style={th()}>Sales person</th>
                      <th style={th("right")}>Clients</th>
                      <th style={th("right")}>Booked</th>
                      <th style={th("right")}>Collected</th>
                      <th style={th("right")}>Outstanding</th>
                      <th style={th("right")}>Meetings</th>
                      <th style={th("right")}>Converted</th>
                      <th style={th("right")}>Visits</th>
                      <th style={th()} />
                    </tr>
                  </thead>
                  <tbody>
                    {data.team.map((r) => (
                      <tr key={r.salesPerson._id} className="data-row" style={{ cursor: "pointer" }} onClick={() => setFocus(r.salesPerson._id)}>
                        <td style={td()}>
                          <div style={{ fontWeight: 600, color: T.textPrimary }}>
                            {r.salesPerson.name}
                            {!r.salesPerson.isActive && <span style={{ marginLeft: 6, fontSize: 11, color: T.textMuted }}>(inactive)</span>}
                            {r.salesPerson.role === "bsm" && <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 99, color: "#7c3aed", background: "#f3e8ff" }}>{String(r.salesPerson._id) === localStorage.getItem("userId") ? "You · Branch Sales Manager" : "Branch Sales Manager"}</span>}
                          </div>
                          {r.salesPerson.teamOf && <div style={{ fontSize: 11.5, color: "#7c3aed" }}>Team: {r.salesPerson.teamOf}</div>}
                          <div style={{ fontSize: 11.5, color: T.textMuted }}>{r.salesPerson.email}</div>
                        </td>
                        <td style={td({ textAlign: "right" })}>
                          {r.clients}
                          <div style={{ fontSize: 11.5, color: T.textMuted }}>{r.convertedClients} converted</div>
                        </td>
                        <td style={td({ textAlign: "right", fontWeight: 600 })}>{fmtINR(r.booked)}</td>
                        <td style={td({ textAlign: "right", fontWeight: 600, color: T.green })}>{fmtINR(r.collected)}</td>
                        <td style={td({ textAlign: "right" })}>
                          <span style={{ fontWeight: 600, color: r.outstanding ? T.red : T.textSecondary }}>{fmtINR(r.outstanding)}</span>
                          {r.overdue > 0 && <div style={{ fontSize: 11.5, color: T.red }}>{r.overdue} overdue</div>}
                        </td>
                        <td style={td({ textAlign: "right" })}>
                          {r.meetingsUpcoming} upcoming
                          <div style={{ fontSize: 11.5, color: r.meetingsPendingUpdate ? "#b45309" : T.textMuted }}>
                            {r.meetingsCompleted} done{r.meetingsPendingUpdate ? ` · ${r.meetingsPendingUpdate} not updated` : ""}
                          </div>
                        </td>
                        <td style={td({ textAlign: "right" })}>{r.meetingsConverted}</td>
                        <td style={td({ textAlign: "right" })}>{r.visits}</td>
                        <td style={td({ textAlign: "right" })}><ChevronRight size={15} color={T.textMuted} /></td>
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
