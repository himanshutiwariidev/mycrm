const mongoose = require("mongoose");

/** One feedback response left through a client's feedback link. */
const ClientFeedbackSchema = new mongoose.Schema(
  {
    link: { type: mongoose.Schema.Types.ObjectId, ref: "FeedbackLink", required: true },
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    remarks: { type: String, trim: true, maxlength: 3000 },
    name: { type: String, trim: true, maxlength: 120 }, // optional — who left it
    services: { type: [String], default: [] }, // services the feedback is about (older responses: tags only)
    // A separate rating (and optional remark) per service, e.g. SEO 5★, SMO 2★.
    serviceRatings: {
      type: [{
        _id: false,
        service: { type: String, trim: true, maxlength: 120, required: true },
        rating: { type: Number, required: true, min: 1, max: 5 },
        remarks: { type: String, trim: true, maxlength: 1000 },
      }],
      default: [],
    },
  },
  { timestamps: true }
);

ClientFeedbackSchema.index({ client: 1, createdAt: -1 });
ClientFeedbackSchema.index({ link: 1 });

// Explicit collection name: this MongoDB database is shared with an unrelated system.
module.exports = mongoose.model("ClientFeedback", ClientFeedbackSchema, "crmClientFeedback");
