/**
 * Role gate. The branch manager ("manager") has the super admin's access
 * everywhere: any route open to "admin" is open to "manager" too — except
 * the routes guarded with requireSuperAdmin (the super admin's dashboard,
 * mail settings…). Which CLIENTS a manager sees is narrowed separately in
 * middleware/clientOwnership.js (never the super admin's own clients).
 */
const requireRole = (...allowedRoles) => {
  const roles = allowedRoles.includes("admin") && !allowedRoles.includes("manager") ? [...allowedRoles, "manager"] : allowedRoles;
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({ message: "Access denied" });
    }
    next();
  };
};

/** Super admin only — not even the branch manager. */
const requireSuperAdmin = (req, res, next) => {
  if (req.user?.role !== "admin") return res.status(403).json({ message: "Access denied" });
  next();
};

module.exports = { requireRole, requireSuperAdmin };
