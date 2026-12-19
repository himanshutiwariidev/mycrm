const express = require("express");
const router = express.Router();
const { listTargets, setTarget, myTarget } = require("../controllers/targetController");
const authMiddleware = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleAccess");

// Monthly targets: sales manager (and super admin) set them for sales people
// and the sales manager themself (₹ booked) and telecallers (meetings booked).
router.get("/", authMiddleware, requireRole("salesmanager", "admin", "bsm"), listTargets);
// Your own target (sales person / sales manager / telecaller).
router.get("/mine", authMiddleware, requireRole("sales", "salesmanager", "manager", "telecaller"), myTarget);
router.put("/", authMiddleware, requireRole("salesmanager", "admin", "bsm"), setTarget);

module.exports = router;
