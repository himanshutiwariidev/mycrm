const mongoose = require("mongoose");


const ClientCategorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    // Stable key saved on clients, e.g. "real-estate" (lower-case, hyphenated name).
    value: { type: String, required: true, unique: true, trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ClientCategory", ClientCategorySchema, "clientCategories");
