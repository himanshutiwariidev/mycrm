import React, { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { LayoutDashboard, Users, History, CalendarCheck } from "lucide-react";
import API from "../services/api";
import RolePanelLayout from "../components/RolePanelLayout";
import TelecallerOverview from "./telecaller/TelecallerOverview";
import LeadsSection from "./telecaller/LeadsSection";
import CallHistorySection from "./telecaller/CallHistorySection";
import BookedMeetingsSection from "./telecaller/BookedMeetingsSection";
import LeadFormModal from "./telecaller/LeadFormModal";
import LogCallModal from "./telecaller/LogCallModal";
import "./SalesDashboard.css";

const VIEWS = [
  { id: "overview", label: "Overview", Icon: LayoutDashboard },
  { id: "leads", label: "Leads", Icon: Users },
  { id: "calls", label: "Call History", Icon: History },
  { id: "meetings", label: "Meetings", Icon: CalendarCheck },
];

/**
 * Telecaller panel: work a calling list, log every call with the client's
 * response, plan follow-ups, and book meetings for the sales team.
 */
export default function TelecallerDashboard() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const view = VIEWS.some((v) => v.id === params.get("view")) ? params.get("view") : "overview";
  const leadFilter = params.get("filter") || "all";
  const userName = localStorage.getItem("userName") || "";

  const [callLead, setCallLead] = useState(null);
  const [leadForm, setLeadForm] = useState(null); // {} = new, lead = edit
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = () => setRefreshKey((k) => k + 1);

  const go = (id, extra = {}) => setParams({ view: id, ...extra }, { replace: true });

  const logout = async () => {
    try { await API.post("/users/logout"); } catch { /* log out locally regardless */ }
    localStorage.clear();
    navigate("/");
  };

  const shared = { refreshKey, onLogCall: setCallLead, onAddLead: () => setLeadForm({}), onEditLead: setLeadForm };

  return (
    <RolePanelLayout roleLabel="Telecaller" views={VIEWS} view={view} onSelect={(id) => go(id)} onLogout={logout}>

      <main className="sales-overview">
        {view === "overview" && <TelecallerOverview {...shared} userName={userName} onOpenLeads={(filter) => go("leads", { filter })} />}
        {view === "leads" && <LeadsSection {...shared} initialFilter={leadFilter} />}
        {view === "calls" && <CallHistorySection refreshKey={refreshKey} />}
        {view === "meetings" && <BookedMeetingsSection refreshKey={refreshKey} />}
      </main>

      {callLead && <LogCallModal lead={callLead} onClose={() => setCallLead(null)} onLogged={() => { setCallLead(null); refresh(); }} />}
      {leadForm && (
        <LeadFormModal
          lead={leadForm._id ? leadForm : null}
          onClose={() => setLeadForm(null)}
          onSaved={() => { setLeadForm(null); refresh(); }}
        />
      )}
    </RolePanelLayout>
  );
}
