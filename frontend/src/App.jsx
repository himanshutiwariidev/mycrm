import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import Login from "./pages/Login";
import AdminRecovery from "./pages/AdminRecovery";
import AdminDashboard from "./pages/AdminDashboard";
import UserDashboard from "./pages/UserDashboard";
import ClientPaymentsPage from "./pages/ClientPaymentsPage";
import ClientDetailPage from "./pages/ClientDetailPage";
import HrDashboard from "./pages/HrDashboard";
import ManagerDashboard from "./pages/ManagerDashboard";
import SalesDashboard from "./pages/SalesDashboard";
import TelecallerDashboard from "./pages/TelecallerDashboard";
import ClientDashboard from "./pages/ClientDashboard";
import FeedbackPage from "./pages/FeedbackPage";
import ProtectedRoute from "./components/ProtectedRoute";
import ContractBuilderPage from "./features/contract-builder/pages/ContractBuilderPage";



// The Sales Manager role was merged into the Branch Manager ("manager"): an
// old session that still says "salesmanager" is moved over on load.
if (localStorage.getItem("role") === "salesmanager") localStorage.setItem("role", "manager");

const CLIENTS_HOME = { admin: "/admin?tab=clients", manager: "/manager?tab=clients", sales: "/sales?view=clients", bsm: "/sales?view=clients", user: "/dashboard?tab=clients" };
function ClientsHome() {
  return <Navigate to={CLIENTS_HOME[localStorage.getItem("role")] || "/"} replace />;
}

function App() {
  return (
    <BrowserRouter>
      <Toaster position="top-right" richColors />
      <Routes>

        <Route path="/" element={<Login />} />

        {/* Hidden admin credential-recovery page — not linked from Login; the
            super admin's top bar has a "Reset Password" button to it. Unauthenticated by design: this is the
            entry point used precisely when there's no valid admin session. */}
        <Route path="/system/admin-recovery" element={<AdminRecovery />} />
        {/* Public client feedback page (link shared in the client's WhatsApp group) — no login */}
        <Route path="/feedback/:token" element={<FeedbackPage />} />

        <Route
          path="/clients/:clientId/contracts/new"
          element={
            <ProtectedRoute roles={["admin", "manager", "salesmanager", "sales", "bsm", "user"]}>
              <ContractBuilderPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/clients/:clientId/contracts/:contractId/edit"
          element={
            <ProtectedRoute roles={["admin", "manager", "salesmanager", "sales", "bsm", "user"]}>
              <ContractBuilderPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/client/dashboard"
          element={
            <ProtectedRoute role="client">
              <ClientDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin"
          element={
            <ProtectedRoute role="admin">
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/client-payments"
          element={
            <ProtectedRoute role="admin">
              <ClientPaymentsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/clients"
          element={
            <ProtectedRoute roles={["admin", "manager", "salesmanager", "sales", "bsm", "user"]}>
              <ClientsHome />
            </ProtectedRoute>
          }
        />

        <Route
          path="/clients/:clientId"
          element={
            <ProtectedRoute roles={["admin", "manager", "salesmanager", "sales", "bsm", "user"]}>
              <ClientDetailPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute role="user">
              <UserDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/hr"
          element={
            <ProtectedRoute role="hr">
              <HrDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/manager"
          element={
            <ProtectedRoute role="manager">
              <ManagerDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/sales"
          element={
            <ProtectedRoute roles={["sales", "bsm"]}>
              <SalesDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/sales-manager"
          element={<Navigate to="/manager" replace />}
        />

        <Route
          path="/telecaller"
          element={
            <ProtectedRoute role="telecaller">
              <TelecallerDashboard />
            </ProtectedRoute>
          }
        />


      </Routes>
    </BrowserRouter>
  );
}

export default App;