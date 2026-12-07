/**
 * The old "Sales Manager" role was merged into the Branch Manager ("manager").
 * Old tokens / requests may still say "salesmanager" — treat it as "manager".
 */
const LEGACY_ROLE_ALIASES = { salesmanager: "manager" };

const normalizeRole = (role) => LEGACY_ROLE_ALIASES[role] || role;

/** One-time data fix on start-up: every sales manager becomes a branch manager. */
async function migrateLegacyRoles() {
  const User = require("../models/User");
  const res = await User.updateMany({ role: "salesmanager" }, { $set: { role: "manager" } });
  if (res.modifiedCount) console.log(`Roles: ${res.modifiedCount} sales manager account(s) moved to Branch Manager`);
}

module.exports = { normalizeRole, migrateLegacyRoles };
