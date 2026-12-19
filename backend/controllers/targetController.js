const mongoose = require("mongoose");
const Target = require("../models/Target");
const User = require("../models/User");
const Client = require("../models/Client");
const Contract = require("../models/Contract");
const Meeting = require("../models/Meeting");
const { collectedOf, round2 } = require("../utils/paymentTaxes");
const { isBsm, teamMembers, inTeam } = require("../utils/team");

// Who can carry a ₹ sales target: sales people and the sales manager (who sells too).
// Branch managers (formerly sales managers) sell too — they get a ₹ target like the sales people.
// Branch Sales Managers sell too.
const SALES_TARGET_ROLES = ["sales", "manager", "salesmanager", "bsm"];
const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const rangeOf = (period) => {
  const [y, m] = period.split("-").map(Number);
  return { from: new Date(y, m - 1, 1), to: new Date(y, m, 0, 23, 59, 59, 999) };
};

/**
 * Targets and achievement for the given people in a month: sales people
 * (₹ booked, ₹ collected) and telecallers (client meetings booked).
 */
async function buildRows(period, salesUsers, telecallers) {
  const { from, to } = rangeOf(period);
  const ids = [...salesUsers, ...telecallers].map((u) => u._id);
  const targets = await Target.find({ period, user: { $in: ids } }).lean();
  const targetOf = (userId, kind) => targets.find((t) => String(t.user) === String(userId) && t.kind === kind);

  // Sales: contracts booked in the month (by created date) and money collected in it, per owner.
  const clients = await Client.find({ salesPerson: { $in: salesUsers.map((u) => u._id) } }).select("_id salesPerson").lean();
  const ownerOf = new Map(clients.map((c) => [String(c._id), String(c.salesPerson)]));
  const contracts = await Contract.find({ clientId: { $in: clients.map((c) => c._id) }, contractStatus: { $ne: "rejected" } })
    .select("clientId projectAmount payments createdAt").lean();
  const booked = new Map();
  const collected = new Map();
  contracts.forEach((c) => {
    const owner = ownerOf.get(String(c.clientId));
    if (!owner) return;
    if (c.createdAt >= from && c.createdAt <= to) booked.set(owner, (booked.get(owner) || 0) + (c.projectAmount || 0));
    (c.payments || []).forEach((p) => {
      const on = p.paymentDate && new Date(p.paymentDate);
      if (on && on >= from && on <= to) collected.set(owner, (collected.get(owner) || 0) + collectedOf(p));
    });
  });

  // Telecallers: client meetings they booked in the month (not ones sales added themselves).
  const meetingRows = telecallers.length ? await Meeting.aggregate([
    { $match: { kind: "client", source: { $ne: "sales" }, createdBy: { $in: telecallers.map((u) => u._id) }, createdAt: { $gte: from, $lte: to } } },
    { $group: { _id: "$createdBy", n: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } } } },
  ]) : [];
  const meetingsOf = new Map(meetingRows.map((r) => [String(r._id), r]));

  const shape = (t) => (t ? { value: t.value, setByName: t.setByName, updatedAt: t.updatedAt } : null);
  return {
    sales: salesUsers.map((u) => ({
      user: { _id: u._id, name: u.name, email: u.email, role: u.role, isActive: u.isActive !== false },
      target: shape(targetOf(u._id, "sales")),
      booked: round2(booked.get(String(u._id)) || 0),
      collected: round2(collected.get(String(u._id)) || 0),
    })),
    telecallers: telecallers.map((u) => ({
      user: { _id: u._id, name: u.name, email: u.email, isActive: u.isActive !== false },
      target: shape(targetOf(u._id, "meetings")),
      meetings: meetingsOf.get(String(u._id))?.n || 0,
      completed: meetingsOf.get(String(u._id))?.completed || 0,
    })),
  };
}

/** GET /api/targets?period=YYYY-MM (sales manager, super admin) — everyone's targets. */
exports.listTargets = async (req, res) => {
  try {
    const period = PERIOD_RE.test(req.query.period || "") ? req.query.period : thisMonth();
    // Branch Sales Manager: only their own team (their own target is set by the branch manager).
    if (isBsm(req.user)) {
      const [salesUsers, telecallers] = await Promise.all([teamMembers(req.user.id, "sales"), teamMembers(req.user.id, "telecaller")]);
      return res.json({ period, ...(await buildRows(period, salesUsers, telecallers)) });
    }
    const [salesUsers, telecallers] = await Promise.all([
      // Sales managers sell too — they get a ₹ target like the sales people (listed first).
      // Deactivated people (old employees) get no targets and aren't listed.
      User.find({ role: { $in: SALES_TARGET_ROLES }, isActive: { $ne: false } }).select("name email role isActive").lean()
        .then((rows) => rows.sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role !== "sales" ? -1 : 1))),
      User.find({ role: "telecaller", isActive: { $ne: false } }).select("name email isActive").sort({ name: 1 }).lean(),
    ]);
    return res.json({ period, ...(await buildRows(period, salesUsers, telecallers)) });
  } catch (error) {
    console.error("Error listing targets:", error);
    return res.status(500).json({ message: "Failed to load targets" });
  }
};

/**
 * GET /api/targets/mine?period=YYYY-MM (sales person, sales manager, telecaller) — your own
 * target for the month and how far you've got.
 */
exports.myTarget = async (req, res) => {
  try {
    const period = PERIOD_RE.test(req.query.period || "") ? req.query.period : thisMonth();
    const me = await User.findById(req.user.id).select("name email isActive role").lean();
    if (!me) return res.status(404).json({ message: "User not found" });
    const sells = SALES_TARGET_ROLES.includes(me.role);
    const rows = await buildRows(period, sells ? [me] : [], me.role === "telecaller" ? [me] : []);
    const row = rows.sales[0] || rows.telecallers[0];
    return res.json({ period, kind: sells ? "sales" : "meetings", ...row });
  } catch (error) {
    console.error("Error loading own target:", error);
    return res.status(500).json({ message: "Failed to load your target" });
  }
};

/**
 * PUT /api/targets { userId, kind: "sales"|"meetings", period, value } —
 * set (or, with an empty / 0 value, remove) someone's target for the month.
 */
exports.setTarget = async (req, res) => {
  try {
    const { userId, kind, period } = req.body;
    if (!mongoose.isValidObjectId(userId)) return res.status(400).json({ message: "Choose the person" });
    if (!["sales", "meetings"].includes(kind)) return res.status(400).json({ message: "Unknown target type" });
    if (!PERIOD_RE.test(period || "")) return res.status(400).json({ message: "Choose the month" });
    const user = await User.findById(userId).select("role name isActive").lean();
    if (user?.isActive === false) return res.status(400).json({ message: `${user.name}'s ID is deactivated` });
    if (isBsm(req.user) && (String(userId) === String(req.user.id) || !(await inTeam(req.user.id, userId)))) {
      return res.status(403).json({ message: "You can set targets only for your own team" });
    }
    const allowed = kind === "sales" ? SALES_TARGET_ROLES : ["telecaller"];
    if (!user || !allowed.includes(user.role)) {
      return res.status(400).json({ message: kind === "sales" ? "Sales targets are for sales people" : "Meeting targets are for telecallers" });
    }
    const raw = req.body.value;
    if (raw === "" || raw === null || raw === undefined || Number(raw) === 0) {
      await Target.deleteOne({ user: userId, kind, period });
      return res.json({ message: `Target removed for ${user.name}`, target: null });
    }
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) return res.status(400).json({ message: "Enter a valid target" });
    if (kind === "meetings" && !Number.isInteger(value)) return res.status(400).json({ message: "Meetings target must be a whole number" });
    const me = await User.findById(req.user.id).select("name").lean();
    const target = await Target.findOneAndUpdate(
      { user: userId, kind, period },
      { $set: { value: round2(value), setBy: req.user.id, setByName: me?.name } },
      { upsert: true, new: true, runValidators: true }
    ).lean();
    return res.json({ message: `Target saved for ${user.name}`, target: { value: target.value, setByName: target.setByName, updatedAt: target.updatedAt } });
  } catch (error) {
    console.error("Error setting target:", error);
    return res.status(500).json({ message: "Failed to save the target" });
  }
};
