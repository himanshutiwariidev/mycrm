const express = require("express");
const router = express.Router();
const c = require("../controllers/smoReportController");
const authMiddleware = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleAccess");
const asyncHandler = require("../utils/asyncHandler");
const { receiveSmoImages } = require("../utils/smoUploads");

// SMO (social media) reports → branded PDF. Team members and sales manage
// their own; super admin / branch manager see all (checked in the controller).
router.use(authMiddleware, requireRole("admin", "user", "sales"));

router.post("/images", receiveSmoImages, asyncHandler(c.uploadImages));
router.get("/", asyncHandler(c.listReports));
router.post("/", asyncHandler(c.createReport));
router.get("/:id", asyncHandler(c.getReport));
router.put("/:id", asyncHandler(c.updateReport));
router.delete("/:id", asyncHandler(c.deleteReport));
router.get("/:id/pdf", asyncHandler(c.reportPdf));

module.exports = router;
