const crypto = require("crypto");
const mongoose = require("mongoose");
const FeedbackLink = require("../models/FeedbackLink");
const ClientFeedback = require("../models/ClientFeedback");
const Client = require("../models/Client");
const Contract = require("../models/Contract");
const User = require("../models/User");
const { SERVICE_CATEGORY_LABELS } = require("../utils/pricingHelpers");
const { hiddenClientIds, isHiddenClient } = require("../middleware/clientOwnership");

/** The branch manager never sees feedback of the super admin's own clients. */
const hideFilter = async (user) => {
  const hidden = await hiddenClientIds(user);
  return hidden.length ? { client: { $nin: hidden } } : {};
};

// Client feedback: the super admin creates a link per client and shares it
// (e.g. in the client's WhatsApp group); anyone with it can leave 1–5 stars and
// remarks without logging in. Only the super admin sees the responses.

const MAX_RESPONSES_PER_LINK = 500;
const TOKEN_RE = /^[A-Za-z0-9_-]{20,64}$/;
const clean = (v) => String(v ?? "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim(); // undo xss-clean for plain text
const displayName = (c) => c?.companyName || c?.clientName || "Client";

/** The client's service names (from its contracts) — the only client info the public page shows. */
async function servicesOf(clientId) {
  const contracts = await Contract.find({ clientId, contractStatus: { $ne: "rejected" } }).select("selectedServices projectName").lean();
  const names = new Set();
  contracts.forEach((c) => {
    const cats = (c.selectedServices || []).filter((s) => s?.enabled && (s.selections || []).length);
    if (cats.length) cats.forEach((s) => names.add(SERVICE_CATEGORY_LABELS[s.categoryId] || s.categoryId));
    else if (c.projectName) names.add(c.projectName);
  });
  return [...names].filter(Boolean).slice(0, 20);
}

const linkShape = (l, stats) => ({
  _id: l._id, token: l.token, client: l.client, clientName: l.clientName, active: l.active,
  createdByName: l.createdByName, createdAt: l.createdAt,
  responses: stats?.count || 0, average: stats?.count ? Math.round((stats.sum / stats.count) * 10) / 10 : null, lastAt: stats?.lastAt || null,
});

// ── Super admin ──

/** POST /api/feedback/links { clientId } — a new link for the client (any older active link keeps working). */
exports.createLink = async (req, res) => {
  try {
    const { clientId } = req.body;
    if (!mongoose.isValidObjectId(clientId)) return res.status(400).json({ message: "Choose a client" });
    const client = await Client.findById(clientId).select("clientName companyName").lean();
    if (!client || (await isHiddenClient(req.user, client._id))) return res.status(404).json({ message: "Client not found" });
    const me = await User.findById(req.user.id).select("name").lean();
    const link = await FeedbackLink.create({
      token: crypto.randomBytes(18).toString("base64url"),
      client: client._id,
      clientName: displayName(client),
      createdBy: req.user.id,
      createdByName: me?.name,
    });
    return res.status(201).json({ message: `Feedback link created for ${link.clientName}`, link: linkShape(link) });
  } catch (error) {
    console.error("Error creating feedback link:", error);
    return res.status(500).json({ message: "Couldn't create the link" });
  }
};

/** GET /api/feedback/links — every link with its response count and average. */
exports.listLinks = async (req, res) => {
  try {
    const [links, stats] = await Promise.all([
      hideFilter(req.user).then((f) => FeedbackLink.find(f).sort({ createdAt: -1 }).lean()),
      ClientFeedback.aggregate([{ $group: { _id: "$link", count: { $sum: 1 }, sum: { $sum: "$rating" }, lastAt: { $max: "$createdAt" } } }]),
    ]);
    const byLink = new Map(stats.map((s) => [String(s._id), s]));
    return res.json({ links: links.map((l) => linkShape(l, byLink.get(String(l._id)))) });
  } catch (error) {
    console.error("Error listing feedback links:", error);
    return res.status(500).json({ message: "Couldn't load links" });
  }
};

/** PATCH /api/feedback/links/:id { active } — switch a link on / off. */
exports.setLinkActive = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Link not found" });
    const link = await FeedbackLink.findOneAndUpdate({ _id: req.params.id, ...(await hideFilter(req.user)) }, { active: Boolean(req.body.active) }, { new: true }).lean();
    if (!link) return res.status(404).json({ message: "Link not found" });
    return res.json({ message: link.active ? "Link turned on" : "Link turned off — it no longer accepts feedback", link: linkShape(link) });
  } catch (error) {
    console.error("Error updating feedback link:", error);
    return res.status(500).json({ message: "Couldn't update the link" });
  }
};

/** GET /api/feedback/responses?clientId= — feedback received, newest first. */
exports.listResponses = async (req, res) => {
  try {
    const filter = await hideFilter(req.user);
    if (req.query.clientId) {
      if (!mongoose.isValidObjectId(req.query.clientId)) return res.json({ responses: [] });
      if (await isHiddenClient(req.user, req.query.clientId)) return res.json({ responses: [] });
      filter.client = req.query.clientId;
    }
    const responses = await ClientFeedback.find(filter).sort({ createdAt: -1 }).limit(1000)
      .populate("client", "clientName companyName").lean();
    return res.json({
      responses: responses.map((r) => ({
        _id: r._id, rating: r.rating, remarks: r.remarks, name: r.name, services: r.services, serviceRatings: r.serviceRatings || [], createdAt: r.createdAt, link: r.link,
        client: r.client ? { _id: r.client._id, name: displayName(r.client) } : null,
      })),
    });
  } catch (error) {
    console.error("Error listing feedback:", error);
    return res.status(500).json({ message: "Couldn't load feedback" });
  }
};

/** DELETE /api/feedback/responses/:id */
exports.deleteResponse = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Not found" });
    const r = await ClientFeedback.findOneAndDelete({ _id: req.params.id, ...(await hideFilter(req.user)) });
    if (!r) return res.status(404).json({ message: "Not found" });
    return res.json({ message: "Feedback deleted" });
  } catch (error) {
    console.error("Error deleting feedback:", error);
    return res.status(500).json({ message: "Couldn't delete" });
  }
};

// ── Public (no login) ──

async function activeLink(token) {
  if (!TOKEN_RE.test(String(token || ""))) return null;
  return FeedbackLink.findOne({ token, active: true }).lean();
}

/** GET /api/feedback/public/:token — what the feedback page needs: the client's name and services. */
exports.publicInfo = async (req, res) => {
  try {
    const link = await activeLink(req.params.token);
    if (!link) return res.status(404).json({ message: "This feedback link is not valid or has been turned off." });
    return res.json({ clientName: link.clientName, services: await servicesOf(link.client) });
  } catch (error) {
    console.error("Error loading feedback page:", error);
    return res.status(500).json({ message: "Something went wrong. Please try again." });
  }
};

const isStar = (n) => Number.isInteger(n) && n >= 1 && n <= 5;

/**
 * POST /api/feedback/public/:token { rating, remarks, name, serviceRatings: [{ service, rating, remarks }] }
 * — leave feedback. Each service can get its own rating; the overall rating is
 * optional when at least one service is rated (then it's their average).
 */
exports.submitPublic = async (req, res) => {
  try {
    const link = await activeLink(req.params.token);
    if (!link) return res.status(404).json({ message: "This feedback link is not valid or has been turned off." });
    const allowed = await servicesOf(link.client);

    const seen = new Set();
    const serviceRatings = [];
    for (const item of Array.isArray(req.body.serviceRatings) ? req.body.serviceRatings.slice(0, 20) : []) {
      const service = clean(item?.service);
      const r = Number(item?.rating);
      if (!allowed.includes(service) || seen.has(service)) continue;
      if (!isStar(r)) return res.status(400).json({ message: `Please rate ${service} from 1 to 5 stars` });
      seen.add(service);
      serviceRatings.push({ service, rating: r, remarks: clean(item?.remarks).slice(0, 1000) || undefined });
    }

    let rating = req.body.rating === undefined || req.body.rating === null || req.body.rating === "" || req.body.rating === 0 ? null : Number(req.body.rating);
    if (rating !== null && !isStar(rating)) return res.status(400).json({ message: "Please choose a rating from 1 to 5 stars" });
    if (rating === null) {
      if (!serviceRatings.length) return res.status(400).json({ message: "Please choose a star rating" });
      rating = Math.round(serviceRatings.reduce((s, x) => s + x.rating, 0) / serviceRatings.length);
    }

    const remarks = clean(req.body.remarks).slice(0, 3000);
    const name = clean(req.body.name).slice(0, 120);
    const tagged = (Array.isArray(req.body.services) ? req.body.services : []).map(clean).filter((s) => allowed.includes(s));
    const services = [...new Set([...serviceRatings.map((x) => x.service), ...tagged])].slice(0, 20);
    if ((await ClientFeedback.countDocuments({ link: link._id })) >= MAX_RESPONSES_PER_LINK) {
      return res.status(429).json({ message: "This link has received the maximum number of responses." });
    }
    await ClientFeedback.create({ link: link._id, client: link.client, rating, remarks, name, services, serviceRatings });
    return res.status(201).json({ message: "Thank you for your feedback!" });
  } catch (error) {
    console.error("Error saving feedback:", error);
    return res.status(500).json({ message: "Couldn't send your feedback. Please try again." });
  }
};
