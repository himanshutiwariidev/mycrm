const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();
const c = require("../controllers/mailSettingsController");
const authMiddleware = require("../middleware/authMiddleware");
const { requireSuperAdmin } = require("../middleware/roleAccess");

// Only the super admin connects the company mailbox that all CRM emails go from.
const auth = [authMiddleware, requireSuperAdmin];
// Saving and testing contact the mail server — throttle per user.
const connectLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 15,
  keyGenerator: (req) => `mail:${req.user.id}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many attempts. Please wait a few minutes and try again." },
});

router.get("/me", ...auth, c.getMine);
router.put("/me", ...auth, connectLimiter, c.saveMine);
router.patch("/me", ...auth, c.setEnabled);
router.post("/me/test", ...auth, connectLimiter, c.testMine);
router.delete("/me", ...auth, c.removeMine);

// The separate HR mailbox: only HR emails (salary slips, offer / relieving / other letters) use it.
router.get("/hr", ...auth, c.hr.getMine);
router.put("/hr", ...auth, connectLimiter, c.hr.saveMine);
router.patch("/hr", ...auth, c.hr.setEnabled);
router.post("/hr/test", ...auth, connectLimiter, c.hr.testMine);
router.delete("/hr", ...auth, c.hr.removeMine);

module.exports = router;
