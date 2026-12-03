const express = require("express");

const { paySalary, getMySalarySlips, listSlips, downloadSlip } = require("../controllers/salaryController");
const authMiddleware = require("../middleware/authMiddleware");
const adminOnly = require("../middleware/adminOnly");
const { requireRole } = require("../middleware/roleAccess");

const router = express.Router();

router.get("/my-slips", authMiddleware, getMySalarySlips);
router.post("/pay/:id", authMiddleware, requireRole("admin", "hr"), paySalary);
router.get("/slips", authMiddleware, requireRole("admin", "hr"), listSlips);
// Own slip for anyone; any slip for HR / super admin (checked in the controller).
router.get("/slips/:id/pdf", authMiddleware, downloadSlip);

module.exports = router;
