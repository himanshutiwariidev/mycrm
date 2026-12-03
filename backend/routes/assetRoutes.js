const express = require("express");
const router = express.Router();
const c = require("../controllers/assetController");
const authMiddleware = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleAccess");

// Company assets (SIM cards, laptops, mobile phones) — HR and the super admin.
router.use(authMiddleware, requireRole("admin", "hr"));

router.get("/", c.listAssets);
router.post("/", c.createAsset);
router.put("/:id", c.updateAsset);
router.put("/:id/assign", c.assignAsset);
router.put("/:id/return", c.returnAsset);
router.delete("/:id", c.deleteAsset);

module.exports = router;
