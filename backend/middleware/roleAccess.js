
const requireRole = (...allowedRoles) => {
  const roles = allowedRoles.includes("admin") && !allowedRoles.includes("manager") ? [...allowedRoles, "manager"] : [...allowedRoles];
  // A Branch Sales Manager sells too: everything a sales person may do, they
  // may (their data access is widened to their team by clientOwnership.js).
  if (roles.includes("sales") && !roles.includes("bsm")) roles.push("bsm");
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
