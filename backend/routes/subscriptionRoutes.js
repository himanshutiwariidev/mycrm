const express = require("express");
const router = express.Router();
const c = require("../controllers/subscriptionController");
const authMiddleware = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleAccess");

// Tool, server, AI, and SaaS subscriptions — HR and Super Admin.
router.use(authMiddleware, requireRole("admin", "hr"));

router.get("/", c.listSubscriptions);
router.post("/", c.createSubscription);
router.put("/:id", c.updateSubscription);
router.delete("/:id", c.deleteSubscription);

module.exports = router;
