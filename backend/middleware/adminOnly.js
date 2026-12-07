// Super admin and branch manager (the manager has the super admin's access
// except a few super-admin-only routes — see middleware/roleAccess.js).
const adminOnly = (req, res, next) => {
  if (!["admin", "manager"].includes(req.user?.role)) {
    return res.status(403).json({ message: "Accesss denied" });
  }
  next();
};
module.exports = adminOnly;
