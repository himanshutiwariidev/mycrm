import React, { useEffect } from "react";
import { Users, CalendarCheck, Building2, MapPin, Headset, Navigation, Target, NotebookPen, Wallet } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import API from "../services/api";
import ClientsPage from "./ClientsPage";
import SalesTeamSection from "./sections/SalesTeamSection";
import { ClientMeetingsPanel } from "./sections/AdminMeetingsHub";
import ClientVisitsSection from "./sections/ClientVisitsSection";
import TelecallingSection from "./sections/TelecallingSection";
import SalesVisitsSection from "./sections/SalesVisitsSection";
import TargetsSection from "./sections/TargetsSection";
import RolePanelLayout from "../components/RolePanelLayout";
import EmployeeHome from "../components/EmployeeHome";
import MyDailyReport from "../components/MyDailyReport";
import MySalarySlips from "../components/MySalarySlips";
import "./SalesDashboard.css";
import "./telecaller/telecaller.css";

// Sales manager: only the sales side of the CRM — the team, the client
// meetings telecallers book (which the manager assigns), the telecallers'
// records (read-only), clients and visits.
const VIEWS = [
  { id: "team", label: "Sales Team", Icon: Users, section: "overview", color: "#7c3aed" },
  { id: "targets", label: "Targets", Icon: Target, section: "overview", color: "#f7931e" },
  { id: "meetings", label: "Meetings", Icon: CalendarCheck, section: "crm", color: "#f59e0b" },
  { id: "telecalling", label: "Telecalling", Icon: Headset, section: "crm", color: "#0891b2" },
  { id: "clients", label: "Clients", Icon: Building2, section: "crm", color: "#2563eb" },
  { id: "myvisits", label: "My Visit Check-in", Icon: Navigation, section: "crm", color: "#16a34a" },
  { id: "visits", label: "Client Visits", Icon: MapPin, section: "crm", color: "#dc2626" },
  { id: "daily", label: "Daily Report", Icon: NotebookPen, section: "me", color: "#0891b2" },
  { id: "salary", label: "Salary", Icon: Wallet, section: "me", color: "#16a34a" },
];

// Sidebar groups for the views above.
const SECTIONS = [
  { key: "overview", label: "Overview", collapsible: false },
  { key: "crm", label: "Sales & CRM" },
  { key: "me", label: "My Space" },
];
const VIEW_KEY = "salesManagerView";

function readStoredView() {
  try {
    return sessionStorage.getItem(VIEW_KEY);
  } catch {
    return null;
  }
}

export default function SalesManagerDashboard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get("view") || readStoredView();
  const view = VIEWS.some((v) => v.id === requested) ? requested : "team";
  const unassignedFirst = searchParams.get("filter") === "unassigned";

  useEffect(() => {
    try {
      sessionStorage.setItem(VIEW_KEY, view);
    } catch {
      /* storage unavailable — tab just won't be remembered */
    }
  }, [view]);

  const setView = (id, extra = {}) => setSearchParams({ view: id, ...extra }, { replace: true });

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
    <RolePanelLayout roleLabel="Sales Manager" views={VIEWS} sections={SECTIONS} view={view} onSelect={(id) => setView(id)} onLogout={handleLogout}>

      {view === "team" && (
        <div className="sales-overview" style={{ paddingBottom: 0 }}>
          <EmployeeHome onOpenDailyReport={() => setView("daily")} />
        </div>
      )}
      {view === "team" && (
        <div className="sales-overview">
          <SalesTeamSection onOpenMeetings={() => setView("meetings", { filter: "unassigned" })} />
        </div>
      )}
      {view === "targets" && (
        <div className="sales-overview">
          <TargetsSection />
        </div>
      )}
      {view === "meetings" && (
        <div className="sales-overview">
          <div className="tc-page">
            <ClientMeetingsPanel key={unassignedFirst ? "unassigned" : "all"} startUnassigned={unassignedFirst} visitsBase="/sales-manager?view=myvisits" />
          </div>
        </div>
      )}
      {view === "telecalling" && (
        <div className="sales-overview">
          <TelecallingSection />
        </div>
      )}
      {view === "clients" && <ClientsPage />}
      {view === "myvisits" && (
        <div className="sales-overview">
          <SalesVisitsSection />
        </div>
      )}
      {view === "visits" && (
        <div className="sales-overview">
          <ClientVisitsSection />
        </div>
      )}
      {view === "daily" && <div className="sales-overview"><MyDailyReport /></div>}
      {view === "salary" && <div className="sales-overview"><MySalarySlips /></div>}
    </RolePanelLayout>
  );
}
