const mongoose = require("mongoose");

/**
 * Active company tool, server, AI, domain, and SaaS subscriptions managed by
 * HR and Super Admin — tracks cost, billing cycle, account email, and next
 * renewal date so nothing expires unnoticed.
 */
const SUBSCRIPTION_CATEGORIES = ["ai_tool", "server", "domain", "saas", "marketing", "other"];
const BILLING_CYCLES = ["monthly", "quarterly", "yearly", "one_time"];
const SUBSCRIPTION_STATUSES = ["active", "paused", "cancelled"];

const SubscriptionRecordSchema = new mongoose.Schema(
  {
    category: { type: String, enum: SUBSCRIPTION_CATEGORIES, required: true },
    toolName: { type: String, required: true, trim: true },
    provider: { type: String, trim: true },
    planName: { type: String, trim: true },
    billingCycle: { type: String, enum: BILLING_CYCLES, default: "monthly" },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ["INR", "USD"], default: "INR" },
    startDate: { type: Date, required: true },
    renewalDate: { type: Date, required: true },
    autoRenew: { type: Boolean, default: false },
    accountEmail: { type: String, trim: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    paymentMode: { type: String, trim: true },
    status: { type: String, enum: SUBSCRIPTION_STATUSES, default: "active" },
    notes: { type: String, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

SubscriptionRecordSchema.index({ renewalDate: 1, status: 1 });
SubscriptionRecordSchema.index({ category: 1 });

// Explicit collection name: this MongoDB database is shared with an unrelated system.
module.exports = mongoose.model("SubscriptionRecord", SubscriptionRecordSchema, "crmSubscriptions");
module.exports.SUBSCRIPTION_CATEGORIES = SUBSCRIPTION_CATEGORIES;
module.exports.BILLING_CYCLES = BILLING_CYCLES;
module.exports.SUBSCRIPTION_STATUSES = SUBSCRIPTION_STATUSES;
