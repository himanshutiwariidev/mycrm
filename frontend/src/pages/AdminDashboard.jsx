import React, { useState } from "react";
import { CheckCircle2, AlertCircle, LogOut, Shield, X, Menu, ChevronDown } from "lucide-react";
import logo from "../assets/logo.png";
import DashboardSection from "./sections/DashboardSection";
import HrOverviewSection from "./sections/HrOverviewSection";
import TasksSection from "./sections/TasksSection";
import ClientsPage from "./ClientsPage";
import ProjectsSection from "./sections/ProjectsSection";
import UsersSection from "./sections/UsersSection";
import SalarySection from "./sections/SalarySection";
import CreateTaskSection from "./sections/CreateTaskSection";
import CreateProjectSection from "./sections/CreateProjectSection";
import CreateUserSection from "./sections/CreateUserSection";
import AssetsSection from "./sections/AssetsSection";
import { vividColor } from "../utils/navColors";
import LettersSection from "./sections/LettersSection";
import RechargesSection from "./sections/RechargesSection";
import SubscriptionsSection from "./sections/SubscriptionsSection";
import ExpensesSection from "./sections/ExpensesSection";
import CreateExpenseSection from "./sections/CreateExpenseSection";
import CreateMeetingSection from "./sections/CreateMeetingSection";
import ClientVisitsSection from "./sections/ClientVisitsSection";
import TelecallingSection from "./sections/TelecallingSection";
import TargetsSection from "./sections/TargetsSection";
import AdminMeetingsHub from "./sections/AdminMeetingsHub";
import DashboardModals from "./sections/DashboardModals";
import useAdminDashboard from "./sections/useAdminDashboard";
import { T } from "./sections/shared";
import AttendanceSection from "./sections/AttendanceSection";

// This component is shared by the admin/HR/manager routes (HrDashboard and
// ManagerDashboard just re-render it), so the header must reflect whoever's
// actually logged in rather than a hardcoded "Administrator".
const ROLE_LABELS = {
  admin: "Super Admin",
  manager: "Manager",
  hr: "HR",
  sales: "Sales",
  salesmanager: "Sales Manager",
  telecaller: "Telecaller",
};

// The sidebar is a dark panel against an otherwise light dashboard, so it
// needs its own text/border/hover tokens rather than reusing shared.jsx's T
// (whose textPrimary/borderLight/brandLight are tuned for light backgrounds
// and would be unreadable here). T.brand (orange) still pops fine on dark
// and is kept as-is for the active/accent color.
const SB = {
  bg: "linear-gradient(180deg, #03133d 0%, #020f32 55%, #010a24 100%)",
  border: "rgba(255,255,255,0.08)",
  text: "#e2e8f0",
  muted: "#7b8496",
  sectionLabel: "#94a3b8",
  hoverBg: "rgba(247,147,30,0.11)",
  activeBg: "rgba(247,147,30,0.15)",
};

const SIDEBAR_SECTIONS = [
  { key: "overview", label: "Overview", collapsible: false },
  { key: "crm", label: "Sales & CRM", collapsible: true },
  { key: "operations", label: "Operations", collapsible: true },
  { key: "people", label: "People & HR", collapsible: true },
  { key: "finance", label: "Finance", collapsible: true },
  { key: "actions", label: "Quick Create", collapsible: true },
];

// Each nav item's accent color (e.g. #7c3aed) is tuned for a light
// background; on the dark sidebar it reads as dim. Blending it partway
// toward white keeps the same hue but lifts it enough to pop.
export default function AdminDashboard() {
  const {
    users, tasks, clients, projects, contracts, reminders, expenses, meetings, activityLog, dashboardStats, fetchDashboardStats,
    tab, setTab, toast, setToast, showPw, setShowPw,
    userForm, setUserForm, taskForm, setTaskForm, expenseForm, setExpenseForm, meetingForm, setMeetingForm, projectForm, setProjectForm, projectFormTab, setProjectFormTab, projectListTab, setProjectListTab,
    editTask, setEditTask, editTaskForm, setEditTaskForm,
    editUser, setEditUser, editUserForm, setEditUserForm, editProject, showEditPw, setShowEditPw,
    deleteTask, setDeleteTask, deleteUser, setDeleteUser, deleteProject, setDeleteProject, deleteExpense, setDeleteExpense, deleteMeeting, setDeleteMeeting,
    payUser, setPayUser, payingSalary, salaryForm, setSalaryForm, salaryPreview,
    handleCreateUser, handleCreateTask, handleCreateExpense, handleDeleteExpense, handleCreateMeeting, handleDeleteMeeting, handleCreateProject, handleDownloadProjectsCsv,
    openCreateProject, openEditProject, cancelProjectForm,
    openEditTask, handleUpdateTask, handleDeleteTask,
    openEditUser, handleUpdateUser, handleDeleteUser, handleToggleUserStatus,
    openPaySalary, salaryPaidCount, handlePaySalary, handleDeleteProject, handleLogout,
    done, inProg, pend, completionRate, activeProjects, ongoingProjects,
    projectAssignChartData, projectPlatformChartData, projectDueChartData,
    statusPieData, priorityBarData,
    tasksByUser, admins, regularUsers, totalTaskCount, TABS, currentLabel,
    attFilters, setAttFilter, setAttFilters, attUsers, handleExport, attError, attLoading,
    attRows, computeRunning, attPagination, attPage, setAttPage, selectedDayTotal, attSummary, attActiveNow,
    leaves, leaveActionId, handleLeaveDecision,
    attDashboard, attDashboardLoading, attDashboardError, attDashboardDate, setAttDashboardDate,
  } = useAdminDashboard();

  // Phones only: the sidebar opens as a drawer (styles/mobile.css). No effect on desktop.
  const [navOpen, setNavOpen] = useState(false);

  const [collapsedSections, setCollapsedSections] = useState(() => {
    try {
      const saved = localStorage.getItem("adminSidebarCollapsed");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const toggleSection = (key) => {
    setCollapsedSections((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem("adminSidebarCollapsed", JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const renderSection = () => {
    switch (tab) {
      case "dashboard":
        return (
          <DashboardSection
            dashboardStats={dashboardStats}
            meetings={meetings}
            activityLog={activityLog}
            setTab={setTab}
            fetchDashboardStats={fetchDashboardStats}
          />
        );
      case "hrDashboard":
        return <HrOverviewSection users={users} leaves={leaves} setTab={setTab} />;
        case "attendance":
        return (
          <AttendanceSection
            attFilters={attFilters}
            setAttFilter={setAttFilter}
            setAttFilters={setAttFilters}
            attUsers={attUsers}
            handleExport={handleExport}
            attError={attError}
            attLoading={attLoading}
            attRows={attRows}
            computeRunning={computeRunning}
            attPagination={attPagination}
            attPage={attPage}
            setAttPage={setAttPage}
            selectedDayTotal={selectedDayTotal}
            attSummary={attSummary}
            attActiveNow={attActiveNow}
            leaves={leaves}
            leaveActionId={leaveActionId}
            handleLeaveDecision={handleLeaveDecision}
            attDashboard={attDashboard}
            attDashboardLoading={attDashboardLoading}
            attDashboardError={attDashboardError}
            attDashboardDate={attDashboardDate}
            setAttDashboardDate={setAttDashboardDate}
          />
        );
      case "tasks":
        return <TasksSection tasks={tasks} setTab={setTab} openEditTask={openEditTask} setDeleteTask={setDeleteTask} />;
      case "clients":
        return <ClientsPage embedded />;
      case "projects":
        return (
          <ProjectsSection
            projects={projects}
            openCreateProject={openCreateProject}
            handleDownloadProjectsCsv={handleDownloadProjectsCsv}
            projectAssignChartData={projectAssignChartData}
            projectPlatformChartData={projectPlatformChartData}
            projectDueChartData={projectDueChartData}
            ongoingProjects={ongoingProjects}
            setDeleteProject={setDeleteProject}
            openEditProject={openEditProject}
            activeProjectTab={projectListTab}
            setActiveProjectTab={setProjectListTab}
          />
        );
      case "users":
        return <UsersSection users={users} tasks={tasks} setTab={setTab} openEditUser={openEditUser} setDeleteUser={setDeleteUser} onToggleUserStatus={handleToggleUserStatus} />;
      case "salary":
        return <SalarySection users={users} openPaySalary={openPaySalary} salaryPaidCount={salaryPaidCount} />;
      case "assets":
        return <AssetsSection users={users} />;
      case "letters":
        return <LettersSection users={users} />;
      case "recharges":
        return <RechargesSection users={users} />;
      case "subscriptions":
        return <SubscriptionsSection users={users} />;
      case "expenses":
        return <ExpensesSection expenses={expenses} setTab={setTab} setDeleteExpense={setDeleteExpense} />;
      case "createExpense":
        return <CreateExpenseSection expenseForm={expenseForm} setExpenseForm={setExpenseForm} handleCreateExpense={handleCreateExpense} />;
      case "meetings":
        return <AdminMeetingsHub meetings={meetings} setTab={setTab} setDeleteMeeting={setDeleteMeeting} />;
      case "telecalling":
        return <TelecallingSection />;
      case "targets":
        return <TargetsSection />;
      case "clientVisits":
        return <ClientVisitsSection />;
      case "createMeeting":
        return <CreateMeetingSection meetingForm={meetingForm} setMeetingForm={setMeetingForm} handleCreateMeeting={handleCreateMeeting} />;
      case "createTask":
        return <CreateTaskSection users={users} taskForm={taskForm} setTaskForm={setTaskForm} handleCreateTask={handleCreateTask} />;
      case "createProject":
        return (
          <CreateProjectSection
            projectForm={projectForm}
            setProjectForm={setProjectForm}
            projectFormTab={projectFormTab}
            setProjectFormTab={setProjectFormTab}
            handleCreateProject={handleCreateProject}
            cancelProjectForm={cancelProjectForm}
            isEditing={Boolean(editProject)}
          />
        );
      case "createUser":
        return (
          <CreateUserSection
            userForm={userForm}
            setUserForm={setUserForm}
            handleCreateUser={handleCreateUser}
            showPw={showPw}
            setShowPw={setShowPw}
          />
        );
      default:
        return null;
    }
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Syne:wght@500;600;700;800&family=Inter:wght@300;400;500;600&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        html, body { background: ${T.bg}; min-height: 100vh; }
        ::placeholder { color: ${T.textMuted}; font-size: 13px; }
        select option { background: #fff; color: ${T.textPrimary}; }
        input[type=date]::-webkit-calendar-picker-indicator { cursor: pointer; opacity: .5; }

        .card { transition: border-color .2s, box-shadow .2s, transform .2s; }
        .card:hover { border-color: ${T.brandMid} !important; box-shadow: 0 4px 24px rgba(247, 147, 30,.08) !important; transform: translateY(-1px); }

        .inp { transition: border-color .18s, box-shadow .18s; }
        .inp:focus { border-color: ${T.brand} !important; box-shadow: 0 0 0 3px rgba(247, 147, 30,.1) !important; outline: none; background: #fff !important; }

        .data-row { transition: background .15s; }
        .data-row:hover { background: ${T.brandLight} !important; }

        .sidebar-nav { scrollbar-width: none; -ms-overflow-style: none; }
        .sidebar-nav::-webkit-scrollbar { display: none; }
        .sb-cat-btn { border: none; background: transparent; cursor: pointer; font-family: inherit; width: 100%; display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; border-radius: 7px; transition: background .15s, color .15s; }
        .sb-cat-btn:hover { background: rgba(255,255,255,0.05); }
        .sb-cat-btn:hover .sb-cat-label { color: #cbd5e1 !important; }
        .nav-btn { border: none; cursor: pointer; font-family: inherit; background: transparent; transition: all .16s ease; }
        .nav-btn:hover:not(.nav-active):not(:disabled) { background: ${SB.hoverBg} !important; color: #ffffff !important; transform: translateX(2px); }

        .pri-btn { transition: filter .18s, transform .15s, box-shadow .18s; cursor: pointer; border: none; font-family: inherit; }
        .pri-btn:hover { filter: brightness(1.07); transform: translateY(-1px); box-shadow: 0 6px 20px rgba(247, 147, 30,.3); }
        .pri-btn:active { transform: translateY(0); filter: brightness(.97); }

        .logout-btn { transition: background .16s, color .16s; cursor: pointer; border: none; font-family: inherit; }
        .logout-btn:hover { background: rgba(220,38,38,0.15) !important; color: #f87171 !important; }

        @keyframes fadeUp  { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes cardIn  { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes toastIn { from { opacity: 0; transform: translateX(20px); } to { opacity: 1; transform: translateX(0); } }
        @keyframes fadeIn  { from { opacity: 0; } to { opacity: 1; } }
        @keyframes slideUp { from { opacity: 0; transform: translateY(24px) scale(.97); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes pulse   { 0%,100% { opacity: 1; } 50% { opacity: .4; } }

        .fade-up { animation: fadeUp .32s cubic-bezier(.22,1,.36,1) both; }
        .card-in  { animation: cardIn  .36s cubic-bezier(.22,1,.36,1) both; }
        textarea.inp { resize: vertical; }
        select.inp { appearance: none; }
        .recharts-cartesian-axis-tick text { font-family: 'Inter', sans-serif; font-size: 12px; fill: ${T.textMuted}; }
        .recharts-legend-item-text { font-family: 'Inter', sans-serif !important; font-size: 12px !important; color: ${T.textSecondary} !important; }
        .recharts-wrapper:focus,
        .recharts-wrapper *:focus,
        .recharts-surface:focus {
          outline: none !important;
        }
      `}</style>

      <div style={{ minHeight: "100vh", background: T.bg, fontFamily: "'Inter', sans-serif", color: T.textSecondary }}>

        {/* ── SIDEBAR ─────────────────────────────────────────────────────── */}
        {navOpen && <div className="m-overlay" onClick={() => setNavOpen(false)} />}
        <aside className={`m-sidebar${navOpen ? " is-open" : ""}`} style={{ position: "fixed", left: 0, top: 0, bottom: 0, width: 242, background: SB.bg, borderRight: `1px solid ${SB.border}`, display: "flex", flexDirection: "column", zIndex: 100, boxShadow: "4px 0 24px rgba(0,0,0,.22)" }}>
          <div style={{ padding: "20px 18px 18px", borderBottom: `1px solid ${SB.border}`, display: "flex", flexDirection: "column", gap: 10 }}>
            <img src={logo} alt="Bharat Bizmart" style={{ height: 32, width: "auto", display: "block" }} />
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6, alignSelf: "flex-start", padding: "3px 9px", borderRadius: 999, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.09)" }}>
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: T.brand, boxShadow: `0 0 6px ${T.brand}` }} />
              <span style={{ fontSize: 10, color: "#cbd5e1", letterSpacing: ".1em", textTransform: "uppercase", fontWeight: 700 }}>
                {ROLE_LABELS[localStorage.getItem("role")] || "Super Admin"} Console
              </span>
            </div>
          </div>
          <nav className="sidebar-nav" onClick={() => setNavOpen(false)} style={{ flex: "1 1 0%", minHeight: 0, overflowY: "auto", padding: "14px 10px 18px", display: "flex", flexDirection: "column", gap: 6 }}>
            {SIDEBAR_SECTIONS.map((section, idx) => {
              const items = TABS.filter((t) => t.section === section.key);
              if (items.length === 0) return null;
              const hasActiveChild = items.some((t) => t.id === tab);
              const isCollapsed = section.collapsible && Boolean(collapsedSections[section.key]) && !hasActiveChild;
              return (
                <div key={section.key} style={{ paddingTop: idx === 0 ? 0 : 8, borderTop: idx === 0 ? "none" : "1px solid rgba(255,255,255,0.06)" }}>
                  {section.collapsible ? (
                    <button
                      type="button"
                      className="sb-cat-btn"
                      onClick={(e) => { e.stopPropagation(); toggleSection(section.key); }}
                      aria-expanded={!isCollapsed}
                      style={{ marginBottom: isCollapsed ? 0 : 4 }}
                    >
                      <span className="sb-cat-label" style={{ fontSize: 10, color: hasActiveChild ? T.brand : SB.sectionLabel, letterSpacing: ".13em", textTransform: "uppercase", fontWeight: 700, transition: "color .15s" }}>
                        {section.label}
                      </span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        {isCollapsed && (
                          <span style={{ fontSize: 10, fontWeight: 600, color: SB.muted, background: "rgba(255,255,255,0.06)", padding: "1px 6px", borderRadius: 999 }}>
                            {items.length}
                          </span>
                        )}
                        <ChevronDown
                          size={13}
                          strokeWidth={2.2}
                          color={SB.muted}
                          style={{ transform: isCollapsed ? "rotate(-90deg)" : "rotate(0deg)", transition: "transform .18s ease" }}
                        />
                      </span>
                    </button>
                  ) : (
                    <div style={{ fontSize: 10, color: SB.sectionLabel, letterSpacing: ".13em", textTransform: "uppercase", fontWeight: 700, padding: "2px 10px 6px" }}>
                      {section.label}
                    </div>
                  )}

                  {!isCollapsed && (
                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      {items.map(({ id, label, Icon, color, disabled }) => {
                        const active = tab === id;
                        const iconColor = disabled ? SB.muted : (color || T.brand);
                        // Colourful, bright icon (no background chip) — the vivid version of the item's colour.
                        const iconGlyphColor = disabled ? SB.muted : vividColor(iconColor);
                        return (
                          <button
                            key={id}
                            className={`nav-btn${active ? " nav-active" : ""}`}
                            disabled={disabled}
                            title={disabled ? "Not available for your role" : undefined}
                            onClick={disabled ? undefined : () => (id === "createProject" ? openCreateProject() : setTab(id))}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              width: "100%",
                              padding: "7px 10px",
                              borderRadius: 9,
                              textAlign: "left",
                              color: disabled ? SB.muted : (active ? "#ffffff" : SB.text),
                              background: active ? SB.activeBg : "transparent",
                              boxShadow: active ? "inset 0 0 0 1px rgba(247,147,30,0.28)" : "none",
                              fontWeight: active ? 600 : 500,
                              fontSize: 13,
                              borderLeft: `3px solid ${active ? T.brand : "transparent"}`,
                              opacity: disabled ? 0.42 : 1,
                              cursor: disabled ? "not-allowed" : "pointer",
                            }}
                          >
                            <span style={{ width: 22, flexShrink: 0, display: "grid", placeItems: "center" }}>
                              <Icon size={17} strokeWidth={2.2} color={iconGlyphColor} style={disabled ? undefined : { filter: `drop-shadow(0 0 5px ${iconGlyphColor})` }} />
                            </span>
                            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
                            {active && <div style={{ width: 6, height: 6, borderRadius: "50%", background: T.brand, boxShadow: `0 0 8px ${T.brand}`, flexShrink: 0 }} />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
          <div style={{ padding: "12px 10px", borderTop: `1px solid ${SB.border}`, background: "rgba(0,0,0,0.16)" }}>
            <button className="logout-btn" onClick={handleLogout} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "9px 12px", borderRadius: 9, color: "#cbd5e1", background: "transparent", fontSize: 13, fontWeight: 500 }}>
              <LogOut size={15} strokeWidth={1.8} /> Sign Out
            </button>
          </div>
        </aside>

        {/* ── CONTENT ─────────────────────────────────────────────────────── */}
        <div className="m-content" style={{ marginLeft: 242, minHeight: "100vh", display: "flex", flexDirection: "column" }}>
          <header className="m-topbar" style={{ position: "sticky", top: 0, zIndex: 50, height: 64, padding: "0 36px", display: "flex", alignItems: "center", justifyContent: "space-between", background: T.header, borderBottom: `1px solid ${T.border}`, backdropFilter: "blur(16px)", boxShadow: "0 1px 0 0 #e8eaf0" }}>
            <button type="button" className="m-menu-btn" aria-label="Open menu" onClick={() => setNavOpen(true)}><Menu size={20} /></button>
            <div className="m-topbar-title">
              <h1 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 17, color: T.textPrimary, lineHeight: 1 }}>{currentLabel}</h1>
              <p style={{ fontSize: 11.5, color: T.textMuted, marginTop: 3 }}>{new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ width: 36, height: 36, borderRadius: "50%", background: "linear-gradient(135deg, #f7931e, #e8590c)", display: "grid", placeItems: "center", boxShadow: "0 2px 10px rgba(247, 147, 30,.3)" }}>
                <Shield size={15} color="#fff" strokeWidth={2} />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: T.textPrimary, lineHeight: 1 }}>{localStorage.getItem("userName") || "Administrator"}</div>
                <div style={{ fontSize: 11, color: T.textMuted, marginTop: 2 }}>{ROLE_LABELS[localStorage.getItem("role")] || "Super Admin"}</div>
              </div>
            </div>
          </header>

          {/* The dashboard is sized to fit one screen (see DashboardSection.css,
              which assumes this 16px top/bottom padding); Clients uses the same
              compact spacing so the two pages match. Other sections keep the
              roomier default. */}
          <main className="m-main" style={{ padding: tab === "dashboard" ? "16px 28px" : tab === "clients" ? "16px 28px 40px" : "30px 36px 64px", flex: 1 }}>
            {renderSection()}
          </main>
        </div>

        {/* ── TOAST ─────────────────────────────────────────────────────────── */}
        {toast && (
          <div style={{ position: "fixed", bottom: 26, right: 26, zIndex: 9999, background: "#fff", border: `1.5px solid ${toast.ok ? T.greenBorder : T.redBorder}`, borderRadius: 13, padding: "14px 18px", fontWeight: 500, fontSize: 13.5, animation: "toastIn .26s cubic-bezier(.22,1,.36,1) both", display: "flex", alignItems: "center", gap: 11, boxShadow: "0 8px 32px rgba(0,0,0,.12)", maxWidth: 340 }}>
            {toast.ok ? <CheckCircle2 size={17} strokeWidth={2} color={T.green} /> : <AlertCircle size={17} strokeWidth={2} color={T.red} />}
            <span style={{ flex: 1, color: T.textPrimary }}>{toast.msg}</span>
            <button onClick={() => setToast(null)} style={{ background: "none", border: "none", cursor: "pointer", color: T.textMuted, display: "flex", padding: 0 }}><X size={14} strokeWidth={2} /></button>
          </div>
        )}

        <DashboardModals
          users={users}
          editTask={editTask}
          setEditTask={setEditTask}
          editTaskForm={editTaskForm}
          setEditTaskForm={setEditTaskForm}
          handleUpdateTask={handleUpdateTask}
          editUser={editUser}
          setEditUser={setEditUser}
          editUserForm={editUserForm}
          setEditUserForm={setEditUserForm}
          showEditPw={showEditPw}
          setShowEditPw={setShowEditPw}
          handleUpdateUser={handleUpdateUser}
          payUser={payUser}
          setPayUser={setPayUser}
          payingSalary={payingSalary}
          salaryForm={salaryForm}
          setSalaryForm={setSalaryForm}
          salaryPreview={salaryPreview}
          handlePaySalary={handlePaySalary}
          deleteTask={deleteTask}
          setDeleteTask={setDeleteTask}
          handleDeleteTask={handleDeleteTask}
          deleteUser={deleteUser}
          setDeleteUser={setDeleteUser}
          handleDeleteUser={handleDeleteUser}
          deleteProject={deleteProject}
          setDeleteProject={setDeleteProject}
          handleDeleteProject={handleDeleteProject}
          deleteExpense={deleteExpense}
          setDeleteExpense={setDeleteExpense}
          handleDeleteExpense={handleDeleteExpense}
          deleteMeeting={deleteMeeting}
          setDeleteMeeting={setDeleteMeeting}
          handleDeleteMeeting={handleDeleteMeeting}
        />

      </div>
    </>
  );
}
