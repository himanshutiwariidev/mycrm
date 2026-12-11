const mongoose = require("mongoose");

/**
 * A user's own mailbox, used to send the CRM's emails (contracts, payment
 * reminders, reports, letters…) from their address instead of the company
 * default. One per user. The password is stored encrypted (utils/secretBox).
 */
const MailAccountSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    provider: { type: String, required: true, trim: true },
    fromName: { type: String, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 200 },
    replyTo: { type: String, trim: true, lowercase: true, maxlength: 200 },
    host: { type: String, required: true, trim: true, maxlength: 200 },
    port: { type: Number, required: true },
    secure: { type: Boolean, default: true }, // true = SSL/TLS (465); false = STARTTLS (587)
    username: { type: String, required: true, trim: true, maxlength: 200 },
    passwordEnc: { type: String, required: true },
    enabled: { type: Boolean, default: true }, // off = use the company mail again
    verifiedAt: { type: Date },
    lastTestAt: { type: Date },
    lastError: { type: String, maxlength: 500 },
  },
  { timestamps: true }
);

// Explicit collection names: this MongoDB database is shared with an unrelated system.
module.exports = mongoose.model("MailAccount", MailAccountSchema, "crmMailAccounts");

// The HR mailbox: same fields, kept apart. Only HR emails (salary slips,
// offer / relieving / other letters) go from it — see services/mailer.js.
module.exports.HrMailAccount = mongoose.model("HrMailAccount", MailAccountSchema.clone(), "crmHrMailAccounts");
