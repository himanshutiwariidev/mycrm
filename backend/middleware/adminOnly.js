
const adminOnly = (req, res, next) => {
  if (!["admin", "manager"].includes(req.user?.role)) {
    return res.status(403).json({ message: "Accesss denied" });
  }
  next();
};
module.exports = adminOnly;
