const mongoose = require("mongoose");

/**
 * Company SIM, WiFi / broadband, and utility recharge records managed by HR
 * and Super Admin — tracks provider, plan, amount, recharge date, validity /
 * next due date, and optional assigned employee or office location.
 */
const RECHARGE_TYPES = ["sim", "wifi", "other"];

const RechargeRecordSchema = new mongoose.Schema(
  {
    type: { type: String, enum: RECHARGE_TYPES, required: true },
    // SIM: mobile number; WiFi: account / consumer / router ID; Other: service name/ID
    numberOrId: { type: String, required: true, trim: true },
    provider: { type: String, trim: true },
    planName: { type: String, trim: true },
    amount: { type: Number, required: true, min: 0 },
    rechargeDate: { type: Date, required: true },
    validTill: { type: Date },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    location: { type: String, trim: true },
    paymentMode: { type: String, trim: true },
    transactionId: { type: String, trim: true },
    notes: { type: String, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

RechargeRecordSchema.index({ type: 1, rechargeDate: -1 });
RechargeRecordSchema.index({ validTill: 1 });

// Explicit collection name: this MongoDB database is shared with an unrelated system.
module.exports = mongoose.model("RechargeRecord", RechargeRecordSchema, "crmRecharges");
module.exports.RECHARGE_TYPES = RECHARGE_TYPES;
