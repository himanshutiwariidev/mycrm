import React, { useEffect, useState } from "react";
import { NotebookPen, CheckCircle2, Clock3 } from "lucide-react";
import API from "../services/api";
import { todayIST } from "./dailyReportShared";

// Top of an employee's dashboard: a clean greeting with today's daily-report
// status. The ID card and full profile details now live in the top-right
// profile button (TopbarProfileButton.jsx).

const INK = "#0f172a";
const MUTED = "#64748b";
const FAINT = "#94a3b8";
const LINE = "#e8eaf0";
const ROLE_LABEL = {
  user: "Team Member",
  hr: "HR",
  sales: "Sales",
  salesmanager: "Branch Manager",
  bsm: "Branch Sales Manager",
  telecaller: "Telecaller",
  manager: "Branch Manager",
};

const card = { background: "#fff", border: `1px solid ${LINE}`, borderRadius: 16, boxShadow: "0 1px 2px rgba(15,23,42,.04)" };

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function EmployeeHome({ onOpenDailyReport }) {
  const [user, setUser] = useState(null);
  const [todayReport, setTodayReport] = useState(undefined);

  useEffect(() => {
    let alive = true;
    API.get("/users/me").then(({ data }) => { if (alive) setUser(data.user); }).catch(() => {});
    API.get("/daily-reports/mine")
      .then(({ data }) => { if (alive) setTodayReport((data.reports || []).find((r) => r.date === todayIST()) || null); })
      .catch(() => { if (alive) setTodayReport(null); });
    return () => { alive = false; };
  }, []);

  const firstName = (user?.name || localStorage.getItem("userName") || "").split(" ")[0];
  const dateLine = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const doneTasks = (todayReport?.tasks || []).length;

  const reportBox = todayReport === undefined ? null : (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "10px 14px",
        borderRadius: 12,
        border: `1px solid ${todayReport ? "#bbf7d0" : "#fde68a"}`,
        background: todayReport ? "#f0fdf4" : "#fffbeb",
      }}
      data-today-report
    >
      {todayReport ? <CheckCircle2 size={20} color="#16a34a" /> : <Clock3 size={20} color="#d97706" />}
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, color: todayReport ? "#166534" : "#92400e" }}>
          {todayReport ? "Today's report submitted" : "Today's report pending"}
        </div>
        <div style={{ fontSize: 12, color: todayReport ? "#15803d" : "#b45309" }}>
          {todayReport ? `${doneTasks} task${doneTasks === 1 ? "" : "s"} logged` : "Add what you worked on today"}
        </div>
      </div>
      {onOpenDailyReport && (
        <button
          type="button"
          onClick={onOpenDailyReport}
          style={{
            marginLeft: "auto",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "8px 12px",
            borderRadius: 9,
            border: "none",
            cursor: "pointer",
            fontFamily: "inherit",
            fontSize: 12.5,
            fontWeight: 700,
            color: "#fff",
            background: todayReport ? "#16a34a" : "#f7931e",
          }}
        >
          <NotebookPen size={14} /> {todayReport ? "View" : "Add report"}
        </button>
      )}
    </div>
  );

  return (
    <div data-employee-home style={{ display: "grid", gap: 18, marginBottom: 22 }}>
      <div style={{ ...card, padding: "18px 22px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 12.5, color: FAINT, fontWeight: 500 }}>{dateLine}</div>
          <h2 className="eh-greet" style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 22, color: INK, margin: "4px 0 0" }}>
            {greeting()}{firstName ? `, ${firstName}` : ""}
          </h2>
          <div style={{ fontSize: 13, color: MUTED, marginTop: 3 }}>
            {user ? [user.designation || ROLE_LABEL[user.role], user.department].filter(Boolean).join(" · ") : " "}
          </div>
        </div>
        {reportBox && <div className="eh-report-top">{reportBox}</div>}
      </div>
    </div>
  );
}
