// The business runs on Indian time. Every "this month / today" the server
// works out (Client Payments, targets, sales dashboards, …) must use IST, not
// the VPS's own clock (UTC): a payment dated 1 December IST is stored as
// 30 Nov 18:30 UTC and would otherwise land in November. Set before anything
// else touches a Date.
process.env.TZ = "Asia/Kolkata";

const express = require("express");
const cors = require("cors");
const http = require("http");
const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: __dirname + "/.env" });

// ── Security middleware ─────────────────────────────────────────────────────
const helmet = require("helmet");
const compression = require("compression");
const cookieParser = require("cookie-parser");
const mongoSanitize = require("express-mongo-sanitize");
const xss = require("xss-clean");
const hpp = require("hpp");
const morgan = require("morgan");

// ── Internal config / middleware ────────────────────────────────────────────
const helmetConfig = require("./config/helmetConfig");
const corsConfig = require("./config/corsConfig");
const { loginValidator } = require("./middleware/validator");
const errorHandler = require("./middleware/errorHandler");
const authMiddleware = require("./middleware/authMiddleware");

// ── Routes ──────────────────────────────────────────────────────────────────
const userRoutes = require("./routes/userRoutes");
const salaryRoutes = require("./routes/salaryRoutes");
const taskRoutes = require("./routes/taskRoutes");
const attendanceRoutes = require("./routes/attendanceRoutes");
const clientRoutes = require("./routes/clientRoutes");
const projectRoutes = require("./routes/projectRoutes");
const leaveRoutes = require("./routes/leaveRoutes");
const adminRecoveryRoutes = require("./routes/adminRecoveryRoutes");
const expenseRoutes = require("./routes/expenseRoutes");
const meetingRoutes = require("./routes/meetingRoutes");
const clientVisitRoutes = require("./routes/clientVisitRoutes");
const telecallingRoutes = require("./routes/telecallingRoutes");
const deliverableProofRoutes = require("./routes/deliverableProofRoutes");
const clientReportRoutes = require("./routes/clientReportRoutes");
const clientCategoryRoutes = require("./routes/clientCategoryRoutes");
const targetRoutes = require("./routes/targetRoutes");
const assetRoutes = require("./routes/assetRoutes");
const letterRoutes = require("./routes/letterRoutes");
const dailyReportRoutes = require("./routes/dailyReportRoutes");
const feedbackRoutes = require("./routes/feedbackRoutes");
const mailSettingsRoutes = require("./routes/mailSettingsRoutes");
const rechargeRoutes = require("./routes/rechargeRoutes");
const subscriptionRoutes = require("./routes/subscriptionRoutes");
const smoReportRoutes = require("./routes/smoReportRoutes");

// ── Controllers used directly on Server-level routes ───────────────────────
const { loginUser, logoutUser } = require("./controllers/userController");

// ── DB ──────────────────────────────────────────────────────────────────────
const connectedDB = require("./config/db");
const { setSocketIO } = require("./utils/socket");

connectedDB();

// ── App & HTTP server ────────────────────────────────────────────────────────
const app = express();
const server = http.createServer(app);

// ── Optional: socket.io (not currently installed; graceful degradation) ─────
let SocketIOServer = null;
try {
  SocketIOServer = require("socket.io").Server;
} catch {
  console.warn("socket.io not installed — real-time features disabled.");
}

if (SocketIOServer) {
  const io = new SocketIOServer(server, {
    cors: { origin: "*", methods: ["GET", "POST"] },
  });
  setSocketIO(io);
  io.on("connection", (socket) => socket.emit("socket:connected", { id: socket.id }));
}

// ════════════════════════════════════════════════════════════════════════════
//  SECURITY MIDDLEWARE — order matters; do not rearrange.
// ════════════════════════════════════════════════════════════════════════════

// 1. Remove X-Powered-By header (belt + suspenders alongside helmet)
app.disable("x-powered-by");

// 2. Security headers (helmet replaces / supplements several browser defaults)
app.use(helmet(helmetConfig));

// 3. CORS — only whitelisted origins from env; credentials enabled
app.use(cors(corsConfig));

// 5. Gzip / Brotli response compression — reduces bandwidth; no security risk
app.use(compression());

// 6. Parse JSON and URL-encoded bodies; hard cap at 2 MB prevents DoS via
//    large payloads
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

// 7. Cookie parser — required for reading HttpOnly auth cookies
app.use(cookieParser());

// 7b. Express 5 compatibility patch ─────────────────────────────────────────
// In Express 5, req.query is a read-only getter backed by the URL parser.
// express-mongo-sanitize, xss-clean, and hpp all attempt `req.query = …`
// which throws "Cannot set property query … which has only a getter".
// Converting it to a writable value-property once here fixes all three.
app.use((req, _res, next) => {
  Object.defineProperty(req, "query", {
    value: { ...req.query },
    writable: true,
    configurable: true,
    enumerable: true,
  });
  next();
});

// 8. NoSQL injection protection — strips keys containing $ or . from
//    req.body, req.params, and req.query before they reach controllers
app.use(mongoSanitize());

// 9. XSS protection — encodes HTML entities in user-supplied strings so
//    malicious scripts cannot be stored in MongoDB and later reflected
app.use(xss());

// 10. HTTP Parameter Pollution — when a query/body key is sent multiple
//     times, Express collapses it to an array which can confuse validators.
//     hpp picks the last value and prevents unexpected array injection.
app.use(hpp());

// 11. Request logging
// Production → Apache "combined" format (suitable for log aggregators).
// Development → only log errors and non-304 responses to keep the terminal quiet.
if (process.env.NODE_ENV === "production") {
  app.use(morgan("combined"));
} else {
  // Skip successful cached responses (304) — they add noise without useful info.
  app.use(
    morgan("dev", {
      skip: (req, res) => res.statusCode === 304,
    })
  );
}

// ── Static files (uploaded PI attachments — public, UUID filenames) ─────────
// Client-meeting photos (uploads/visit-photos, random 128-bit names) are shown
// as <img> in the dashboards, which may run on another origin than the API in
// development — so they're allowed cross-origin (helmet defaults to
// same-origin) and, being immutable, cached for a long time.
// Served under /api/uploads too: on the live server Apache only forwards /api
// to this app (a bare /uploads URL gets the frontend's index.html instead), so
// the frontend links files through /api/uploads.
app.use(["/uploads", "/api/uploads"], express.static(path.join(__dirname, "uploads"), {
  setHeaders: (res, filePath) => {
    // …and the same for deliverable work-proof screenshots (uploads/deliverable-proofs) and user ID photos (uploads/user-photos).
    if (
      filePath.includes(`${path.sep}visit-photos${path.sep}`) ||
      filePath.includes(`${path.sep}deliverable-proofs${path.sep}`) ||
      filePath.includes(`${path.sep}user-photos${path.sep}`) ||
      filePath.includes(`${path.sep}user-docs${path.sep}`) ||
      filePath.includes(`${path.sep}smo-reports${path.sep}`)
    ) {
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    }
  },
}));

// ════════════════════════════════════════════════════════════════════════════
//  API ROUTES
// ════════════════════════════════════════════════════════════════════════════

app.use("/api/users", userRoutes);
app.use("/api/salary", salaryRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/clients", clientRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/leaves", leaveRoutes);
app.use("/api/admin-recovery", adminRecoveryRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/api/meetings", meetingRoutes);
app.use("/api/client-visits", clientVisitRoutes);
app.use("/api/telecalling", telecallingRoutes);
app.use("/api/deliverable-proofs", deliverableProofRoutes);
app.use("/api/client-reports", clientReportRoutes);
app.use("/api/client-categories", clientCategoryRoutes);
app.use("/api/targets", targetRoutes);
app.use("/api/assets", assetRoutes);
app.use("/api/letters", letterRoutes);
app.use("/api/daily-reports", dailyReportRoutes);
app.use("/api/feedback", feedbackRoutes);
app.use("/api/mail-settings", mailSettingsRoutes);
app.use("/api/recharges", rechargeRoutes);
app.use("/api/subscriptions", subscriptionRoutes);
app.use("/api/smo-reports", smoReportRoutes);

// ── Shared login entry-point (rate-limited + validated) ──────────────────────
// This route is also exposed at POST /api/users/login (inside userRoutes) for
// backward compatibility; both point to the same handler.
app.post("/api/login", loginValidator, loginUser);
app.post("/api/logout", authMiddleware, logoutUser);

// ── Health check ─────────────────────────────────────────────────────────
app.get("/", (req, res) => res.json({ status: "ok", service: "Bharat Bizmart CRM API" }));

// ── 404 handler (no matching route) ─────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ message: "Resource not found." });
});

// ════════════════════════════════════════════════════════════════════════════
//  CENTRALISED ERROR HANDLER — must be last
// ════════════════════════════════════════════════════════════════════════════
app.use(errorHandler);

// ── Start ─────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 4050;
server.listen(PORT, () => {
  console.log(`[${process.env.NODE_ENV || "development"}] Server on port ${PORT}`);
});
