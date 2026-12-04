const mongoose = require("mongoose");
const RechargeRecord = require("../models/RechargeRecord");
const { RECHARGE_TYPES } = require("../models/RechargeRecord");
const User = require("../models/User");

const POPULATE = [{ path: "assignedTo", select: "name email empCode designation department isActive" }];
const TYPE_LABEL = { sim: "SIM recharge", wifi: "WiFi / Broadband", other: "Utility recharge" };

const clean = (v) => (typeof v === "string" ? v.trim() : v);
const dateOr = (value, fallback = null) => {
  if (!value) return fallback;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? fallback : d;
};

async function validateEmployee(userId) {
  if (!userId) return { ok: true, id: undefined };
  if (!mongoose.isValidObjectId(userId)) return { ok: false };
  const employee = await User.findOne({ _id: userId, role: { $nin: ["client"] } }).select("_id");
  return employee ? { ok: true, id: employee._id } : { ok: false };
}

/** GET /api/recharges?type=sim|wifi|other */
exports.listRecharges = async (req, res) => {
  try {
    const filter = RECHARGE_TYPES.includes(req.query.type) ? { type: req.query.type } : {};
    const recharges = await RechargeRecord.find(filter)
      .populate(POPULATE)
      .sort({ rechargeDate: -1, createdAt: -1 });
    return res.json({ recharges });
  } catch (error) {
    console.error("Error listing recharges:", error);
    return res.status(500).json({ message: "Failed to load recharge records" });
  }
};

/** POST /api/recharges */
exports.createRecharge = async (req, res) => {
  try {
    const type = clean(req.body.type);
    const numberOrId = clean(req.body.numberOrId);
    const amount = Number(req.body.amount);

    if (!RECHARGE_TYPES.includes(type)) {
      return res.status(400).json({ message: "Choose SIM, WiFi / Broadband, or Other" });
    }
    if (!numberOrId) {
      return res.status(400).json({
        message: type === "sim" ? "Enter the mobile number" : "Enter the account ID or service name",
      });
    }
    if (!Number.isFinite(amount) || amount < 0) {
      return res.status(400).json({ message: "Enter a valid recharge amount" });
    }

    const emp = await validateEmployee(req.body.assignedTo);
    if (!emp.ok) return res.status(400).json({ message: "Choose a valid employee" });

    const rechargeDate = dateOr(req.body.rechargeDate, new Date());
    const validTill = dateOr(req.body.validTill, undefined);

    const record = new RechargeRecord({
      type,
      numberOrId,
      provider: clean(req.body.provider),
      planName: clean(req.body.planName),
      amount,
      rechargeDate,
      validTill,
      assignedTo: emp.id,
      location: clean(req.body.location),
      paymentMode: clean(req.body.paymentMode),
      transactionId: clean(req.body.transactionId),
      notes: clean(req.body.notes),
      createdBy: req.user.id,
    });

    await record.save();
    await record.populate(POPULATE);
    return res.status(201).json({ message: `${TYPE_LABEL[type]} saved`, recharge: record });
  } catch (error) {
    console.error("Error creating recharge:", error);
    return res.status(500).json({ message: "Failed to save recharge record" });
  }
};

/** PUT /api/recharges/:id */
exports.updateRecharge = async (req, res) => {
  try {
    const record = await RechargeRecord.findById(req.params.id);
    if (!record) return res.status(404).json({ message: "Recharge record not found" });

    if (req.body.type !== undefined) {
      const type = clean(req.body.type);
      if (!RECHARGE_TYPES.includes(type)) {
        return res.status(400).json({ message: "Choose SIM, WiFi / Broadband, or Other" });
      }
      record.type = type;
    }

    if (req.body.numberOrId !== undefined) {
      const numberOrId = clean(req.body.numberOrId);
      if (!numberOrId) return res.status(400).json({ message: "Number / Account ID can't be empty" });
      record.numberOrId = numberOrId;
    }

    if (req.body.amount !== undefined) {
      const amount = Number(req.body.amount);
      if (!Number.isFinite(amount) || amount < 0) {
        return res.status(400).json({ message: "Enter a valid recharge amount" });
      }
      record.amount = amount;
    }

    if (req.body.assignedTo !== undefined) {
      const emp = await validateEmployee(req.body.assignedTo);
      if (!emp.ok) return res.status(400).json({ message: "Choose a valid employee" });
      record.assignedTo = emp.id;
    }

    ["provider", "planName", "location", "paymentMode", "transactionId", "notes"].forEach((k) => {
      if (req.body[k] !== undefined) record[k] = clean(req.body[k]);
    });

    if (req.body.rechargeDate !== undefined) {
      const d = dateOr(req.body.rechargeDate);
      if (d) record.rechargeDate = d;
    }
    if (req.body.validTill !== undefined) {
      record.validTill = req.body.validTill ? dateOr(req.body.validTill, undefined) : undefined;
    }

    await record.save();
    await record.populate(POPULATE);
    return res.json({ message: "Recharge record updated", recharge: record });
  } catch (error) {
    console.error("Error updating recharge:", error);
    return res.status(500).json({ message: "Failed to update recharge record" });
  }
};

/** DELETE /api/recharges/:id */
exports.deleteRecharge = async (req, res) => {
  try {
    const record = await RechargeRecord.findByIdAndDelete(req.params.id);
    if (!record) return res.status(404).json({ message: "Recharge record not found" });
    return res.json({ message: "Recharge record deleted" });
  } catch (error) {
    console.error("Error deleting recharge:", error);
    return res.status(500).json({ message: "Failed to delete recharge record" });
  }
};
