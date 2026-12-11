const mongoose = require("mongoose");

/**
 * A Social Media Optimization (SMO) report built inside the CRM and rendered
 * as a branded PDF (services/smoReportPdf.js): an overview page (client logo,
 * headline numbers, platform snapshot, highlights), a performance page per
 * platform (numbers + insight screenshots) and a fixed Bharat BizMart
 * thank-you page.
 *
 * Images live in uploads/smo-reports under random names (utils/smoUploads.js);
 * only those file names are stored here.
 */

const IMAGE_NAME = /^[a-f0-9]{32}\.(jpg|png|webp)$/;
const PLATFORM_KEYS = ["facebook", "instagram", "linkedin", "youtube", "x", "google", "pinterest", "other"];

const imageName = {
  type: String,
  trim: true,
  validate: { validator: (v) => !v || IMAGE_NAME.test(v), message: "Invalid image" },
};

const MetricSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, maxlength: 80, required: true },
    // Blank values are kept (the label stays for next time) but left out of the PDF.
    value: { type: String, trim: true, maxlength: 40, default: "" },
    // Optional change vs. last period, e.g. "+5.9%" or "-12"
    change: { type: String, trim: true, maxlength: 20, default: "" },
  },
  { _id: false }
);

const PlatformSchema = new mongoose.Schema(
  {
    key: { type: String, enum: PLATFORM_KEYS, required: true },
    name: { type: String, trim: true, maxlength: 40 }, // shown title, e.g. "Facebook"
    handle: { type: String, trim: true, maxlength: 120 }, // page name / URL
    pageScreenshot: imageName,
    insightScreenshots: { type: [imageName], validate: { validator: (a) => a.length <= 6, message: "Up to 6 insight screenshots per platform" } },
    metrics: { type: [MetricSchema], validate: { validator: (a) => a.length <= 32, message: "Up to 32 numbers per platform" } },
    // One line for "Monthly highlights" on the overview; built from the numbers when blank.
    highlight: { type: String, trim: true, maxlength: 160, default: "" },
    notes: { type: String, trim: true, maxlength: 1200, default: "" },
  },
  { _id: false }
);

const SmoReportSchema = new mongoose.Schema(
  {
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", default: null },
    clientName: { type: String, trim: true, required: true, maxlength: 160 },
    title: { type: String, trim: true, maxlength: 120, default: "Social Media Optimization Report" },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    logo: imageName,
    summary: { type: String, trim: true, maxlength: 2500, default: "" },
    highlights: { type: [MetricSchema], validate: { validator: (a) => a.length <= 8, message: "Up to 8 key numbers" } },
    platforms: { type: [PlatformSchema], validate: { validator: (a) => a.length <= 8, message: "Up to 8 platforms" } },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

SmoReportSchema.index({ createdBy: 1, updatedAt: -1 });
SmoReportSchema.index({ client: 1, periodStart: -1 });

/** Every image file this report refers to. */
SmoReportSchema.methods.imageFiles = function imageFiles() {
  const files = [this.logo];
  (this.platforms || []).forEach((p) => files.push(p.pageScreenshot, ...(p.insightScreenshots || [])));
  return files.filter(Boolean);
};

// Explicit collection name: the database is shared with an unrelated system.
module.exports = mongoose.model("SmoReport", SmoReportSchema, "smoReports");
module.exports.PLATFORM_KEYS = PLATFORM_KEYS;
module.exports.IMAGE_NAME = IMAGE_NAME;
