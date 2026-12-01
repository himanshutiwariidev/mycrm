const mongoose = require("mongoose");

/**
 * A monthly target the sales manager (or super admin) sets for someone:
 *  - kind "sales": a sales person's sales target in ₹ (contract value booked)
 *  - kind "meetings": a telecaller's number of client meetings to book
 */
const TargetSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    kind: { type: String, enum: ["sales", "meetings"], required: true },
    period: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ }, // "YYYY-MM"
    value: { type: Number, required: true, min: 0 },
    setBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    setByName: { type: String, trim: true },
  },
  { timestamps: true }
);

TargetSchema.index({ user: 1, kind: 1, period: 1 }, { unique: true });

// Explicit collection name: this MongoDB database is shared with an unrelated system.
module.exports = mongoose.model("Target", TargetSchema, "crmTargets");
