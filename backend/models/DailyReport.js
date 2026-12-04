const mongoose = require("mongoose");

/**
 * An employee's daily work report: what they worked on that day (tasks with a
 * status and hours), a short summary, and optional attachments (screenshots /
 * PDFs, stored privately — see dailyReportController). One per person per day;
 * the employee can update it. Only the super admin sees everyone's reports.
 */
const TaskSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 300 },
    status: { type: String, enum: ["done", "in-progress", "pending"], default: "done" },
    hours: { type: Number, min: 0, max: 24 },
  },
  { _id: false }
);

const AttachmentSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true }, // random name on disk
    originalName: { type: String, trim: true },
    mimetype: { type: String },
    size: { type: Number },
  },
  { _id: false }
);

const DailyReportSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    userName: { type: String, trim: true },
    role: { type: String, trim: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // "YYYY-MM-DD" (IST day)
    tasks: { type: [TaskSchema], default: [] },
    summary: { type: String, trim: true, maxlength: 4000 },
    attachments: { type: [AttachmentSchema], default: [] },
  },
  { timestamps: true }
);

DailyReportSchema.index({ user: 1, date: 1 }, { unique: true });
DailyReportSchema.index({ date: -1 });

// Explicit collection name: this MongoDB database is shared with an unrelated system.
module.exports = mongoose.model("DailyReport", DailyReportSchema, "crmDailyReports");
