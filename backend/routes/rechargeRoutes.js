const express = require("express");
const router = express.Router();
const c = require("../controllers/rechargeController");
const authMiddleware = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleAccess");

// Company SIM, WiFi / broadband, and utility recharges — HR and Super Admin.
router.use(authMiddleware, requireRole("admin", "hr"));

router.get("/", c.listRecharges);
router.post("/", c.createRecharge);
router.put("/:id", c.updateRecharge);
router.delete("/:id", c.deleteRecharge);

module.exports = router;
