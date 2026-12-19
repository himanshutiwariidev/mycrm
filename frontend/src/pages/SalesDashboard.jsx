import React, { useEffect } from "react";
import { LayoutDashboard, Users, MapPin, CalendarCheck, NotebookPen, Wallet, TrendingUp, CalendarClock, Headset, Target } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import API from "../services/api";
import ClientsPage from "./ClientsPage";
import SalesOverviewSection from "./sections/SalesOverviewSection";
import SalesVisitsSection from "./sections/SalesVisitsSection";
import SalesMeetingsSection from "./sections/SalesMeetingsSection";
import RolePanelLayout from "../components/RolePanelLayout";
import EmployeeHome from "../components/EmployeeHome";
import MySalarySlips from "../components/MySalarySlips";
import MyDailyReport from "../components/MyDailyReport";
import MyTargetCard from "../components/MyTargetCard";
import SalesTeamSection from "./sections/SalesTeamSection";
import TelecallingSection from "./sections/TelecallingSection";
import TargetsSection from "./sections/TargetsSection";
import { ClientMeetingsPanel } from "./sections/AdminMeetingsHub";
import "./SalesDashboard.css";

const VIEWS = [
  { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard, section: "overview", color: "#7c3aed" },
  { id: "meetings", label: "Meetings", Icon: CalendarCheck, section: "work", color: "#f7931e" },
  { id: "visits", label: "Visit Check-in", Icon: MapPin, section: "work", color: "#dc2626" },
  { id: "clients", label: "My Clients", Icon: Users, section: "work", color: "#2563eb" },
  { id: "daily", label: "Daily Report", Icon: NotebookPen, section: "me", color: "#0891b2" },
  { id: "salary", label: "Salary", Icon: Wallet, section: "me", color: "#16a34a" },
];

// Branch Sales Manager ("bsm"): their own work (same as a sales person) plus
// a "My Team" group — their sales people and telecallers.
const TEAM_VIEWS = [
  { id: "team", label: "Team Performance", Icon: TrendingUp, section: "team", color: "#7c3aed" },
  { id: "teamMeetings", label: "Team Meetings", Icon: CalendarClock, section: "team", color: "#f7931e" },
  { id: "teamCalling", label: "Telecalling", Icon: Headset, section: "team", color: "#0891b2" },
  { id: "teamTargets", label: "Targets", Icon: Target, section: "team", color: "#16a34a" },
];

// Sidebar groups for the views above.
const SECTIONS = [
  { key: "overview", label: "Overview", collapsible: false },
  { key: "work", label: "Work" },
  { key: "team", label: "My Team" },
  { key: "me", label: "My Space" },
];
const VIEW_KEY = "salesDashboardView";

function readStoredView() {
  try {
    return sessionStorage.getItem(VIEW_KEY);
  } catch {
    return null;
  }
}

export default function SalesDashboard() {
  const navigate = useNavigate();
  const isBsm = localStorage.getItem("role") === "bsm";
  // A BSM's client list covers their whole team (filter by sales person there).
  const views = isBsm
    ? [...VIEWS.map((v) => (v.id === "clients" ? { ...v, label: "Clients" } : v)), ...TEAM_VIEWS]
    : VIEWS;
  const [searchParams, setSearchParams] = useSearchParams();
  // ?view= wins; otherwise come back to whichever tab was last open this
  // session (e.g. after "Back" from a client page), defaulting to Dashboard.
  const requested = searchParams.get("view") || readStoredView();
  const view = views.some((v) => v.id === requested) ? requested : "dashboard";

  useEffect(() => {
    try {
      sessionStorage.setItem(VIEW_KEY, view);
    } catch {
      /* storage unavailable — tab just won't be remembered */
    }
  }, [view]);

  const setView = (id) => setSearchParams({ view: id }, { replace: true });

  const handleLogout = async () => {
    try {
      await API.post("/users/logout");
    } catch {
      /* best-effort — log out locally even if the server call fails */
    }

    localStorage.clear();
    navigate("/");
  };

  return (
    <RolePanelLayout roleLabel={isBsm ? "Branch Sales Manager" : "Sales"} views={views} sections={SECTIONS} view={view} onSelect={setView} onLogout={handleLogout}>

      {view === "dashboard" && (
        <div className="sales-overview">
          <EmployeeHome onOpenDailyReport={() => setView("daily")} />
          {/* A BSM's own monthly target (set by the branch manager). */}
          {isBsm && <MyTargetCard />}
          <SalesOverviewSection />
        </div>
      )}
      {view === "meetings" && (
        <div className="sales-overview">
          <SalesMeetingsSection />
        </div>
      )}
      {view === "visits" && (
        <div className="sales-overview">
          <SalesVisitsSection />
        </div>
      )}
      {view === "clients" && <ClientsPage />}
      {isBsm && view === "team" && (
        <div className="sales-overview"><SalesTeamSection onOpenMeetings={() => setView("teamMeetings")} /></div>
      )}
      {isBsm && view === "teamMeetings" && <div className="sales-overview"><ClientMeetingsPanel visitsBase="/sales?view=visits" /></div>}
      {isBsm && view === "teamCalling" && <div className="sales-overview"><TelecallingSection /></div>}
      {isBsm && view === "teamTargets" && <div className="sales-overview"><TargetsSection /></div>}
      {view === "daily" && <div className="sales-overview"><MyDailyReport /></div>}
      {view === "salary" && <div className="sales-overview"><MySalarySlips /></div>}
    </RolePanelLayout>
  );
}


