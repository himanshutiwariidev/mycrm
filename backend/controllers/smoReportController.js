const mongoose = require("mongoose");
const SmoReport = require("../models/SmoReport");
const Client = require("../models/Client");
const { PLATFORM_KEYS, IMAGE_NAME } = require("../models/SmoReport");
const { clientFilterFor, hiddenClientIds } = require("../middleware/clientOwnership");
const { normalizeSmoImage, removeSmoImage, smoImageExists } = require("../utils/smoUploads");
const { removeFiles } = require("../utils/imageUploads");
const { generateSmoReportPdf } = require("../services/smoReportPdf");

/**
 * SMO reports (models/SmoReport.js). Team members and sales see and edit the
 * reports they made; the super admin and the branch manager see everyone's
 * (except, for the branch manager, reports on the super admin's own clients).
 */

const isAdminLike = (user) => ["admin", "manager"].includes(user?.role);
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const imageOrEmpty = (v) => (typeof v === "string" && IMAGE_NAME.test(v) && smoImageExists(v) ? v : "");

function cleanMetrics(list, max) {
  return (Array.isArray(list) ? list : [])
    .map((m) => ({ label: str(m?.label, 80), value: str(m?.value, 40), change: str(m?.change, 20) }))
    .filter((m) => m.label)
    .slice(0, max);
}

const parseDay = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ""));
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)); // midday UTC: same calendar day in IST
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Request body → clean report fields, or { error }. */
async function buildFields(body, user) {
  const periodStart = parseDay(body.periodStart);
  const periodEnd = parseDay(body.periodEnd);
  if (!periodStart || !periodEnd) return { error: "Choose the report period (from and to dates)" };
  if (periodEnd < periodStart) return { error: "The period's end date is before its start date" };

  let client = null;
  let clientName = str(body.clientName, 160);
  if (body.client) {
    if (!mongoose.isValidObjectId(body.client)) return { error: "Unknown client" };
    const filter = await clientFilterFor(user);
    const found = await Client.findOne({ _id: body.client, ...(filter || {}) }).select("clientName companyName brandName").lean();
    if (!found) return { error: "You can't make a report for this client" };
    client = found._id;
    if (!clientName) clientName = found.brandName || found.companyName || found.clientName;
  }
  if (!clientName) return { error: "Enter the client / brand name" };

  const platforms = (Array.isArray(body.platforms) ? body.platforms : []).slice(0, 8).map((p) => ({
    key: PLATFORM_KEYS.includes(p?.key) ? p.key : "other",
    name: str(p?.name, 40),
    handle: str(p?.handle, 120),
    pageScreenshot: imageOrEmpty(p?.pageScreenshot),
    insightScreenshots: (Array.isArray(p?.insightScreenshots) ? p.insightScreenshots : []).map(imageOrEmpty).filter(Boolean).slice(0, 6),
    metrics: cleanMetrics(p?.metrics, 32),
    highlight: str(p?.highlight, 160),
    notes: str(p?.notes, 1200),
  }));

  return {
    fields: {
      client,
      clientName,
      title: str(body.title, 120) || "Social Media Optimization Report",
      periodStart,
      periodEnd,
      logo: imageOrEmpty(body.logo),
      summary: str(body.summary, 2500),
      highlights: cleanMetrics(body.highlights, 8),
      platforms,
    },
  };
}

/** The report, if this user may open it. */
async function findAllowed(id, user) {
  if (!mongoose.isValidObjectId(id)) return null;
  const report = await SmoReport.findById(id);
  if (!report) return null;
  if (user.role === "admin") return report;
  if (user.role === "manager") {
    const hidden = await hiddenClientIds(user);
    return report.client && hidden.some((h) => String(h) === String(report.client)) ? null : report;
  }
  return String(report.createdBy) === String(user.id) ? report : null;
}

/** Deletes image files no report refers to any more (a duplicated report can share its logo). */
async function removeUnreferenced(files) {
  for (const f of new Set(files)) {
    const used = await SmoReport.exists({ $or: [{ logo: f }, { "platforms.pageScreenshot": f }, { "platforms.insightScreenshots": f }] });
    if (!used) removeSmoImage(f);
  }
}

const fileName = (r) => `${r.clientName} SMO Report (${r.periodStart.toISOString().slice(0, 10)} to ${r.periodEnd.toISOString().slice(0, 10)}).pdf`
  .replace(/[^\w .()-]+/g, "").replace(/\s+/g, " ");

/** POST /api/smo-reports/images — multipart "images" → stored file names. */
exports.uploadImages = async (req, res) => {
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ message: "Choose an image" });
  const saved = [];
  try {
    for (const f of files) {
      const n = await normalizeSmoImage(f);
      saved.push({ filename: n.filename, url: `/uploads/smo-reports/${n.filename}` });
    }
    return res.status(201).json({ images: saved });
  } catch {
    removeFiles(files);
    saved.forEach((s) => removeSmoImage(s.filename));
    return res.status(400).json({ message: "That file isn't an image we can read" });
  }
};

/** GET /api/smo-reports */
exports.listReports = async (req, res) => {
  const query = {};
  if (!isAdminLike(req.user)) query.createdBy = req.user.id;
  else if (req.user.role === "manager") {
    const hidden = await hiddenClientIds(req.user);
    if (hidden.length) query.client = { $nin: hidden };
  }
  const reports = await SmoReport.find(query)
    .select("clientName title periodStart periodEnd logo platforms.key platforms.name createdBy updatedAt createdAt client")
    .populate("createdBy", "name")
    .sort({ updatedAt: -1 })
    .limit(300)
    .lean();
  res.json({ reports });
};

/** GET /api/smo-reports/:id */
exports.getReport = async (req, res) => {
  const report = await findAllowed(req.params.id, req.user);
  if (!report) return res.status(404).json({ message: "Report not found" });
  res.json({ report });
};

/** POST /api/smo-reports */
exports.createReport = async (req, res) => {
  const built = await buildFields(req.body, req.user);
  if (built.error) return res.status(400).json({ message: built.error });
  const report = await SmoReport.create({ ...built.fields, createdBy: req.user.id, updatedBy: req.user.id });
  res.status(201).json({ report });
};

/** PUT /api/smo-reports/:id */
exports.updateReport = async (req, res) => {
  const report = await findAllowed(req.params.id, req.user);
  if (!report) return res.status(404).json({ message: "Report not found" });
  const built = await buildFields(req.body, req.user);
  if (built.error) return res.status(400).json({ message: built.error });
  const before = new Set(report.imageFiles());
  report.set({ ...built.fields, updatedBy: req.user.id });
  await report.save();
  const after = new Set(report.imageFiles());
  await removeUnreferenced([...before].filter((f) => !after.has(f)));
  res.json({ report });
};

/** DELETE /api/smo-reports/:id */
exports.deleteReport = async (req, res) => {
  const report = await findAllowed(req.params.id, req.user);
  if (!report) return res.status(404).json({ message: "Report not found" });
  const files = report.imageFiles();
  await report.deleteOne();
  await removeUnreferenced(files);
  res.json({ message: "Report deleted" });
};

/** GET /api/smo-reports/:id/pdf[?download=1] */
exports.reportPdf = async (req, res) => {
  const report = await findAllowed(req.params.id, req.user);
  if (!report) return res.status(404).json({ message: "Report not found" });
  const pdf = await generateSmoReportPdf(report.toObject());
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `${req.query.download ? "attachment" : "inline"}; filename="${fileName(report)}"`);
  res.setHeader("Content-Length", pdf.length);
  res.end(pdf);
};
