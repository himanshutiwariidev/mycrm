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

// ── Social illustration (cover + thank-you) ─────────────────────────────────
// Everything below is drawn as vectors: platform "app bubbles", a phone with a
// growth chart, sparkles and glows. No stock images, so the PDF stays small and
// there's nothing to license.
const DARK = {
  bgFrom: "#0B1426",
  bgTo: "#1B3456",
  glowBlue: "#2E6DA4",
  orange: "#F7931E",
  green: "#22A55B",
  text: "#E8EEF5",
  muted: "#A9BCD0",
  faint: "#7088A3",
  line: "#2A4364",
};

function darkBackground(doc) {
  const g = doc.linearGradient(0, 0, W, H);
  g.stop(0, DARK.bgFrom).stop(1, DARK.bgTo);
  doc.rect(0, 0, W, H).fill(g);
}

/** A soft round glow that fades out to nothing at its edge. */
function glow(doc, x, y, r, color, strength = 0.16) {
  const g = doc.radialGradient(x, y, 0, x, y, r);
  g.stop(0, color, Math.min(1, strength * 2.2)).stop(0.45, color, strength).stop(1, color, 0);
  doc.circle(x, y, r).fill(g);
}

function sparkle(doc, x, y, s, color = "#FFFFFF", opacity = 0.85) {
  doc.save().fillColor(color).fillOpacity(opacity);
  doc.moveTo(x, y - s)
    .bezierCurveTo(x + s * 0.12, y - s * 0.12, x + s * 0.12, y - s * 0.12, x + s, y)
    .bezierCurveTo(x + s * 0.12, y + s * 0.12, x + s * 0.12, y + s * 0.12, x, y + s)
    .bezierCurveTo(x - s * 0.12, y + s * 0.12, x - s * 0.12, y + s * 0.12, x - s, y)
    .bezierCurveTo(x - s * 0.12, y - s * 0.12, x - s * 0.12, y - s * 0.12, x, y - s)
    .fill();
  doc.restore();
}

function heartPath(doc, cx, cy, s) {
  doc.moveTo(cx, cy + s * 0.42)
    .bezierCurveTo(cx - s * 1.05, cy - s * 0.18, cx - s * 0.5, cy - s * 0.95, cx, cy - s * 0.38)
    .bezierCurveTo(cx + s * 0.5, cy - s * 0.95, cx + s * 1.05, cy - s * 0.18, cx, cy + s * 0.42);
}

/** Centred glyph text inside a bubble (baseline worked out from the size). */
function glyph(doc, F, str, cx, cy, size, color = "#FFFFFF", font = F.semibold) {
  T(doc, font, size, color, str, cx, cy + size * 0.36, { align: "center" });
}

// Each icon: background (colour or gradient stops) + how to draw its glyph.
const BUBBLES = {
  facebook: { bg: "#1877F2", draw: (doc, F, x, y, r) => glyph(doc, F, "f", x + r * 0.06, y + r * 0.08, r * 1.25) },
  instagram: {
    bg: ["#FEDA75", "#FA7E1E", "#D62976", "#962FBF", "#4F5BD5"],
    draw: (doc, F, x, y, r) => {
      const s = r * 1.0;
      doc.save().lineWidth(r * 0.11).strokeColor("#FFFFFF");
      doc.roundedRect(x - s / 2, y - s / 2, s, s, s * 0.3).stroke();
      doc.circle(x, y, s * 0.22).stroke();
      doc.restore();
      doc.circle(x + s * 0.27, y - s * 0.27, r * 0.07).fill("#FFFFFF");
    },
  },
  youtube: {
    bg: "#FF0000",
    draw: (doc, F, x, y, r) => {
      const w = r * 1.15;
      const h = r * 0.8;
      doc.roundedRect(x - w / 2, y - h / 2, w, h, h * 0.28).fill("#FFFFFF");
      doc.polygon([x - r * 0.16, y - r * 0.2], [x - r * 0.16, y + r * 0.2], [x + r * 0.22, y]).fill("#FF0000");
    },
  },
  linkedin: { bg: "#0A66C2", draw: (doc, F, x, y, r) => glyph(doc, F, "in", x, y, r * 0.98) },
  x: { bg: "#111827", draw: (doc, F, x, y, r) => glyph(doc, F, "X", x, y, r * 0.92, "#FFFFFF", F.medium) },
  pinterest: { bg: "#E60023", draw: (doc, F, x, y, r) => glyph(doc, F, "P", x, y, r * 1.05) },
  google: {
    bg: "#FFFFFF",
    draw: (doc, F, x, y, r) => glyph(doc, F, "G", x, y, r * 1.05, "#4285F4"),
  },
  whatsapp: {
    bg: "#25D366",
    draw: (doc, F, x, y, r) => {
      doc.save().lineWidth(r * 0.1).strokeColor("#FFFFFF");
      doc.circle(x, y - r * 0.02, r * 0.5).stroke();
      doc.restore();
      doc.polygon([x - r * 0.42, y + r * 0.22], [x - r * 0.56, y + r * 0.58], [x - r * 0.16, y + r * 0.44]).fill("#FFFFFF");
      doc.save().lineWidth(r * 0.12).lineCap("round").strokeColor("#FFFFFF");
      doc.moveTo(x - r * 0.18, y - r * 0.2).bezierCurveTo(x - r * 0.2, y + r * 0.05, x + r * 0.02, y + r * 0.22, x + r * 0.2, y + r * 0.2).stroke();
      doc.restore();
    },
  },
  like: { bg: "#F43F5E", draw: (doc, F, x, y, r) => { heartPath(doc, x, y + r * 0.04, r * 0.62); doc.fill("#FFFFFF"); } },
  comment: {
    bg: "#8B5CF6",
    draw: (doc, F, x, y, r) => {
      const w = r * 1.1;
      const h = r * 0.78;
      doc.roundedRect(x - w / 2, y - h / 2 - r * 0.06, w, h, h * 0.32).fill("#FFFFFF");
      doc.polygon([x - r * 0.25, y + h / 2 - r * 0.1], [x - r * 0.32, y + h / 2 + r * 0.2], [x - r * 0.02, y + h / 2 - r * 0.1]).fill("#FFFFFF");
      [-0.27, 0, 0.27].forEach((k) => doc.circle(x + k * r, y - r * 0.06, r * 0.075).fill("#8B5CF6"));
    },
  },
  send: {
    bg: "#229ED9",
    draw: (doc, F, x, y, r) => {
      doc.polygon([x - r * 0.52, y - r * 0.05], [x + r * 0.5, y - r * 0.45], [x + r * 0.22, y + r * 0.5], [x - r * 0.05, y + r * 0.12]).fill("#FFFFFF");
      doc.polygon([x - r * 0.05, y + r * 0.12], [x + r * 0.5, y - r * 0.45], [x + r * 0.02, y + r * 0.42]).fill("#D6EEFA");
    },
  },
  bell: {
    bg: "#F59E0B",
    draw: (doc, F, x, y, r) => {
      doc.moveTo(x - r * 0.42, y + r * 0.3)
        .bezierCurveTo(x - r * 0.3, y + r * 0.1, x - r * 0.38, y - r * 0.48, x, y - r * 0.5)
        .bezierCurveTo(x + r * 0.38, y - r * 0.48, x + r * 0.3, y + r * 0.1, x + r * 0.42, y + r * 0.3)
        .closePath()
        .fill("#FFFFFF");
      doc.circle(x, y + r * 0.42, r * 0.12).fill("#FFFFFF");
    },
  },
  chart: {
    bg: "#10B981",
    draw: (doc, F, x, y, r) => {
      [[-0.36, 0.3], [-0.06, 0.5], [0.24, 0.72]].forEach(([dx, hh]) => {
        doc.roundedRect(x + dx * r - r * 0.1, y + r * 0.38 - hh * r, r * 0.2, hh * r, r * 0.05).fill("#FFFFFF");
      });
    },
  },
};
const OTHER_KEYS = ["like", "comment", "send", "bell", "chart", "whatsapp"];

/** One floating app bubble: glow, drop shadow, coloured disc, white glyph. */
function bubble(doc, F, key, x, y, r, { opacity = 1 } = {}) {
  const icon = BUBBLES[key] || BUBBLES.like;
  const solid = Array.isArray(icon.bg) ? icon.bg[2] : icon.bg;
  doc.save();
  if (opacity < 1) doc.opacity(opacity);
  glow(doc, x, y, r * 1.9, solid === "#FFFFFF" ? "#8AB4F8" : solid, 0.11);
  doc.save().fillColor("#000000").fillOpacity(0.28).circle(x + r * 0.08, y + r * 0.16, r).fill().restore();
  if (Array.isArray(icon.bg)) {
    const g = doc.linearGradient(x - r, y + r, x + r, y - r);
    icon.bg.forEach((c, i) => g.stop(i / (icon.bg.length - 1), c));
    doc.circle(x, y, r).fill(g);
  } else {
    doc.circle(x, y, r).fill(icon.bg);
  }
  // Glossy top highlight.
  const gloss = doc.linearGradient(x, y - r, x, y + r * 0.2);
  gloss.stop(0, "#FFFFFF", 0.22).stop(1, "#FFFFFF", 0);
  doc.circle(x, y, r * 0.94).fill(gloss);
  icon.draw(doc, F, x, y, r);
  doc.restore();
}

/** Bubble keys for a report: its own platforms first, then engagement icons. */
function bubbleKeys(report, count) {
  const own = (report.platforms || []).map((p) => p.key).filter((k) => BUBBLES[k]);
  const base = ["instagram", "facebook", "youtube", "linkedin", "x", "google", "pinterest"];
  const keys = [...new Set([...own, ...base])];
  const out = [];
  let ei = 0;
  let pi = 0;
  // Alternate platforms and engagement icons so colours mix nicely.
  while (out.length < count) {
    if (out.length % 2 === 0 && pi < keys.length) out.push(keys[pi++]);
    else out.push(OTHER_KEYS[ei++ % OTHER_KEYS.length]);
  }
  return out;
}

/** A phone showing a little analytics feed — the centre of the cover art. */
function phone(doc, F, cx, cy, w, h, hero = { label: "Growth", value: "" }) {
  const x = cx - w / 2;
  const y = cy - h / 2;
  glow(doc, cx, cy + h * 0.05, w * 1.25, DARK.glowBlue, 0.2);
  glow(doc, cx + w * 0.15, cy - h * 0.1, w * 0.7, DARK.orange, 0.09);
  // Shadow + body.
  doc.save().fillColor("#000000").fillOpacity(0.35).roundedRect(x + 8, y + 14, w, h, 30).fill().restore();
  const body = doc.linearGradient(x, y, x + w, y + h);
  body.stop(0, "#2B3A52").stop(1, "#0E1626");
  doc.roundedRect(x, y, w, h, 30).fill(body);
  // Screen.
  const sx = x + 9;
  const sy = y + 9;
  const sw = w - 18;
  const sh = h - 18;
  const screen = doc.linearGradient(sx, sy, sx, sy + sh);
  screen.stop(0, "#FFFFFF").stop(1, "#EEF3F9");
  doc.roundedRect(sx, sy, sw, sh, 23).fill(screen);
  doc.roundedRect(cx - 28, sy + 8, 56, 13, 6.5).fill("#0E1626"); // notch

  const pad = 14;
  const ix = sx + pad;
  const iw = sw - pad * 2;
  // Profile row.
  let yy = sy + 40;
  const av = doc.linearGradient(ix, yy, ix + 30, yy + 30);
  av.stop(0, "#F7931E").stop(1, "#E8590C");
  doc.circle(ix + 15, yy + 15, 15).fill(av);
  doc.roundedRect(ix + 38, yy + 6, iw * 0.5, 7, 3.5).fill("#CBD5E1");
  doc.roundedRect(ix + 38, yy + 18, iw * 0.32, 6, 3).fill("#E2E8F0");
  // Growth card.
  yy += 44;
  const ch = sh * 0.34;
  doc.roundedRect(ix, yy, iw, ch, 12).fill("#FFFFFF");
  doc.save().lineWidth(0.8).strokeColor("#E2E8F0").roundedRect(ix, yy, iw, ch, 12).stroke().restore();
  T(doc, F.semibold, 8.5, "#64748B", String(hero.label).toUpperCase(), ix + 10, yy + 16, { maxW: iw - 20 });
  if (hero.value) T(doc, F.semibold, shrinkToFit(doc, hero.value, F.semibold, 15, iw - 20, 9), "#0F172A", hero.value, ix + 10, yy + 34, { maxW: iw - 20 });
  else { doc.roundedRect(ix + 10, yy + 24, iw * 0.45, 9, 4.5).fill("#CBD5E1"); }
  const pts = [0.78, 0.7, 0.74, 0.55, 0.6, 0.38, 0.3, 0.12].map((v, i, a) => [ix + 10 + (i * (iw - 20)) / (a.length - 1), yy + 40 + v * (ch - 52)]);
  const area = doc.linearGradient(0, yy + 40, 0, yy + ch);
  area.stop(0, "#22A55B", 0.28).stop(1, "#22A55B", 0);
  doc.moveTo(pts[0][0], yy + ch - 8);
  pts.forEach(([px, py]) => doc.lineTo(px, py));
  doc.lineTo(pts[pts.length - 1][0], yy + ch - 8).closePath().fill(area);
  doc.save().lineWidth(2.2).lineJoin("round").strokeColor("#22A55B");
  doc.moveTo(pts[0][0], pts[0][1]);
  pts.slice(1).forEach(([px, py]) => doc.lineTo(px, py));
  doc.stroke().restore();
  doc.circle(pts[pts.length - 1][0], pts[pts.length - 1][1], 3.6).fill("#22A55B");
  // Bars card.
  yy += ch + 10;
  const bh = sh * 0.24;
  doc.roundedRect(ix, yy, iw, bh, 12).fill("#FFFFFF");
  doc.save().lineWidth(0.8).strokeColor("#E2E8F0").roundedRect(ix, yy, iw, bh, 12).stroke().restore();
  const bars = [0.45, 0.62, 0.5, 0.78, 0.66, 0.92];
  const colors = ["#1877F2", "#D62976", "#FF0000", "#0A66C2", "#F7931E", "#22A55B"];
  const bw = (iw - 20) / bars.length;
  bars.forEach((v, i) => {
    const bx = ix + 10 + i * bw + bw * 0.2;
    const bhh = (bh - 22) * v;
    doc.roundedRect(bx, yy + bh - 10 - bhh, bw * 0.6, bhh, 3).fill(colors[i]);
  });
  // Reactions row.
  yy += bh + 12;
  [["like", "#F43F5E"], ["comment", "#8B5CF6"], ["send", "#229ED9"]].forEach(([k, c], i) => {
    const bx = ix + 12 + i * (iw / 3);
    doc.circle(bx, yy + 9, 9).fill(c);
    BUBBLES[k].draw(doc, F, bx, yy + 9, 9);
    doc.roundedRect(bx + 13, yy + 6, iw / 3 - 32, 6, 3).fill("#E2E8F0");
  });
}

/**
 * The cover / thank-you art: a phone (optional) with app bubbles floating
 * around it, joined to it by faint dashed lines, plus sparkles.
 */
function socialScene(doc, F, report, cx, cy, { phoneSize = [176, 352], orbit, withPhone = true, opacity = 1, hero } = {}) {
  orbitRing(doc, cx, cy, 250, 250, 0.12);
  orbitRing(doc, cx, cy, 180, 180, 0.1, true);
  orbitRing(doc, cx, cy, 320, 300, 0.07, true);
  const spots = orbit || [
    [-205, -150, 34], [-238, 18, 27], [-192, 168, 31], [-96, -238, 22], [70, -250, 27],
    [196, -168, 33], [236, -18, 37], [206, 140, 28], [118, 236, 23], [-62, 252, 25],
  ];
  const keys = bubbleKeys(report, spots.length);
  // Dashed links first, under everything.
  doc.save().lineWidth(1).strokeColor("#9DB7D5").strokeOpacity(0.22 * opacity).dash(3, { space: 5 });
  spots.forEach(([dx, dy]) => {
    doc.moveTo(cx + dx * 0.42, cy + dy * 0.42).quadraticCurveTo(cx + dx * 0.8, cy + dy * 0.55, cx + dx, cy + dy).stroke();
  });
  doc.undash().restore();
  if (withPhone) phone(doc, F, cx, cy, phoneSize[0], phoneSize[1], hero);
  spots.forEach(([dx, dy, r], i) => bubble(doc, F, keys[i], cx + dx, cy + dy, r, { opacity }));
  [[-150, -95, 7], [150, -235, 6], [255, 80, 8], [-250, 100, 6], [30, 290, 5], [-170, 270, 7], [110, -120, 5]].forEach(([dx, dy, s], i) =>
    sparkle(doc, cx + dx, cy + dy, s, i % 3 === 0 ? DARK.orange : "#FFFFFF", 0.8 * opacity));
}

/** The BBM logo on a white pill (it's made for light backgrounds). */
function bbmPill(doc, x, y, logoW) {
  if (!doc.bbm) return;
  const h = (doc.bbm.height / doc.bbm.width) * logoW;
  doc.save().fillColor("#000000").fillOpacity(0.25).roundedRect(x + 2, y + 4, logoW + 36, h + 24, (h + 24) / 2).fill().restore();
  doc.roundedRect(x, y, logoW + 36, h + 24, (h + 24) / 2).fill("#FFFFFF");
  doc.image(doc.bbm, x + 18, y + 12, { width: logoW });
}

/** A soft field of dots (decoration). */
function dotGrid(doc, x, y, cols, rows, gap, color = "#FFFFFF", opacity = 0.14) {
  doc.save().fillColor(color).fillOpacity(opacity);
  for (let i = 0; i < cols; i += 1) for (let j = 0; j < rows; j += 1) doc.circle(x + i * gap, y + j * gap, 1.3).fill();
  doc.restore();
}

/** Thin ellipse "orbit" lines that the app bubbles sit on. */
function orbitRing(doc, cx, cy, rx, ry, opacity = 0.14, dashed = false) {
  doc.save().lineWidth(1).strokeColor("#9DB7D5").strokeOpacity(opacity);
  if (dashed) doc.dash(2, { space: 6 });
  doc.ellipse(cx, cy, rx, ry).stroke();
  if (dashed) doc.undash();
  doc.restore();
}

/** Translucent wave bands along the bottom of a dark page. */
function bottomWaves(doc) {
  [[600, "#2E6DA4", 0.12], [640, "#F7931E", 0.06], [668, "#2E6DA4", 0.1]].forEach(([y, c, o], i) => {
    doc.save().fillColor(c).fillOpacity(o);
    doc.moveTo(0, y)
      .bezierCurveTo(W * 0.25, y - 50 + i * 20, W * 0.45, y + 50, W * 0.7, y + 8)
      .bezierCurveTo(W * 0.85, y - 18, W * 0.95, y - 10, W, y - 30 + i * 12)
      .lineTo(W, H).lineTo(0, H).closePath().fill();
    doc.restore();
  });
}

/** Headline numbers to decorate the art with: highlights first, then platform metrics. */
function artStats(report) {
  const out = filled(report.highlights).map((m) => ({ label: m.label, value: m.value, change: m.change }));
  (report.platforms || []).forEach((p) =>
    filled(p.metrics).forEach((m) => out.push({ label: `${platformMeta(p).name} ${m.label}`, value: m.value, change: m.change, key: p.key })));
  return out;
}

/** A floating white "notification" card: icon bubble + label + value (+ change). */
function statCard(doc, F, x, y, w, stat, iconKey) {
  const h = 58;
  doc.save().fillColor("#000000").fillOpacity(0.3).roundedRect(x + 3, y + 8, w, h, 16).fill().restore();
  fillBox(doc, x, y, w, h, 16, "#FFFFFF");
  const ic = BUBBLES[iconKey] || BUBBLES.chart;
  const bx = x + 29;
  const by = y + h / 2;
  if (Array.isArray(ic.bg)) {
    const g = doc.linearGradient(bx - 17, by + 17, bx + 17, by - 17);
    ic.bg.forEach((c, i) => g.stop(i / (ic.bg.length - 1), c));
    doc.circle(bx, by, 17).fill(g);
  } else doc.circle(bx, by, 17).fill(ic.bg);
  ic.draw(doc, F, bx, by, 17);
  const tx = x + 56;
  const tw = w - 56 - 12;
  T(doc, F.semibold, 9, "#94A3B8", String(stat.label).toUpperCase(), tx, y + 23, { maxW: tw });
  const vs = shrinkToFit(doc, stat.value, F.semibold, 17, tw, 10);
  const vw = T(doc, F.semibold, vs, "#0F172A", stat.value, tx, y + 44, { maxW: tw });
  if (stat.change && vw + 8 < tw) {
    doc.font(F.semibold).fontSize(10);
    const cw = doc.widthOfString(stat.change) + 12;
    // Only when the whole change tag fits; a cut "+1…" looks broken.
    if (vw + 8 + cw <= tw) {
      fillBox(doc, tx + vw + 8, y + 31, cw, 17, 8.5, "#E8F7EE");
      T(doc, F.semibold, 10, "#15803D", stat.change, tx + vw + 8 + cw / 2, y + 43.5, { align: "center", maxW: cw - 8 });
    }
  }
}

// ── 0. Cover ─────────────────────────────────────────────────────────────────
function coverPage(doc, F, report, getImg) {
  doc.addPage({ size: [W, H], margin: 0 });
  darkBackground(doc);
  glow(doc, 960, 360, 430, DARK.glowBlue, 0.12);
  glow(doc, 180, 640, 260, DARK.orange, 0.05);
  bottomWaves(doc);
  dotGrid(doc, 560, 96, 8, 5, 14);
  dotGrid(doc, 1130, 600, 7, 5, 14, "#FFFFFF", 0.1);
  doc.rect(0, 0, W, 6).fill(DARK.orange);
  doc.rect(0, 0, 160, 6).fill(DARK.green);

  bbmPill(doc, M, 40, 170);
  T(doc, F.medium, 12, DARK.muted, periodMonth(report), R, 66, { align: "right" });

  // Title.
  T(doc, F.semibold, 12, DARK.orange, "MONTHLY PERFORMANCE REPORT", M, 186);
  fillBox(doc, M, 198, 54, 3, 1.5, DARK.orange);
  const words = String(report.title || "Social Media Optimization Report").trim().split(/\s+/);
  const split = words.length >= 3 ? 2 : words.length - 1;
  const line1 = words.slice(0, split).join(" ");
  const line2 = words.slice(split).join(" ");
  const tw = 640;
  const size = Math.min(line1 ? shrinkToFit(doc, line1, F.light, 58, tw, 30) : 58, shrinkToFit(doc, line2, F.semibold, 58, tw, 30));
  if (line1) T(doc, F.light, size, DARK.text, line1, M, 262, { maxW: tw });
  T(doc, F.semibold, size, "#FFFFFF", line2, M, 262 + size * 1.1, { maxW: tw });
  const ty = 262 + size * 1.1 + 42;
  T(doc, F.regular, 18, DARK.muted, periodLong(report), M + 2, ty, { maxW: tw });

  // Platforms covered.
  const plats = (report.platforms || []).filter((p) => BUBBLES[p.key] || p.key === "other").slice(0, 7);
  if (plats.length) {
    T(doc, F.semibold, 10.5, DARK.faint, "PLATFORMS COVERED", M, ty + 46);
    let px = M;
    plats.forEach((p) => {
      const name = platformMeta(p).name;
      doc.font(F.medium).fontSize(12.5);
      const nw = doc.widthOfString(name);
      const cw = 14 + 22 + 8 + nw + 14;
      if (px + cw > M + 680) return;
      doc.save().fillColor("#FFFFFF").fillOpacity(0.07).roundedRect(px, ty + 58, cw, 36, 18).fill().restore();
      doc.save().lineWidth(0.8).strokeColor("#FFFFFF").strokeOpacity(0.14).roundedRect(px, ty + 58, cw, 36, 18).stroke().restore();
      const key = BUBBLES[p.key] ? p.key : "chart";
      const ic = BUBBLES[key];
      const bx = px + 14 + 11;
      const by = ty + 76;
      if (Array.isArray(ic.bg)) {
        const g = doc.linearGradient(bx - 11, by + 11, bx + 11, by - 11);
        ic.bg.forEach((c, i) => g.stop(i / (ic.bg.length - 1), c));
        doc.circle(bx, by, 11).fill(g);
      } else doc.circle(bx, by, 11).fill(ic.bg);
      ic.draw(doc, F, bx, by, 11);
      T(doc, F.medium, 12.5, DARK.text, name, px + 14 + 22 + 8, by + 4.5);
      px += cw + 10;
    });
  }

  // Client card.
  const cy = 556;
  const cw = 470;
  const ch = 104;
  doc.save().fillColor("#000000").fillOpacity(0.25).roundedRect(M + 3, cy + 6, cw, ch, 18).fill().restore();
  fillBox(doc, M, cy, cw, ch, 18, "#FFFFFF");
  fillBox(doc, M, cy + 18, 5, ch - 36, 2.5, DARK.orange);
  const logo = getImg(report.logo);
  const lb = { x: M + 24, y: cy + 16, w: 110, h: ch - 32 };
  if (logo) {
    const r = fitRect(logo, lb.x, lb.y, lb.w, lb.h);
    doc.image(logo.pdf, r.x, r.y, { width: r.w, height: r.h });
  } else {
    const initials = report.clientName.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || "").join("") || "?";
    const g = doc.linearGradient(lb.x, lb.y, lb.x + 72, lb.y + 72);
    g.stop(0, DARK.orange).stop(1, "#E8590C");
    doc.circle(lb.x + 40, cy + ch / 2, 34).fill(g);
    T(doc, F.semibold, 26, "#FFFFFF", initials, lb.x + 40, cy + ch / 2 + 9, { align: "center" });
  }
  vline(doc, M + 150, cy + 22, cy + ch - 22, "#E2E8F0");
  T(doc, F.semibold, 10, "#94A3B8", "PREPARED FOR", M + 172, cy + 36);
  T(doc, F.semibold, shrinkToFit(doc, report.clientName, F.semibold, 22, cw - 196, 13), "#0F172A", report.clientName, M + 172, cy + 64, { maxW: cw - 196 });
  T(doc, F.regular, 12, "#64748B", "by Bharat BizMart", M + 172, cy + 84);

  // Art.
  const stats = artStats(report);
  socialScene(doc, F, report, 965, 372, { hero: stats[2] || stats[0] });
  // Floating cards over the phone's edges, with the report's real numbers.
  if (stats[0]) statCard(doc, F, 772, 338, 178, stats[0], stats[0].key || "chart");
  if (stats[1]) statCard(doc, F, 960, 418, 182, stats[1], stats[1].key || "like");

  T(doc, F.regular, 11, DARK.faint, COMPANY.website, R, 690, { align: "right" });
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
  darkBackground(doc);
  glow(doc, 300, 600, 380, DARK.glowBlue, 0.1);
  glow(doc, 1000, 120, 300, DARK.orange, 0.05);
  bottomWaves(doc);
  dotGrid(doc, 560, 120, 9, 6, 14);
  orbitRing(doc, 380, 560, 360, 120, 0.08, true);
  doc.rect(0, 0, W, 6).fill(DARK.orange);
  doc.rect(0, 0, 160, 6).fill(DARK.green);
  T(doc, F.medium, 12, DARK.muted, `${report.clientName}  /  ${periodMonth(report)}`.toUpperCase(), M, 46.2, { maxW: 560 });
  T(doc, F.medium, 12, DARK.muted, "MONTHLY PERFORMANCE REPORT", R, 46.2, { align: "right" });
  hline(doc, M, R, 76, DARK.line);

  fillBox(doc, M, 121, 70, 4, 2, DARK.orange);
  T(doc, F.semibold, 11, DARK.orange, "THANK YOU", M, 159.5);
  T(doc, F.light, 58, DARK.text, "Thank you for", M, 227.7);
  T(doc, F.semibold, 58, "#FFFFFF", "your attention.", M, 293.7);
  T(doc, F.regular, 20, DARK.muted, "We look forward to growing your brand together.", M + 2, 344);

  // A stream of app bubbles across the lower left.
  const keys = bubbleKeys(report, 9);
  const path = [[88, 560, 26], [160, 498, 20], [236, 566, 31], [318, 492, 23], [394, 572, 27], [470, 506, 21], [548, 580, 29], [622, 512, 19], [668, 590, 15]];
  doc.save().lineWidth(1.2).strokeColor("#9DB7D5").strokeOpacity(0.25).dash(3, { space: 6 });
  doc.moveTo(path[0][0], path[0][1]);
  for (let k = 1; k < path.length; k += 1) {
    const [px, py] = path[k - 1];
    const [qx, qy] = path[k];
    doc.bezierCurveTo(px + (qx - px) * 0.5, py, px + (qx - px) * 0.5, qy, qx, qy);
  }
  doc.stroke().undash().restore();
  path.forEach(([x, y, r], k) => bubble(doc, F, keys[k], x, y, r));
  [[120, 460, 7], [282, 620, 6], [470, 470, 8], [720, 470, 6], [700, 560, 7]].forEach(([x, y, s2], k) =>
    sparkle(doc, x, y, s2, k % 2 ? "#FFFFFF" : DARK.orange, 0.8));
  bbmPill(doc, M, 396, 150);
  // Notification-style cards with the month's headline numbers.
  const tyStats = artStats(report);
  if (tyStats[0]) statCard(doc, F, 290, 388, 200, tyStats[0], tyStats[0].key || "like");
  if (tyStats[1]) statCard(doc, F, 510, 400, 196, tyStats[1], tyStats[1].key || "comment");

  // Contact card.
  const x = 746;
  const top = 128;
  const ch = 430;
  doc.save().fillColor("#000000").fillOpacity(0.3).roundedRect(x + 4, top + 10, R - x, ch, 20).fill().restore();
  fillBox(doc, x, top, R - x, ch, 20, "#FFFFFF");
  const hd = doc.linearGradient(x, top, R, top);
  hd.stop(0, DARK.orange).stop(1, "#E8590C");
  doc.save().roundedRect(x, top, R - x, 64, 20).clip();
  doc.rect(x, top, R - x, 64).fill(hd);
  doc.restore();
  T(doc, F.semibold, 12, "#FFFFFF", "CONTACT BHARAT BIZMART", x + 30, top + 39);
  // Little icons beside each section.
  const ico = (cy, color, draw) => { doc.circle(x + 44, cy, 16).fill(color); draw(x + 44, cy); };
  const tx = x + 76;
  ico(top + 112, "#FFF4E6", (cx, cy) => {
    doc.circle(cx, cy - 3, 6.5).fill(DARK.orange);
    doc.polygon([cx - 5.5, cy], [cx + 5.5, cy], [cx, cy + 9]).fill(DARK.orange);
    doc.circle(cx, cy - 3, 2.4).fill("#FFF4E6");
  });
  T(doc, F.semibold, 10.5, "#94A3B8", "VISIT US", tx, top + 108);
  CLOSING.address.forEach((l, k) => T(doc, F.regular, 15.5, "#0F172A", l, tx, top + 134 + k * 23));
  hline(doc, x + 30, R - 30, top + 212, "#E2E8F0");
  ico(top + 250, "#E8F7EE", (cx, cy) => {
    doc.roundedRect(cx - 5, cy - 8.5, 10, 17, 2.5).fill(DARK.green);
    doc.roundedRect(cx - 3.2, cy - 6, 6.4, 10.5, 1).fill("#E8F7EE");
  });
  T(doc, F.semibold, 10.5, "#94A3B8", "CALL US", tx, top + 246);
  T(doc, F.semibold, 22, DARK.orange, CLOSING.phone, tx, top + 276);
  hline(doc, x + 30, R - 30, top + 304, "#E2E8F0");
  ico(top + 342, "#EAF2FE", (cx, cy) => {
    doc.save().lineWidth(1.6).strokeColor("#2563EB");
    doc.circle(cx, cy, 8).stroke();
    doc.ellipse(cx, cy, 3.6, 8).stroke();
    doc.moveTo(cx - 8, cy).lineTo(cx + 8, cy).stroke();
    doc.restore();
  });
  T(doc, F.semibold, 10.5, "#94A3B8", "ONLINE", tx, top + 338);
  T(doc, F.semibold, shrinkToFit(doc, CLOSING.website, F.semibold, 20, R - tx - 30, 13), "#2563EB", CLOSING.website, tx, top + 368, { maxW: R - tx - 30 });
  // Social row at the bottom of the card.
  ["instagram", "facebook", "youtube", "linkedin", "x"].forEach((k, n) => {
    const bx = x + 44 + n * 40;
    const ic = BUBBLES[k];
    if (Array.isArray(ic.bg)) {
      const g = doc.linearGradient(bx - 13, top + 400 + 13, bx + 13, top + 400 - 13);
      ic.bg.forEach((c, m) => g.stop(m / (ic.bg.length - 1), c));
      doc.circle(bx, top + 400, 13).fill(g);
    } else doc.circle(bx, top + 400, 13).fill(ic.bg);
    ic.draw(doc, F, bx, top + 400, 13);
  });

  // Footer on dark.
  hline(doc, M, R, 676, DARK.line);
  T(doc, F.regular, 11, DARK.faint, `${report.clientName}  |  ${report.title || "Social Media Optimization Report"}`, M, 698.5, { maxW: 470 });
  T(doc, F.regular, 11, DARK.faint, periodCompact(report), W / 2, 698.5, { align: "center" });
  T(doc, F.semibold, 11, DARK.orange, `THANK YOU     /     ${String(page).padStart(2, "0")}`, R, 697.5, { align: "right" });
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

  coverPage(doc, F, report, getImg); // unnumbered
  overviewPage(doc, F, report, getImg, nextPage());
  (report.platforms || []).forEach((p) => platformPages(doc, F, report, getImg, p, nextPage));
  thankYouPage(doc, F, report, nextPage());

  doc.end();
  return done;
}

module.exports = { generateSmoReportPdf, PLATFORM_META };
