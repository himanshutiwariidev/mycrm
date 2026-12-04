const mongoose = require("mongoose");
const SubscriptionRecord = require("../models/SubscriptionRecord");
const {
  SUBSCRIPTION_CATEGORIES,
  BILLING_CYCLES,
  SUBSCRIPTION_STATUSES,
} = require("../models/SubscriptionRecord");
const User = require("../models/User");

const POPULATE = [{ path: "assignedTo", select: "name email empCode designation department isActive" }];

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

/** GET /api/subscriptions?category=... */
exports.listSubscriptions = async (req, res) => {
  try {
    const filter = SUBSCRIPTION_CATEGORIES.includes(req.query.category)
      ? { category: req.query.category }
      : {};
    const subscriptions = await SubscriptionRecord.find(filter)
      .populate(POPULATE)
      .sort({ renewalDate: 1, createdAt: -1 });
    return res.json({ subscriptions });
  } catch (error) {
    console.error("Error listing subscriptions:", error);
    return res.status(500).json({ message: "Failed to load subscriptions" });
  }
};

/** POST /api/subscriptions */
exports.createSubscription = async (req, res) => {
  try {
    const category = clean(req.body.category);
    const toolName = clean(req.body.toolName);
    const amount = Number(req.body.amount);
    const billingCycle = clean(req.body.billingCycle) || "monthly";
    const status = clean(req.body.status) || "active";
    const currency = clean(req.body.currency) === "USD" ? "USD" : "INR";

    if (!SUBSCRIPTION_CATEGORIES.includes(category)) {
      return res.status(400).json({ message: "Choose a valid subscription category" });
    }
    if (!toolName) {
      return res.status(400).json({ message: "Enter the tool or service name" });
    }
    if (!Number.isFinite(amount) || amount < 0) {
      return res.status(400).json({ message: "Enter a valid subscription amount" });
    }
    if (!BILLING_CYCLES.includes(billingCycle)) {
      return res.status(400).json({ message: "Choose a valid billing cycle" });
    }
    if (!SUBSCRIPTION_STATUSES.includes(status)) {
      return res.status(400).json({ message: "Choose a valid status" });
    }

    const renewalDate = dateOr(req.body.renewalDate);
    if (!renewalDate) {
      return res.status(400).json({ message: "Select the renewal date" });
    }

    const emp = await validateEmployee(req.body.assignedTo);
    if (!emp.ok) return res.status(400).json({ message: "Choose a valid employee" });

    const record = new SubscriptionRecord({
      category,
      toolName,
      provider: clean(req.body.provider),
      planName: clean(req.body.planName),
      billingCycle,
      amount,
      currency,
      startDate: dateOr(req.body.startDate, new Date()),
      renewalDate,
      autoRenew: Boolean(req.body.autoRenew),
      accountEmail: clean(req.body.accountEmail),
      assignedTo: emp.id,
      paymentMode: clean(req.body.paymentMode),
      status,
      notes: clean(req.body.notes),
      createdBy: req.user.id,
    });

    await record.save();
    await record.populate(POPULATE);
    return res.status(201).json({ message: `${toolName} subscription saved`, subscription: record });
  } catch (error) {
    console.error("Error creating subscription:", error);
    return res.status(500).json({ message: "Failed to save subscription" });
  }
};

/** PUT /api/subscriptions/:id */
exports.updateSubscription = async (req, res) => {
  try {
    const record = await SubscriptionRecord.findById(req.params.id);
    if (!record) return res.status(404).json({ message: "Subscription not found" });

    if (req.body.category !== undefined) {
      const category = clean(req.body.category);
      if (!SUBSCRIPTION_CATEGORIES.includes(category)) {
        return res.status(400).json({ message: "Choose a valid subscription category" });
      }
      record.category = category;
    }

    if (req.body.toolName !== undefined) {
      const toolName = clean(req.body.toolName);
      if (!toolName) return res.status(400).json({ message: "Tool name can't be empty" });
      record.toolName = toolName;
    }

    if (req.body.amount !== undefined) {
      const amount = Number(req.body.amount);
      if (!Number.isFinite(amount) || amount < 0) {
        return res.status(400).json({ message: "Enter a valid subscription amount" });
      }
      record.amount = amount;
    }

    if (req.body.billingCycle !== undefined) {
      const billingCycle = clean(req.body.billingCycle);
      if (!BILLING_CYCLES.includes(billingCycle)) {
        return res.status(400).json({ message: "Choose a valid billing cycle" });
      }
      record.billingCycle = billingCycle;
    }

    if (req.body.status !== undefined) {
      const status = clean(req.body.status);
      if (!SUBSCRIPTION_STATUSES.includes(status)) {
        return res.status(400).json({ message: "Choose a valid status" });
      }
      record.status = status;
    }

    if (req.body.currency !== undefined) {
      record.currency = clean(req.body.currency) === "USD" ? "USD" : "INR";
    }

    if (req.body.autoRenew !== undefined) {
      record.autoRenew = Boolean(req.body.autoRenew);
    }

    if (req.body.assignedTo !== undefined) {
      const emp = await validateEmployee(req.body.assignedTo);
      if (!emp.ok) return res.status(400).json({ message: "Choose a valid employee" });
      record.assignedTo = emp.id;
    }

    ["provider", "planName", "accountEmail", "paymentMode", "notes"].forEach((k) => {
      if (req.body[k] !== undefined) record[k] = clean(req.body[k]);
    });

    if (req.body.startDate !== undefined) {
      const d = dateOr(req.body.startDate);
      if (d) record.startDate = d;
    }
    if (req.body.renewalDate !== undefined) {
      const d = dateOr(req.body.renewalDate);
      if (!d) return res.status(400).json({ message: "Enter a valid renewal date" });
      record.renewalDate = d;
    }

    await record.save();
    await record.populate(POPULATE);
    return res.json({ message: "Subscription updated", subscription: record });
  } catch (error) {
    console.error("Error updating subscription:", error);
    return res.status(500).json({ message: "Failed to update subscription" });
  }
};

/** DELETE /api/subscriptions/:id */
exports.deleteSubscription = async (req, res) => {
  try {
    const record = await SubscriptionRecord.findByIdAndDelete(req.params.id);
    if (!record) return res.status(404).json({ message: "Subscription not found" });
    return res.json({ message: "Subscription deleted" });
  } catch (error) {
    console.error("Error deleting subscription:", error);
    return res.status(500).json({ message: "Failed to delete subscription" });
  }
};
