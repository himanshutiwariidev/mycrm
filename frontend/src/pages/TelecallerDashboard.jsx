import React, { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { LayoutDashboard, Users, History, CalendarCheck, NotebookPen, Wallet } from "lucide-react";
import API from "../services/api";
import RolePanelLayout from "../components/RolePanelLayout";
import EmployeeHome from "../components/EmployeeHome";
import MySalarySlips from "../components/MySalarySlips";
import MyDailyReport from "../components/MyDailyReport";
import TelecallerOverview from "./telecaller/TelecallerOverview";
import LeadsSection from "./telecaller/LeadsSection";
import CallHistorySection from "./telecaller/CallHistorySection";
import BookedMeetingsSection from "./telecaller/BookedMeetingsSection";
import LeadFormModal from "./telecaller/LeadFormModal";
import LogCallModal from "./telecaller/LogCallModal";
import FollowUpReminder from "./telecaller/FollowUpReminder";
import "./SalesDashboard.css";

const VIEWS = [
  { id: "overview", label: "Overview", Icon: LayoutDashboard, section: "overview", color: "#7c3aed" },
  { id: "leads", label: "Leads", Icon: Users, section: "calling", color: "#2563eb" },
  { id: "calls", label: "Call History", Icon: History, section: "calling", color: "#0891b2" },
  { id: "meetings", label: "Meetings", Icon: CalendarCheck, section: "calling", color: "#f7931e" },
  { id: "daily", label: "Daily Report", Icon: NotebookPen, section: "me", color: "#0891b2" },
  { id: "salary", label: "Salary", Icon: Wallet, section: "me", color: "#16a34a" },
];

// Sidebar groups for the views above.
const SECTIONS = [
  { key: "overview", label: "Overview", collapsible: false },
  { key: "calling", label: "Calling" },
  { key: "me", label: "My Space" },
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
    <RolePanelLayout roleLabel="Telecaller" views={VIEWS} sections={SECTIONS} view={view} onSelect={(id) => go(id)} onLogout={logout}>

      <main className="sales-overview">
        {view === "overview" && <EmployeeHome onOpenDailyReport={() => go("daily")} />}
        {view === "overview" && <TelecallerOverview {...shared} userName={userName} onOpenLeads={(filter) => go("leads", { filter })} />}
        {view === "leads" && <LeadsSection {...shared} initialFilter={leadFilter} />}
        {view === "calls" && <CallHistorySection refreshKey={refreshKey} />}
        {view === "meetings" && <BookedMeetingsSection refreshKey={refreshKey} />}
        {view === "daily" && <MyDailyReport />}
        {view === "salary" && <MySalarySlips />}
      </main>

      {/* Popup 5 min and 1 min before each scheduled follow-up call. */}
      <FollowUpReminder refreshKey={refreshKey} onLogCall={setCallLead} />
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
