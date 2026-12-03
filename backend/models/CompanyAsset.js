const mongoose = require("mongoose");

/**
 * Company assets handed to employees: SIM cards, laptops and mobile phones.
 * HR (and the super admin) record who has each one, since when, and keep the
 * full handover history when it's returned or given to someone else.
 */
const ASSET_TYPES = ["sim", "laptop", "mobile"];

const HandoverSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    userName: { type: String, trim: true },
    from: { type: Date },
    to: { type: Date },
    note: { type: String, trim: true },
  },
  { _id: false }
);

const CompanyAssetSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ASSET_TYPES, required: true },
    // SIM: the mobile number. Laptop / mobile: brand & model (e.g. "Dell Latitude 5420").
    name: { type: String, required: true, trim: true },
    // SIM: SIM / ICCID number. Laptop: serial number. Mobile: IMEI.
    identifier: { type: String, trim: true },
    // SIM only: Jio, Airtel, Vi, BSNL…
    operator: { type: String, trim: true },
    notes: { type: String, trim: true },

    // Current holder (none = in the office, available).
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    assignedOn: { type: Date },
    history: { type: [HandoverSchema], default: [] },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

CompanyAssetSchema.index({ type: 1, assignedTo: 1 });

// Explicit collection name: this MongoDB database is shared with an unrelated system.
module.exports = mongoose.model("CompanyAsset", CompanyAssetSchema, "crmAssets");
module.exports.ASSET_TYPES = ASSET_TYPES;
