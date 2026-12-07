const Client = require("../models/Client");
const Contract = require("../models/Contract");
const PaymentReminder = require("../models/PaymentReminder");
const User = require("../models/User");

/**
 * Row-level access for non-admin roles on client-scoped routes.
 *
 * Role gates (requireRole) only say "sales may use this route"; they don't
 * say "…for their own clients". Without this, any sales person could read or
 * change another sales person's contracts, payments, deliverables and
 * reminders just by knowing the id. Admin (and any role not listed below)
 * passes straight through — this only ever narrows sales/user/sales-manager access.
 *
 * Sales manager and branch manager: every client, but never the clients a
 * super admin handles personally (an admin set as the client's sales person) —
 * those, and everything under them, stay private to the admins.
 */
/** Roles that see all clients except the super admin's own. */
const TEAM_WIDE_ROLES = ["salesmanager", "manager"];
const isTeamWide = (user) => TEAM_WIDE_ROLES.includes(user?.role);
const OWNER_FIELD_BY_ROLE = {
  sales: "salesPerson",
  user: "assignedUser",
};

/** Admins who can be a client's sales person — their clients are hidden from the sales manager. */
function privateOwnerIds() {
  return User.distinct("_id", { role: "admin" });
}

/** Mongo filter on Client for what this user may see, or null when unrestricted (admin). */
async function ownerFilter(user) {
  if (isTeamWide(user)) return { salesPerson: { $nin: await privateOwnerIds() } };
  // A team member (role "user") sees only the clients a super admin assigned
  // to them for work — including the super admin's own clients, so the
  // deliverables they were given stay visible. Nothing beyond their assignment.
  const field = OWNER_FIELD_BY_ROLE[user?.role];
  return field ? { [field]: user.id } : null;
}

/** Ids of every client the user may see, or null when the role isn't restricted (admin). */
async function getOwnedClientIds(user) {
  const filter = await ownerFilter(user);
  if (!filter) return null;
  return Client.distinct("_id", filter);
}

/**
 * Clients a sales manager / branch manager must not see (the ones a super
 * admin handles personally) — for collections keyed by clientId (meetings,
 * visits, leads, tasks, feedback…). Empty for every other role.
 */
async function hiddenClientIds(user) {
  if (!isTeamWide(user)) return [];
  return Client.distinct("_id", { salesPerson: { $in: await privateOwnerIds() } });
}

function deny(res) {
  return res.status(403).json({ message: "You can only access your own clients" });
}

/**
 * Builds a middleware that resolves the client a request targets (via
 * `resolveClientIds(req)`, which may return one id or an array) and rejects
 * restricted roles that don't own every one of them.
 */
function requireOwnClient(resolveClientIds) {
  return async (req, res, next) => {
    const filter = await ownerFilter(req.user);
    if (!filter) return next();
    try {
      const resolved = await resolveClientIds(req);
      const ids = (Array.isArray(resolved) ? resolved : [resolved]).filter(Boolean).map(String);
      if (!ids.length) return deny(res);
      const owned = await Client.countDocuments({ _id: { $in: ids }, ...filter });
      return owned === new Set(ids).size ? next() : deny(res);
    } catch {
      // Malformed ids (CastError) or a missing record — same answer as not owned.
      return deny(res);
    }
  };
}

const clientFromParam = (req) => req.params.id;
const clientFromBody = (req) => req.body?.clientId;
const clientsFromBodyIds = (req) => req.body?.ids;
const clientFromContractParam = async (req) =>
  (await Contract.findById(req.params.id).select("clientId").lean())?.clientId;
const clientFromReminderParam = async (req) =>
  (await PaymentReminder.findById(req.params.id).select("clientId").lean())?.clientId;

/** True when `clientId` is one of the super admin's own clients and `user` must not see it. */
async function isHiddenClient(user, clientId) {
  if (!isTeamWide(user) || !clientId) return false;
  return Boolean(await Client.exists({ _id: clientId, salesPerson: { $in: await privateOwnerIds() } }));
}

module.exports = {
  TEAM_WIDE_ROLES,
  isTeamWide,
  isHiddenClient,
  getOwnedClientIds,
  clientFilterFor: ownerFilter,
  privateOwnerIds,
  hiddenClientIds,
  // Only narrows the sales manager / branch manager (others are checked in the controller).
  salesManagerClient: (req, res, next) => (isTeamWide(req.user) ? requireOwnClient(clientFromParam)(req, res, next) : next()),
  ownClient: requireOwnClient(clientFromParam),
  ownClientInBody: requireOwnClient(clientFromBody),
  ownClientsInBody: requireOwnClient(clientsFromBodyIds),
  ownContract: requireOwnClient(clientFromContractParam),
  ownReminder: requireOwnClient(clientFromReminderParam),
};
