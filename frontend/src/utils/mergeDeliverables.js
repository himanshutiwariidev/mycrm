import { detectPlatform } from "../config/serviceVisuals";

// The same deliverable sold for several platforms ("Facebook Content Package:
// Shooted Reels", "Instagram Content Package: Shooted Reels", "LinkedIn …"),
// with the same quantity and frequency, is shown as ONE row with the platform
// icons together, instead of one row per platform. It's the SAME content
// posted on each platform, so the row counts it once: 2/month on Facebook +
// Instagram is "0/2", not "0/4". Each platform keeps its own item (updated
// together) and its own proofs.

const SEP = /^[\s:|·,–—-]+|[\s:|·,–—-]+$/g;

/** "Facebook Content Package: Shooted Reels" -> "Content Package: Shooted Reels" */
export function baseTitle(title = "", platform) {
  if (!platform) return title.trim();
  return title.replace(platform.match, " ").replace(/\s{2,}/g, " ").replace(SEP, "").trim() || title.trim();
}

/**
 * Group a month view's rows (taskMonthView().items). Returns entries:
 *   { key, merged: false, row }                       — a single deliverable
 *   { key, merged: true, title, rows, platforms, delivered, target, pending, editable, whole }
 * Rows merge only when everything but the platform matches (same name,
 * category, unit, frequency, whole-contract or monthly, and the same target).
 */
export function groupDeliverableRows(rows = []) {
  const groups = new Map();
  const order = [];
  rows.forEach((row) => {
    const d = row.item;
    const platform = detectPlatform(d.title);
    const title = baseTitle(d.title, platform);
    const key = platform
      ? ["p", title.toLowerCase(), d.categoryId || "", d.unit || "", d.frequency || "", row.whole ? "w" : "m", row.target].join("|")
      : `single|${d._id}`;
    if (!groups.has(key)) { groups.set(key, { key, title, members: [] }); order.push(key); }
    groups.get(key).members.push({ row, platform });
  });

  return order.map((key) => {
    const g = groups.get(key);
    const distinct = new Set(g.members.map((m) => m.platform?.id));
    if (g.members.length < 2 || distinct.size < g.members.length) {
      // Nothing to merge (or two rows on the same platform) — keep them as they are.
      return g.members.map((m) => ({ key: `single|${m.row.item._id}`, merged: false, row: m.row }));
    }
    const rs = g.members.map((m) => m.row);
    const target = rs[0].target; // the same on every platform (part of the key)
    // Done = posted on every platform (the smallest count, if they ever differ).
    const delivered = Math.min(...rs.map((r) => r.delivered));
    const inPeriod = rs[0].pending > 0 || rs[0].delivered >= rs[0].target; // taskMonthView sets pending 0 outside the period
    return [{
      key,
      merged: true,
      title: g.title,
      rows: rs,
      platforms: g.members.map((m) => m.platform),
      delivered,
      target,
      pending: inPeriod ? Math.max(0, target - delivered) : 0,
      editable: rs.some((r) => r.editable),
      whole: rs[0].whole,
    }];
  }).flat();
}
