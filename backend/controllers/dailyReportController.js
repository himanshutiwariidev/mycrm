const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const multer = require("multer");
const DailyReport = require("../models/DailyReport");
const User = require("../models/User");

// Daily work reports. Employees submit their own; only the super admin can
// read everyone's. Attachments live in a PRIVATE folder (not under the public
// /uploads static route) and are served only through an authenticated route.

const FILE_DIR = path.join(__dirname, "../storage/daily-reports"); // private: backend/storage is never served or committed
const MAX_FILES_PER_REPORT = 10;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const STAFF_ROLES = ["user", "hr", "sales", "salesmanager", "telecaller", "manager"];

// What a file must start with to be accepted (type is checked by content, not name).
const SIGNATURES = {
  "image/jpeg": { ext: ".jpg", ok: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: ".png", ok: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  "image/webp": { ext: ".webp", ok: (b) => b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP" },
  "application/pdf": { ext: ".pdf", ok: (b) => b.toString("ascii", 0, 4) === "%PDF" },
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => fs.mkdir(FILE_DIR, { recursive: true }, (err) => cb(err, FILE_DIR)),
    filename: (req, file, cb) => cb(null, `${crypto.randomBytes(16).toString("hex")}${SIGNATURES[file.mimetype]?.ext || ".bin"}`),
  }),
  limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES_PER_REPORT },
  fileFilter: (req, file, cb) => {
    if (SIGNATURES[file.mimetype]) return cb(null, true);
    const err = new Error("Only images (JPG, PNG, WebP) and PDF files can be attached");
    err.statusCode = 400;
    return cb(err);
  },
});

const removeStored = (names = []) => names.forEach((n) => fs.promises.unlink(path.join(FILE_DIR, path.basename(n))).catch(() => {}));

exports.uploadMiddleware = (req, res, next) =>
  upload.array("files", MAX_FILES_PER_REPORT)(req, res, (err) => {
    if (!err) return next();
    removeStored((req.files || []).map((f) => f.filename));
    const message = err.code === "LIMIT_FILE_SIZE" ? "Each file must be under 10 MB"
      : err.code === "LIMIT_FILE_COUNT" ? `At most ${MAX_FILES_PER_REPORT} files` : err.message || "Upload failed";
    return res.status(err.statusCode || 400).json({ message });
  });

async function hasSignature(file) {
  const sig = SIGNATURES[file.mimetype];
  if (!sig) return false;
  const handle = await fs.promises.open(file.path, "r");
  try {
    const buf = Buffer.alloc(12);
    await handle.read(buf, 0, 12, 0);
    return sig.ok(buf);
  } finally {
    await handle.close();
  }
}

/** Today's date in India, "YYYY-MM-DD" (the business runs on IST). */
const todayIST = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const clean = (v) => String(v ?? "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim(); // undo xss-clean for plain text

function parseTasks(raw) {
  let list = raw;
  if (typeof raw === "string") {
    try { list = JSON.parse(raw.replace(/&lt;/g, "<").replace(/&gt;/g, ">")); } catch { return { error: "Tasks could not be read" }; }
  }
  if (!Array.isArray(list)) return { tasks: [] };
  const tasks = list
    .map((t) => ({
      title: clean(t?.title).slice(0, 300),
      status: ["done", "in-progress", "pending"].includes(t?.status) ? t.status : "done",
      hours: t?.hours === "" || t?.hours === null || t?.hours === undefined ? undefined : Number(t.hours),
    }))
    .filter((t) => t.title);
  if (tasks.some((t) => t.hours !== undefined && (!Number.isFinite(t.hours) || t.hours < 0 || t.hours > 24))) return { error: "Hours must be between 0 and 24" };
  if (tasks.length > 50) return { error: "At most 50 tasks a day" };
  return { tasks };
}

const shape = (r) => ({
  _id: r._id, user: r.user, userName: r.userName, role: r.role, date: r.date,
  tasks: r.tasks, summary: r.summary, createdAt: r.createdAt, updatedAt: r.updatedAt,
  attachments: (r.attachments || []).map((a) => ({ filename: a.filename, originalName: a.originalName, mimetype: a.mimetype, size: a.size })),
});

/**
 * POST /api/daily-reports (multipart) — save MY report for `date` (default
 * today): tasks (JSON), summary, new files; `removeFiles` (JSON list of stored
 * names) drops attachments. Creates or updates the one report for that day.
 */
exports.saveMyReport = async (req, res) => {
  const newFiles = req.files || [];
  try {
    const date = DATE_RE.test(req.body.date || "") ? req.body.date : todayIST();
    if (date > todayIST()) throw Object.assign(new Error("You can't report a future date"), { statusCode: 400 });
    for (const f of newFiles) {
      if (!(await hasSignature(f))) throw Object.assign(new Error(`"${f.originalname}" isn't a real image or PDF`), { statusCode: 400 });
    }
    const parsed = parseTasks(req.body.tasks);
    if (parsed.error) throw Object.assign(new Error(parsed.error), { statusCode: 400 });
    const summary = clean(req.body.summary).slice(0, 4000);

    let removeList = [];
    try { removeList = JSON.parse(req.body.removeFiles || "[]"); } catch { removeList = []; }
    removeList = Array.isArray(removeList) ? removeList.map(String) : [];

    const me = await User.findById(req.user.id).select("name role").lean();
    let report = await DailyReport.findOne({ user: req.user.id, date });
    const kept = (report?.attachments || []).filter((a) => !removeList.includes(a.filename));
    const added = newFiles.map((f) => ({ filename: f.filename, originalName: clean(f.originalname).slice(0, 200), mimetype: f.mimetype, size: f.size }));
    if (kept.length + added.length > MAX_FILES_PER_REPORT) throw Object.assign(new Error(`At most ${MAX_FILES_PER_REPORT} files per day`), { statusCode: 400 });
    if (!parsed.tasks.length && !summary && !kept.length && !added.length) {
      throw Object.assign(new Error("Add at least one task, a summary or a file"), { statusCode: 400 });
    }

    const dropped = (report?.attachments || []).filter((a) => removeList.includes(a.filename)).map((a) => a.filename);
    if (!report) report = new DailyReport({ user: req.user.id, date });
    report.userName = me?.name;
    report.role = me?.role;
    report.tasks = parsed.tasks;
    report.summary = summary;
    report.attachments = [...kept, ...added];
    await report.save();
    removeStored(dropped);
    return res.json({ message: `Daily report saved for ${date}`, report: shape(report) });
  } catch (error) {
    removeStored(newFiles.map((f) => f.filename));
    if (error?.code === 11000) return res.status(409).json({ message: "Saved from another tab just now — refresh and try again" });
    if (!error.statusCode) console.error("Error saving daily report:", error);
    return res.status(error.statusCode || 500).json({ message: error.statusCode ? error.message : "Couldn't save the report" });
  }
};

/** GET /api/daily-reports/mine?month=YYYY-MM — my reports for the month (default: this month). */
exports.myReports = async (req, res) => {
  try {
    const month = /^\d{4}-\d{2}$/.test(req.query.month || "") ? req.query.month : todayIST().slice(0, 7);
    const reports = await DailyReport.find({ user: req.user.id, date: { $regex: `^${month}-` } }).sort({ date: -1 }).lean();
    return res.json({ month, today: todayIST(), reports: reports.map(shape) });
  } catch (error) {
    console.error("Error loading my daily reports:", error);
    return res.status(500).json({ message: "Couldn't load your reports" });
  }
};

/**
 * GET /api/daily-reports?date=YYYY-MM-DD&userId= — super admin: every report
 * for that day (default today), plus who hasn't submitted yet.
 * With userId and month=YYYY-MM instead: one person's reports for the month.
 */
exports.listReports = async (req, res) => {
  try {
    if (req.query.userId) {
      if (!mongoose.isValidObjectId(req.query.userId)) return res.json({ reports: [] });
      const month = /^\d{4}-\d{2}$/.test(req.query.month || "") ? req.query.month : todayIST().slice(0, 7);
      const reports = await DailyReport.find({ user: req.query.userId, date: { $regex: `^${month}-` } }).sort({ date: -1 }).lean();
      return res.json({ month, reports: reports.map(shape) });
    }
    const date = DATE_RE.test(req.query.date || "") ? req.query.date : todayIST();
    const [reports, staff] = await Promise.all([
      DailyReport.find({ date }).sort({ updatedAt: -1 }).lean(),
      User.find({ role: { $in: STAFF_ROLES }, isActive: { $ne: false } }).select("name role designation empCode").sort({ name: 1 }).lean(),
    ]);
    const submitted = new Set(reports.map((r) => String(r.user)));
    return res.json({
      date,
      today: todayIST(),
      reports: reports.map(shape),
      notSubmitted: staff.filter((u) => !submitted.has(String(u._id))),
      staffCount: staff.length,
    });
  } catch (error) {
    console.error("Error listing daily reports:", error);
    return res.status(500).json({ message: "Couldn't load daily reports" });
  }
};

/** GET /api/daily-reports/:id/files/:name — an attachment (super admin, or the report's owner). */
exports.getFile = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Not found" });
    const report = await DailyReport.findById(req.params.id).select("user attachments").lean();
    if (!report) return res.status(404).json({ message: "Not found" });
    if (!["admin", "manager"].includes(req.user.role) && String(report.user) !== String(req.user.id)) return res.status(403).json({ message: "Access denied" });
    const file = (report.attachments || []).find((a) => a.filename === req.params.name);
    if (!file) return res.status(404).json({ message: "File not found" });
    const full = path.join(FILE_DIR, path.basename(file.filename));
    if (!fs.existsSync(full)) return res.status(404).json({ message: "File is missing on the server" });
    res.setHeader("Content-Type", file.mimetype || "application/octet-stream");
    res.setHeader("Content-Disposition", `${req.query.download ? "attachment" : "inline"}; filename="${String(file.originalName || file.filename).replace(/["\r\n]/g, "")}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    return fs.createReadStream(full).pipe(res);
  } catch (error) {
    console.error("Error sending daily report file:", error);
    return res.status(500).json({ message: "Couldn't open the file" });
  }
};

/** DELETE /api/daily-reports/:id — super admin removes a report (and its attached files). */
exports.deleteReport = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Report not found" });
    const report = await DailyReport.findByIdAndDelete(req.params.id).lean();
    if (!report) return res.status(404).json({ message: "Report not found" });
    removeStored((report.attachments || []).map((a) => a.filename));
    return res.json({ message: `Deleted ${report.userName || "the"}'s report for ${report.date}` });
  } catch (error) {
    console.error("Error deleting daily report:", error);
    return res.status(500).json({ message: "Couldn't delete the report" });
  }
};
