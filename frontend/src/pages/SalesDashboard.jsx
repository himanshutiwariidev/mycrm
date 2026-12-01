import React, { useEffect } from "react";
import { LayoutDashboard, Users, MapPin, CalendarCheck } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import API from "../services/api";
import ClientsPage from "./ClientsPage";
import SalesOverviewSection from "./sections/SalesOverviewSection";
import SalesVisitsSection from "./sections/SalesVisitsSection";
import SalesMeetingsSection from "./sections/SalesMeetingsSection";
import RolePanelLayout from "../components/RolePanelLayout";
import "./SalesDashboard.css";

const VIEWS = [
  { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { id: "meetings", label: "Meetings", Icon: CalendarCheck },
  { id: "visits", label: "Visit Check-in", Icon: MapPin },
  { id: "clients", label: "My Clients", Icon: Users },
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
  const [searchParams, setSearchParams] = useSearchParams();
  // ?view= wins; otherwise come back to whichever tab was last open this
  // session (e.g. after "Back" from a client page), defaulting to Dashboard.
  const requested = searchParams.get("view") || readStoredView();
  const view = VIEWS.some((v) => v.id === requested) ? requested : "dashboard";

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
    <RolePanelLayout roleLabel="Sales" views={VIEWS} view={view} onSelect={setView} onLogout={handleLogout}>

      {view === "dashboard" && (
        <div className="sales-overview">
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
    </RolePanelLayout>
  );
}


