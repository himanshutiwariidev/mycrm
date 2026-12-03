const express = require("express");
const router = express.Router();

const {
  createExpense, getExpenses, updateExpense, deleteExpense,
} = require("../controllers/expenseController");

const authMiddleware = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleAccess");

// Super admin and HR (HR records the monthly expenses; paid salaries are added
// here automatically — see salaryController).
const expenseAccess = requireRole("admin", "hr");

router.post("/", authMiddleware, expenseAccess, createExpense);
router.get("/", authMiddleware, expenseAccess, getExpenses);
router.put("/:id", authMiddleware, expenseAccess, updateExpense);
router.delete("/:id", authMiddleware, expenseAccess, deleteExpense);

module.exports = router;
