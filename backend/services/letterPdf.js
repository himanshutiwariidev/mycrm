const PDFDocument = require("pdfkit");
const { COMPANY, LOGOS } = require("../utils/company");

/**
 * HR letters as PDFs — offer letter, relieving letter, internship offer and
 * internship certificate — on the company letterhead: Bharat BizMart logo
 * (left) and Cybertricks logo (right), an underlined title, the letter, a
 * signature block, and the brands + address in the footer of every page.
 */

const LETTER_TYPES = {
  offer: { title: "Offer Letter", code: "OL" },
  relieving: { title: "Relieving Letter", code: "RL" },
  internship_offer: { title: "Internship Offer Letter", code: "IO" },
  internship_completion: { title: "Internship Certificate", code: "IC" },
};

const PAGE = { w: 595.28, h: 841.89 };
const X = 62;
const W = PAGE.w - X * 2;
const TOP = 150; // body starts below the header
const BOTTOM = 150; // body stops above the footer
const INK = "#111111";
const MUTED = "#555555";
const ACCENT = "#f7931e";

const inr = (v) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(Number(v) || 0));
const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
/** 2026-06-27 → "27th June 2026" (blank stays blank). */
const longDate = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return `${ordinal(d.getDate())} ${d.toLocaleDateString("en-IN", { month: "long" })} ${d.getFullYear()}`;
};
/** 2026-12-09 → "9 December 2026" (matches the offer letter sample). */
const plainDate = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return `${d.getDate()} ${d.toLocaleDateString("en-IN", { month: "long" })} ${d.getFullYear()}`;
};

function pronouns(salutation) {
  if (salutation === "Mr.") return { he: "he", He: "He", his: "his", His: "His", him: "him" };
  if (salutation === "Ms." || salutation === "Mrs.") return { he: "she", He: "She", his: "her", His: "Her", him: "her" };
  return { he: "they", He: "They", his: "their", His: "Their", him: "them" };
}

// ── drawing helpers ──

function drawHeader(doc) {
  const bbm = LOGOS.bharatBizmart();
  const ct = LOGOS.cybertricks();
  if (bbm) doc.image(bbm, X, 48, { fit: [200, 42], valign: "center" });
  else doc.font("Helvetica-Bold").fontSize(22).fillColor(ACCENT).text("Bharat BizMart", X, 56, { lineBreak: false });
  if (ct) doc.image(ct, PAGE.w - X - 140, 46, { fit: [140, 46], align: "right", valign: "center" });
  doc.moveTo(X, 108).lineTo(PAGE.w - X, 108).lineWidth(1.2).strokeColor(ACCENT).stroke();
  doc.moveTo(X, 111).lineTo(PAGE.w - X, 111).lineWidth(0.4).strokeColor("#0d2b55").stroke();
}

function drawFooter(doc) {
  // Draw outside the text flow so it never triggers a page break.
  const bottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  const brands = LOGOS.brands();
  let y = PAGE.h - 128;
  if (brands.length) {
    // Same height for every logo (GNF a little taller — its artwork is boxy),
    // widths from each image's own proportions.
    const gap = 18;
    let x = X;
    brands.forEach((file) => {
      const img = doc.openImage(file);
      const h = /gen-next-films/.test(file) ? 26 : 20;
      const w = (img.width / img.height) * h;
      doc.image(img, x, y + (22 - h) / 2, { width: w, height: h });
      x += w + gap;
    });
  }
  y += 30;
  doc.moveTo(X, y).lineTo(PAGE.w - X, y).lineWidth(0.6).strokeColor("#d4d4d4").stroke();
  y += 8;
  const right = { width: W, align: "right", lineBreak: false };
  doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text(`${COMPANY.legalName.replace(/\.$/, "")} | Bharat BizMart`, X, y, right);
  doc.font("Helvetica").fontSize(8.5).fillColor(MUTED);
  COMPANY.addressLines.forEach((line, i) => doc.text(line, X, y + 12 + i * 11, right));
  doc.text(`${COMPANY.website} | ${COMPANY.email} | ${COMPANY.phone}`, X, y + 12 + COMPANY.addressLines.length * 11, right);
  doc.page.margins.bottom = bottom;
}

/** A paragraph with **bold** parts: "This is to certify that **Mr. X**, …" */
function para(doc, text, { gap = 10, size = 11.5, align = "left" } = {}) {
  const parts = String(text).split(/(\*\*[^*]+\*\*)/).filter(Boolean);
  doc.fontSize(size).fillColor(INK);
  // Position and layout options go on the first segment only — pdfkit keeps
  // them for the "continued" segments (repeating them starts a new line).
  parts.forEach((part, i) => {
    const bold = part.startsWith("**");
    const textPart = bold ? part.slice(2, -2) : part;
    const continued = i < parts.length - 1;
    doc.font(bold ? "Times-Bold" : "Times-Roman");
    if (i === 0) doc.text(textPart, X, doc.y, { width: W, align, continued, lineGap: 2.5 });
    else doc.text(textPart, { continued });
  });
  doc.moveDown(gap / 12);
}

function bullets(doc, items) {
  items.filter(Boolean).forEach((item) => {
    const y = doc.y;
    doc.font("Times-Roman").fontSize(11.5).fillColor(INK).text("•", X + 14, y, { lineBreak: false });
    doc.text(item, X + 30, y, { width: W - 30, lineGap: 2.5 });
    doc.moveDown(0.2);
  });
  doc.moveDown(0.5);
}

/** Two-column key terms (label · value) for offer letters. */
function terms(doc, rows) {
  const labelW = 150;
  rows.filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "").forEach(([label, value], i) => {
    if (doc.y > PAGE.h - BOTTOM - 30) doc.addPage();
    const y = doc.y;
    doc.font("Times-Bold").fontSize(10.5).fillColor(INK).text(`${i + 1}. ${label}`, X + 8, y, { width: labelW });
    const after = doc.y;
    doc.font("Times-Roman").fontSize(10.5).text(String(value), X + 8 + labelW, y, { width: W - labelW - 8, lineGap: 1.5 });
    doc.y = Math.max(doc.y, after) + 3;
  });
  doc.moveDown(0.35);
}

// The authorised signature, turned a little clockwise (its right end lowered)
// so it sits flatter on the line. (x, y, w, h) is the box it fits into.
const SIGNATURE_TILT_DEG = 14;
function drawSignature(doc, x, y, w, h) {
  const file = LOGOS.signature();
  if (!file) return;
  try {
    doc.save();
    doc.rotate(SIGNATURE_TILT_DEG, { origin: [x + w / 2, y + h / 2] });
    doc.image(file, x, y, { fit: [w, h], align: "center", valign: "center" });
    doc.restore();
  } catch {
    doc.restore(); // unreadable image — leave the space for a wet signature
  }
}

function signature(doc, { acceptance = false, name, signed = false } = {}) {
  const needed = acceptance ? 132 : 105;
  const limit = acceptance ? PAGE.h - 136 : PAGE.h - BOTTOM;
  if (doc.y > limit - needed) doc.addPage();
  doc.moveDown(acceptance ? 0.3 : 0.6);
  doc.font("Times-Roman").fontSize(11).fillColor(INK).text("Sincerely,", X);
  doc.text(`For ${COMPANY.name}`, X);
  doc.moveDown(signed ? 3.1 : acceptance ? 1.9 : 2.6);
  const y = doc.y;
  if (signed) drawSignature(doc, X + 6, y - 42, 120, 56);
  doc.moveTo(X, y).lineTo(X + 170, y).lineWidth(0.6).strokeColor("#999999").stroke();
  doc.font("Times-Bold").fontSize(10.5).text("Authorised Signatory", X, y + 4);
  doc.font("Times-Roman").fontSize(9.5).fillColor(MUTED).text(`${COMPANY.name} ${COMPANY.unit}`, X);
  if (acceptance) {
    doc.moveDown(0.9);
    const ay = doc.y;
    doc.rect(X, ay, W, 64).lineWidth(0.6).strokeColor("#bbbbbb").stroke();
    doc.font("Times-Bold").fontSize(10).fillColor(INK).text("ACCEPTANCE", X + 12, ay + 8);
    doc.font("Times-Roman").fontSize(10).text(`I, ${name}, accept the terms and conditions mentioned in this letter.`, X + 12, ay + 22, { width: W - 24 });
    doc.text("Signature: ______________________", X + 12, ay + 44, { lineBreak: false });
    doc.text("Date: ________________", X + W - 170, ay + 44, { lineBreak: false });
    doc.y = ay + 70;
  }
}

// Internship offer: the signed signatory block on the left and the intern's
// ACCEPTANCE box on the right, side by side — stacked, they pushed the end of
// an ordinary one-page letter onto a second page.
function signedWithAcceptance(doc, name) {
  const bh = 100;
  // Must end above the footer's brand strip (PAGE.h - 128), which sits below
  // the normal text margin — so the block is placed by hand, not flowed.
  if (doc.y + 6 + bh > PAGE.h - 136) doc.addPage();
  doc.moveDown(0.4);
  const top = doc.y;
  const bottomMargin = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  const leftW = 200;

  doc.font("Times-Roman").fontSize(11).fillColor(INK).text("Sincerely,", X, top, { lineBreak: false });
  doc.text(`For ${COMPANY.name}`, X, top + 14, { lineBreak: false });
  const lineY = top + 76;
  drawSignature(doc, X + 6, lineY - 46, 112, 50);
  doc.moveTo(X, lineY).lineTo(X + 170, lineY).lineWidth(0.6).strokeColor("#999999").stroke();
  doc.font("Times-Bold").fontSize(10.5).fillColor(INK).text("Authorised Signatory", X, lineY + 4, { lineBreak: false });
  doc.font("Times-Roman").fontSize(9).fillColor(MUTED).text(`${COMPANY.name} ${COMPANY.unit}`, X, lineY + 18, { width: leftW + 20 });

  const bx = X + leftW + 24;
  const bw = W - leftW - 24;
  doc.rect(bx, top, bw, bh).lineWidth(0.6).strokeColor("#bbbbbb").stroke();
  doc.font("Times-Bold").fontSize(10).fillColor(INK).text("ACCEPTANCE", bx + 12, top + 9, { lineBreak: false });
  doc.font("Times-Roman").fontSize(10).text(`I, ${name}, accept the terms and conditions mentioned in this letter.`, bx + 12, top + 24, { width: bw - 24 });
  doc.text("Signature: ____________________", bx + 12, top + bh - 34, { lineBreak: false });
  doc.text("Date: ____________________", bx + 12, top + bh - 17, { lineBreak: false });

  doc.page.margins.bottom = bottomMargin;
  doc.x = X;
  doc.y = top + bh + 6;
}

// ── Offer Letter (sample-matched executive layout) ────────────────────────
const OX = 48;
const OW = PAGE.w - OX * 2;
const O_INK = "#0f172a";
const O_BODY = "#334155";
const O_MUTED = "#64748b";
const O_ACCENT = "#d97706";
const O_SURFACE = "#f4f6f9";

function drawOfferHeader(doc) {
  const bbm = LOGOS.bharatBizmart();
  const ct = LOGOS.cybertricks();
  if (bbm) doc.image(bbm, OX, 28, { fit: [195, 38], valign: "center" });
  else doc.font("Helvetica-Bold").fontSize(21).fillColor(ACCENT).text("Bharat BizMart", OX, 36, { lineBreak: false });
  if (ct) doc.image(ct, PAGE.w - OX - 135, 26, { fit: [135, 42], align: "right", valign: "center" });
  doc.moveTo(OX, 80).lineTo(PAGE.w - OX, 80).lineWidth(1.0).strokeColor("#475569").stroke();
}

function drawOfferFooter(doc) {
  const bottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  const lineY = PAGE.h - 66;
  doc.moveTo(OX, lineY).lineTo(PAGE.w - OX, lineY).lineWidth(0.6).strokeColor("#cbd5e1").stroke();

  const brands = LOGOS.brands();
  if (brands.length) {
    const gap = 12;
    let x = OX;
    brands.forEach((file) => {
      const img = doc.openImage(file);
      const h = /gen-next-films/.test(file) ? 23 : 18;
      const w = (img.width / img.height) * h;
      doc.image(file, x, lineY + 10 + (22 - h) / 2, { width: w, height: h });
      x += w + gap;
    });
  }

  const right = { width: OW, align: "right", lineBreak: false };
  const ty = lineY + 8;
  doc.font("Helvetica-Bold").fontSize(8.5).fillColor(O_INK).text(`${COMPANY.legalName.replace(/\.$/, "")}. | Bharat BizMart`, OX, ty, right);
  doc.font("Helvetica").fontSize(7.8).fillColor(O_MUTED);
  COMPANY.addressLines.forEach((line, i) => doc.text(line, OX, ty + 11 + i * 10, right));
  doc.text(`${COMPANY.website} | ${COMPANY.email} | ${COMPANY.phone}`, OX, ty + 11 + COMPANY.addressLines.length * 10, right);
  doc.page.margins.bottom = bottom;
}

function offerPara(doc, text, { gap = 8, size = 9.4 } = {}) {
  const parts = String(text).split(/(\*\*[^*]+\*\*)/).filter(Boolean);
  doc.fontSize(size).fillColor(O_BODY);
  parts.forEach((part, i) => {
    const bold = part.startsWith("**");
    const textPart = bold ? part.slice(2, -2) : part;
    const continued = i < parts.length - 1;
    doc.font(bold ? "Helvetica-Bold" : "Helvetica");
    if (i === 0) doc.text(textPart, OX, doc.y, { width: OW, align: "left", continued, lineGap: 2.3 });
    else doc.text(textPart, { continued });
  });
  doc.moveDown(gap / 12);
}

function offerSectionHeading(doc, title) {
  if (doc.y > PAGE.h - 135) doc.addPage();
  const hy = doc.y;
  doc.rect(OX, hy + 1, 3, 12).fill(O_ACCENT);
  doc.font("Helvetica-Bold").fontSize(9.8).fillColor(O_INK)
    .text(title, OX + 10, hy + 1.5, { width: OW - 12, characterSpacing: 0.4 });
  doc.y = hy + 19;
}

function offerLetter(doc, d, letter) {
  const fullName = `${d.salutation ? `${d.salutation} ` : ""}${d.name || ""}`.trim();
  const monthly = Number(d.monthlySalary) || 0;

  // Ref no. & date row
  doc.font("Helvetica").fontSize(9).fillColor(O_MUTED);
  doc.text(`REF. NO.: ${letter?.refNo || "PREVIEW"}`, OX, 92, { lineBreak: false });
  doc.text(plainDate(letter?.issueDate || new Date()), OX, 92, { width: OW, align: "right", lineBreak: false });

  // Left-aligned title block
  doc.font("Helvetica-Bold").fontSize(8).fillColor(O_ACCENT)
    .text("PRIVATE & CONFIDENTIAL", OX, 114, { width: OW, characterSpacing: 0.6 });
  doc.font("Helvetica-Bold").fontSize(22).fillColor(O_INK)
    .text("Offer of Employment", OX, 127, { width: OW });
  const roleLine = [d.designation, d.department].filter(Boolean).join("  |  ");
  if (roleLine) {
    doc.font("Helvetica-Bold").fontSize(10.5).fillColor("#1e293b")
      .text(roleLine, OX, 155, { width: OW });
  }

  // Candidate block (left) + HR contact (right)
  const candY = roleLine ? 180 : 162;
  doc.font("Helvetica-Bold").fontSize(10.5).fillColor(O_INK).text(fullName, OX, candY);
  const infoY = candY + 15;
  doc.font("Helvetica").fontSize(9).fillColor(O_MUTED);
  if (d.email) doc.text(d.email, OX, infoY, { lineBreak: false });
  doc.text("HR: hr@bharatbizmart.com", OX, infoY, { width: OW, align: "right", lineBreak: false });
  doc.y = infoY + 14;
  if (d.address) {
    doc.font("Helvetica").fontSize(8.8).fillColor(O_MUTED).text(d.address, OX, doc.y, { width: OW * 0.68 });
    doc.moveDown(0.35);
  }

  // Greeting & opening paragraph
  doc.moveDown(0.35);
  doc.font("Helvetica-Bold").fontSize(10).fillColor(O_INK).text(`Dear ${d.name || ""},`, OX, doc.y);
  doc.moveDown(0.35);
  offerPara(
    doc,
    `Further to our recent discussions, we are pleased to offer you the position of **${d.designation || ""}**${d.department ? ` in the ${d.department} department` : ""} at **Bharat BizMart**, a unit of ${COMPANY.legalName} We look forward to the contribution your experience and expertise will bring to our organisation.`,
    { gap: 9, size: 9.5 }
  );

  // 01 EMPLOYMENT DETAILS (borderless zebra-striped table)
  offerSectionHeading(doc, "01 EMPLOYMENT DETAILS");
  const detailRows = [
    ["Designation", d.designation],
    ["Department", d.department],
    ["Date of joining", plainDate(d.joiningDate)],
    ["Work location", d.workLocation],
    ["Reporting to", d.reportingTo],
    ["Working hours", d.workingHours],
    ["Probation period", d.probationMonths ? `${d.probationMonths} month${Number(d.probationMonths) === 1 ? "" : "s"} from the date of joining` : ""],
    ["Notice period", d.noticePeriod],
  ].filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "");

  const labelW = 155;
  const valW = OW - labelW;
  detailRows.forEach(([label, value], idx) => {
    doc.font("Helvetica").fontSize(9.6);
    const valH = doc.heightOfString(String(value), { width: valW - 16, lineGap: 2 });
    const rowH = Math.max(valH, 12) + 9.5;
    const ry = doc.y;
    if (idx % 2 === 0) {
      doc.rect(OX, ry, OW, rowH).fill(O_SURFACE);
    }
    doc.font("Helvetica-Bold").fontSize(9.5).fillColor(O_INK)
      .text(label, OX + 10, ry + 4.8, { width: labelW - 16 });
    doc.font("Helvetica").fontSize(9.5).fillColor(O_BODY)
      .text(String(value), OX + labelW, ry + 4.8, { width: valW - 16 });
    doc.y = ry + rowH;
  });
  doc.moveDown(0.7);

  // 02 COMPENSATION & BENEFITS (two side-by-side summary cards)
  if (monthly > 0) {
    offerSectionHeading(doc, "02 COMPENSATION & BENEFITS");
    const cy = doc.y;
    const cardGap = 14;
    const cardW = (OW - cardGap) / 2;
    const cardH = 48;

    // Left card: Monthly Gross Salary
    doc.rect(OX, cy, cardW, cardH).fill(O_SURFACE);
    doc.font("Helvetica-Bold").fontSize(7.5).fillColor(O_MUTED)
      .text("MONTHLY GROSS SALARY", OX + 16, cy + 9, { width: cardW - 32, characterSpacing: 0.4 });
    doc.font("Helvetica-Bold").fontSize(15).fillColor(O_INK)
      .text(`INR ${inr(monthly)}`, OX + 16, cy + 23, { width: cardW - 32 });

    // Right card: Annual CTC
    const rx = OX + cardW + cardGap;
    doc.rect(rx, cy, cardW, cardH).fill(O_SURFACE);
    doc.font("Helvetica-Bold").fontSize(7.5).fillColor(O_MUTED)
      .text("ANNUAL COST TO COMPANY (CTC)", rx + 16, cy + 9, { width: cardW - 32, characterSpacing: 0.4 });
    doc.font("Helvetica-Bold").fontSize(15).fillColor(O_INK)
      .text(`INR ${inr(monthly * 12)}`, rx + 16, cy + 23, { width: cardW - 32 });

    doc.y = cy + cardH + 8;
    offerPara(doc, "**Payroll:** Payable monthly in arrears, subject to applicable statutory deductions.", { gap: 8, size: 9.1 });
  }

  // 03 TERMS & ACCEPTANCE
  offerSectionHeading(doc, "03 TERMS & ACCEPTANCE");
  offerPara(
    doc,
    "This offer is subject to satisfactory verification of your educational, identity and previous employment credentials, and compliance with the company's code of conduct, confidentiality obligations and internal policies, as amended from time to time. Upon successful completion of probation, your employment will be confirmed in writing.",
    { gap: 6, size: 9.1 }
  );
  if (d.notes) {
    offerPara(doc, d.notes, { gap: 6, size: 9.1 });
  }
  offerPara(
    doc,
    `Please confirm your acceptance by signing and returning a duplicate copy of this letter${d.acceptBy ? ` on or before **${plainDate(d.acceptBy)}**` : ""}. We look forward to welcoming you to Bharat BizMart and wish you a rewarding career with us.`,
    { gap: 7, size: 9.1 }
  );

  // Unified dual Signatory & Candidate Acceptance panel — anchored cleanly above the footer
  const boxH = 78;
  const footerTop = PAGE.h - 66;
  if (doc.y + boxH + 4 > footerTop - 4) doc.addPage();
  const boxY = Math.max(doc.y + 6, footerTop - 16 - boxH);
  const colW = OW / 2;
  const leftX = OX + 14;
  const rightX = OX + colW + 14;
  const sigLineY = boxY + 50;

  doc.rect(OX, boxY, OW, boxH).fill(O_SURFACE);

  // Left column: FOR BHARAT BIZMART
  doc.font("Helvetica-Bold").fontSize(8.5).fillColor(O_INK).text("FOR BHARAT BIZMART", leftX, boxY + 11);
  drawSignature(doc, leftX + 4, boxY + 20, 105, 42);
  doc.moveTo(leftX, sigLineY).lineTo(leftX + colW - 34, sigLineY).lineWidth(0.6).strokeColor("#94a3b8").stroke();
  doc.font("Helvetica-Bold").fontSize(8.5).fillColor(O_INK).text("Authorised Signatory", leftX, sigLineY + 5);
  doc.font("Helvetica").fontSize(8).fillColor(O_MUTED).text(COMPANY.legalName, leftX, sigLineY + 16);

  // Right column: CANDIDATE ACCEPTANCE
  doc.font("Helvetica-Bold").fontSize(8.5).fillColor(O_INK).text("CANDIDATE ACCEPTANCE", rightX, boxY + 11);
  doc.font("Helvetica").fontSize(8.5).fillColor(O_BODY)
    .text(`I, ${fullName}, accept the terms stated above.`, rightX, boxY + 24, { width: colW - 28 });
  doc.moveTo(rightX, sigLineY).lineTo(OX + OW - 14, sigLineY).lineWidth(0.6).strokeColor("#94a3b8").stroke();
  doc.font("Helvetica").fontSize(8).fillColor(O_MUTED).text("Signature", rightX, sigLineY + 5, { lineBreak: false });
  doc.text("Date: ______________", OX + OW - 108, sigLineY + 5, { lineBreak: false });

  doc.y = boxY + boxH;
}

function relievingLetter(doc, d, p) {
  const who = `**${d.salutation ? `${d.salutation} ` : ""}${d.name}**`;
  para(doc, `This is to certify that ${who}, holding the position of **${d.designation}${d.department ? ` – ${d.department}` : ""}**, was employed with **${COMPANY.name}** from **${longDate(d.joiningDate)}** to **${longDate(d.relievingDate)}**. During this period, ${who} displayed commendable performance and contributed significantly to the success of the company.`);
  const duties = String(d.responsibilities || "").split("\n").map((s) => s.trim()).filter(Boolean);
  if (duties.length) {
    para(doc, `${who} was responsible for the following tasks and duties:`, { gap: 6 });
    bullets(doc, duties);
  }
  para(doc, `We found ${who} to be an efficient, dedicated, and hardworking employee. ${p.He} exhibited excellent teamwork and problem-solving skills. ${p.His} approach to work was always professional, and ${p.he} consistently met and exceeded expectations.`);
  para(doc, `We also confirm that ${who} has been relieved of ${p.his} duties with effect from **${longDate(d.relievingDate)}**.${d.duesCleared !== false ? ` ${p.He} has returned all company property and cleared all dues as per the company's policies.` : ""}`);
  if (d.notes) para(doc, d.notes);
  para(doc, `We acknowledge and appreciate ${p.his} contributions to the organisation and wish ${p.him} success in all future endeavours.`);
  signature(doc, { signed: true });
}

function internshipOffer(doc, d) {
  para(doc, `Dear **${d.name}**,`, { gap: 7, size: 11 });
  para(doc, `We are pleased to offer you an internship with **${COMPANY.name}** (a unit of ${COMPANY.legalName}) as **${d.designation}**${d.department ? ` in the **${d.department}** department` : ""}. This internship will give you hands-on experience and the opportunity to work closely with our team.`, { gap: 7, size: 11 });
  para(doc, "The details of your internship are as follows:", { gap: 5, size: 11 });
  const stipend = Number(d.stipend) || 0;
  terms(doc, [
    ["Internship Period", `${longDate(d.startDate)} to ${longDate(d.endDate)}`],
    ["Role", d.designation],
    ["Department", d.department],
    ["Stipend", stipend ? `Rs. ${inr(stipend)} per month` : "This is an unpaid internship"],
    ["Working Hours", d.workingHours],
    ["Work Location", d.workLocation],
    ["Mentor / Reporting To", d.reportingTo],
  ]);
  const duties = String(d.responsibilities || "").split("\n").map((s) => s.trim()).filter(Boolean);
  if (duties.length) {
    para(doc, "During the internship, you will work on:", { gap: 5, size: 11 });
    bullets(doc, duties);
  }
  para(doc, `On successful completion of the internship, you will receive an internship certificate. You are expected to follow the company's policies and maintain the confidentiality of all company information during and after the internship.`, { gap: 7, size: 11 });
  if (d.notes) para(doc, d.notes, { gap: 7, size: 11 });
  para(doc, `Please sign and return a copy of this letter as a token of your acceptance${d.acceptBy ? ` on or before **${longDate(d.acceptBy)}**` : ""}. We look forward to working with you.`, { gap: 6, size: 11 });
  signedWithAcceptance(doc, d.name);
}

function internshipCompletion(doc, d, p) {
  const who = `**${d.salutation ? `${d.salutation} ` : ""}${d.name}**`;
  para(doc, `This is to certify that ${who} has successfully completed ${p.his} internship with **${COMPANY.name}** as **${d.designation}**${d.department ? ` in the **${d.department}** department` : ""} from **${longDate(d.startDate)}** to **${longDate(d.endDate)}**.`);
  const duties = String(d.responsibilities || "").split("\n").map((s) => s.trim()).filter(Boolean);
  if (duties.length) {
    para(doc, `During the internship, ${p.he} worked on the following:`, { gap: 6 });
    bullets(doc, duties);
  }
  para(doc, `${p.He} was sincere, hardworking and eager to learn throughout the internship. ${p.His} conduct was professional, and ${p.he} showed good teamwork and a positive attitude towards ${p.his} work.`);
  if (d.notes) para(doc, d.notes);
  para(doc, `We wish ${p.him} all the best in ${p.his} future endeavours.`);
  signature(doc);
}

const BODIES = {
  offer: offerLetter,
  relieving: relievingLetter,
  internship_offer: internshipOffer,
  internship_completion: internshipCompletion,
};

/** Builds the letter PDF. letter = { type, refNo, issueDate, data: {...} } */
function generateLetterPdf(letter) {
  return new Promise((resolve, reject) => {
    try {
      const meta = LETTER_TYPES[letter.type];
      if (!meta) throw new Error("Unknown letter type");
      const d = letter.data || {};
      const isOffer = letter.type === "offer";
      const doc = new PDFDocument({
        size: "A4",
        margins: isOffer
          ? { top: 94, bottom: 78, left: OX, right: OX }
          : { top: TOP, bottom: BOTTOM, left: X, right: X },
        info: { Title: `${meta.title} - ${d.name || ""}`, Author: COMPANY.name },
        // Header/footer go on every page at the end: drawing them from a
        // "pageAdded" handler while a paragraph is mid-flow mixed the footer
        // into that paragraph and spilled out blank pages.
        bufferPages: true,
      });
      const buffers = [];
      doc.on("data", (c) => buffers.push(c));
      doc.on("end", () => resolve(Buffer.concat(buffers)));
      doc.on("error", reject);

      doc.on("pageAdded", () => {
        doc.x = isOffer ? OX : X;
        doc.y = isOffer ? 94 : TOP;
      });
      doc.x = isOffer ? OX : X;
      doc.y = isOffer ? 94 : TOP;

      if (isOffer) {
        offerLetter(doc, d, letter);
      } else {
        // Ref no. and date
        doc.font("Helvetica").fontSize(9.5).fillColor(MUTED);
        doc.text(`Ref. No.: ${letter.refNo || "DRAFT"}`, X, 124, { lineBreak: false });
        doc.text(`Date: ${longDate(letter.issueDate || new Date())}`, X, 124, { width: W, align: "right", lineBreak: false });

        doc.font("Times-Bold").fontSize(21).fillColor(INK).text(meta.title, X, TOP + 8, { width: W, align: "center", underline: true });
        doc.moveDown(letter.type === "internship_offer" ? 0.8 : 1.3);

        if (letter.type === "internship_offer") {
          doc.font("Times-Bold").fontSize(11).fillColor(INK).text(`${d.salutation ? `${d.salutation} ` : ""}${d.name}`, X);
          doc.font("Times-Roman").fontSize(10.5);
          if (d.address) doc.text(d.address, X, undefined, { width: W / 2 });
          if (d.email) doc.text(d.email, X);
          doc.moveDown(0.55);
        }

        BODIES[letter.type](doc, d, pronouns(d.salutation));
      }

      const { start, count } = doc.bufferedPageRange();
      for (let i = start; i < start + count; i++) {
        doc.switchToPage(i);
        if (isOffer) {
          drawOfferHeader(doc);
          drawOfferFooter(doc);
        } else {
          drawHeader(doc);
          drawFooter(doc);
        }
      }
      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}

module.exports = { generateLetterPdf, LETTER_TYPES, longDate };
