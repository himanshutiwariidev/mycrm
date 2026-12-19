const mongoose = require("mongoose");
const path = require("path");
const multer = require("multer");
const XLSX = require("xlsx");
const TeleLead = require("../models/TeleLead");
const CallLog = require("../models/CallLog");
const Meeting = require("../models/Meeting");
const Client = require("../models/Client");
const User = require("../models/User");
const ClientVisit = require("../models/ClientVisit");
const { logActivity } = require("../utils/activityLogger");
const { hiddenClientIds } = require("../middleware/clientOwnership");
const { isBsm, teamSellerIds, teamTelecallerIds, inTeam } = require("../utils/team");

/** Branch Sales Manager: ids of their telecallers and sellers (themself + sales people); null for others. */
async function bsmTeam(user) {
  if (!isBsm(user)) return null;
  const [telecallers, sellers] = await Promise.all([teamTelecallerIds(user.id), teamSellerIds(user.id)]);
  return { telecallers, sellers };
}
/** Client meetings that belong to a BSM's team: booked by their telecallers or going to their sellers. */
const teamMeetingFilter = (team) => ({ $or: [{ createdBy: { $in: team.telecallers } }, { salesPerson: { $in: team.sellers } }] });
/** `filter.telecaller` for a BSM: the one asked for if it's theirs, else all their telecallers. */
function teamTelecallerFilter(team, requested) {
  if (isId(requested) && team.telecallers.some((t) => String(t) === String(requested))) return new mongoose.Types.ObjectId(String(requested));
  return { $in: team.telecallers };
}

/**
 * Sales manager / branch manager: nothing about the clients a super admin handles personally.
 * Returns a filter on the given client field, or {} for everyone else.
 */
async function hideFromSalesManager(user, field = "clientId") {
  const hidden = await hiddenClientIds(user);
  return hidden.length ? { [field]: { $nin: hidden } } : {};
}
const {
  CALL_OUTCOMES, CLOSED_LEAD_STATUSES, LEAD_STATUSES, LEAD_SOURCES, MEETING_MODES, MEETING_OUTCOMES, normalizePhone,
} = require("../utils/telecalling");

const ONE_DAY = 24 * 60 * 60 * 1000;
const isId = (v) => mongoose.isValidObjectId(v);
const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const endOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
const fail = (res, status, message, extra = {}) => res.status(status).json({ message, ...extra });
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);

function parseDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** ?from=&to= → { from, to } (defaults: this calendar month). */
function parseRange(query) {
  const now = new Date();
  const from = parseDate(query.from) || new Date(now.getFullYear(), now.getMonth(), 1);
  const to = parseDate(query.to) || endOfDay(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  return { from, to };
}

const fmtWhen = (d) =>
  new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const LEAD_FIELDS = (body) => ({
  name: str(body.name, 120),
  phone: body.phone !== undefined ? normalizePhone(body.phone) : undefined,
  company: str(body.company, 160),
  email: str(body.email, 160)?.toLowerCase(),
  city: str(body.city, 80),
  requirement: str(body.requirement, 1000),
  source: LEAD_SOURCES.includes(body.source) ? body.source : undefined,
});
const defined = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));

// ═══════════════════════════════════════════════════════════════════════════
// Leads (telecaller's calling list)
// ═══════════════════════════════════════════════════════════════════════════

// ── Duplicate numbers ───────────────────────────────────────────────────────
// "+91 98765-43210", "098765 43210" and "9876543210" are the same number:
// compare the last 10 digits (or all of them, for shorter numbers).
const phoneTail = (phone) => String(phone || "").replace(/\D/g, "").slice(-10);
// Matches a stored number ending in those digits, whatever spaces / dashes it has.
const phoneTailRegex = (tail) => new RegExp(`${tail.split("").join("\\D*")}\\D*$`);

/**
 * Is this number already in the CRM? A lead on anyone's calling list blocks a
 * new lead ("mine" / "other"); an existing client is only a warning ("client").
 */
async function findPhoneDuplicate(phone, user, excludeLeadId) {
  const tail = phoneTail(phone);
  if (tail.length < 7) return null;
  const rx = phoneTailRegex(tail);
  const lead = await TeleLead.findOne({ phone: rx, ...(excludeLeadId ? { _id: { $ne: excludeLeadId } } : {}) })
    .select("name company phone status telecaller").populate("telecaller", "name").lean();
  if (lead) {
    const mine = String(lead.telecaller?._id || lead.telecaller) === String(user.id);
    const label = `"${lead.name}"${lead.company ? ` (${lead.company})` : ""}`;
    return {
      kind: mine ? "mine" : "other",
      blocking: true,
      name: lead.name, company: lead.company || "", phone: lead.phone, status: lead.status,
      owner: mine ? "" : lead.telecaller?.name || "another telecaller",
      leadId: mine ? lead._id : undefined,
      message: mine
        ? `Already existing lead — this number is already on your list as ${label}`
        : `Already existing lead — this number was already added as ${label} by ${lead.telecaller?.name || "another telecaller"}`,
    };
  }
  const client = await Client.findOne({ phone: rx }).select("clientName companyName").lean();
  if (client) {
    const label = client.companyName || client.clientName || "a client";
    return { kind: "client", blocking: false, name: client.clientName || "", company: client.companyName || "", message: `This number already belongs to an existing client: ${label}` };
  }
  return null;
}

/** GET /api/telecalling/leads/check-phone?phone=&exclude= — live duplicate check for the lead form. */
exports.checkLeadPhone = async (req, res) => {
  try {
    const exclude = isId(req.query.exclude) ? req.query.exclude : undefined;
    return res.json({ duplicate: await findPhoneDuplicate(str(req.query.phone, 30), req.user, exclude) });
  } catch (error) {
    console.error("checkLeadPhone:", error);
    return fail(res, 500, "Couldn't check the number");
  }
};

/**
 * GET /api/telecalling/follow-ups/upcoming — the telecaller's open leads with a
 * follow-up call in the next 30 minutes (or that just became due), for the
 * 5-minute and 1-minute reminder popups.
 */
exports.upcomingFollowUps = async (req, res) => {
  try {
    const now = Date.now();
    const leads = await TeleLead.find({
      telecaller: req.user.id,
      status: { $nin: CLOSED_LEAD_STATUSES },
      nextFollowUpAt: { $gte: new Date(now - 2 * 60 * 1000), $lte: new Date(now + 30 * 60 * 1000) },
    })
      .select("name phone company city requirement status callCount lastOutcome nextFollowUpAt")
      .sort({ nextFollowUpAt: 1 })
      .limit(50)
      .lean();
    return res.json({ serverTime: new Date(now).toISOString(), leads });
  } catch (error) {
    console.error("upcomingFollowUps:", error);
    return fail(res, 500, "Couldn't load upcoming follow-ups");
  }
};

/** GET /api/telecalling/leads — own leads (admin: any, or ?telecaller=). */
exports.listLeads = async (req, res) => {
  try {
    const filter = { ...(await hideFromSalesManager(req.user)) };
    const team = await bsmTeam(req.user);
    if (req.user.role === "telecaller") filter.telecaller = req.user.id;
    else if (team) filter.telecaller = teamTelecallerFilter(team, req.query.telecaller);
    else if (isId(req.query.telecaller)) filter.telecaller = req.query.telecaller;

    const base = { ...filter };
    if (LEAD_STATUSES.includes(req.query.status)) filter.status = req.query.status;
    if (req.query.due === "today") {
      filter.nextFollowUpAt = { $lte: endOfDay() };
      filter.status = { $nin: CLOSED_LEAD_STATUSES };
    }
    const q = str(req.query.q, 80);
    if (q) {
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ name: rx }, { company: rx }, { phone: rx }, { city: rx }];
    }

    const sort = req.query.due === "today" ? { nextFollowUpAt: 1 } : { updatedAt: -1 };
    const [leads, counts] = await Promise.all([
      TeleLead.find(filter).sort(sort).limit(500).lean(),
      TeleLead.aggregate([
        { $match: { ...base, ...(base.telecaller ? { telecaller: new mongoose.Types.ObjectId(base.telecaller) } : {}) } },
        { $group: { _id: "$status", n: { $sum: 1 } } },
      ]),
    ]);
    const statusCounts = Object.fromEntries(counts.map((c) => [c._id, c.n]));
    return res.json({ leads, statusCounts, total: counts.reduce((s, c) => s + c.n, 0) });
  } catch (error) {
    console.error("listLeads:", error);
    return fail(res, 500, "Failed to load leads");
  }
};

/** POST /api/telecalling/leads — add a lead to your own list. */
exports.createLead = async (req, res) => {
  try {
    const data = defined(LEAD_FIELDS(req.body));
    if (!data.name) return fail(res, 400, "Lead name is required");
    if (!data.phone || data.phone.replace(/\D/g, "").length < 7) return fail(res, 400, "Enter a valid phone number");

    const duplicate = await findPhoneDuplicate(data.phone, req.user);
    if (duplicate?.blocking) return fail(res, 409, duplicate.message, { duplicate });

    const lead = await TeleLead.create({ ...data, telecaller: req.user.id });
    return res.status(201).json({ message: "Lead added", lead });
  } catch (error) {
    if (error?.code === 11000) return fail(res, 409, "Already existing lead — this number is already on your list");
    console.error("createLead:", error);
    return fail(res, 500, "Failed to add lead");
  }
};

const LEAD_IMPORT_ALIASES = {
  name: ["name", "leadname", "fullname", "clientname", "contactname", "person"],
  phone: ["phone", "phonenumber", "mobile", "mobilenumber", "contact", "contactnumber", "whatsapp", "tel"],
  company: ["company", "companyname", "business", "businessname", "organization", "org"],
  email: ["email", "emailid", "emailaddress", "mail"],
  city: ["city", "location", "town"],
  requirement: ["requirement", "requirements", "notes", "note", "remarks", "service", "services"],
  source: ["source", "leadsource"],
};

const normalizeLeadHeader = (header) => String(header || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");

const getLeadImportValue = (row, field) => {
  for (const alias of LEAD_IMPORT_ALIASES[field] || []) {
    const val = row[alias];
    if (val !== undefined && val !== null && String(val).trim() !== "") return String(val).trim();
  }
  return "";
};

const normalizeLeadSource = (raw) => {
  const text = String(raw || "").trim().toLowerCase();
  if (!text) return "cold list";
  return LEAD_SOURCES.find((s) => s.toLowerCase() === text) || "other";
};

exports.importLeadsMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = /\.(csv|xls|xlsx|numbers)$/i;
    if (allowed.test(path.extname(file.originalname))) return cb(null, true);
    return cb(new Error("Only CSV, XLS, XLSX, or Numbers files are allowed"));
  },
}).single("file");

/** POST /api/telecalling/leads/import — bulk import leads from CSV/XLSX into telecaller's list. */
exports.importLeads = async (req, res) => {
  try {
    if (!req.file) return fail(res, 400, "No file uploaded");
    const ext = path.extname(req.file.originalname).toLowerCase();
    if (ext === ".numbers") {
      return fail(res, 400, "Numbers files cannot be parsed on the server. Please export as Excel (.xlsx) or CSV and import again.");
    }

    const workbook = XLSX.read(req.file.buffer, { type: "buffer", cellDates: true });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) return fail(res, 400, "Import file is empty");

    const matrix = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: "", raw: false });
    const knownHeaders = new Set(Object.values(LEAD_IMPORT_ALIASES).flat());
    const headerRowIndex = matrix.reduce((bestIndex, cells, index) => {
      const score = cells.reduce((sum, cell) => sum + (knownHeaders.has(normalizeLeadHeader(cell)) ? 1 : 0), 0);
      const bestScore = matrix[bestIndex]?.reduce((sum, cell) => sum + (knownHeaders.has(normalizeLeadHeader(cell)) ? 1 : 0), 0) || 0;
      return score > bestScore ? index : bestIndex;
    }, 0);
    const headers = (matrix[headerRowIndex] || []).map(normalizeLeadHeader);

    const rows = matrix
      .slice(headerRowIndex + 1)
      .map((raw, index) => {
        const normalized = {};
        raw.forEach((value, cellIndex) => {
          const header = headers[cellIndex];
          if (header) normalized[header] = value;
        });
        normalized.__rowNumber = headerRowIndex + index + 2;
        return normalized;
      })
      .filter((row) => Object.entries(row).some(([k, v]) => !k.startsWith("__") && String(v || "").trim() !== ""));

    if (!rows.length) return fail(res, 400, "Import file has no data rows");

    // Skip numbers already on anyone's calling list (compared on the last 10 digits).
    const existingLeads = await TeleLead.find({}).select("phone").lean();
    const seenPhones = new Set(existingLeads.map((l) => phoneTail(l.phone)));

    const summary = {
      totalRows: rows.length,
      leadsCreated: 0,
      duplicatesSkipped: 0,
      skippedRows: 0,
      errors: [],
    };

    const toInsert = [];
    for (const row of rows) {
      const rowNumber = row.__rowNumber || 0;
      const name = str(getLeadImportValue(row, "name"), 120);
      const rawPhone = getLeadImportValue(row, "phone");
      const phone = normalizePhone(rawPhone);

      if (!name) {
        summary.skippedRows += 1;
        summary.errors.push({ row: rowNumber, message: "Lead name is required" });
        continue;
      }
      if (!phone || phone.replace(/\D/g, "").length < 7) {
        summary.skippedRows += 1;
        summary.errors.push({ row: rowNumber, message: "Valid phone number is required" });
        continue;
      }
      if (seenPhones.has(phoneTail(phone))) {
        summary.duplicatesSkipped += 1;
        summary.skippedRows += 1;
        continue;
      }

      seenPhones.add(phoneTail(phone));
      toInsert.push({
        telecaller: req.user.id,
        name,
        phone,
        company: str(getLeadImportValue(row, "company"), 160) || undefined,
        email: str(getLeadImportValue(row, "email"), 160)?.toLowerCase() || undefined,
        city: str(getLeadImportValue(row, "city"), 80) || undefined,
        requirement: str(getLeadImportValue(row, "requirement"), 1000) || undefined,
        source: normalizeLeadSource(getLeadImportValue(row, "source")),
      });
    }

    if (toInsert.length) {
      await TeleLead.insertMany(toInsert, { ordered: false });
      summary.leadsCreated = toInsert.length;
    }

    return res.json({ message: "Import completed", summary });
  } catch (error) {
    console.error("importLeads:", error);
    return fail(res, 500, error.message || "Failed to import leads");
  }
};

/** PUT /api/telecalling/leads/:id — edit lead details (owner or admin). */
exports.updateLead = async (req, res) => {
  try {
    if (!isId(req.params.id)) return fail(res, 404, "Lead not found");
    const scope = ["admin", "manager"].includes(req.user.role) ? { ...(await hideFromSalesManager(req.user)) } : { telecaller: req.user.id };
    const data = defined(LEAD_FIELDS(req.body));
    if (data.name === "") return fail(res, 400, "Lead name is required");
    if (req.body.nextFollowUpAt !== undefined) data.nextFollowUpAt = parseDate(req.body.nextFollowUpAt);
    if (data.phone) {
      const duplicate = await findPhoneDuplicate(data.phone, req.user, req.params.id);
      if (duplicate?.blocking) return fail(res, 409, duplicate.message, { duplicate });
    }

    const lead = await TeleLead.findOneAndUpdate({ _id: req.params.id, ...scope }, { $set: data }, { returnDocument: "after", runValidators: true });
    if (!lead) return fail(res, 404, "Lead not found");
    return res.json({ message: "Lead updated", lead });
  } catch (error) {
    if (error?.code === 11000) return fail(res, 409, "Another lead on your list already has this number");
    console.error("updateLead:", error);
    return fail(res, 500, "Failed to update lead");
  }
};

// ═══════════════════════════════════════════════════════════════════════════
// Calls
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Finds the CRM client for a lead (by link, then phone) or creates one. A new
 * client has no sales person yet — the sales manager picks one when assigning
 * the meeting (assignMeeting), and the client goes to that person.
 */
async function resolveClientForMeeting(lead, projectType) {
  let client = lead.clientId ? await Client.findById(lead.clientId) : null;
  if (!client) client = await Client.findOne({ phone: { $in: [lead.phone, lead.phone.replace(/^\+91/, "")] } });
  if (client) return { client };

  const emailTaken = lead.email ? await Client.exists({ email: lead.email }) : true;
  client = await Client.create({
    clientName: lead.name,
    companyName: lead.company,
    phone: lead.phone,
    ...(emailTaken ? {} : { email: lead.email }),
    city: lead.city,
    projectType: projectType === "product" ? "product" : "service",
    leadSource: "telecaller",
    status: "open",
    notes: lead.requirement,
  });
  return { client, created: true };
}

/**
 * POST /api/telecalling/leads/:id/calls — log a call on one of your leads.
 * Body: { outcome, durationSec, notes, followUpAt, meeting? }. When the
 * outcome is "meeting-scheduled", `meeting` = { date, mode, location,
 * agenda, projectType } books a client meeting (turning the lead into a CRM
 * client if it isn't one yet). The telecaller doesn't choose the sales person:
 * the meeting waits, unassigned, for the sales manager (assignMeeting).
 */
exports.logCall = async (req, res) => {
  try {
    if (!isId(req.params.id)) return fail(res, 404, "Lead not found");
    const lead = await TeleLead.findOne({ _id: req.params.id, telecaller: req.user.id });
    if (!lead) return fail(res, 404, "Lead not found");

    const outcome = req.body.outcome;
    const meta = CALL_OUTCOMES[outcome];
    if (!meta) return fail(res, 400, "Choose how the call went");

    const durationSec = Math.max(0, Math.min(4 * 3600, Math.round(Number(req.body.durationSec) || 0)));
    const notes = str(req.body.notes, 2000);
    const followUpAt = parseDate(req.body.followUpAt);
    if (req.body.followUpAt && !followUpAt) return fail(res, 400, "Invalid follow-up date");

    // ── Validate the meeting up front, before writing anything ────────────
    let meetingInput = null;
    if (outcome === "meeting-scheduled") {
      const m = req.body.meeting || {};
      const date = parseDate(m.date);
      if (!date) return fail(res, 400, "Pick the meeting date and time");
      if (date.getTime() < Date.now() - 60 * 60 * 1000) return fail(res, 400, "Meeting time is in the past");
      if (!MEETING_MODES.includes(m.mode)) return fail(res, 400, "Choose how the meeting will happen");
      if (m.mode === "in-person" && !str(m.location, 300)) return fail(res, 400, "Add the meeting address");
      meetingInput = { date, mode: m.mode, location: str(m.location, 300), agenda: str(m.agenda, 1000), projectType: m.projectType };
    }

    const telecaller = await User.findById(req.user.id).select("name").lean();
    const telecallerName = telecaller?.name || "Telecaller";

    // ── Book the meeting ──────────────────────────────────────────────────
    let meeting = null;
    if (meetingInput) {
      const { client } = await resolveClientForMeeting(lead, meetingInput.projectType);
      lead.clientId = client._id;

      meeting = await Meeting.create({
        kind: "client",
        title: `Client meeting – ${lead.company || lead.name}`,
        meetingDate: meetingInput.date,
        description: meetingInput.agenda,
        location: meetingInput.location,
        attendees: [`${telecallerName} (telecaller)`],
        createdBy: req.user.id,
        contactName: lead.name,
        contactPhone: lead.phone,
        company: lead.company,
        clientId: client._id,
        lead: lead._id,
        mode: meetingInput.mode,
        status: "scheduled",
        history: [{ action: "booked", note: `Booked by ${telecallerName} — waiting for the branch manager to assign a sales person`, by: req.user.id }],
      });
      await logActivity(
        client._id,
        "meeting_scheduled",
        `${telecallerName} (telecaller) booked a ${meetingInput.mode} meeting for ${fmtWhen(meetingInput.date)} — to be assigned by the branch manager`,
        { meetingId: meeting._id }
      );
    }

    // ── Record the call + move the lead along ─────────────────────────────
    const call = await CallLog.create({
      telecaller: req.user.id,
      lead: lead._id,
      outcome,
      connected: meta.connected,
      durationSec,
      notes,
      followUpAt: followUpAt || undefined,
      meeting: meeting?._id,
    });

    lead.callCount += 1;
    lead.lastCallAt = call.calledAt;
    lead.lastOutcome = outcome;
    lead.status = meta.leadStatus;
    lead.nextFollowUpAt = CLOSED_LEAD_STATUSES.includes(meta.leadStatus) || outcome === "meeting-scheduled" ? undefined : followUpAt || undefined;
    await lead.save();

    return res.status(201).json({
      message: meeting ? "Meeting booked — the branch manager will assign a sales person" : "Call logged",
      call,
      lead,
      meeting,
    });
  } catch (error) {
    console.error("logCall:", error);
    return fail(res, 500, "Failed to log the call");
  }
};

/** GET /api/telecalling/calls — call history (own; admin: all or ?telecaller=). */
exports.listCalls = async (req, res) => {
  try {
    const filter = {};
    // Sales manager: not the calls to leads of a super admin's own clients.
    const hiddenLeads = await hideFromSalesManager(req.user);
    if (hiddenLeads.clientId) filter.lead = { $nin: await TeleLead.distinct("_id", { clientId: { $in: hiddenLeads.clientId.$nin } }) };
    const team = await bsmTeam(req.user);
    if (req.user.role === "telecaller") filter.telecaller = req.user.id;
    else if (team) filter.telecaller = teamTelecallerFilter(team, req.query.telecaller);
    else if (isId(req.query.telecaller)) filter.telecaller = req.query.telecaller;
    if (CALL_OUTCOMES[req.query.outcome]) filter.outcome = req.query.outcome;
    if (isId(req.query.lead)) filter.lead = req.query.lead;
    if (req.query.from || req.query.to) {
      const { from, to } = parseRange(req.query);
      filter.calledAt = { $gte: from, $lte: to };
    }
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const page = Math.max(Number(req.query.page) || 1, 1);

    const [calls, total] = await Promise.all([
      CallLog.find(filter)
        .sort({ calledAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("lead", "name company phone status")
        .populate("telecaller", "name")
        .lean(),
      CallLog.countDocuments(filter),
    ]);
    return res.json({ calls, total, page, pages: Math.max(Math.ceil(total / limit), 1) });
  } catch (error) {
    console.error("listCalls:", error);
    return fail(res, 500, "Failed to load calls");
  }
};

// ═══════════════════════════════════════════════════════════════════════════
// Stats
// ═══════════════════════════════════════════════════════════════════════════

/** Call metrics for `match` within [from, to], plus a per-day trend. */
async function callMetrics(match, from, to) {
  const calls = await CallLog.find({ ...match, calledAt: { $gte: from, $lte: to } })
    .select("calledAt outcome connected durationSec telecaller lead")
    .lean();

  const outcomes = Object.fromEntries(Object.keys(CALL_OUTCOMES).map((k) => [k, 0]));
  let connected = 0;
  let talkSec = 0;
  calls.forEach((c) => {
    outcomes[c.outcome] = (outcomes[c.outcome] || 0) + 1;
    if (c.connected) {
      connected += 1;
      talkSec += c.durationSec || 0;
    }
  });

  // Day buckets up to today (no empty future days), max 62 so long ranges stay readable.
  const days = [];
  const lastDay = new Date(Math.min(to.getTime(), endOfDay().getTime()));
  const firstDay = startOfDay(new Date(Math.max(from.getTime(), lastDay.getTime() - 61 * ONE_DAY)));
  for (let d = firstDay; d <= lastDay; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    days.push({ date: d, label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }), calls: 0, connected: 0, meetings: 0 });
  }
  const dayIndex = new Map(days.map((d, i) => [startOfDay(d.date).getTime(), i]));
  calls.forEach((c) => {
    const i = dayIndex.get(startOfDay(new Date(c.calledAt)).getTime());
    if (i === undefined) return;
    days[i].calls += 1;
    if (c.connected) days[i].connected += 1;
    if (c.outcome === "meeting-scheduled") days[i].meetings += 1;
  });

  const total = calls.length;
  return {
    calls,
    summary: {
      totalCalls: total,
      connected,
      connectRate: total ? Math.round((connected / total) * 100) : 0,
      meetingsBooked: outcomes["meeting-scheduled"],
      meetingRate: connected ? Math.round((outcomes["meeting-scheduled"] / connected) * 100) : 0,
      avgTalkSec: connected ? Math.round(talkSec / connected) : 0,
      uniqueLeads: new Set(calls.map((c) => String(c.lead))).size,
    },
    outcomes,
    trend: days.map(({ label, calls: n, connected: c, meetings }) => ({ label, calls: n, connected: c, notConnected: n - c, meetings })),
  };
}

/** GET /api/telecalling/stats — the logged-in telecaller's dashboard numbers. */
exports.myStats = async (req, res) => {
  try {
    const me = new mongoose.Types.ObjectId(req.user.id);
    const { from, to } = parseRange(req.query);
    const today = { from: startOfDay(), to: endOfDay() };

    const [period, todayMetrics, followUpsDue, overdueFollowUps, leadsTotal, upcomingMeetings, meetingStatus] = await Promise.all([
      callMetrics({ telecaller: me }, from, to),
      callMetrics({ telecaller: me }, today.from, today.to),
      TeleLead.find({ telecaller: me, status: { $nin: CLOSED_LEAD_STATUSES }, nextFollowUpAt: { $lte: endOfDay() } })
        .sort({ nextFollowUpAt: 1 }).limit(8).lean(),
      TeleLead.countDocuments({ telecaller: me, status: { $nin: CLOSED_LEAD_STATUSES }, nextFollowUpAt: { $lt: startOfDay() } }),
      TeleLead.countDocuments({ telecaller: me }),
      Meeting.find({ kind: "client", createdBy: me, status: "scheduled", meetingDate: { $gte: startOfDay() } })
        .sort({ meetingDate: 1 }).limit(5).populate("salesPerson", "name").lean(),
      Meeting.aggregate([
        { $match: { kind: "client", createdBy: me, createdAt: { $gte: from, $lte: to } } },
        { $group: { _id: "$status", n: { $sum: 1 } } },
      ]),
    ]);
    const followUpsDueCount = await TeleLead.countDocuments({ telecaller: me, status: { $nin: CLOSED_LEAD_STATUSES }, nextFollowUpAt: { $lte: endOfDay() } });

    // For the charts: leads by status (all time) and meetings booked in each of the last 6 months.
    const now = new Date();
    const sixFrom = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const [pipelineRows, meetingMonths] = await Promise.all([
      TeleLead.aggregate([{ $match: { telecaller: me } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
      Meeting.aggregate([
        { $match: { kind: "client", createdBy: me, createdAt: { $gte: sixFrom } } },
        { $group: { _id: { y: { $year: "$createdAt" }, m: { $month: "$createdAt" } }, booked: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } } } },
      ]),
    ]);
    const meetingsTrend = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      const row = meetingMonths.find((r) => r._id.y === d.getFullYear() && r._id.m === d.getMonth() + 1);
      return { label: d.toLocaleDateString("en-IN", { month: "short" }), booked: row?.booked || 0, completed: row?.completed || 0 };
    });

    return res.json({
      range: { from, to },
      today: todayMetrics.summary,
      period: period.summary,
      outcomes: period.outcomes,
      trend: period.trend,
      followUps: { due: followUpsDueCount, overdue: overdueFollowUps, list: followUpsDue },
      leadsTotal,
      upcomingMeetings,
      meetingStatus: Object.fromEntries(meetingStatus.map((m) => [m._id, m.n])),
      leadPipeline: Object.fromEntries(pipelineRows.map((r) => [r._id, r.n])),
      meetingsTrend,
    });
  } catch (error) {
    console.error("myStats:", error);
    return fail(res, 500, "Failed to load your stats");
  }
};

// ═══════════════════════════════════════════════════════════════════════════
// Meetings
// ═══════════════════════════════════════════════════════════════════════════

const MEETING_POPULATE = [
  { path: "salesPerson", select: "name email" },
  { path: "createdBy", select: "name role" },
  { path: "clientId", select: "clientName companyName status city" },
];

/**
 * Adds the location check-in made for each meeting (`visit`: times, place,
 * photos) — the proof the sales person was there.
 */
async function withVisits(meetings) {
  if (!meetings.length) return meetings;
  const visits = await ClientVisit.find({ meeting: { $in: meetings.map((m) => m._id) } })
    .select("meeting status checkIn checkOut outcome photos purpose").sort({ createdAt: -1 }).lean();
  const byMeeting = new Map();
  visits.forEach((v) => { if (!byMeeting.has(String(v.meeting))) byMeeting.set(String(v.meeting), v); });
  return meetings.map((m) => ({ ...m, visit: byMeeting.get(String(m._id)) || null }));
}

function meetingScopeFilter(scope) {
  const now = new Date();
  if (scope === "today") return { meetingDate: { $gte: startOfDay(now), $lte: endOfDay(now) } };
  if (scope === "upcoming") return { meetingDate: { $gte: startOfDay(now) }, status: "scheduled" };
  if (scope === "past") return { $or: [{ meetingDate: { $lt: startOfDay(now) } }, { status: { $ne: "scheduled" } }] };
  return {};
}

/** GET /api/telecalling/meetings/booked — meetings this telecaller booked. */
exports.bookedMeetings = async (req, res) => {
  try {
    const meetings = await Meeting.find({ kind: "client", createdBy: req.user.id, ...meetingScopeFilter(req.query.scope) })
      .sort({ meetingDate: -1 }).limit(200).populate(MEETING_POPULATE).lean();
    return res.json({ meetings: await withVisits(meetings) });
  } catch (error) {
    console.error("bookedMeetings:", error);
    return fail(res, 500, "Failed to load meetings");
  }
};

/** GET /api/telecalling/meetings/assigned — sales person's client meetings. */
exports.assignedMeetings = async (req, res) => {
  try {
    const scope = req.query.scope || "upcoming";
    const meetings = await Meeting.find({ kind: "client", salesPerson: req.user.id, ...meetingScopeFilter(scope) })
      .sort({ meetingDate: scope === "past" ? -1 : 1 }).limit(200).populate(MEETING_POPULATE).lean();
    const now = new Date();
    const [todayCount, upcomingCount] = await Promise.all([
      Meeting.countDocuments({ kind: "client", salesPerson: req.user.id, status: "scheduled", meetingDate: { $gte: startOfDay(now), $lte: endOfDay(now) } }),
      Meeting.countDocuments({ kind: "client", salesPerson: req.user.id, status: "scheduled", meetingDate: { $gte: startOfDay(now) } }),
    ]);
    return res.json({ meetings: await withVisits(meetings), counts: { today: todayCount, upcoming: upcomingCount } });
  } catch (error) {
    console.error("assignedMeetings:", error);
    return fail(res, 500, "Failed to load meetings");
  }
};

/**
 * GET /api/telecalling/admin/meetings — every client meeting (admin, sales
 * manager). ?salesPerson=unassigned lists the ones still waiting for a sales person.
 */
exports.adminMeetings = async (req, res) => {
  try {
    const team = await bsmTeam(req.user);
    // Branch Sales Manager: only their team's meetings.
    const hidden = team ? { $and: [teamMeetingFilter(team)] } : await hideFromSalesManager(req.user);
    const scoped = meetingScopeFilter(req.query.scope);
    const filter = { kind: "client", ...(hidden.$and ? { $and: [...hidden.$and] } : hidden) };
    if (scoped.$or) (filter.$and = filter.$and || []).push({ $or: scoped.$or });
    else Object.assign(filter, scoped);
    if (["scheduled", "completed", "no-show", "cancelled"].includes(req.query.status)) filter.status = req.query.status;
    if (req.query.salesPerson === "unassigned") filter.salesPerson = null;
    else if (isId(req.query.salesPerson)) filter.salesPerson = req.query.salesPerson;
    if (isId(req.query.telecaller)) filter.createdBy = req.query.telecaller;
    const meetings = await Meeting.find(filter)
      .sort({ meetingDate: ["past", "all"].includes(req.query.scope) ? -1 : 1 }).limit(300)
      .populate([...MEETING_POPULATE.filter((p) => p.path !== "clientId"), { path: "clientId", select: "clientName companyName status city salesPerson", populate: { path: "salesPerson", select: "name" } }]).lean();
    const [statusCounts, unassigned] = await Promise.all([
      Meeting.aggregate([{ $match: { kind: "client", ...hidden } }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
      Meeting.countDocuments({ kind: "client", salesPerson: null, status: "scheduled", ...hidden }),
    ]);
    return res.json({ meetings: await withVisits(meetings), statusCounts: Object.fromEntries(statusCounts.map((s) => [s._id, s.n])), unassigned });
  } catch (error) {
    console.error("adminMeetings:", error);
    return fail(res, 500, "Failed to load meetings");
  }
};

/**
 * PUT /api/telecalling/meetings/:id/status — assigned sales person (or admin)
 * records what happened. Body: { status: completed|no-show|cancelled|
 * rescheduled, outcome (completed), notes, newDate (rescheduled) }.
 * Completed meetings push their outcome onto the lead and the CRM client.
 */
exports.updateMeetingStatus = async (req, res) => {
  try {
    if (!isId(req.params.id)) return fail(res, 404, "Meeting not found");
    // Admin / branch manager / sales manager: any meeting, assigned or not.
    // Telecaller: only the meetings they booked, and only to reschedule them.
    const isTelecaller = req.user.role === "telecaller";
    const team = await bsmTeam(req.user);
    const scope = ["admin", "salesmanager", "manager"].includes(req.user.role) ? {}
      : team ? teamMeetingFilter(team)
        : isTelecaller ? { createdBy: req.user.id } : { salesPerson: req.user.id };
    const meeting = await Meeting.findOne({ _id: req.params.id, kind: "client", ...scope, ...(await hideFromSalesManager(req.user)) });
    if (!meeting) return fail(res, 404, "Meeting not found");

    const { status } = req.body;
    if (isTelecaller && status !== "rescheduled") return fail(res, 403, "You can only reschedule a meeting you booked");
    if (status === "rescheduled" && meeting.status !== "scheduled") return fail(res, 400, "Only an upcoming meeting can be rescheduled");
    const notes = str(req.body.notes, 2000);
    const actor = (await User.findById(req.user.id).select("name").lean())?.name || "Sales";
    let action;

    if (status === "rescheduled") {
      const newDate = parseDate(req.body.newDate);
      if (!newDate) return fail(res, 400, "Pick the new date and time");
      if (newDate.getTime() < Date.now() - 60 * 60 * 1000) return fail(res, 400, "New time is in the past");
      action = `Rescheduled from ${fmtWhen(meeting.meetingDate)} to ${fmtWhen(newDate)}`;
      meeting.meetingDate = newDate;
      meeting.status = "scheduled";
      meeting.rescheduleCount = (meeting.rescheduleCount || 0) + 1;
    } else if (status === "completed") {
      if (!MEETING_OUTCOMES[req.body.outcome]) return fail(res, 400, "Choose the meeting result");
      meeting.status = "completed";
      meeting.outcome = req.body.outcome;
      action = `Completed — ${MEETING_OUTCOMES[req.body.outcome].label}`;
    } else if (status === "no-show" || status === "cancelled") {
      meeting.status = status;
      action = status === "no-show" ? "Client didn't show up" : "Cancelled";
    } else {
      return fail(res, 400, "Unknown status");
    }

    if (notes) meeting.outcomeNotes = notes;
    meeting.history.push({ action, note: notes, by: req.user.id });
    await meeting.save();

    // Feed the result back to the lead (telecaller's view) and the client.
    if (status === "completed") {
      const result = MEETING_OUTCOMES[meeting.outcome];
      if (meeting.lead) await TeleLead.updateOne({ _id: meeting.lead }, { $set: { status: result.leadStatus } });
      if (meeting.clientId) await Client.updateOne({ _id: meeting.clientId }, { $set: { status: result.clientStatus } });
    } else if (status === "no-show" && meeting.lead) {
      // Back to the telecaller to re-engage tomorrow.
      await TeleLead.updateOne({ _id: meeting.lead }, { $set: { status: "follow-up", nextFollowUpAt: new Date(Date.now() + ONE_DAY) } });
    }
    if (meeting.clientId) {
      await logActivity(meeting.clientId, `meeting_${status === "rescheduled" ? "rescheduled" : status.replace("-", "_")}`, `${actor}: ${action}`, { meetingId: meeting._id });
    }

    await meeting.populate(MEETING_POPULATE);
    return res.json({ message: action, meeting });
  } catch (error) {
    console.error("updateMeetingStatus:", error);
    return fail(res, 500, "Failed to update the meeting");
  }
};

/**
 * PUT /api/telecalling/meetings/:id/assign — sales manager (or admin) gives a
 * booked meeting to a sales person, or moves it to another one.
 * Body: { salesPersonId, moveClient }.
 * The client goes with the meeting: an unowned client becomes this person's.
 * A client that already belongs to someone else is only moved with
 * moveClient: true — otherwise 409 with the current owner, so the UI can ask.
 */
exports.assignMeeting = async (req, res) => {
  try {
    if (!isId(req.params.id)) return fail(res, 404, "Meeting not found");
    const team = await bsmTeam(req.user);
    const meeting = await Meeting.findOne({ _id: req.params.id, kind: "client", ...(team ? teamMeetingFilter(team) : await hideFromSalesManager(req.user)) });
    if (!meeting) return fail(res, 404, "Meeting not found");
    if (meeting.status !== "scheduled") return fail(res, 400, "Only an upcoming meeting can be assigned");
    if (!isId(req.body.salesPersonId)) return fail(res, 400, "Choose a sales person");
    // Branch Sales Manager: only to themself or one of their own sales people.
    if (team && !team.sellers.some((s) => String(s) === String(req.body.salesPersonId))) return fail(res, 400, "Choose someone from your team");
    const salesUser = await User.findOne({ _id: req.body.salesPersonId, role: { $in: ["sales", "bsm"] }, isActive: { $ne: false } }).select("name").lean();
    if (!salesUser) return fail(res, 400, "That sales person isn't available");
    if (String(meeting.salesPerson || "") === String(salesUser._id)) return fail(res, 400, `Already assigned to ${salesUser.name}`);

    const client = meeting.clientId ? await Client.findById(meeting.clientId) : null;
    const owner = client?.salesPerson && String(client.salesPerson) !== String(salesUser._id)
      ? await User.findById(client.salesPerson).select("name role").lean()
      : null;
    const moveClient = req.body.moveClient === true || req.body.moveClient === "true";
    if (team && owner && !team.sellers.some((s) => String(s) === String(owner._id))) {
      return fail(res, 403, `${client.companyName || client.clientName} is ${owner.name}'s client (another team) — ask the branch manager`);
    }
    if (owner && !moveClient) {
      return res.status(409).json({
        message: `${client.companyName || client.clientName} is ${owner.name}'s client`,
        currentOwner: { _id: owner._id, name: owner.name },
      });
    }

    const manager = (await User.findById(req.user.id).select("name").lean())?.name || "Branch manager";
    const previous = meeting.salesPerson ? (await User.findById(meeting.salesPerson).select("name").lean())?.name : null;
    meeting.salesPerson = salesUser._id;
    meeting.attendees = [salesUser.name, ...(meeting.attendees || []).filter((a) => /\(telecaller\)$/.test(a))];
    const action = previous ? `Reassigned from ${previous} to ${salesUser.name}` : `Assigned to ${salesUser.name}`;
    meeting.history.push({ action, note: `by ${manager}`, by: req.user.id });
    await meeting.save();

    if (client && (!client.salesPerson || owner)) {
      client.salesPerson = salesUser._id;
      await client.save();
    }
    if (client) {
      await logActivity(client._id, "meeting_assigned", `${manager}: ${action}${owner ? ` (client moved from ${owner.name})` : ""}`, { meetingId: meeting._id });
    }

    await meeting.populate(MEETING_POPULATE);
    return res.json({ message: action, meeting });
  } catch (error) {
    console.error("assignMeeting:", error);
    return fail(res, 500, "Failed to assign the meeting");
  }
};

/**
 * POST /api/telecalling/meetings — a sales person (or the sales manager) adds a
 * client meeting themselves, e.g. one found on the spot while out at another.
 * Body: { clientId | newClient: { clientName, companyName, phone, email, city },
 *         date (default now), mode, location, agenda, projectType,
 *         salesPersonId (sales manager only: who goes — themselves by default) }.
 * A new client belongs to whoever goes to the meeting.
 */
exports.createOwnMeeting = async (req, res) => {
  try {
    const me = await User.findById(req.user.id).select("name role").lean();
    const myName = me?.name || "Sales";

    // Who goes: a sales person always themselves; the sales manager themselves or any active sales person.
    let goer = { _id: req.user.id, name: myName };
    if (["salesmanager", "manager", "bsm"].includes(req.user.role) && req.body.salesPersonId && String(req.body.salesPersonId) !== String(req.user.id)) {
      if (!isId(req.body.salesPersonId)) return fail(res, 400, "Choose who goes to the meeting");
      if (isBsm(req.user) && !(await inTeam(req.user.id, req.body.salesPersonId, ["sales"]))) return fail(res, 400, "Choose someone from your team");
      const sp = await User.findOne({ _id: req.body.salesPersonId, role: "sales", isActive: { $ne: false } }).select("name").lean();
      if (!sp) return fail(res, 400, "That sales person isn't available");
      goer = sp;
    }

    const date = req.body.date ? parseDate(req.body.date) : new Date();
    if (!date) return fail(res, 400, "Pick the meeting date and time");
    if (date.getTime() < Date.now() - 12 * 60 * 60 * 1000) return fail(res, 400, "Meeting time is too far in the past");
    const mode = MEETING_MODES.includes(req.body.mode) ? req.body.mode : "in-person";

    // ── The client: an existing one, or a new one ─────────────────────────
    const hidden = (await hiddenClientIds(req.user)).map(String);
    const ownerName = async (id) => (await User.findById(id).select("name").lean())?.name || "another sales person";
    let client;
    if (req.body.clientId) {
      if (!isId(req.body.clientId)) return fail(res, 400, "Choose the client");
      client = await Client.findById(req.body.clientId);
      if (!client || hidden.includes(String(client._id))) return fail(res, 404, "Client not found");
      if (req.user.role === "sales" && client.salesPerson && String(client.salesPerson) !== String(req.user.id)) {
        return fail(res, 403, "You can only add meetings for your own clients");
      }
    } else {
      const n = req.body.newClient || {};
      // A fresh meeting started on the spot needs only the company name — the
      // rest is asked when the meeting ends (clientVisitController.checkOut).
      // Until then the company name stands in for the contact's name.
      const companyName = str(n.companyName, 200);
      const clientName = str(n.clientName, 120) || companyName;
      const phone = str(n.phone, 20) || undefined;
      if (!clientName) return fail(res, 400, "Enter the company name");
      // Phone is optional here — but when given it must be a real number.
      if (phone && phone.replace(/\D/g, "").length < 10) return fail(res, 400, "Enter a valid phone number, or leave it empty");
      const digits = phone ? phone.replace(/\D/g, "").slice(-10) : null;
      client = digits ? await Client.findOne({ phone: { $in: [phone, digits, `+91${digits}`] } }) : null;
      if (client) {
        // Same number already in the CRM — use that client when it's yours to use.
        const mineToUse = !client.salesPerson || String(client.salesPerson) === String(goer._id) || (["salesmanager", "manager"].includes(req.user.role) && !hidden.includes(String(client._id)));
        if (!mineToUse || hidden.includes(String(client._id))) {
          return fail(res, 409, `This number is already a client of ${await ownerName(client.salesPerson)}`);
        }
      } else {
        const email = str(n.email, 200)?.toLowerCase();
        const emailTaken = email ? await Client.exists({ email }) : true;
        client = await Client.create({
          clientName,
          companyName,
          phone,
          ...(emailTaken ? {} : { email }),
          city: str(n.city, 100),
          projectType: req.body.projectType === "product" ? "product" : "service",
          leadSource: "visit",
          status: "open",
          salesPerson: goer._id,
        });
        await logActivity(client._id, "client_created", `${myName} added this client while out on a meeting`, {});
      }
    }
    if (client.salesPerson && String(client.salesPerson) !== String(goer._id)) {
      return fail(res, 409, `${client.companyName || client.clientName} is ${await ownerName(client.salesPerson)}'s client — choose them, or reassign the client first`);
    }
    if (!client.salesPerson) {
      client.salesPerson = goer._id;
      await client.save();
    }

    const meeting = await Meeting.create({
      kind: "client",
      source: "sales",
      title: `Client meeting – ${client.companyName || client.clientName}`,
      meetingDate: date,
      description: str(req.body.agenda, 1000),
      location: str(req.body.location, 300),
      attendees: [goer.name],
      createdBy: req.user.id,
      contactName: client.clientName,
      contactPhone: client.phone,
      company: client.companyName,
      clientId: client._id,
      salesPerson: goer._id,
      mode,
      status: "scheduled",
      history: [{ action: "added", note: `Added by ${myName}${String(goer._id) !== String(req.user.id) ? ` for ${goer.name}` : ""}`, by: req.user.id }],
    });
    await logActivity(client._id, "meeting_scheduled", `${myName} added a ${mode} meeting${String(goer._id) !== String(req.user.id) ? ` for ${goer.name}` : ""} on ${fmtWhen(date)}`, { meetingId: meeting._id });

    await meeting.populate(MEETING_POPULATE);
    return res.status(201).json({ message: "Meeting added", meeting: { ...meeting.toObject(), visit: null } });
  } catch (error) {
    console.error("createOwnMeeting:", error);
    return fail(res, 500, "Failed to add the meeting");
  }
};

/** GET /api/telecalling/sales-people — who a meeting can be assigned to. */
exports.salesPeople = async (req, res) => {
  try {
    const team = await bsmTeam(req.user);
    const users = team
      ? await User.find({ _id: { $in: team.sellers }, isActive: { $ne: false } }).select("name email role").lean()
        .then((rows) => rows.sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === "bsm" ? -1 : 1)))
      : await User.find({ role: { $in: ["sales", "bsm"] }, isActive: { $ne: false } }).select("name email role").sort({ name: 1 }).lean();
    return res.json({ salesPeople: users });
  } catch (error) {
    console.error("salesPeople:", error);
    return fail(res, 500, "Failed to load sales team");
  }
};

// ═══════════════════════════════════════════════════════════════════════════
// Admin overview
// ═══════════════════════════════════════════════════════════════════════════

/** GET /api/telecalling/admin/overview?from&to&telecaller — team performance. */
exports.adminOverview = async (req, res) => {
  try {
    const { from, to } = parseRange(req.query);
    const team = await bsmTeam(req.user);
    // Branch Sales Manager: only their own telecallers.
    const match = team ? { telecaller: teamTelecallerFilter(team, req.query.telecaller) }
      : isId(req.query.telecaller) ? { telecaller: new mongoose.Types.ObjectId(req.query.telecaller) } : {};
    const telecallers = await User.find({ role: "telecaller", isActive: { $ne: false }, ...(team ? { _id: { $in: team.telecallers } } : {}) }).select("name email isActive").sort({ name: 1 }).lean();
    // Sales manager: the recent-calls list leaves out a super admin's own clients.
    const hiddenLeads = await hideFromSalesManager(req.user);
    const hiddenCalls = hiddenLeads.clientId ? { lead: { $nin: await TeleLead.distinct("_id", { clientId: { $in: hiddenLeads.clientId.$nin } }) } } : {};

    const [metrics, meetingRows, followUpRows, recentCalls] = await Promise.all([
      callMetrics(match, from, to),
      Meeting.aggregate([
        { $match: { kind: "client", source: { $ne: "sales" }, createdAt: { $gte: from, $lte: to }, ...(match.telecaller ? { createdBy: match.telecaller } : {}) } },
        { $group: { _id: { by: "$createdBy", status: "$status" }, n: { $sum: 1 } } },
      ]),
      TeleLead.aggregate([
        { $match: { status: { $nin: CLOSED_LEAD_STATUSES }, nextFollowUpAt: { $lte: endOfDay() }, ...match } },
        { $group: { _id: "$telecaller", n: { $sum: 1 } } },
      ]),
      CallLog.find({ ...match, ...hiddenCalls, calledAt: { $gte: from, $lte: to } })
        .sort({ calledAt: -1 }).limit(12).populate("lead", "name company").populate("telecaller", "name").lean(),
    ]);

    // Per-telecaller leaderboard
    const rows = new Map(telecallers.map((t) => [String(t._id), {
      telecaller: { _id: t._id, name: t.name, email: t.email, isActive: t.isActive !== false },
      calls: 0, connected: 0, meetingsBooked: 0, meetingsCompleted: 0, converted: 0, talkSec: 0, followUpsDue: 0,
    }]));
    metrics.calls.forEach((c) => {
      const row = rows.get(String(c.telecaller));
      if (!row) return;
      row.calls += 1;
      if (c.connected) { row.connected += 1; row.talkSec += c.durationSec || 0; }
      if (c.outcome === "meeting-scheduled") row.meetingsBooked += 1;
    });
    const meetingStatus = {};
    meetingRows.forEach((m) => {
      meetingStatus[m._id.status] = (meetingStatus[m._id.status] || 0) + m.n;
      const row = rows.get(String(m._id.by));
      if (row && m._id.status === "completed") row.meetingsCompleted += m.n;
    });
    followUpRows.forEach((f) => { const row = rows.get(String(f._id)); if (row) row.followUpsDue = f.n; });

    const convertedByTelecaller = await Meeting.aggregate([
      { $match: { kind: "client", source: { $ne: "sales" }, status: "completed", outcome: "converted", createdAt: { $gte: from, $lte: to }, ...(match.telecaller ? { createdBy: match.telecaller } : {}) } },
      { $group: { _id: "$createdBy", n: { $sum: 1 } } },
    ]);
    convertedByTelecaller.forEach((c) => { const row = rows.get(String(c._id)); if (row) row.converted = c.n; });

    const leaderboard = [...rows.values()]
      .filter((r) => !match.telecaller || match.telecaller.$in || String(r.telecaller._id) === String(match.telecaller))
      .map((r) => ({
        ...r,
        connectRate: r.calls ? Math.round((r.connected / r.calls) * 100) : 0,
        avgTalkSec: r.connected ? Math.round(r.talkSec / r.connected) : 0,
      }))
      .sort((a, b) => b.meetingsBooked - a.meetingsBooked || b.calls - a.calls);

    return res.json({
      range: { from, to },
      summary: {
        ...metrics.summary,
        telecallers: telecallers.length,
        meetingsCompleted: meetingStatus.completed || 0,
        converted: convertedByTelecaller.reduce((s, c) => s + c.n, 0),
        followUpsDue: followUpRows.reduce((s, f) => s + f.n, 0),
      },
      outcomes: metrics.outcomes,
      trend: metrics.trend,
      meetingStatus,
      leaderboard,
      recentCalls,
    });
  } catch (error) {
    console.error("adminOverview:", error);
    return fail(res, 500, "Failed to load telecalling overview");
  }
};
