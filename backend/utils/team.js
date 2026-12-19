/**
 * Branch Sales Manager ("bsm") teams.
 *
 * Hierarchy: super admin → branch manager → branch sales managers → their
 * sales people and telecallers. A sales person / telecaller belongs to a BSM
 * through `User.reportsTo`; the BSM also sells, so "the team's sales people"
 * always includes the BSM themself.
 */
const mongoose = require("mongoose");
const User = require("../models/User");

const BSM = "bsm";
const TEAM_MEMBER_ROLES = ["sales", "telecaller"];

const isBsm = (user) => user?.role === BSM;
const oid = (id) => new mongoose.Types.ObjectId(String(id));

/** Active members of a BSM's team, optionally only one role. */
function teamMembers(bsmId, role) {
  return User.find({
    reportsTo: bsmId,
    isActive: { $ne: false },
    role: role ? role : { $in: TEAM_MEMBER_ROLES },
  }).select("name email role isActive reportsTo").sort({ name: 1 }).lean();
}

/** Ids of the people whose clients a BSM's team covers: the BSM + their sales people. */
async function teamSellerIds(bsmId) {
  const sales = await User.distinct("_id", { reportsTo: bsmId, role: "sales", isActive: { $ne: false } });
  return [oid(bsmId), ...sales];
}

/** Ids of a BSM's telecallers. */
function teamTelecallerIds(bsmId) {
  return User.distinct("_id", { reportsTo: bsmId, role: "telecaller", isActive: { $ne: false } });
}

/** True when `userId` is in `bsmId`'s team (or is the BSM). */
async function inTeam(bsmId, userId, roles = TEAM_MEMBER_ROLES) {
  if (!mongoose.isValidObjectId(userId)) return false;
  if (String(userId) === String(bsmId)) return true;
  return Boolean(await User.exists({ _id: userId, reportsTo: bsmId, role: { $in: roles }, isActive: { $ne: false } }));
}

module.exports = { BSM, TEAM_MEMBER_ROLES, isBsm, teamMembers, teamSellerIds, teamTelecallerIds, inTeam };
