const mongoose = require("mongoose");

/**
 * A shareable feedback link for one client: the super admin creates it and
 * shares it in the client's WhatsApp group; anyone with the link can leave a
 * 1–5 star rating and remarks (see ClientFeedback). `token` is the long random
 * secret in the URL; `active: false` switches the link off.
 */
const FeedbackLinkSchema = new mongoose.Schema(
  {
    token: { type: String, required: true, unique: true },
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true },
    clientName: { type: String, trim: true }, // shown on the public page
    active: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    createdByName: { type: String, trim: true },
  },
  { timestamps: true }
);

FeedbackLinkSchema.index({ client: 1, createdAt: -1 });

// Explicit collection name: this MongoDB database is shared with an unrelated system.
module.exports = mongoose.model("FeedbackLink", FeedbackLinkSchema, "crmFeedbackLinks");
