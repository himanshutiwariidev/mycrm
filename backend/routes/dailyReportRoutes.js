const express = require("express");
const router = express.Router();
const c = require("../controllers/dailyReportController");
const authMiddleware = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleAccess");

// Daily work reports.
// Employees (every staff role) submit and see their own.
const STAFF = ["user", "hr", "sales", "salesmanager", "telecaller", "manager", "bsm"];
router.get("/mine", authMiddleware, requireRole(...STAFF), c.myReports);
router.post("/", authMiddleware, requireRole(...STAFF), c.uploadMiddleware, c.saveMyReport);
// Only the super admin sees everyone's reports.
router.get("/", authMiddleware, requireRole("admin"), c.listReports);
router.delete("/:id", authMiddleware, requireRole("admin"), c.deleteReport);
// An attachment: the super admin, or the person who uploaded it (checked in the controller).
router.get("/:id/files/:name", authMiddleware, c.getFile);

module.exports = router;
