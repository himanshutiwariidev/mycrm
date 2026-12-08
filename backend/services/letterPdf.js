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
    doc.font("Times-Bold").fontSize(11).fillColor(INK).text(`${i + 1}. ${label}`, X + 8, y, { width: labelW });
    const after = doc.y;
    doc.font("Times-Roman").fontSize(11).text(String(value), X + 8 + labelW, y, { width: W - labelW - 8, lineGap: 2 });
    doc.y = Math.max(doc.y, after) + 5;
  });
  doc.moveDown(0.5);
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
  if (doc.y > PAGE.h - BOTTOM - (acceptance ? 190 : 110)) doc.addPage();
  doc.moveDown(0.6);
  doc.font("Times-Roman").fontSize(11.5).fillColor(INK).text("Sincerely,", X);
  doc.text(`For ${COMPANY.name}`, X);
  doc.moveDown(signed ? 3.1 : 2.6);
  const y = doc.y;
  if (signed) drawSignature(doc, X + 6, y - 42, 120, 56);
  doc.moveTo(X, y).lineTo(X + 170, y).lineWidth(0.6).strokeColor("#999999").stroke();
  doc.font("Times-Bold").fontSize(11).text("Authorised Signatory", X, y + 5);
  doc.font("Times-Roman").fontSize(10).fillColor(MUTED).text(`${COMPANY.name} ${COMPANY.unit}`, X);
  if (acceptance) {
    doc.moveDown(1.6);
    const ay = doc.y;
    doc.rect(X, ay, W, 74).lineWidth(0.6).strokeColor("#bbbbbb").stroke();
    doc.font("Times-Bold").fontSize(10.5).fillColor(INK).text("ACCEPTANCE", X + 12, ay + 9);
    doc.font("Times-Roman").fontSize(10.5).text(`I, ${name}, accept the terms and conditions mentioned in this letter.`, X + 12, ay + 24, { width: W - 24 });
    doc.text("Signature: ______________________", X + 12, ay + 52, { lineBreak: false });
    doc.text("Date: ________________", X + W - 170, ay + 52, { lineBreak: false });
    doc.y = ay + 84;
  }
}

// ── MNC Offer Letter helpers ──────────────────────────────────────────────
const NAVY = "#0d2b55";
const SLATE = "#1e293b";
const SLATE_MUTED = "#64748b";
const SURFACE = "#f8fafc";
const BORDER = "#e2e8f0";

function mncPara(doc, text, { gap = 8, size = 10.5 } = {}) {
  const parts = String(text).split(/(\*\*[^*]+\*\*)/).filter(Boolean);
  doc.fontSize(size).fillColor(SLATE);
  parts.forEach((part, i) => {
    const bold = part.startsWith("**");
    const textPart = bold ? part.slice(2, -2) : part;
    const continued = i < parts.length - 1;
    doc.font(bold ? "Helvetica-Bold" : "Helvetica");
    if (i === 0) doc.text(textPart, X, doc.y, { width: W, align: "justify", continued, lineGap: 3 });
    else doc.text(textPart, { continued });
  });
  doc.moveDown(gap / 12);
}

function mncSectionTable(doc, heading, rows) {
  const cleanRows = rows.filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "");
  if (!cleanRows.length) return;

  const labelW = 165;
  const valW = W - labelW;
  const rowPadY = 7;

  // Ensure header + at least first row fit on current page
  if (doc.y > PAGE.h - BOTTOM - 70) doc.addPage();

  // Section Header Bar
  const hy = doc.y;
  doc.rect(X, hy, W, 22).fill(NAVY);
  doc.rect(X, hy, 3.5, 22).fill(ACCENT);
  doc.font("Helvetica-Bold").fontSize(9).fillColor("#ffffff")
    .text(heading.toUpperCase(), X + 12, hy + 6.5, { width: W - 20, characterSpacing: 0.8 });
  doc.y = hy + 22;

  cleanRows.forEach(([label, value], idx) => {
    doc.font("Helvetica").fontSize(10);
    const valH = doc.heightOfString(String(value), { width: valW - 20, lineGap: 2 });
    const lblH = doc.heightOfString(String(label), { width: labelW - 20 });
    const rowH = Math.max(valH, lblH) + rowPadY * 2;

    if (doc.y + rowH > PAGE.h - BOTTOM - 10) {
      doc.addPage();
      const nhy = doc.y;
      doc.rect(X, nhy, W, 22).fill(NAVY);
      doc.rect(X, nhy, 3.5, 22).fill(ACCENT);
      doc.font("Helvetica-Bold").fontSize(9).fillColor("#ffffff")
        .text(`${heading.toUpperCase()} (CONT.)`, X + 12, nhy + 6.5, { width: W - 20, characterSpacing: 0.8 });
      doc.y = nhy + 22;
    }

    const ry = doc.y;
    if (idx % 2 === 1) {
      doc.rect(X, ry, W, rowH).fill(SURFACE);
    }
    doc.rect(X, ry, W, rowH).lineWidth(0.5).strokeColor(BORDER).stroke();
    doc.moveTo(X + labelW, ry).lineTo(X + labelW, ry + rowH).lineWidth(0.5).strokeColor(BORDER).stroke();

    doc.font("Helvetica-Bold").fontSize(9.5).fillColor(NAVY)
      .text(String(label), X + 10, ry + rowPadY, { width: labelW - 20 });
    doc.font("Helvetica").fontSize(10).fillColor(SLATE)
      .text(String(value), X + labelW + 10, ry + rowPadY, { width: valW - 20, lineGap: 2 });

    doc.y = ry + rowH;
  });

  doc.moveDown(0.75);
}

// ── letter bodies ──

function offerLetter(doc, d) {
  const fullName = `${d.salutation ? `${d.salutation} ` : ""}${d.name || ""}`.trim();

  // Subject Bar
  const subY = doc.y;
  const subText = `Subject: Offer of Employment – ${d.designation || "Appointment"}`;
  doc.font("Helvetica-Bold").fontSize(10.5);
  const subH = doc.heightOfString(subText, { width: W - 24 }) + 14;
  doc.rect(X, subY, W, subH).fill(SURFACE);
  doc.rect(X, subY, 3.5, subH).fill(ACCENT);
  doc.fillColor(NAVY).text(subText, X + 12, subY + 7, { width: W - 24 });
  doc.y = subY + subH + 12;

  mncPara(doc, `Dear **${d.name}**,`, { gap: 7 });
  mncPara(
    doc,
    `Further to our recent discussions, we are delighted to extend this formal offer of employment to you for the position of **${d.designation}**${d.department ? ` in the **${d.department}** department` : ""} at **${COMPANY.name}** (a unit of ${COMPANY.legalName}). We believe your skills, experience, and professional approach will make a significant contribution to our organisation.`
  );

  const monthly = Number(d.monthlySalary) || 0;
  mncSectionTable(doc, "Employment Summary", [
    ["Candidate Name", fullName],
    ["Designation", d.designation],
    ["Department", d.department],
    ["Date of Joining", longDate(d.joiningDate)],
    ["Work Location", d.workLocation],
    ["Reporting To", d.reportingTo],
    ["Working Hours", d.workingHours],
    ["Probation Period", d.probationMonths ? `${d.probationMonths} month${Number(d.probationMonths) === 1 ? "" : "s"} from the date of joining` : ""],
    ["Notice Period", d.noticePeriod],
  ]);

  if (monthly > 0) {
    mncSectionTable(doc, "Compensation & Benefits", [
      ["Monthly Gross Salary", `INR ${inr(monthly)} per month`],
      ["Annual Cost to Company (CTC)", `INR ${inr(monthly * 12)} per annum`],
      ["Payroll Cycle", "Payable monthly in arrears, subject to applicable statutory deductions"],
    ]);
  }

  mncPara(
    doc,
    "This offer is contingent upon satisfactory verification of your educational, identity, and prior employment credentials, as well as your adherence to the company's code of conduct, confidentiality obligations, and internal policies as amended from time to time. Upon successful completion of your probation period, your employment shall be confirmed in writing."
  );

  if (d.notes) {
    mncPara(doc, d.notes);
  }

  mncPara(
    doc,
    `Kindly signify your acceptance of this offer by signing and returning a duplicate copy of this letter${d.acceptBy ? ` on or before **${longDate(d.acceptBy)}**` : ""}. We look forward to welcoming you aboard and wish you a rewarding career with **${COMPANY.name}**.`,
    { gap: 10 }
  );

  // Signatory (with the authorised signature) + Acceptance Box
  if (doc.y > PAGE.h - BOTTOM - 205) doc.addPage();
  doc.moveDown(0.4);

  const sigY = doc.y;
  doc.font("Helvetica").fontSize(10).fillColor(SLATE).text("Yours sincerely,", X, sigY);
  doc.font("Helvetica-Bold").fontSize(10.5).fillColor(NAVY).text(`For ${COMPANY.name}`, X, sigY + 14);
  const lineY = sigY + 74;
  // Sits just above the line, its tail crossing it slightly — like a real signature.
  drawSignature(doc, X + 6, sigY + 34, 120, 54);
  doc.moveTo(X, lineY).lineTo(X + 180, lineY).lineWidth(0.7).strokeColor("#94a3b8").stroke();
  doc.font("Helvetica-Bold").fontSize(10).fillColor(SLATE).text("Authorised Signatory", X, lineY + 5);
  doc.font("Helvetica").fontSize(9).fillColor(SLATE_MUTED).text(`${COMPANY.legalName}`, X, lineY + 18);

  doc.y = lineY + 40;
  const ay = doc.y;
  doc.rect(X, ay, W, 76).fill(SURFACE);
  doc.rect(X, ay, W, 76).lineWidth(0.6).strokeColor("#cbd5e1").stroke();
  doc.rect(X, ay, 3.5, 76).fill(NAVY);
  doc.font("Helvetica-Bold").fontSize(9.5).fillColor(NAVY).text("CANDIDATE ACCEPTANCE & DECLARATION", X + 14, ay + 10, { characterSpacing: 0.5 });
  doc.font("Helvetica").fontSize(9.5).fillColor(SLATE)
    .text(`I, ${fullName}, hereby accept the offer of employment on the terms and conditions stated above.`, X + 14, ay + 25, { width: W - 28 });
  doc.font("Helvetica").fontSize(9.5).fillColor(SLATE)
    .text("Signature: __________________________", X + 14, ay + 53, { lineBreak: false });
  doc.text("Date: ___________________", X + W - 165, ay + 53, { lineBreak: false });
  doc.y = ay + 84;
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
  para(doc, `Dear **${d.name}**,`);
  para(doc, `We are pleased to offer you an internship with **${COMPANY.name}** (a unit of ${COMPANY.legalName}) as **${d.designation}**${d.department ? ` in the **${d.department}** department` : ""}. This internship will give you hands-on experience and the opportunity to work closely with our team.`);
  para(doc, "The details of your internship are as follows:", { gap: 6 });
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
    para(doc, "During the internship, you will work on:", { gap: 6 });
    bullets(doc, duties);
  }
  para(doc, `On successful completion of the internship, you will receive an internship certificate. You are expected to follow the company's policies and maintain the confidentiality of all company information during and after the internship.`);
  if (d.notes) para(doc, d.notes);
  para(doc, `Please sign and return a copy of this letter as a token of your acceptance${d.acceptBy ? ` on or before **${longDate(d.acceptBy)}**` : ""}. We look forward to working with you.`);
  signature(doc, { acceptance: true, name: d.name });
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
      const doc = new PDFDocument({
        size: "A4",
        margins: { top: TOP, bottom: BOTTOM, left: X, right: X },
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

      doc.on("pageAdded", () => { doc.x = X; doc.y = TOP; });
      doc.x = X; doc.y = TOP;

      // Ref no. and date
      doc.font("Helvetica").fontSize(9.5).fillColor(MUTED);
      doc.text(`Ref. No.: ${letter.refNo || "DRAFT"}`, X, 124, { lineBreak: false });
      doc.text(`Date: ${longDate(letter.issueDate || new Date())}`, X, 124, { width: W, align: "right", lineBreak: false });

      // Title
      if (letter.type === "offer") {
        doc.font("Helvetica-Bold").fontSize(8).fillColor(ACCENT)
          .text("PRIVATE & CONFIDENTIAL", X, TOP - 4, { width: W, align: "center", characterSpacing: 1.4 });
        doc.font("Helvetica-Bold").fontSize(17.5).fillColor(NAVY)
          .text("OFFER OF EMPLOYMENT", X, TOP + 9, { width: W, align: "center", characterSpacing: 0.6 });
        doc.moveTo(PAGE.w / 2 - 55, TOP + 31).lineTo(PAGE.w / 2 + 55, TOP + 31).lineWidth(1.5).strokeColor(ACCENT).stroke();
        doc.y = TOP + 42;
      } else {
        doc.font("Times-Bold").fontSize(21).fillColor(INK).text(meta.title, X, TOP + 8, { width: W, align: "center", underline: true });
        doc.moveDown(1.3);
      }

      // Addressee (offer letters)
      if (letter.type === "offer") {
        doc.font("Helvetica-Bold").fontSize(10.5).fillColor(NAVY).text(`${d.salutation ? `${d.salutation} ` : ""}${d.name}`, X);
        doc.font("Helvetica").fontSize(9.5).fillColor(SLATE_MUTED);
        if (d.address) doc.text(d.address, X, undefined, { width: W / 2 });
        if (d.email) doc.text(d.email, X);
        doc.moveDown(0.7);
      } else if (letter.type === "internship_offer") {
        doc.font("Times-Bold").fontSize(11.5).fillColor(INK).text(`${d.salutation ? `${d.salutation} ` : ""}${d.name}`, X);
        doc.font("Times-Roman");
        if (d.address) doc.text(d.address, X, undefined, { width: W / 2 });
        if (d.email) doc.text(d.email, X);
        doc.moveDown(0.9);
      }

      BODIES[letter.type](doc, d, pronouns(d.salutation));

      const { start, count } = doc.bufferedPageRange();
      for (let i = start; i < start + count; i++) {
        doc.switchToPage(i);
        drawHeader(doc);
        drawFooter(doc);
      }
      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}

module.exports = { generateLetterPdf, LETTER_TYPES, longDate };
