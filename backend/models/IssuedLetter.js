const mongoose = require("mongoose");

/**
 * HR letters issued from the CRM (offer, relieving, internship offer,
 * internship certificate). The PDF is rebuilt from `data` whenever it's
 * downloaded or emailed, so a stored letter always looks the same.
 */
const IssuedLetterSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["offer", "relieving", "internship_offer", "internship_completion"], required: true },
    refNo: { type: String, required: true, unique: true, trim: true },
    issueDate: { type: Date, default: Date.now },
    // The employee, when the letter is for an existing user (a new candidate has none).
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    recipientName: { type: String, required: true, trim: true },
    recipientEmail: { type: String, trim: true, lowercase: true },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
    issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    issuedByName: { type: String, trim: true },
    emailedAt: { type: Date },
  },
  { timestamps: true }
);

IssuedLetterSchema.index({ createdAt: -1 });

// Explicit collection name: this MongoDB database is shared with an unrelated system.
module.exports = mongoose.model("IssuedLetter", IssuedLetterSchema, "crmLetters");
