const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");
const sharp = require("sharp");
const { COMPANY, LOGOS } = require("../utils/company");
const { smoImagePath, smoImageExists } = require("../utils/smoUploads");

/**
 * SMO report → 16:9 PDF (1280 × 720 pt) in the light "steel blue" design:
 *
 *   1. Overview — report title, period, client logo card, executive-summary
 *      cards, platform snapshot table and monthly highlights
 *   2. One page per platform — metric tiles, "content published" strip and
 *      the insight screenshot(s) in a framed panel (extra screenshots and
 *      overflowing numbers continue on further pages)
 *   3. Thank-you page — the same Bharat BizMart closing page on every report
 *
 * Every page shares the same header (Bharat BizMart logo, client / month)
 * and footer (report name, period, section / page number).
 */

const W = 1280;
const H = 720;
const M = 48; // side margin
const R = W - M; // right edge of the content
const BODY_TOP = 174; // where page content starts below the page title
const BODY_BOTTOM = 627; // where page content ends above the footnote

const C = {
  ink: "#324353",
  text: "#637383",
  faint: "#8191A0",
  accent: "#537B9D",
  line: "#DCE4EB",
  card: "#F3F6F9",
  cardHi: "#EAF1F7",
  divider: "#CCD9E4",
  white: "#FFFFFF",
  // Thank-you page
  tyBg: "#E7EEF5",
  tyStrip: "#D5E1EB",
  tyLine: "#CBD9E5",
  tyCardLine: "#D2DFEA",
};
const STROKE = 0.8;

const PLATFORM_META = {
  facebook: { name: "Facebook", subtitle: "Audience, engagement and content delivery", source: "Original Meta analytics", color: "#1877F2" },
  instagram: { name: "Instagram", subtitle: "Audience growth, reach and content delivery", source: "Original Meta analytics", color: "#D62976" },
  linkedin: { name: "LinkedIn", subtitle: "Organic visibility and audience reach", source: "LinkedIn analytics", color: "#0A66C2" },
  youtube: { name: "YouTube", subtitle: "Channel audience, viewing activity and content delivery", source: "Original YouTube Studio analytics", color: "#FF0000" },
  x: { name: "X (Twitter)", subtitle: "Audience, reach and engagement", source: "X analytics", color: "#111827" },
  google: { name: "Google Business", subtitle: "Profile visibility and customer actions", source: "Google Business Profile insights", color: "#34A853" },
  pinterest: { name: "Pinterest", subtitle: "Audience, impressions and outbound clicks", source: "Pinterest analytics", color: "#E60023" },
  other: { name: "Other", subtitle: "Audience, engagement and content delivery", source: "Platform analytics", color: "#6366F1" },
};
const platformMeta = (p) => {
  const meta = PLATFORM_META[p.key] || PLATFORM_META.other;
  return { ...meta, name: (p.name || "").trim() || meta.name };
};

// Closing-page contact details (same on every report).
const CLOSING = {
  address: ["Dimension Tower, 201, Plot No. 7, 2nd Floor", "Vardhman Market, West Enclave, Pitampura", "Delhi, 110034"],
  phone: "+91 82874 77783",
  website: COMPANY.website,
};

// ── Fonts ────────────────────────────────────────────────────────────────────
const FONT_DIR = path.join(__dirname, "../assets/fonts");
const FONT_FILES = {
  light: ["Lato-Light.ttf", "Helvetica"],
  regular: ["Lato-Regular.ttf", "Helvetica"],
  medium: ["Lato-Medium.ttf", "Helvetica"],
  semibold: ["Lato-Semibold.ttf", "Helvetica-Bold"],
};
function registerFonts(doc) {
  const F = {};
  for (const [key, [file, fallback]] of Object.entries(FONT_FILES)) {
    const p = path.join(FONT_DIR, file);
    if (fs.existsSync(p)) {
      doc.registerFont(key, p);
      F[key] = key;
    } else {
      F[key] = fallback;
    }
  }
  return F;
}

// ── Dates ────────────────────────────────────────────────────────────────────
const TZ = "Asia/Kolkata";
const part = (d, opts) => new Date(d).toLocaleDateString("en-GB", { ...opts, timeZone: TZ });
const dayNum = (d) => part(d, { day: "numeric" });
const day2 = (d) => part(d, { day: "2-digit" });
const monthLong = (d) => part(d, { month: "long" });
const monthShort = (d) => part(d, { month: "short" });
const yearOf = (d) => part(d, { year: "numeric" });

/** "1 November – 30 November 2026" (overview). */
function periodLong(r) {
  const [a, b] = [r.periodStart, r.periodEnd];
  if (yearOf(a) === yearOf(b)) return `${dayNum(a)} ${monthLong(a)} – ${dayNum(b)} ${monthLong(b)} ${yearOf(b)}`;
  return `${dayNum(a)} ${monthLong(a)} ${yearOf(a)} – ${dayNum(b)} ${monthLong(b)} ${yearOf(b)}`;
}
/** "01–30 November 2026" (footer). */
function periodCompact(r) {
  const [a, b] = [r.periodStart, r.periodEnd];
  if (yearOf(a) !== yearOf(b)) return `${day2(a)} ${monthShort(a)} ${yearOf(a)} – ${day2(b)} ${monthShort(b)} ${yearOf(b)}`;
  if (monthLong(a) !== monthLong(b)) return `${day2(a)} ${monthShort(a)} – ${day2(b)} ${monthShort(b)} ${yearOf(b)}`;
  return `${day2(a)}–${day2(b)} ${monthLong(b)} ${yearOf(b)}`;
}
/** "NOVEMBER 2026" (header). */
function periodMonth(r) {
  const [a, b] = [r.periodStart, r.periodEnd];
  if (monthLong(a) === monthLong(b) && yearOf(a) === yearOf(b)) return `${monthLong(a)} ${yearOf(a)}`.toUpperCase();
  if (yearOf(a) === yearOf(b)) return `${monthShort(a)} – ${monthShort(b)} ${yearOf(b)}`.toUpperCase();
  return `${monthShort(a)} ${yearOf(a)} – ${monthShort(b)} ${yearOf(b)}`.toUpperCase();
}

// ── Images ───────────────────────────────────────────────────────────────────
/** Stored upload → { buf, w, h } that PDFKit can embed (PNG keeps transparency), at most 2000 px. */
async function loadImage(name, maxEdge = 2000, { trim = false } = {}) {
  if (!smoImageExists(name)) return null;
  try {
    let img = sharp(smoImagePath(name), { failOn: "none" }).rotate();
    // Logos: drop empty (transparent / plain) borders so they fill their box like in the design.
    if (trim) img = sharp(await img.trim({ threshold: 12 }).toBuffer().catch(() => sharp(smoImagePath(name)).rotate().toBuffer()));
    img = img.resize({ width: maxEdge, height: maxEdge, fit: "inside", withoutEnlargement: true });
    const meta = await sharp(smoImagePath(name)).metadata();
    const out = meta.hasAlpha ? img.png({ compressionLevel: 8 }) : img.jpeg({ quality: 88, mozjpeg: true });
    const { data, info } = await out.toBuffer({ resolveWithObject: true });
    return { buf: data, w: info.width, h: info.height };
  } catch {
    return null;
  }
}

async function loadAll(report) {
  const names = new Set([report.logo]);
  (report.platforms || []).forEach((p) => {
    names.add(p.pageScreenshot);
    (p.insightScreenshots || []).forEach((s) => names.add(s));
  });
  const map = new Map();
  await Promise.all([...names].filter(Boolean).map(async (n) => map.set(n, await loadImage(n, n === report.logo ? 900 : 2000, { trim: n === report.logo }))));
  return (n) => (n ? map.get(n) || null : null);
}

/** Bharat BizMart logo without its transparent margins (cached). */
let bbmLogo = null;
async function loadBbmLogo() {
  const file = LOGOS.bharatBizmart();
  if (!file) return null;
  if (bbmLogo?.file === file) return bbmLogo.buf;
  const buf = await sharp(file).trim({ threshold: 12 }).png().toBuffer().catch(() => fs.readFileSync(file));
  bbmLogo = { file, buf };
  return buf;
}

/** Largest rect with the image's aspect ratio inside the box, centred. */
function fitRect(img, x, y, w, h) {
  const scale = Math.min(w / img.w, h / img.h);
  const dw = img.w * scale;
  const dh = img.h * scale;
  return { x: x + (w - dw) / 2, y: y + (h - dh) / 2, w: dw, h: dh };
}

// ── Text helpers ─────────────────────────────────────────────────────────────
/** One line, cut with "…" to fit the width (uses the current font and size). */
function fitLine(doc, text, width) {
  let s = String(text ?? "");
  if (doc.widthOfString(s) <= width) return s;
  while (s.length > 1 && doc.widthOfString(`${s}…`) > width) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

/** Largest size (down to `min`) at which the text fits in one line. */
function shrinkToFit(doc, text, font, size, width, min = 8) {
  let s = size;
  doc.font(font);
  while (s > min && doc.fontSize(s).widthOfString(String(text ?? "")) > width) s -= 0.5;
  return s;
}

// Lato would join "tt" / "ti"; the design keeps the letters separate.
const NO_LIGATURES = { liga: false, clig: false };

/**
 * One line of text placed on its baseline (as in the design spec).
 * `x` is the left edge, the right edge (align "right") or the centre (align "center").
 */
function T(doc, font, size, color, str, x, base, { align = "left", maxW } = {}) {
  doc.font(font).fontSize(size);
  const s = maxW ? fitLine(doc, str, maxW) : String(str ?? "");
  const w = doc.widthOfString(s);
  const left = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
  doc.fillColor(color).text(s, left, base, { baseline: "alphabetic", lineBreak: false, features: NO_LIGATURES });
  return w;
}

const hline = (doc, x1, x2, y, color = C.line) =>
  doc.save().lineWidth(STROKE).strokeColor(color).moveTo(x1, y).lineTo(x2, y).stroke().restore();
const vline = (doc, x, y1, y2, color = C.divider) =>
  doc.save().lineWidth(STROKE).strokeColor(color).moveTo(x, y1).lineTo(x, y2).stroke().restore();
const fillBox = (doc, x, y, w, h, r, color) => doc.roundedRect(x, y, w, h, r).fill(color);
const frameBox = (doc, x, y, w, h, r, fill, stroke) =>
  doc.save().lineWidth(STROKE).roundedRect(x, y, w, h, r).fillAndStroke(fill, stroke).restore();

/** Words → lines no wider than `width` (current font and size). */
function wrapLines(doc, text, width) {
  const lines = [];
  let line = "";
  String(text).split(" ").forEach((word) => {
    const next = line ? `${line} ${word}` : word;
    if (line && doc.widthOfString(next) > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  });
  if (line) lines.push(line);
  return lines;
}

/** Muted note under the page body: one line, or two at a smaller size (cut with "…"). */
function footnote(doc, F, text) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  if (!s) return;
  const width = R - M;
  const size = shrinkToFit(doc, s, F.regular, 11, width, 9.5);
  doc.font(F.regular).fontSize(size);
  if (doc.widthOfString(s) <= width) {
    T(doc, F.regular, size, C.faint, s, M, 650.5);
    return;
  }
  const lines = wrapLines(doc, s, width);
  T(doc, F.regular, size, C.faint, lines[0], M, 645);
  T(doc, F.regular, size, C.faint, lines.slice(1).join(" "), M, 645 + size + 3.5, { maxW: width });
}

// ── Numbers ──────────────────────────────────────────────────────────────────
const filled = (list) => (list || []).filter((m) => m.label && m.value);

const CONTENT_RE = /creative|reel|short|video|\bposts?\b|stor(y|ies)|carousel|blog|upload|\bpins?\b|published/i;
const NOT_CONTENT_RE = /view|watch|impression|reach|click|interaction|engag|follower|subscriber|visit/i;
const isContent = (m) => CONTENT_RE.test(m.label) && !NOT_CONTENT_RE.test(m.label);

const GAIN_RE = /increase|new|gained/i;
const SPLIT_RE = /organic|paid/i;
/**
 * The figure that best answers a question: the first test that matches wins,
 * a plain figure beats an organic / paid split, and "new …" counts never qualify.
 */
function pickMetric(list, tests) {
  for (const t of tests) {
    const found = list.filter((x) => t.test(x.label) && !GAIN_RE.test(x.label));
    if (found.length) return found.find((x) => !SPLIT_RE.test(x.label)) || found[0];
  }
  return null;
}
const VIEW_TESTS = [/total views/i, /^views$/i, /\bviews\b/i, /impression/i, /reach/i];
const AUDIENCE_TESTS = [/follower|subscriber/i, /member|fan/i];
const INTERACTION_TESTS = [/interaction|engagement/i];

/** Which tile gets the slightly stronger tint: the headline views / impressions figure. */
function headlineIndex(tiles) {
  for (const t of [/total views/i, /^views$/i, /impression/i, /reach/i]) {
    const i = tiles.findIndex((m) => t.test(m.label));
    if (i >= 0) return i;
  }
  return -1;
}

/** "4,27,930" → "4.28 lakh" (a lakh and above); smaller figures stay as entered. */
function shortNumber(value) {
  const raw = String(value).trim();
  if (!/^[\d,.]+$/.test(raw)) return raw;
  const n = Number(raw.replace(/,/g, ""));
  if (!Number.isFinite(n) || n < 100000) return raw;
  if (n >= 10000000) return `${(n / 10000000).toFixed(2)} crore`;
  return `${(n / 100000).toFixed(2)} lakh`;
}

/** One-line "monthly highlight" for a platform, built from its numbers. */
function autoHighlight(p) {
  const list = filled(p.metrics);
  const views = pickMetric(list, VIEW_TESTS);
  const gained = list.find((m) => /new|increase|gained/i.test(m.label) && /follower|subscriber/i.test(m.label));
  const watch = list.find((m) => /watch/i.test(m.label));
  const parts = [];
  if (views) parts.push(`${shortNumber(views.value)} ${/impression/i.test(views.label) ? "impressions" : /reach/i.test(views.label) ? "reach" : "views"}`);
  if (gained) parts.push(`${gained.value} new ${/subscriber/i.test(gained.label) ? "subscribers" : "followers"}`);
  else if (watch) parts.push(`${watch.value} of watch time`);
  return parts.length ? `${parts.join("; ")}.` : "";
}

/**
 * Metric tile: label on top, big value below, optional change / note on the right.
 * Offsets follow the 61 pt tile of the design and scale down for smaller tiles.
 */
function tile(doc, F, m, x, y, w, h, highlight) {
  fillBox(doc, x, y, w, h, 9, highlight ? C.cardHi : C.card);
  const k = Math.min(1, Math.max(0.72, h / 61));
  const pad = 15;
  T(doc, F.medium, 13 * k, C.text, m.label, x + pad, y + 21 * k, { maxW: w - pad * 2 });
  let tagW = 0;
  if (m.change) {
    doc.font(F.semibold).fontSize(11 * k);
    tagW = Math.min(doc.widthOfString(m.change), w * 0.4);
    T(doc, F.semibold, 11 * k, C.accent, m.change, x + w - pad, y + 47.5 * k, { align: "right", maxW: w * 0.4 });
  }
  const room = w - pad * 2 - (tagW ? tagW + 10 : 0);
  const size = shrinkToFit(doc, m.value, F.semibold, 27 * k, room, 14);
  T(doc, F.semibold, size, C.ink, m.value, x + pad, y + 52.8 * k, { maxW: room });
}

/** "CONTENT PUBLISHED" strip: up to 6 counts side by side with hairline dividers. */
const CONTENT_MAX = 6;
function contentCard(doc, F, items, x, y, w, h) {
  fillBox(doc, x, y, w, h, 9, C.cardHi);
  T(doc, F.semibold, 11, C.accent, "CONTENT PUBLISHED", x + 15, y + 18.5);
  const colW = (w - 30) / items.length;
  items.forEach((m, i) => {
    const cx = x + 18 + i * colW;
    if (i > 0) vline(doc, cx - 7, y + 30, y + 66);
    const size = shrinkToFit(doc, m.value, F.semibold, 23, colW - 14, 12);
    T(doc, F.semibold, size, C.ink, m.value, cx, y + 47.7, { maxW: colW - 14 });
    T(doc, F.regular, 11, C.text, m.label, cx, y + 65.5, { maxW: colW - 12 });
  });
}

/** Framed screenshot panel: title, the image centred, a source line at the bottom. */
function panel(doc, F, img, x, y, w, h, title, caption) {
  frameBox(doc, x, y, w, h, 10, C.white, C.line);
  T(doc, F.semibold, 16, C.ink, title, x + 18, y + 26.3, { maxW: w - 36 });
  if (img) {
    const r = fitRect(img, x + 18, y + 42, w - 36, h - 72);
    doc.image(img.pdf, r.x, r.y, { width: r.w, height: r.h });
  }
  if (caption) T(doc, F.regular, 10, C.faint, caption, x + 18, y + h - 12.3, { maxW: w - 36 });
}

// ── Page chrome ──────────────────────────────────────────────────────────────
function topStrip(doc, base) {
  doc.rect(0, 0, W, 6).fill(base);
  doc.rect(0, 0, 112, 6).fill(C.accent);
}

function footer(doc, F, report, section, page, lineColor = C.line) {
  hline(doc, M, R, 676, lineColor);
  T(doc, F.regular, 11, C.faint, `${report.clientName}  |  ${report.title || "Social Media Optimization Report"}`, M, 698.5, { maxW: 470 });
  T(doc, F.regular, 11, C.faint, periodCompact(report), W / 2, 698.5, { align: "center" });
  T(doc, F.semibold, 11, C.accent, `${section.toUpperCase()}     /     ${String(page).padStart(2, "0")}`, R, 697.5, { align: "right" });
}

/** White page with the shared header and footer. */
function pageBase(doc, F, report, section, page) {
  doc.addPage({ size: [W, H], margin: 0 });
  doc.rect(0, 0, W, H).fill(C.white);
  topStrip(doc, C.cardHi);
  if (doc.bbm) doc.image(doc.bbm, M, 26.2, { width: 194 });
  T(doc, F.medium, 12, C.text, `${report.clientName}  /  ${periodMonth(report)}`.toUpperCase(), R, 46.2, { align: "right", maxW: 560 });
  hline(doc, M, R, 76);
  footer(doc, F, report, section, page);
}

/** Platform page heading: big title + subtitle, client logo on the right. */
function platformHeading(doc, F, report, getImg, title, subtitle) {
  T(doc, F.medium, shrinkToFit(doc, title, F.medium, 37, 1060, 24), C.ink, title, M, 124.5, { maxW: 1080 });
  if (subtitle) T(doc, F.regular, 15, C.text, subtitle, M + 1, 151.5, { maxW: 1060 });
  const logo = getImg(report.logo);
  if (logo) {
    const r = fitRect(logo, R - 80, 92, 80, 54);
    doc.image(logo.pdf, R - r.w, r.y, { width: r.w, height: r.h });
  }
}

// ── 1. Overview ──────────────────────────────────────────────────────────────
function overviewPage(doc, F, report, getImg, page) {
  pageBase(doc, F, report, "Overview", page);

  // Title block: first two words light, the rest medium.
  T(doc, F.semibold, 11, C.accent, "MONTHLY PERFORMANCE REPORT", M, 108.5);
  const words = String(report.title || "Social Media Optimization Report").trim().split(/\s+/);
  const split = words.length >= 3 ? 2 : words.length - 1;
  const line1 = words.slice(0, split).join(" ");
  const line2 = words.slice(split).join(" ");
  const size = Math.min(
    line1 ? shrinkToFit(doc, line1, F.light, 52, 880, 30) : 52,
    shrinkToFit(doc, line2, F.medium, 52, 880, 30)
  );
  if (line1) T(doc, F.light, size, C.ink, line1, M, 165, { maxW: 900 });
  T(doc, F.medium, size, C.ink, line2, M, 221, { maxW: 900 });
  T(doc, F.regular, 16, C.text, `Reporting period   /   ${periodLong(report)}`, M + 2, 260.3, { maxW: 880 });

  // Client card
  const cx = 976;
  const cw = R - cx;
  fillBox(doc, cx, 97, cw, 174, 12, C.card);
  const logo = getImg(report.logo);
  if (logo) {
    const r = fitRect(logo, cx + 58, 109, 140, 94);
    doc.image(logo.pdf, r.x, r.y, { width: r.w, height: r.h });
  } else {
    const initials = report.clientName.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || "").join("") || "?";
    doc.circle(cx + cw / 2, 156, 42).fill(C.cardHi);
    T(doc, F.semibold, 32, C.accent, initials, cx + cw / 2, 167, { align: "center" });
  }
  T(doc, F.semibold, shrinkToFit(doc, report.clientName, F.semibold, 20, cw - 30, 13), C.ink, report.clientName, cx + cw / 2, 231.4, { align: "center", maxW: cw - 30 });
  T(doc, F.regular, 12, C.text, "Prepared by Bharat BizMart", cx + cw / 2, 252.2, { align: "center" });

  hline(doc, M, R, 285);

  // Executive summary cards
  const cards = filled(report.highlights).slice(0, 8);
  let top = 437.5; // baseline of the section labels below the cards
  if (cards.length) {
    T(doc, F.semibold, 11, C.accent, "EXECUTIVE SUMMARY", M, 309.5);
    const gap = 16;
    const w = (R - M - gap * (cards.length - 1)) / cards.length;
    cards.forEach((m, i) => {
      const x = M + i * (w + gap);
      fillBox(doc, x, 325, w, 84, 9, i === 0 ? C.cardHi : C.card);
      T(doc, F.medium, 13, C.text, m.label, x + 15, 346, { maxW: w - 30 });
      doc.font(F.semibold).fontSize(11);
      const tagW = m.change ? doc.widthOfString(m.change) : 0;
      const valueSize = shrinkToFit(doc, m.value, F.semibold, 27, w - 30, 16);
      doc.font(F.semibold).fontSize(valueSize);
      const inline = tagW && doc.widthOfString(m.value) + tagW + 16 <= w - 30;
      T(doc, F.semibold, valueSize, C.ink, m.value, x + 15, 377.8, { maxW: w - 30 });
      if (m.change && inline) T(doc, F.semibold, 11, C.accent, m.change, x + w - 15, 372.5, { align: "right" });
      else if (m.change) T(doc, F.semibold, 10, C.accent, m.change, x + 15, 399, { maxW: w - 30 });
    });
  } else {
    top = 309.5;
  }

  // Platform snapshot table + monthly highlights
  const platforms = (report.platforms || []).map((p) => ({ p, meta: platformMeta(p), list: filled(p.metrics) }));
  const rows = platforms.filter((r) => r.list.length).slice(0, 8);
  const notes = platforms
    .map((r) => ({ name: r.meta.name, text: (r.p.highlight || "").trim() || autoHighlight(r.p) }))
    .filter((n) => n.text)
    .slice(0, 4);

  const boxTop = top + 16.5;
  const boxH = 630 - boxTop;
  const tableW = notes.length ? 729 : R - M;
  if (rows.length) {
    T(doc, F.semibold, 11, C.accent, "PLATFORM SNAPSHOT", M, top);
    frameBox(doc, M, boxTop, tableW, boxH, 8, C.white, C.line);
    fillBox(doc, M + 1, boxTop + 1, tableW - 2, 29, 6, C.card);
    const k = tableW / 729;
    const cols = [16, 267, 415, 563].map((v, i) => (i === 0 ? M + v : M + 16 + (v - 16) * k));
    ["Platform", "Audience", "Views / impressions", "Interactions"].forEach((h, i) => T(doc, F.semibold, 12, C.text, h, cols[i], boxTop + 18.2));

    const step = Math.min(34, (boxH - 40) / rows.length);
    const size15 = step >= 30 ? 15 : Math.max(10, step * 0.46);
    rows.forEach((r, i) => {
      const base = boxTop + 29 + step * 0.574 + i * step;
      const views = pickMetric(r.list, VIEW_TESTS);
      const viewsText = views ? (/impression/i.test(views.label) && !/view/i.test(views.label) ? `${views.value} impressions` : views.value) : "—";
      const cells = [pickMetric(r.list, AUDIENCE_TESTS)?.value || "—", viewsText, pickMetric(r.list, INTERACTION_TESTS)?.value || "—"];
      T(doc, F.medium, size15, C.ink, r.meta.name, cols[0], base, { maxW: cols[1] - cols[0] - 12 });
      cells.forEach((v, j) => T(doc, F.regular, size15, C.ink, v, cols[j + 1], base, { maxW: (cols[j + 2] || M + tableW - 16) - cols[j + 1] - 10 }));
      if (i < rows.length - 1) hline(doc, M + 16, M + tableW - 16, base + step * 0.366);
    });
  }

  if (notes.length) {
    const nx = rows.length ? 805 : M;
    const nw = R - nx;
    T(doc, F.semibold, 11, C.accent, "MONTHLY HIGHLIGHTS", nx, top);
    const step = Math.min(56, boxH / notes.length);
    notes.forEach((n, i) => {
      const y = boxTop + i * step;
      fillBox(doc, nx, y + 4, 4, 29, 2, C.accent);
      T(doc, F.semibold, 15, C.ink, n.name, nx + 15, y + 12.5, { maxW: nw - 15 });
      T(doc, F.regular, 13, C.text, n.text, nx + 15, y + 31, { maxW: nw - 15 });
    });
  }

  footnote(doc, F, report.summary);
}

// ── 2. Platform pages ────────────────────────────────────────────────────────
/** Full-width grid of tiles (4 per row) with the content strip below; returns the tiles that did not fit. */
function numbersGrid(doc, F, tiles, content, isHi) {
  const perRow = 4;
  const tw = (R - M - 14 * (perRow - 1)) / perRow;
  const limit = BODY_BOTTOM - (content.length ? 79 + 16 : 0);
  const maxRows = Math.max(1, Math.floor((limit - BODY_TOP + 14) / 90));
  const shown = tiles.slice(0, maxRows * perRow);
  shown.forEach((m, i) => tile(doc, F, m, M + (i % perRow) * (tw + 14), BODY_TOP + Math.floor(i / perRow) * 90, tw, 76, isHi(m)));
  if (content.length) {
    const cy = shown.length ? BODY_TOP + Math.ceil(shown.length / perRow) * 90 + 2 : BODY_TOP;
    contentCard(doc, F, content, M, cy, R - M, 79);
  }
  return tiles.slice(shown.length);
}

function platformPages(doc, F, report, getImg, p, nextPage) {
  const meta = platformMeta(p);
  const list = filled(p.metrics);
  const content = list.filter(isContent).slice(0, CONTENT_MAX);
  const tiles = list.filter((m) => !content.includes(m));
  const insightTitle = `Performance trend  /  ${meta.source}`;
  const insightCaption = `Source: ${meta.name} insights  |  Actual platform screenshot`;
  const shots = [
    ...(p.insightScreenshots || []).map((n) => ({ img: getImg(n), title: insightTitle, caption: insightCaption })),
    { img: getImg(p.pageScreenshot), title: `${meta.name} page${p.handle ? `  /  ${p.handle}` : ""}`, caption: "Source: Actual platform screenshot" },
  ].filter((s) => s.img);
  if (!tiles.length && !content.length && !shots.length && !(p.notes || "").trim()) return;

  const start = (subtitle = meta.subtitle) => {
    pageBase(doc, F, report, meta.name, nextPage());
    platformHeading(doc, F, report, getImg, `${meta.name} performance`, subtitle);
  };
  const hi = headlineIndex(tiles);
  const isHi = (m) => hi >= 0 && tiles[hi] === m;
  let rest = [];
  let restShots = [];

  start();
  if (shots.length === 1) {
    // Layout A: numbers in a left column, one screenshot panel on the right.
    const twoCol = tiles.length > 3;
    const leftW = twoCol ? 396 : 330;
    if (twoCol) {
      T(doc, F.semibold, 11, C.accent, "MONTHLY METRICS", M, 182.5);
      const y0 = 195;
      const limit = content.length ? BODY_BOTTOM - 79 - 16 : BODY_BOTTOM;
      const maxRows = Math.max(1, Math.floor((limit - y0 + 8) / 50));
      const shown = tiles.slice(0, maxRows * 2);
      rest = tiles.slice(shown.length);
      const step = Math.min(69, (limit - y0 + 8) / Math.ceil(shown.length / 2));
      shown.forEach((m, i) => tile(doc, F, m, M + (i % 2) * 203, y0 + Math.floor(i / 2) * step, 193, step - 8, isHi(m)));
      if (content.length) contentCard(doc, F, content, M, BODY_BOTTOM - 79, leftW, 79);
    } else {
      tiles.forEach((m, i) => tile(doc, F, m, M, BODY_TOP + i * 100, leftW, 88, isHi(m)));
      const cy = tiles.length ? BODY_TOP + tiles.length * 100 + 3 : BODY_TOP;
      if (content.length) contentCard(doc, F, content, M, cy, leftW, 70);
    }
    const px = M + leftW + 22;
    panel(doc, F, shots[0].img, px, BODY_TOP, R - px, BODY_BOTTOM - BODY_TOP, shots[0].title, shots[0].caption);
  } else if (shots.length >= 2) {
    // Layout B: a band of tiles (+ content strip) on top, two screenshot panels below.
    const areaW = content.length ? 700 : R - M;
    const perRow = Math.min(content.length ? 3 : 5, Math.max(1, tiles.length));
    const shown = tiles.slice(0, perRow * 2);
    rest = tiles.slice(shown.length);
    const tw = (areaW - 14 * (perRow - 1)) / perRow;
    shown.forEach((m, i) => tile(doc, F, m, M + (i % perRow) * (tw + 14), BODY_TOP + Math.floor(i / perRow) * 86, tw, 76, isHi(m)));
    if (content.length) contentCard(doc, F, content, M + areaW + 14, BODY_TOP, R - M - areaW - 14, 79);
    const bandBottom = Math.max(
      shown.length ? BODY_TOP + Math.ceil(shown.length / perRow) * 86 - 10 : BODY_TOP - 21,
      content.length ? BODY_TOP + 79 : BODY_TOP - 21
    );
    const py = bandBottom + 21;
    const pw = (R - M - 22) / 2;
    shots.slice(0, 2).forEach((s, i) => panel(doc, F, s.img, M + i * (pw + 22), py, pw, 625 - py, s.title, s.caption));
    restShots = shots.slice(2);
  } else {
    // Layout D: no screenshots — tiles across the full width, content strip below.
    rest = numbersGrid(doc, F, tiles, content, isHi);
  }
  footnote(doc, F, p.notes);

  // Numbers that did not fit continue on their own page(s).
  while (rest.length) {
    start(`${meta.subtitle} (continued)`);
    rest = numbersGrid(doc, F, rest, [], () => false);
  }
  // Remaining screenshots, two panels per page.
  for (let i = 0; i < restShots.length; i += 2) {
    start(`${meta.subtitle} (continued)`);
    const pair = restShots.slice(i, i + 2);
    const pw = pair.length === 2 ? (R - M - 22) / 2 : R - M;
    pair.forEach((s, j) => panel(doc, F, s.img, M + j * (pw + 22), BODY_TOP, pw, 625 - BODY_TOP, s.title, s.caption));
  }
}

// ── 3. Thank you ─────────────────────────────────────────────────────────────
function thankYouPage(doc, F, report, page) {
  doc.addPage({ size: [W, H], margin: 0 });
  doc.rect(0, 0, W, H).fill(C.tyBg);
  topStrip(doc, C.tyStrip);
  T(doc, F.medium, 12, C.accent, `${report.clientName}  /  ${periodMonth(report)}`.toUpperCase(), M, 46.2, { maxW: 560 });
  T(doc, F.medium, 12, C.accent, "MONTHLY PERFORMANCE REPORT", R, 46.2, { align: "right" });
  hline(doc, M, R, 76, C.tyLine);

  fillBox(doc, M, 121, 70, 4, 2, C.accent);
  T(doc, F.semibold, 11, C.accent, "THANK YOU", M, 159.5);
  T(doc, F.light, 58, C.ink, "Thank you for", M, 227.7);
  T(doc, F.medium, 58, C.ink, "your attention.", M, 293.7);
  T(doc, F.regular, 20, C.text, "We look forward to growing your brand together.", M + 2, 358.4);
  if (doc.bbm) doc.image(doc.bbm, M, 434.7, { width: 340 });

  // Contact card
  const x = 746;
  frameBox(doc, x, 140, R - x, 410, 15, C.white, C.tyCardLine);
  const tx = 776;
  T(doc, F.semibold, 11, C.accent, "CONTACT BHARAT BIZMART", tx, 180.5);
  hline(doc, tx, 1202, 201);
  T(doc, F.semibold, 11, C.faint, "VISIT US", tx, 233.5);
  CLOSING.address.forEach((l, i) => T(doc, F.regular, 17, C.ink, l, tx, 266.1 + i * 25));
  hline(doc, tx, 1202, 342);
  T(doc, F.semibold, 11, C.faint, "CALL US", tx, 373.5);
  T(doc, F.semibold, 23, C.accent, CLOSING.phone, tx, 408.7);
  T(doc, F.semibold, 11, C.faint, "ONLINE", tx, 453.5);
  T(doc, F.semibold, 21, C.accent, CLOSING.website, tx, 487.2);

  footer(doc, F, report, "Thank you", page, C.tyLine);
}

// ── Build ────────────────────────────────────────────────────────────────────
async function generateSmoReportPdf(report) {
  const loaded = await loadAll(report);
  const doc = new PDFDocument({
    autoFirstPage: false,
    margin: 0,
    info: {
      Title: `${report.clientName} – ${report.title || "SMO Report"} (${periodCompact(report)})`,
      Author: COMPANY.name,
      Creator: `${COMPANY.name} CRM`,
    },
  });
  const F = registerFonts(doc);
  const bbm = await loadBbmLogo();
  doc.bbm = bbm ? doc.openImage(bbm) : null;
  // Embed each image once, however many pages show it (the logo is on every page).
  const opened = new Map();
  const getImg = (name) => {
    const img = loaded(name);
    if (!img) return null;
    if (!opened.has(name)) opened.set(name, { ...img, pdf: doc.openImage(img.buf) });
    return opened.get(name);
  };
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  let pageNo = 0;
  const nextPage = () => ++pageNo;

  overviewPage(doc, F, report, getImg, nextPage());
  (report.platforms || []).forEach((p) => platformPages(doc, F, report, getImg, p, nextPage));
  thankYouPage(doc, F, report, nextPage());

  doc.end();
  return done;
}

module.exports = { generateSmoReportPdf, PLATFORM_META };
