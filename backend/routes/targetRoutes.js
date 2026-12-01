const express = require("express");
const router = express.Router();
const { listTargets, setTarget, myTarget } = require("../controllers/targetController");
const authMiddleware = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleAccess");

// Monthly targets: sales manager (and super admin) set them for sales people
// (₹ booked) and telecallers (meetings booked).
router.get("/", authMiddleware, requireRole("salesmanager", "admin"), listTargets);
// Your own target (sales person / telecaller).
router.get("/mine", authMiddleware, requireRole("sales", "telecaller"), myTarget);
router.put("/", authMiddleware, requireRole("salesmanager", "admin"), setTarget);

module.exports = router;
