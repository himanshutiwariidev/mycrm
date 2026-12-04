const express = require("express");
const rateLimit = require("express-rate-limit");
const router = express.Router();
const c = require("../controllers/feedbackController");
const authMiddleware = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleAccess");

// ── Public: the feedback page opened from the shared link (no login) ──
// Throttled per IP. Generous, because behind the proxy many clients can share an IP.
const publicSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many submissions. Please try again in a few minutes." },
});
const publicReadLimiter = rateLimit({ windowMs: 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false });
router.get("/public/:token", publicReadLimiter, c.publicInfo);
router.post("/public/:token", publicSubmitLimiter, c.submitPublic);

// ── Super admin only ──
const admin = [authMiddleware, requireRole("admin")];
router.get("/links", ...admin, c.listLinks);
router.post("/links", ...admin, c.createLink);
router.patch("/links/:id", ...admin, c.setLinkActive);
router.get("/responses", ...admin, c.listResponses);
router.delete("/responses/:id", ...admin, c.deleteResponse);

module.exports = router;
