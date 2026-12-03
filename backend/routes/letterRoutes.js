const express = require("express");
const router = express.Router();
const c = require("../controllers/letterController");
const authMiddleware = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleAccess");

// HR letters (offer, relieving, internship) — HR and the super admin.
router.use(authMiddleware, requireRole("admin", "hr"));

router.get("/", c.listLetters);
router.post("/preview", c.previewLetter);
router.post("/", c.createLetter);
router.get("/:id/pdf", c.downloadLetter);
router.post("/:id/email", c.emailLetterById);
router.delete("/:id", c.deleteLetter);

module.exports = router;
