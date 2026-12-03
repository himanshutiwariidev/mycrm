const mongoose = require("mongoose");
const CompanyAsset = require("../models/CompanyAsset");
const { ASSET_TYPES } = require("../models/CompanyAsset");
const User = require("../models/User");

const POPULATE = [
  { path: "assignedTo", select: "name email empCode designation department isActive" },
  { path: "history.user", select: "name email empCode" },
];
const TYPE_LABEL = { sim: "SIM card", laptop: "Laptop", mobile: "Mobile phone" };

const clean = (v) => (typeof v === "string" ? v.trim() : v);
const dateOr = (value, fallback) => {
  if (!value) return fallback;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? fallback : d;
};

async function findEmployee(userId) {
  if (!mongoose.isValidObjectId(userId)) return null;
  return User.findOne({ _id: userId, role: { $nin: ["client"] } }).select("name");
}

/** GET /api/assets?type=sim|laptop|mobile */
exports.listAssets = async (req, res) => {
  try {
    const filter = ASSET_TYPES.includes(req.query.type) ? { type: req.query.type } : {};
    const assets = await CompanyAsset.find(filter).populate(POPULATE).sort({ type: 1, createdAt: -1 });
    return res.json({ assets });
  } catch (error) {
    console.error("Error listing assets:", error);
    return res.status(500).json({ message: "Failed to load assets" });
  }
};

/** POST /api/assets { type, name, identifier, operator, notes, assignedTo?, assignedOn? } */
exports.createAsset = async (req, res) => {
  try {
    const type = clean(req.body.type);
    const name = clean(req.body.name);
    if (!ASSET_TYPES.includes(type)) return res.status(400).json({ message: "Choose SIM card, laptop or mobile phone" });
    if (!name) return res.status(400).json({ message: type === "sim" ? "Enter the mobile number" : "Enter the brand & model" });

    const asset = new CompanyAsset({
      type,
      name,
      identifier: clean(req.body.identifier),
      operator: type === "sim" ? clean(req.body.operator) : undefined,
      notes: clean(req.body.notes),
      createdBy: req.user.id,
    });
    if (req.body.assignedTo) {
      const employee = await findEmployee(req.body.assignedTo);
      if (!employee) return res.status(400).json({ message: "Choose a valid employee" });
      asset.assignedTo = employee._id;
      asset.assignedOn = dateOr(req.body.assignedOn, new Date());
    }
    await asset.save();
    await asset.populate(POPULATE);
    return res.status(201).json({ message: `${TYPE_LABEL[type]} added`, asset });
  } catch (error) {
    console.error("Error creating asset:", error);
    return res.status(500).json({ message: "Failed to add the asset" });
  }
};

/** PUT /api/assets/:id — edit details (not the holder; use assign / return for that). */
exports.updateAsset = async (req, res) => {
  try {
    const asset = await CompanyAsset.findById(req.params.id);
    if (!asset) return res.status(404).json({ message: "Asset not found" });
    const name = clean(req.body.name);
    if (name !== undefined && !name) return res.status(400).json({ message: "Name can't be empty" });
    if (name) asset.name = name;
    ["identifier", "notes"].forEach((k) => { if (req.body[k] !== undefined) asset[k] = clean(req.body[k]); });
    if (asset.type === "sim" && req.body.operator !== undefined) asset.operator = clean(req.body.operator);
    if (req.body.assignedOn && asset.assignedTo) asset.assignedOn = dateOr(req.body.assignedOn, asset.assignedOn);
    await asset.save();
    await asset.populate(POPULATE);
    return res.json({ message: "Asset updated", asset });
  } catch (error) {
    console.error("Error updating asset:", error);
    return res.status(500).json({ message: "Failed to update the asset" });
  }
};

/** Closes the current holder's period into history. */
function closeCurrent(asset, until, note) {
  if (!asset.assignedTo) return;
  asset.history.push({
    user: asset.assignedTo._id || asset.assignedTo,
    userName: asset.assignedTo.name,
    from: asset.assignedOn,
    to: until,
    note,
  });
}

/** PUT /api/assets/:id/assign { userId, date } — give it to an employee (or hand it over). */
exports.assignAsset = async (req, res) => {
  try {
    const asset = await CompanyAsset.findById(req.params.id).populate("assignedTo", "name");
    if (!asset) return res.status(404).json({ message: "Asset not found" });
    const employee = await findEmployee(req.body.userId);
    if (!employee) return res.status(400).json({ message: "Choose a valid employee" });
    if (asset.assignedTo && String(asset.assignedTo._id) === String(employee._id)) {
      return res.status(400).json({ message: `Already with ${employee.name}` });
    }
    const on = dateOr(req.body.date, new Date());
    closeCurrent(asset, on, `Handed over to ${employee.name}`);
    asset.assignedTo = employee._id;
    asset.assignedOn = on;
    await asset.save();
    await asset.populate(POPULATE);
    return res.json({ message: `${TYPE_LABEL[asset.type]} given to ${employee.name}`, asset });
  } catch (error) {
    console.error("Error assigning asset:", error);
    return res.status(500).json({ message: "Failed to assign the asset" });
  }
};

/** PUT /api/assets/:id/return { date, note } — back with the company. */
exports.returnAsset = async (req, res) => {
  try {
    const asset = await CompanyAsset.findById(req.params.id).populate("assignedTo", "name");
    if (!asset) return res.status(404).json({ message: "Asset not found" });
    if (!asset.assignedTo) return res.status(400).json({ message: "It isn't with anyone" });
    const name = asset.assignedTo.name;
    closeCurrent(asset, dateOr(req.body.date, new Date()), clean(req.body.note) || "Returned");
    asset.assignedTo = undefined;
    asset.assignedOn = undefined;
    await asset.save();
    await asset.populate(POPULATE);
    return res.json({ message: `Returned by ${name}`, asset });
  } catch (error) {
    console.error("Error returning asset:", error);
    return res.status(500).json({ message: "Failed to mark it returned" });
  }
};

/** DELETE /api/assets/:id */
exports.deleteAsset = async (req, res) => {
  try {
    const asset = await CompanyAsset.findByIdAndDelete(req.params.id);
    if (!asset) return res.status(404).json({ message: "Asset not found" });
    return res.json({ message: "Asset deleted" });
  } catch (error) {
    console.error("Error deleting asset:", error);
    return res.status(500).json({ message: "Failed to delete the asset" });
  }
};
