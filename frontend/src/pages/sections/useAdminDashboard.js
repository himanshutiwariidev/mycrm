import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Briefcase, Building2, CalendarClock, ClipboardList, Clock,
  FileText, Headset, KeyRound, Laptop, MessageSquareHeart, Layers, LayoutDashboard, NotebookPen, MapPin, Plus, Receipt, Target, UserPlus, Users, Wifi,
  Mail, Navigation, TrendingUp, Wallet,
} from "lucide-react";
import API from "../../services/api";

const USER_EMPTY_FORM = {
  name: "",
  email: "",
  password: "",
  role: "user",
  reportsTo: "",
  empCode: "",
  phone: "",
  bloodGroup: "",
  emergencyContact: "",
  address: "",
  pan: "",
  aadhar: "",
  bankAccount: "",
  doj: "",
  salary: "",
  designation: "",
  department: "",
  remarks: "",
  photoFile: null,
  aadharDocFile: null,
  panDocFile: null,
  otherDocFiles: [],
};
import {
  PROJECT_CHART_COLORS,
  PROJECT_EMPTY_FORM,
  PROJECT_TAB_FIELDS,
  PROJECT_TAB_LABELS,
  PRIORITY_COLORS,
  daysUntil,
  escapeCsvValue,
  fmtMin,
  formatCsvDate,
  listFromResponse,
} from "./shared";

export default function useAdminDashboard() {
  const navigate = useNavigate();

  // Everyone, including deactivated IDs ("old employees") — only the Users
  // section and records like letters/payroll history need those.
  const [allUsers, setUsers] = useState([]);
  // What every picker, list and count uses: deactivated IDs are left out.
  const users = useMemo(() => allUsers.filter((u) => u.isActive !== false), [allUsers]);
  const [tasksState, setTasks] = useState([]);
  const [clients, setClients] = useState([]);
  const [projectsState, setProjects] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [expensesState, setExpenses] = useState([]);
  const [meetingsState, setMeetings] = useState([]);
  const [activityLog, setActivityLog] = useState([]);
  const [dashboardStats, setDashboardStats] = useState({
    totalDeliverables: 0,
    completedDeliverables: 0,
    pendingDeliverables: 0,
    overallCompletionPercent: 0,
    totalRevenue: 0,
    outstandingPayments: 0,
    overduePayments: 0,
    collectedThisMonth: 0,
    totalExpenses: 0,
    netProfit: 0,
  });
  // The branch manager has no Dashboard (the super admin's business overview),
  // so they land on Clients.
  // ?tab=clients (etc.) opens that section directly — e.g. "Back to Clients"
  // from a client page lands here with the sidebar, not on a bare page.
  // The Dashboard (business overview) is the super admin's only — every other
  // role lands on its own first section.
  const defaultTab = { manager: "clients", hr: "hrDashboard", sales: "clients" }[localStorage.getItem("role")] || "dashboard";
  const [tab, setTab] = useState(() => new URLSearchParams(window.location.search).get("tab") || defaultTab);
  const [toast, setToast] = useState(null);
  const [showPw, setShowPw] = useState(false);

  const [userForm, setUserForm] = useState(USER_EMPTY_FORM);
  const [taskForm, setTaskForm] = useState({ title: "", description: "", assignedTo: "", priority: "medium", dueDate: "" });
  const [expenseForm, setExpenseForm] = useState({ title: "", category: "Other", amount: "", expenseDate: new Date().toISOString().slice(0, 10), paymentMethod: "Cash", notes: "" });
  const [meetingForm, setMeetingForm] = useState({ title: "", meetingDate: "", location: "", attendees: "", description: "" });
  const [projectForm, setProjectForm] = useState(PROJECT_EMPTY_FORM);
  const [projectFormTab, setProjectFormTab] = useState("credentials");
  const [projectListTab, setProjectListTab] = useState("credentials");

  const [editTask, setEditTask] = useState(null);
  const [editTaskForm, setEditTaskForm] = useState({});
  const [editUser, setEditUser] = useState(null);
  const [editUserForm, setEditUserForm] = useState({});
  const [editProject, setEditProject] = useState(null);
  const [showEditPw, setShowEditPw] = useState(false);

  const [deleteTask, setDeleteTask] = useState(null);
  const [deleteUser, setDeleteUser] = useState(null);
  const [deleteProject, setDeleteProject] = useState(null);
  const [deleteExpense, setDeleteExpense] = useState(null);
  const [deleteMeeting, setDeleteMeeting] = useState(null);
  const [payUser, setPayUser] = useState(null);
  const [payingSalary, setPayingSalary] = useState(false);
  const [salaryPaidCount, setSalaryPaidCount] = useState(0); // bumps after a payment so Payroll reloads
  // Which form is being submitted ("createUser", "createTask"…) — its button
  // shows "Creating…" and is disabled, and a second click is ignored.
  const [busy, setBusy] = useState("");
  const busyRef = useRef("");
  const guarded = async (key, e, run) => {
    e?.preventDefault?.();
    if (busyRef.current) return;
    busyRef.current = key;
    setBusy(key);
    try {
      await run(e);
    } finally {
      busyRef.current = "";
      setBusy("");
    }
  };
  const [salaryForm, setSalaryForm] = useState({
    salaryMonth: new Date().toISOString().slice(0, 7),
    monthlySalary: "",
    basicSalary: "",
    homeAllowance: "",
    travelAllowance: "",
    medicalAllowance: "",
    otherAllowance: "",
    leaves: "",
    pf: "",
    deductions: "",
  });

  const [attFilters, setAttFilters] = useState({ date: "", userId: "", status: "", month: new Date().toISOString().slice(0, 7) });
  const [attRows, setAttRows] = useState([]);
  const [attLoading, setAttLoading] = useState(false);
  const [attError, setAttError] = useState(null);
  const [attPage, setAttPage] = useState(1);
  const [attPagination, setAttPagination] = useState({ total: 0, totalPages: 1 });
  const [attSummary, setAttSummary] = useState({ todayOverallMinutes: 0, monthlyTotalMinutes: 0 });

  const [leaves, setLeaves] = useState([]);
  const [leaveActionId, setLeaveActionId] = useState(null);

  const [attDashboardDate, setAttDashboardDate] = useState(new Date().toISOString().slice(0, 10));
  const [attDashboard, setAttDashboard] = useState(null);
  const [attDashboardLoading, setAttDashboardLoading] = useState(false);
  const [attDashboardError, setAttDashboardError] = useState(null);

  const tasks = Array.isArray(tasksState) ? tasksState : [];
  const projects = Array.isArray(projectsState) ? projectsState : [];
  const expenses = Array.isArray(expensesState) ? expensesState : [];
  const meetings = Array.isArray(meetingsState) ? meetingsState : [];

  const showToast = (msg, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchUsers = async () => { try { const { data } = await API.get("/users"); setUsers(listFromResponse(data, "users")); } catch { /* dashboard keeps partial data when a widget fails */ } };
  const fetchTasks = async () => { try { const { data } = await API.get("/tasks"); setTasks(listFromResponse(data, "tasks")); } catch { /* dashboard keeps partial data when a widget fails */ } };
  const fetchClients = async () => { try { const { data } = await API.get("/clients"); setClients(listFromResponse(data, "clients")); } catch { /* dashboard keeps partial data when a widget fails */ } };
  const fetchProjects = async () => { try { const { data } = await API.get("/projects"); setProjects(listFromResponse(data, "projects")); } catch { /* dashboard keeps partial data when a widget fails */ } };
  const fetchContracts = async () => { try { const { data } = await API.get("/clients/contracts/all"); setContracts(listFromResponse(data, "contracts")); } catch { /* dashboard keeps partial data when a widget fails */ } };
  const fetchReminders = async () => { try { const { data } = await API.get("/clients/reminders/all"); setReminders(listFromResponse(data, "reminders")); } catch { /* dashboard keeps partial data when a widget fails */ } };
  const fetchExpenses = async () => { try { const { data } = await API.get("/expenses"); setExpenses(listFromResponse(data, "expenses")); } catch { /* dashboard keeps partial data when a widget fails */ } };
  const fetchMeetings = async () => { try { const { data } = await API.get("/meetings"); setMeetings(listFromResponse(data, "meetings")); } catch { /* dashboard keeps partial data when a widget fails */ } };
  const fetchActivityLog = async () => { try { const { data } = await API.get("/clients/activity/all"); setActivityLog(listFromResponse(data, "activity")); } catch { /* dashboard keeps partial data when a widget fails */ } };
  // DashboardSection owns the date range and passes it in; no-arg refetches
  // (e.g. after adding an expense) reuse the last range instead of silently
  // falling back to "this month". The request counter drops stale responses,
  // so a slower earlier request can't overwrite the selected range's numbers.
  const dashboardRangeRef = useRef(null);
  const dashboardRequestRef = useRef(0);
  const fetchDashboardStats = async (range) => {
    if (range?.start && range?.end) dashboardRangeRef.current = { start: range.start, end: range.end };
    const requestId = ++dashboardRequestRef.current;
    try {
      const params = dashboardRangeRef.current || undefined;
      const { data } = await API.get("/clients/dashboard-stats", { params });
      if (requestId === dashboardRequestRef.current) setDashboardStats(data);
    } catch { /* dashboard keeps partial data when a widget fails */ }
  };

  const fetchLeaves = async () => {
    try { const { data } = await API.get("/leaves"); setLeaves(Array.isArray(data) ? data : []); }
    catch { /* dashboard keeps partial data when a widget fails */ }
  };

  useEffect(() => { fetchUsers(); fetchTasks(); fetchClients(); fetchProjects(); fetchContracts(); fetchReminders(); fetchExpenses(); fetchMeetings(); fetchActivityLog(); fetchLeaves(); }, []);

  const handleLeaveDecision = async (leaveId, status) => {
    setLeaveActionId(leaveId);
    try {
      await API.put(`/leaves/${leaveId}/status`, { status });
      showToast(`Leave request ${status}`);
      fetchLeaves();
    } catch (error) {
      showToast(error?.response?.data?.message || "Failed to update leave request", false);
    } finally {
      setLeaveActionId(null);
    }
  };

  const fetchAttendance = async () => {
    setAttLoading(true);
    setAttError(null);
    try {
      const { data } = await API.get("/attendance", { params: { ...attFilters, page: attPage, limit: 10 } });
      setAttRows(Array.isArray(data?.rows) ? data.rows : []);
      setAttPagination(data?.pagination || { total: 0, totalPages: 1 });
      setAttSummary(data?.summary || { todayOverallMinutes: 0, monthlyTotalMinutes: 0 });
    } catch (error) {
      setAttError(error?.response?.data?.message || "Failed to load attendance records");
    } finally {
      setAttLoading(false);
    }
  };

  useEffect(() => { fetchAttendance(); }, [attFilters, attPage]);

  const fetchAttDashboard = async () => {
    setAttDashboardLoading(true);
    setAttDashboardError(null);
    try {
      const { data } = await API.get("/attendance/dashboard", { params: { date: attDashboardDate } });
      setAttDashboard(data);
    } catch (error) {
      setAttDashboardError(error?.response?.data?.message || "Failed to load attendance dashboard");
    } finally { setAttDashboardLoading(false); }
  };

  useEffect(() => { fetchAttDashboard(); }, [attDashboardDate]);

  useEffect(() => {
    if (tab !== "attendance") return;
    const interval = setInterval(() => { fetchAttendance(); fetchLeaves(); fetchAttDashboard(); }, 20000);
    return () => clearInterval(interval);
  }, [tab, attFilters, attPage, attDashboardDate]);

  const setAttFilter = (key, value) => {
    setAttFilters(prev => ({ ...prev, [key]: value }));
    setAttPage(1);
  };

  const handleExport = async () => {
    try {
      const { data } = await API.get("/attendance/export/excel", { params: attFilters, responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([data]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `attendance-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      showToast("Failed to export attendance", false);
    }
  };

  const computeRunning = (row) => row.displayWorkingMinutes ?? 0;
  const attUsers = users.filter(u => !["admin", "client"].includes(u.role));
  const attActiveNow = attRows.filter(r => r.status === "Active").length;
  const selectedDayTotal = fmtMin(attSummary.todayOverallMinutes || 0);

  const uploadUserDocsIfAny = async (userId, form) => {
    const { aadharDocFile, panDocFile, otherDocFiles } = form;
    if (!aadharDocFile && !panDocFile && !(otherDocFiles && otherDocFiles.length)) return;
    const fd = new FormData();
    if (aadharDocFile) fd.append("aadharDoc", aadharDocFile);
    if (panDocFile) fd.append("panDoc", panDocFile);
    (otherDocFiles || []).forEach((f) => fd.append("otherDocs", f));
    await API.post(`/users/${userId}/documents`, fd, { headers: { "Content-Type": "multipart/form-data" } });
  };

  const handleCreateUser = (e) => guarded("createUser", e, runCreateUser);
  const runCreateUser = async (e) => {
    e.preventDefault();
    try {
      const { photoFile, aadharDocFile: _a, panDocFile: _p, otherDocFiles: _o, ...payload } = userForm;
      const { data } = await API.post("/users", payload);
      const createdId = data?.user?._id;
      if (photoFile && createdId) {
        const fd = new FormData();
        fd.append("photo", photoFile);
        await API.post(`/users/${createdId}/photo`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      }
      if (createdId) await uploadUserDocsIfAny(createdId, userForm);
      showToast("User created successfully");
      setUserForm(USER_EMPTY_FORM);
      fetchUsers();
    } catch (error) {
      showToast(error?.response?.data?.message || "Failed to create user", false);
    }
  };

  const handleCreateTask = (e) => guarded("createTask", e, runCreateTask);
  const runCreateTask = async (e) => {
    e.preventDefault();
    try {
      await API.post("/tasks", taskForm);
      showToast("Task created successfully");
      setTaskForm({ title: "", description: "", assignedTo: "", priority: "medium", dueDate: "" });
      fetchTasks();
    } catch {
      showToast("Failed to create task", false);
    }
  };

  const handleCreateExpense = (e) => guarded("createExpense", e, runCreateExpense);
  const runCreateExpense = async (e) => {
    e.preventDefault();
    try {
      await API.post("/expenses", expenseForm);
      showToast("Expense recorded successfully");
      setExpenseForm({ title: "", category: "Other", amount: "", expenseDate: new Date().toISOString().slice(0, 10), paymentMethod: "Cash", notes: "" });
      fetchExpenses();
      fetchDashboardStats();
    } catch (error) {
      showToast(error?.response?.data?.message || "Failed to record expense", false);
    }
  };

  const handleDeleteExpense = async () => {
    try {
      await API.delete(`/expenses/${deleteExpense._id}`);
      showToast("Expense deleted");
      setDeleteExpense(null);
      fetchExpenses();
      fetchDashboardStats();
    } catch {
      showToast("Failed to delete expense", false);
    }
  };

  const handleCreateMeeting = (e) => guarded("createMeeting", e, runCreateMeeting);
  const runCreateMeeting = async (e) => {
    e.preventDefault();
    try {
      const attendees = meetingForm.attendees
        ? meetingForm.attendees.split(",").map((a) => a.trim()).filter(Boolean)
        : [];
      await API.post("/meetings", { ...meetingForm, attendees });
      showToast("Meeting scheduled successfully");
      setMeetingForm({ title: "", meetingDate: "", location: "", attendees: "", description: "" });
      fetchMeetings();
    } catch (error) {
      showToast(error?.response?.data?.message || "Failed to schedule meeting", false);
    }
  };

  const handleDeleteMeeting = async () => {
    try {
      await API.delete(`/meetings/${deleteMeeting._id}`);
      showToast("Meeting deleted");
      setDeleteMeeting(null);
      fetchMeetings();
    } catch {
      showToast("Failed to delete meeting", false);
    }
  };

  const handleCreateProject = (e) => guarded("createProject", e, runCreateProject);
  const runCreateProject = async (e) => {
    e.preventDefault();
    const normalizedCredentials = (projectForm.credentials || [])
      .map(credential => ({
        credentialType: credential.credentialType || "",
        userId: credential.userId || "",
        password: credential.password || "",
      }))
      .filter(credential => credential.credentialType || credential.userId || credential.password);
    const payload = {
      ...projectForm,
      projectCategory: projectFormTab || projectForm.projectCategory || "credentials",
      credentials: normalizedCredentials,
      credentialType: normalizedCredentials[0]?.credentialType || projectForm.credentialType || "",
      userId: normalizedCredentials[0]?.userId || projectForm.userId || "",
      password: normalizedCredentials[0]?.password || projectForm.password || "",
    };

    try {
      if (editProject) {
        await API.put(`/projects/${editProject._id}`, payload);
        showToast("Project updated successfully");
      } else {
        await API.post("/projects", payload);
        showToast("Project saved successfully");
      }
      setEditProject(null);
      setProjectForm(PROJECT_EMPTY_FORM);
      setProjectFormTab("credentials");
      setProjectListTab(payload.projectCategory);
      fetchProjects();
      setTab("projects");
    } catch (error) {
      showToast(error?.response?.data?.message || (editProject ? "Failed to update project" : "Failed to save project"), false);
    }
  };

  // `category` = the Credentials tab to open the form on ("credentials" / "domainDetails").
  const openCreateProject = (category) => {
    setEditProject(null);
    const tabId = category === "domainDetails" ? "domainDetails" : "credentials";
    setProjectForm({ ...PROJECT_EMPTY_FORM, projectCategory: tabId });
    setProjectFormTab(tabId);
    setTab("createProject");
  };

  const openEditProject = (project) => {
    const toDateInput = (value) => {
      if (!value) return "";
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return "";
      return date.toISOString().slice(0, 10);
    };

    setEditProject(project);
    const projectCategory = project.projectCategory || "allProjects";
    const credentials = project.credentials?.length
      ? project.credentials.map(credential => ({
        credentialType: credential.credentialType || "",
        userId: credential.userId || "",
        password: credential.password || "",
      }))
      : [{ credentialType: project.credentialType || "", userId: project.userId || "", password: project.password || "" }];
    setProjectFormTab(projectCategory);
    setProjectForm({
      projectCategory,
      companyName: project.companyName || "",
      domain: project.domain || "",
      handoverdate: toDateInput(project.handoverdate),
      salesPerson: project.salesPerson || "",
      businesstype: project.businesstype || "",
      assignTo: project.assignTo || "",
      technology: project.technology || "",
      deployedDate: toDateInput(project.deployedDate),
      developer: project.developer || "",
      websiteDueDate: toDateInput(project.websiteDueDate),
      domainDueDate: toDateInput(project.domainDueDate),
      platform: project.platform || "",
      domainProvider: project.domainProvider || "",
      hostingProvider: project.hostingProvider || "",
      domainOwnership: project.domainOwnership || "",
      hostingOwnership: project.hostingOwnership || "",
      status: project.status || "Active",
      userId: project.userId || "",
      password: project.password || "",
      credentialType: project.credentialType || "",
      credentials,
    });
    setTab("createProject");
  };

  const cancelProjectForm = () => {
    setEditProject(null);
    setProjectForm(PROJECT_EMPTY_FORM);
    setProjectFormTab("credentials");
    setTab("projects");
  };

  const handleDownloadProjectsCsv = (selectedProjectTab = "credentials") => {
    const getProjectCategory = (project) => {
      if (project.projectCategory && project.projectCategory !== "allProjects") return project.projectCategory;
      if (project.assignTo || project.technology) return "ongoingProjects";
      return project.projectCategory || "allProjects";
    };
    const projectsToExport = projects.filter(project => getProjectCategory(project) === selectedProjectTab);
    const tabLabel = PROJECT_TAB_LABELS[selectedProjectTab] || "Projects";

    if (!projectsToExport.length) {
      showToast(`No ${tabLabel.toLowerCase()} available to export`, false);
      return;
    }

    const formatCredentialsForCsv = (project) => {
      const credentials = project.credentials?.length
        ? project.credentials
        : project.credentialType || project.userId || project.password
          ? [{ credentialType: project.credentialType, userId: project.userId, password: project.password }]
          : [];
      return credentials
        .map(credential => [credential.credentialType, credential.userId, credential.password].filter(Boolean).join(" - "))
        .filter(Boolean)
        .join(" | ");
    };
    const exportFields = [
      { key: "projectCategory", label: "Project Tab" },
      ...(PROJECT_TAB_FIELDS[selectedProjectTab] || PROJECT_TAB_FIELDS.allProjects),
      ...(selectedProjectTab === "allProjects" ? [{ key: "status", label: "Status" }] : []),
      ...(selectedProjectTab === "credentials" ? [{ key: "credentials", label: "Credentials" }] : []),
    ];

    const header = exportFields.map(field => escapeCsvValue(field.label)).join(",");
    const rows = projectsToExport.map(project => exportFields.map(field => {
      let rawValue = project[field.key];
      if (field.key === "projectCategory") rawValue = PROJECT_TAB_LABELS[project.projectCategory] || project.projectCategory;
      if (field.key === "credentials") rawValue = formatCredentialsForCsv(project);
      const value = field.type === "date" ? formatCsvDate(rawValue) : rawValue;
      return escapeCsvValue(value);
    }).join(","));
    const csv = [header, ...rows].join("\r\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${tabLabel.toLowerCase().replace(/\s+/g, "-")}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
    showToast(`${tabLabel} CSV downloaded`);
  };

  const openEditTask = (task) => {
    setEditTask(task);
    setEditTaskForm({ title: task.title || "", description: task.description || "", assignedTo: task.assignedTo?._id || task.assignedTo || "", priority: task.priority || "medium", status: task.status || "pending", dueDate: task.dueDate ? task.dueDate.slice(0, 10) : "" });
  };

  const handleUpdateTask = (e) => guarded("updateTask", e, runUpdateTask);
  const runUpdateTask = async (e) => {
    e.preventDefault();
    try { await API.put(`/tasks/update-task/${editTask._id}`, editTaskForm); showToast("Task updated successfully"); setEditTask(null); fetchTasks(); }
    catch { showToast("Failed to update task", false); }
  };

  const handleDeleteTask = async () => {
    try { await API.delete(`/tasks/${deleteTask._id}`); showToast("Task deleted"); setDeleteTask(null); fetchTasks(); }
    catch { showToast("Failed to delete task", false); }
  };

  const openEditUser = (user) => {
    setEditUser(user);
    setEditUserForm({
      name: user.name || "",
      email: user.email || "",
      role: user.role || "user",
      reportsTo: user.reportsTo || "",
      password: "",
      empCode: user.empCode || "",
      phone: user.phone || "",
      bloodGroup: user.bloodGroup || "",
      emergencyContact: user.emergencyContact || "",
      address: user.address || "",
      pan: user.pan || "",
      aadhar: user.aadhar || "",
      bankAccount: user.bankAccount || "",
      doj: user.doj ? new Date(user.doj).toISOString().slice(0, 10) : "",
      salary: user.salary ?? "",
      designation: user.designation || "",
      department: user.department || "",
      remarks: user.remarks || "",
      photoFile: null,
      aadharDocFile: null,
      panDocFile: null,
      otherDocFiles: [],
      existingAadharDoc: user.aadharDoc || null,
      existingPanDoc: user.panDoc || null,
      existingOtherDocs: user.otherDocs || [],
    });
    setShowEditPw(false);
  };

  const handleUpdateUser = (e) => guarded("updateUser", e, runUpdateUser);
  const runUpdateUser = async (e) => {
    e.preventDefault();
    // Send only what actually changed. Re-sending the untouched name/role made
    // a plain password reset fail whenever the existing name or role didn't
    // pass the server's checks (e.g. "Priya Nair (Demo)").
    const payload = {};
    const name = editUserForm.name.trim();
    const email = editUserForm.email.trim();
    if (name !== (editUser.name || "")) payload.name = name;
    if (email.toLowerCase() !== (editUser.email || "").toLowerCase()) payload.email = email;
    if (editUserForm.role !== editUser.role) payload.role = editUserForm.role;
    // Team (Branch Sales Manager) — only meaningful for sales people / telecallers.
    const nextTeam = ["sales", "telecaller"].includes(editUserForm.role) ? editUserForm.reportsTo || "" : "";
    if (nextTeam !== String(editUser.reportsTo || "")) payload.reportsTo = nextTeam || null;
    if (editUserForm.password) payload.password = editUserForm.password;

    const strFields = ["empCode", "phone", "bloodGroup", "emergencyContact", "address", "pan", "aadhar", "bankAccount", "designation", "department", "remarks"];
    for (const key of strFields) {
      const next = (editUserForm[key] || "").trim();
      const prev = (editUser[key] || "").trim();
      if (next !== prev) payload[key] = next;
    }

    const prevDoj = editUser.doj ? new Date(editUser.doj).toISOString().slice(0, 10) : "";
    if ((editUserForm.doj || "") !== prevDoj) payload.doj = editUserForm.doj || null;

    const prevSalary = editUser.salary ?? "";
    if (String(editUserForm.salary ?? "") !== String(prevSalary)) {
      payload.salary = editUserForm.salary === "" ? null : Number(editUserForm.salary);
    }

    const hasPhoto = Boolean(editUserForm.photoFile);
    const hasDocs = Boolean(editUserForm.aadharDocFile || editUserForm.panDocFile || editUserForm.otherDocFiles?.length);
    if (!Object.keys(payload).length && !hasPhoto && !hasDocs) { setEditUser(null); showToast("No changes to save"); return; }
    try {
      if (Object.keys(payload).length) {
        await API.put(`/users/${editUser._id}`, payload);
      }
      if (hasPhoto) {
        const fd = new FormData();
        fd.append("photo", editUserForm.photoFile);
        await API.post(`/users/${editUser._id}/photo`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      }
      if (hasDocs) {
        await uploadUserDocsIfAny(editUser._id, editUserForm);
      }
      showToast(Object.keys(payload).length === 1 && payload.password && !hasPhoto && !hasDocs ? `Password updated for ${editUser.name}` : "User updated successfully");
      setEditUser(null);
      fetchUsers();
    } catch (err) {
      const data = err.response?.data;
      showToast(data?.errors?.[0]?.message || data?.message || "Failed to update user", false);
    }
  };

  const handleDeleteUser = async () => {
    try { await API.delete(`/users/${deleteUser._id}`); showToast("User deleted"); setDeleteUser(null); fetchUsers(); }
    catch { showToast("Failed to delete user", false); }
  };

  const handleToggleUserStatus = async (user) => {
    const nextActive = user.isActive === false;
    try {
      await API.put(`/users/${user._id}`, { isActive: nextActive });
      showToast(`${user.name} marked ${nextActive ? "active" : "inactive"}`);
      fetchUsers();
    } catch (err) {
      showToast(err?.response?.data?.message || "Failed to update user status", false);
    }
  };

  const handleDeleteProject = async () => {
    try { await API.delete(`/projects/${deleteProject._id}`); showToast("Project deleted"); setDeleteProject(null); fetchProjects(); }
    catch { showToast("Failed to delete project", false); }
  };

  const handleLogout = async () => {
    try { await API.post("/users/logout"); } catch { /* local logout should continue if API logout fails */ }
    localStorage.clear();
    navigate("/");
  };

  const salaryPreview = useMemo(() => {
    const salaryMonth = salaryForm.salaryMonth;
    const basicSalary = Number(salaryForm.basicSalary) || 0;
    const homeAllowance = Number(salaryForm.homeAllowance) || 0;
    const travelAllowance = Number(salaryForm.travelAllowance) || 0;
    const medicalAllowance = Number(salaryForm.medicalAllowance) || 0;
    const otherAllowance = Number(salaryForm.otherAllowance) || 0;
    const leavesInput = Math.max(0, Number(salaryForm.leaves) || 0);
    const pf = Number(salaryForm.pf) || 0;
    const deductions = Number(salaryForm.deductions) || 0;

    const match = /^(\d{4})-(\d{2})$/.exec(String(salaryMonth || "").trim());
    const daysInMonth = match ? new Date(Number(match[1]), Number(match[2]), 0).getDate() : 30;
    const leaves = Math.min(leavesInput, daysInMonth);
    const totalAllowances = homeAllowance + travelAllowance + medicalAllowance + otherAllowance;
    const grossSalary = basicSalary + totalAllowances;
    const leaveDeduction = Number(((grossSalary / Math.max(daysInMonth, 1)) * leaves).toFixed(2));
    const totalDeductions = pf + deductions + leaveDeduction;
    const inHand = Math.max(0, Number((grossSalary - totalDeductions).toFixed(2)));

    return { daysInMonth, leaves, leaveDeduction, totalAllowances, totalDeductions, inHand };
  }, [salaryForm]);

  // Split monthly salary: Basic 40%, HRA 50% of Basic (20%), Conveyance 10%,
  // Medical 8%, and remaining 22% as Other Allowance.
  const splitMonthlySalary = (monthlyValue) => {
    const m = Number(monthlyValue);
    if (!Number.isFinite(m) || m <= 0) {
      return { basicSalary: "", homeAllowance: "", travelAllowance: "", medicalAllowance: "", otherAllowance: "" };
    }
    const r2 = (n) => Math.round(n * 100) / 100;
    const basic = r2(m * 0.4);
    const hra = r2(basic * 0.5);
    const conveyance = r2(m * 0.1);
    const medical = r2(m * 0.08);
    const other = Math.max(0, r2(m - basic - hra - conveyance - medical));
    return {
      basicSalary: String(basic),
      homeAllowance: String(hra),
      travelAllowance: String(conveyance),
      medicalAllowance: String(medical),
      otherAllowance: String(other),
    };
  };

  // `month` (YYYY-MM) is the month picked in Payroll; components auto-split
  // from the employee's monthly salary on their profile (all editable).
  const openPaySalary = (user, month) => {
    setPayUser(user);
    const monthly = user?.salary ? String(user.salary) : "";
    setSalaryForm({
      salaryMonth: month || new Date().toISOString().slice(0, 7),
      monthlySalary: monthly,
      ...splitMonthlySalary(monthly),
      leaves: "",
      pf: "",
      deductions: "",
    });
  };

  const handlePaySalary = (e) => guarded("paySalary", e, runPaySalary);
  const runPaySalary = async (e) => {
    e.preventDefault();
    if (!payUser) return;

    setPayingSalary(true);
    try {
      await API.post(`/salary/pay/${payUser._id}`, salaryForm);
      showToast(`Salary slip sent to ${payUser.email} · added to Expenses`);
      setPayUser(null);
      fetchExpenses(); // the paid salary is recorded as an expense automatically
      setSalaryPaidCount((n) => n + 1);
    } catch (error) {
      showToast(error?.response?.data?.message || "Failed to send salary slip", false);
    } finally {
      setPayingSalary(false);
    }
  };

  // Task documents are the single source of truth for assigned work — both
  // manually-created tasks and the ones auto-generated from contract
  // deliverables (see backend createContract) live in the same `tasks` array.
  const totalTaskCount = tasks.length;

  const done = tasks.filter(t => t.status === "completed").length;
  const inProg = tasks.filter(t => t.status === "in-progress").length;
  const pend = tasks.filter(t => !t.status || t.status === "pending").length;
  const admins = users.filter(u => u.role === "admin").length;
  const regularUsers = users.filter(u => u.role === "user").length;
  const completionRate = totalTaskCount ? Math.round((done / totalTaskCount) * 100) : 0;
  const activeProjects = projects.filter(p => p.status === "Active").length;

  const getProjectCategory = (project) => {
    if (project.projectCategory && project.projectCategory !== "allProjects") return project.projectCategory;
    if (project.assignTo || project.technology) return "ongoingProjects";
    return project.projectCategory || "allProjects";
  };

  const ongoingProjects = projects.filter(project => getProjectCategory(project) === "ongoingProjects").length;

  const projectDueStats = projects.reduce((stats, project) => {
    const websiteDays = daysUntil(project.websiteDueDate);
    const domainDays = daysUntil(project.domainDueDate);
    if (websiteDays !== null && websiteDays < 0) stats.overdue += 1;
    if (domainDays !== null && domainDays < 0) stats.overdue += 1;
    if (websiteDays !== null && websiteDays >= 0 && websiteDays <= 30) stats.websiteDueSoon += 1;
    if (domainDays !== null && domainDays >= 0 && domainDays <= 30) stats.domainDueSoon += 1;
    return stats;
  }, { websiteDueSoon: 0, domainDueSoon: 0, overdue: 0 });

  const projectDueDetails = projects.reduce((details, project) => {
    const projectName = project.companyName || project.domain || "Unnamed project";
    const websiteDays = daysUntil(project.websiteDueDate);
    const domainDays = daysUntil(project.domainDueDate);
    if (websiteDays !== null && websiteDays >= 0 && websiteDays <= 30) {
      details.websiteDueSoon.push({ name: projectName, domain: project.domain, date: project.websiteDueDate, type: "Website" });
    }
    if (domainDays !== null && domainDays >= 0 && domainDays <= 30) {
      details.domainDueSoon.push({ name: projectName, domain: project.domain, date: project.domainDueDate, type: "Domain" });
    }
    if (websiteDays !== null && websiteDays < 0) {
      details.overdue.push({ name: projectName, domain: project.domain, date: project.websiteDueDate, type: "Website" });
    }
    if (domainDays !== null && domainDays < 0) {
      details.overdue.push({ name: projectName, domain: project.domain, date: project.domainDueDate, type: "Domain" });
    }
    return details;
  }, { websiteDueSoon: [], domainDueSoon: [], overdue: [] });

  const projectAssignChartData = Object.entries(
    projects.reduce((acc, project) => {
      const assignee = (project.assignTo || "").trim();
      if (!assignee) return acc;
      acc[assignee] = (acc[assignee] || 0) + 1;
      return acc;
    }, {})
  )
    .map(([name, value], i) => ({ name, value, fill: PROJECT_CHART_COLORS[i % PROJECT_CHART_COLORS.length] }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  const projectPlatformChartData = Object.entries(
    projects.reduce((acc, project) => {
      const platform = (project.platform || project.technology || "").trim();
      if (!platform) return acc;
      acc[platform] = (acc[platform] || 0) + 1;
      return acc;
    }, {})
  )
    .map(([name, count], i) => ({ name, count, fill: PROJECT_CHART_COLORS[i % PROJECT_CHART_COLORS.length] }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const projectDueChartData = [
    { id: "websiteDueSoon", name: "Website Due", count: projectDueStats.websiteDueSoon, fill: "#0891b2", projects: projectDueDetails.websiteDueSoon },
    { id: "domainDueSoon", name: "Domain Due", count: projectDueStats.domainDueSoon, fill: "#d97706", projects: projectDueDetails.domainDueSoon },
    { id: "overdue", name: "Overdue", count: projectDueStats.overdue, fill: "#dc2626", projects: projectDueDetails.overdue },
  ];

  const statusPieData = [
    { name: "Completed", value: done },
    { name: "In Progress", value: inProg },
    { name: "Pending", value: pend },
  ].filter(d => d.value > 0);

  const priorityBarData = [
    { name: "Low", count: tasks.filter(t => t.priority === "low").length, fill: PRIORITY_COLORS.low },
    { name: "Medium", count: tasks.filter(t => t.priority === "medium").length, fill: PRIORITY_COLORS.medium },
    { name: "High", count: tasks.filter(t => t.priority === "high").length, fill: PRIORITY_COLORS.high },
  ];

  const tasksByUser = users
    .filter(u => u.role === "user")
    .map(u => ({
      name: u.name?.split(" ")[0] || "?",
      total: tasks.filter(t => t.assignedTo?._id === u._id || t.assignedTo === u._id).length,
      done: tasks.filter(t => (t.assignedTo?._id === u._id || t.assignedTo === u._id) && t.status === "completed").length,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);

  const role = localStorage.getItem("role") || "";

  const ROLE_TABS = {
    hr: [
      { id: "hrDashboard", label: "Dashboard", Icon: LayoutDashboard, section: "overview", color: "#7c3aed" },
      { id: "users", label: "Users", Icon: Users, section: "people", color: "#db2777" },
      // Attendance is switched off for now (no longer recorded): greyed out and unclickable.
      { id: "attendance", label: "Attendance", Icon: Clock, section: "people", color: "#d97706", disabled: true },
      { id: "salary", label: "Salary", Icon: Briefcase, section: "people", color: "#9333ea" },
      { id: "letters", label: "Letters", Icon: FileText, section: "people", color: "#2563eb" },
      { id: "assets", label: "Assets", Icon: Laptop, section: "resources", color: "#7c3aed" },
      // HR's own daily report (their ID card is on their Dashboard)
      { id: "myDailyReport", label: "My Daily Report", Icon: NotebookPen, section: "overview", color: "#0891b2" },
      { id: "expenses", label: "Expenses", Icon: Receipt, section: "finance", color: "#16a34a" },
      { id: "recharges", label: "Recharges", Icon: Wifi, section: "finance", color: "#0284c7" },
      { id: "subscriptions", label: "Subscriptions", Icon: Layers, section: "finance", color: "#7c3aed" },
      { id: "createExpense", label: "New Expense", Icon: Plus, section: "actions", color: "#16a34a" },
      { id: "createUser", label: "New User", Icon: UserPlus, section: "actions", color: "#db2777" },
    ],
    sales: [
      { id: "clients", label: "Clients", Icon: Building2, section: "crm", color: "#2563eb" },
    ],
  };

  // The full admin-like tab set — also the base a manager's sidebar is built
  // from (see below), since a manager must see every sidebar entry, just
  // with everything besides Tasks/Users greyed out and unclickable.
  const ALL_TABS = [
    // Overview
    { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard, section: "overview", color: "#7c3aed" },
    // Sales & CRM
    { id: "clients", label: "Clients", Icon: Building2, section: "crm", color: "#2563eb" },
    { id: "telecalling", label: "Telecalling", Icon: Headset, section: "crm", color: "#0891b2" },
    { id: "clientVisits", label: "Client Visits", Icon: MapPin, section: "crm", color: "#dc2626" },
    { id: "meetings", label: "Meetings", Icon: CalendarClock, section: "crm", color: "#f7931e" },
    { id: "targets", label: "Targets", Icon: Target, section: "crm", color: "#f7931e" },
    // Operations
    { id: "tasks", label: "All Tasks", Icon: ClipboardList, section: "operations", color: "#0891b2" },
    // Every employee's daily work report — super admin only.
    { id: "dailyReports", label: "Daily Reports", Icon: NotebookPen, section: "operations", color: "#0891b2" },
    { id: "feedback", label: "Client Feedback", Icon: MessageSquareHeart, section: "operations", color: "#f59e0b" },
    // People & HR
    { id: "users", label: "All Users", Icon: Users, section: "people", color: "#db2777" },
    // Attendance is switched off for now (no longer recorded): greyed out and unclickable.
      { id: "attendance", label: "Attendance", Icon: Clock, section: "people", color: "#d97706", disabled: true },
    { id: "salary", label: "Salary", Icon: Briefcase, section: "people", color: "#9333ea" },
    { id: "letters", label: "Letters", Icon: FileText, section: "people", color: "#2563eb" },
    // Assets & Access
    { id: "assets", label: "Assets", Icon: Laptop, section: "resources", color: "#7c3aed" },
    { id: "projects", label: "Credentials", Icon: KeyRound, section: "resources", color: "#0f766e" },
    // Finance
    { id: "expenses", label: "Expenses", Icon: Receipt, section: "finance", color: "#16a34a" },
    { id: "recharges", label: "Recharges", Icon: Wifi, section: "finance", color: "#0284c7" },
    { id: "subscriptions", label: "Subscriptions", Icon: Layers, section: "finance", color: "#7c3aed" },
    // Settings — the company mailbox all CRM emails go from (super admin only)
    { id: "mailSettings", label: "Mail Settings", Icon: Mail, section: "settings", color: "#2563eb" },
    // Quick Create
    { id: "createTask", label: "New Task", Icon: Plus, section: "actions", color: "#0891b2" },
    { id: "createProject", label: "New Credential", Icon: Plus, section: "actions", color: "#0f766e" },
    { id: "createExpense", label: "New Expense", Icon: Plus, section: "actions", color: "#16a34a" },
    { id: "createMeeting", label: "New Meeting", Icon: Plus, section: "actions", color: "#f7931e" },
    { id: "createUser", label: "New User", Icon: UserPlus, section: "actions", color: "#db2777" },
  ];

  // Branch manager: everything the super admin has, except the super admin's
  // Dashboard and Mail Settings (and, server-side, the super admin's own
  // clients). Kept as an explicit branch rather than the "unknown role"
  // fallback below.
  const MANAGER_HIDDEN_IDS = new Set(["dashboard", "mailSettings"]);

  // A manager's own home (ID card + details) and daily report (the admin-only "Daily Reports" stays disabled for them).
  const MANAGER_OWN_TABS = [
    { id: "myHome", label: "My Home", Icon: LayoutDashboard, section: "overview", color: "#7c3aed" },
    { id: "myDailyReport", label: "My Daily Report", Icon: NotebookPen, section: "overview", color: "#0891b2" },
    { id: "mySalary", label: "My Salary", Icon: Wallet, section: "overview", color: "#16a34a" },
    // What the old Sales Manager panel had (merged into the branch manager).
    { id: "salesTeam", label: "Sales Team", Icon: TrendingUp, section: "crm", color: "#7c3aed" },
    { id: "myVisits", label: "My Visit Check-in", Icon: Navigation, section: "crm", color: "#16a34a" },
  ];
  const TABS = role === "manager"
    ? [...MANAGER_OWN_TABS, ...ALL_TABS.filter((t) => !MANAGER_HIDDEN_IDS.has(t.id))]
    : ROLE_TABS[role] || ALL_TABS; // fallback to admin-like access if role is missing/unknown

  const currentLabel = TABS.find(t => t.id === tab)?.label || "Dashboard";

  // A ?tab= this role can't open (unknown, or disabled for a manager) falls
  // back to the default; the current section is mirrored into the URL so a
  // refresh or a link back keeps the user where they were.
  const tabAllowed = TABS.some((t) => t.id === tab && !t.disabled);
  useEffect(() => {
    if (!tabAllowed) { setTab(defaultTab); return; }
    const url = new URL(window.location.href);
    if (url.searchParams.get("tab") !== tab) {
      url.searchParams.set("tab", tab);
      window.history.replaceState(window.history.state, "", url);
    }
  }, [tab, tabAllowed, defaultTab]);

  return {
    users, allUsers, tasks, clients, projects, contracts, reminders, expenses, meetings, activityLog, dashboardStats,
    // Never render a section this role can't open — not even for the first
    // paint before the effect above switches to the default.
    tab: tabAllowed ? tab : defaultTab, setTab, salaryPaidCount, busy, toast, setToast, showPw, setShowPw,
    userForm, setUserForm, taskForm, setTaskForm, expenseForm, setExpenseForm, meetingForm, setMeetingForm, projectForm, setProjectForm, projectFormTab, setProjectFormTab, projectListTab, setProjectListTab,
    editTask, setEditTask, editTaskForm, setEditTaskForm,
    editUser, setEditUser, editUserForm, setEditUserForm, editProject, setEditProject, showEditPw, setShowEditPw,
    deleteTask, setDeleteTask, deleteUser, setDeleteUser, deleteProject, setDeleteProject, deleteExpense, setDeleteExpense, deleteMeeting, setDeleteMeeting,
    payUser, setPayUser, payingSalary, salaryForm, setSalaryForm, salaryPreview,
    handleCreateUser, handleCreateTask, handleCreateExpense, handleDeleteExpense, handleCreateMeeting, handleDeleteMeeting, handleCreateProject, handleDownloadProjectsCsv,
    openCreateProject, openEditProject, cancelProjectForm,
    openEditTask, handleUpdateTask, handleDeleteTask,
    openEditUser, handleUpdateUser, handleDeleteUser, handleToggleUserStatus,
    openPaySalary, handlePaySalary, handleDeleteProject, handleLogout,
    done, inProg, pend, completionRate, activeProjects, ongoingProjects,
    projectDueStats, projectAssignChartData, projectPlatformChartData, projectDueChartData,
    statusPieData, priorityBarData,
    tasksByUser, admins, regularUsers, totalTaskCount, TABS, currentLabel,
    fetchDashboardStats,
    attFilters, setAttFilter, setAttFilters, attUsers, handleExport, attError, attLoading,
    attRows, computeRunning, attPagination, attPage, setAttPage, selectedDayTotal, attSummary, attActiveNow,
    leaves, leaveActionId, handleLeaveDecision,
    attDashboard, attDashboardLoading, attDashboardError, attDashboardDate, setAttDashboardDate,
  };
}
