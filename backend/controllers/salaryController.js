const mongoose = require("mongoose");
const User = require("../models/User");
const SalarySlip = require("../models/salaryModel");
const Expense = require("../models/Expense");
const PDFDocument = require("pdfkit");
const { COMPANY, LOGOS } = require("../utils/company");

const formatCurrency = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const formatAmount = (value) =>
  new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const parseMoney = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const getDaysInSalaryMonth = (salaryMonth) => {
  const match = /^(\d{4})-(\d{2})$/.exec(String(salaryMonth || "").trim());
  if (!match) return 30;

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (monthIndex < 0 || monthIndex > 11) return 30;

  return new Date(year, monthIndex + 1, 0).getDate();
};

const calculateSalaryBreakdown = ({
  salaryMonth,
  basicSalary,
  homeAllowance,
  travelAllowance,
  otherAllowance,
  leaves,
  pf,
  deductions,
}) => {
  const daysInMonth = getDaysInSalaryMonth(salaryMonth);
  const normalizedLeaves = Math.max(0, Math.min(Number(leaves) || 0, daysInMonth));
  const perDaySalary = daysInMonth ? basicSalary / daysInMonth : 0;
  const leaveDeduction = Number((perDaySalary * normalizedLeaves).toFixed(2));
  const totalAllowances = homeAllowance + travelAllowance + otherAllowance;
  const totalDeductions = pf + deductions + leaveDeduction;
  const inHand = Math.max(0, Number((basicSalary + totalAllowances - totalDeductions).toFixed(2)));

  return {
    daysInMonth,
    normalizedLeaves,
    leaveDeduction,
    totalAllowances,
    totalDeductions,
    inHand,
  };
};

const buildSlipNumber = () => `SLIP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

const createTransporter = () => {
  let nodemailer;
  try {
    nodemailer = require("nodemailer");
  } catch {
    const error = new Error("Nodemailer is not installed. Run npm install nodemailer in backend.");
    error.statusCode = 500;
    throw error;
  }

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;

  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) {
    const error = new Error("Email service is not configured. Add SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS.");
    error.statusCode = 500;
    throw error;
  }

  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: process.env.SMTP_SECURE === "true" || Number(SMTP_PORT) === 465,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
  });
};

const buildSalarySlipHtml = ({ user, slip }) => {
  const totalAllowances = slip.homeAllowance + slip.travelAllowance + slip.otherAllowance;
  const totalDeductions = slip.pf + slip.deductions + (slip.leaveDeduction || 0);

  return `
    <div style="font-family: Arial, sans-serif; background: #f8fafc; padding: 24px; color: #0f172a;">
      <div style="max-width: 760px; margin: 0 auto; background: #ffffff; border-radius: 18px; overflow: hidden; border: 1px solid #e2e8f0;">
        <div style="background: linear-gradient(135deg, #4f46e5, #0891b2); color: white; padding: 28px 32px;">
          <h1 style="margin: 0; font-size: 26px;">Salary Slip</h1>
          <p style="margin: 10px 0 0; font-size: 14px; opacity: 0.9;">Automatically generated for ${slip.salaryMonth}</p>
        </div>
        <div style="padding: 28px 32px;">
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px;">
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 16px;">
              <div style="font-size: 12px; text-transform: uppercase; letter-spacing: .08em; color: #64748b;">Employee</div>
              <div style="font-size: 18px; font-weight: 700; margin-top: 8px;">${user.name}</div>
              <div style="font-size: 14px; color: #64748b; margin-top: 4px;">${user.email}</div>
            </div>
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 16px;">
              <div style="font-size: 12px; text-transform: uppercase; letter-spacing: .08em; color: #64748b;">Slip Details</div>
              <div style="font-size: 14px; margin-top: 8px;"><strong>Slip No:</strong> ${slip.slipNumber}</div>
              <div style="font-size: 14px; margin-top: 6px;"><strong>Paid On:</strong> ${new Date(slip.paidAt).toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" })}</div>
            </div>
          </div>

          <table style="width: 100%; border-collapse: collapse; overflow: hidden; border-radius: 14px; border: 1px solid #e2e8f0;">
            <thead>
              <tr style="background: #eff6ff; color: #1e3a8a;">
                <th style="text-align: left; padding: 14px 16px; font-size: 13px;">Component</th>
                <th style="text-align: right; padding: 14px 16px; font-size: 13px;">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr><td style="padding: 13px 16px; border-top: 1px solid #e2e8f0;">Basic Salary</td><td style="padding: 13px 16px; text-align: right; border-top: 1px solid #e2e8f0;">${formatCurrency(slip.basicSalary)}</td></tr>
              <tr><td style="padding: 13px 16px; border-top: 1px solid #e2e8f0;">Home Allowance</td><td style="padding: 13px 16px; text-align: right; border-top: 1px solid #e2e8f0;">${formatCurrency(slip.homeAllowance)}</td></tr>
              <tr><td style="padding: 13px 16px; border-top: 1px solid #e2e8f0;">Travel Allowance</td><td style="padding: 13px 16px; text-align: right; border-top: 1px solid #e2e8f0;">${formatCurrency(slip.travelAllowance)}</td></tr>
              <tr><td style="padding: 13px 16px; border-top: 1px solid #e2e8f0;">Other Allowance</td><td style="padding: 13px 16px; text-align: right; border-top: 1px solid #e2e8f0;">${formatCurrency(slip.otherAllowance)}</td></tr>
              <tr><td style="padding: 13px 16px; border-top: 1px solid #e2e8f0;">Leaves</td><td style="padding: 13px 16px; text-align: right; border-top: 1px solid #e2e8f0;">${slip.leaves}</td></tr>
              <tr><td style="padding: 13px 16px; border-top: 1px solid #e2e8f0;">Leave Deduction</td><td style="padding: 13px 16px; text-align: right; border-top: 1px solid #e2e8f0;">${formatCurrency(slip.leaveDeduction || 0)}</td></tr>
              <tr><td style="padding: 13px 16px; border-top: 1px solid #e2e8f0;">PF</td><td style="padding: 13px 16px; text-align: right; border-top: 1px solid #e2e8f0;">${formatCurrency(slip.pf)}</td></tr>
              <tr><td style="padding: 13px 16px; border-top: 1px solid #e2e8f0;">Other Deductions</td><td style="padding: 13px 16px; text-align: right; border-top: 1px solid #e2e8f0;">${formatCurrency(slip.deductions)}</td></tr>
            </tbody>
          </table>

          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-top: 24px;">
            <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 14px; padding: 16px;">
              <div style="font-size: 12px; color: #166534; text-transform: uppercase; letter-spacing: .08em;">Total Allowances</div>
              <div style="font-size: 20px; font-weight: 700; margin-top: 8px; color: #166534;">${formatCurrency(totalAllowances)}</div>
            </div>
            <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 14px; padding: 16px;">
              <div style="font-size: 12px; color: #991b1b; text-transform: uppercase; letter-spacing: .08em;">Total Deductions</div>
              <div style="font-size: 20px; font-weight: 700; margin-top: 8px; color: #991b1b;">${formatCurrency(totalDeductions)}</div>
            </div>
            <div style="background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 14px; padding: 16px;">
              <div style="font-size: 12px; color: #3730a3; text-transform: uppercase; letter-spacing: .08em;">In Hand</div>
              <div style="font-size: 20px; font-weight: 700; margin-top: 8px; color: #3730a3;">${formatCurrency(slip.inHand)}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
};

// ── Salary slip PDF ─────────────────────────────────────────────────────────
// Letterhead (logo + company details), employee details, earnings and
// deductions side by side, net pay with the amount in words, and a footer
// saying it's electronically generated (no signature needed).

const SLIP_COLORS = { navy: "#0d2b55", orange: "#f7931e", ink: "#0f172a", text: "#334155", muted: "#64748b", line: "#d9dee7", soft: "#f5f7fb", warm: "#fff6ec" };

const slipLogoPath = () => LOGOS.bharatBizmart();

/** "2026-12" → "December 2026" (anything else is shown as given). */
const salaryMonthLabel = (salaryMonth) => {
  const match = /^(\d{4})-(\d{2})$/.exec(String(salaryMonth || "").trim());
  if (!match) return String(salaryMonth || "");
  return new Date(Number(match[1]), Number(match[2]) - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
};

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const belowHundred = (n) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`);
const belowThousand = (n) => {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", rest ? belowHundred(rest) : ""].filter(Boolean).join(" ");
};
/** Indian numbering: 145000.5 → "Rupees One Lakh Forty Five Thousand and Fifty Paise Only". */
const amountInWords = (value) => {
  const amount = Math.max(0, Number(value) || 0);
  let rupees = Math.floor(amount);
  const paise = Math.round((amount - rupees) * 100);
  const parts = [];
  const crore = Math.floor(rupees / 1e7); rupees %= 1e7;
  const lakh = Math.floor(rupees / 1e5); rupees %= 1e5;
  const thousand = Math.floor(rupees / 1000); rupees %= 1000;
  if (crore) parts.push(`${belowThousand(crore)} Crore`);
  if (lakh) parts.push(`${belowHundred(lakh)} Lakh`);
  if (thousand) parts.push(`${belowHundred(thousand)} Thousand`);
  if (rupees) parts.push(belowThousand(rupees));
  const words = parts.join(" ") || "Zero";
  return `Rupees ${words}${paise ? ` and ${belowHundred(paise)} Paise` : ""} Only`;
};

const maskAccount = (value) => {
  const text = String(value || "").replace(/\s+/g, "");
  return text.length > 4 ? `XXXX${text.slice(-4)}` : text;
};
const orDash = (value) => (value === null || value === undefined || String(value).trim() === "" ? "—" : String(value).trim());
const fmtDate = (value) => (value ? new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");

const generateSalarySlipPdf = ({ user, slip }) =>
  new Promise((resolve, reject) => {
    try {
      const C = SLIP_COLORS;
      const doc = new PDFDocument({ size: "A4", margin: 0, info: { Title: `Salary Slip - ${user.name} - ${salaryMonthLabel(slip.salaryMonth)}`, Author: COMPANY.name } });
      const buffers = [];
      doc.on("data", (chunk) => buffers.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(buffers)));
      doc.on("error", reject);

      const PAGE_W = 595;
      const X = 40;
      const W = PAGE_W - X * 2;
      const totalEarnings = slip.basicSalary + slip.homeAllowance + slip.travelAllowance + slip.otherAllowance;
      const totalDeductions = slip.pf + slip.deductions + (slip.leaveDeduction || 0);
      const leaves = Number(slip.leaves) || 0;
      const monthLabel = salaryMonthLabel(slip.salaryMonth);

      // ── Letterhead ──
      doc.rect(0, 0, PAGE_W, 5).fill(C.navy);
      doc.rect(0, 5, PAGE_W, 2).fill(C.orange);
      const logo = slipLogoPath();
      if (logo) {
        doc.image(logo, (PAGE_W - 240) / 2, 24, { fit: [240, 41], align: "center", valign: "center" });
      } else {
        doc.font("Helvetica-Bold").fontSize(24).fillColor(C.orange).text("Bharat BizMart", X, 30, { width: W, align: "center" });
      }
      doc.font("Helvetica-Bold").fontSize(12).fillColor(C.ink).text(COMPANY.name, X, 76, { width: W, align: "center" });
      doc.font("Helvetica-Bold").fontSize(9.5).fillColor(C.text).text(COMPANY.unit, X, 91, { width: W, align: "center" });
      doc.font("Helvetica").fontSize(8.2).fillColor(C.muted).text(COMPANY.address, X, 105, { width: W, align: "center" });
      doc.font("Helvetica").fontSize(8.2).fillColor(C.navy).text(COMPANY.contact, X, 117, { width: W, align: "center" });
      doc.moveTo(X, 136).lineTo(X + W, 136).lineWidth(1.4).strokeColor(C.orange).stroke();
      doc.moveTo(X, 139).lineTo(X + W, 139).lineWidth(0.5).strokeColor(C.navy).stroke();

      // ── Title band ──
      let y = 152;
      doc.rect(X, y, W, 38).fill(C.navy);
      doc.rect(X, y, 4, 38).fill(C.orange);
      doc.font("Helvetica-Bold").fontSize(15).fillColor("#ffffff").text("SALARY SLIP", X + 16, y + 8, { characterSpacing: 1.5 });
      doc.font("Helvetica").fontSize(9).fillColor("#c9d4e6").text(`Pay period: ${monthLabel}`, X + 16, y + 25);
      doc.font("Helvetica").fontSize(8.5).fillColor("#c9d4e6").text("Slip No.", X + W - 200, y + 8, { width: 186, align: "right" });
      doc.font("Helvetica-Bold").fontSize(9.5).fillColor("#ffffff").text(slip.slipNumber, X + W - 200, y + 20, { width: 186, align: "right" });

      // ── Employee details ──
      y += 50;
      const rows = [
        [["Employee Name", user.name], ["Date of Joining", fmtDate(user.doj)]],
        [["Employee Code", orDash(user.empCode)], ["PAN", orDash(user.pan)]],
        [["Designation", orDash(user.designation)], ["Bank A/c No.", orDash(maskAccount(user.bankAccount))]],
        [["Department", orDash(user.department)], ["Paid On", fmtDate(slip.paidAt)]],
        [["Email", user.email], ["Pay Period", monthLabel]],
      ];
      const rowH = 21;
      const boxH = 26 + rows.length * rowH + 6;
      doc.roundedRect(X, y, W, boxH, 6).lineWidth(0.8).strokeColor(C.line).stroke();
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor(C.orange).text("EMPLOYEE DETAILS", X + 14, y + 10, { characterSpacing: 1 });
      const half = W / 2;
      rows.forEach((row, i) => {
        const ry = y + 26 + i * rowH;
        if (i % 2 === 0) doc.rect(X + 1, ry - 4, W - 2, rowH).fill(C.soft);
        row.forEach(([label, value], col) => {
          const cx = X + 14 + col * half;
          doc.font("Helvetica").fontSize(8.6).fillColor(C.muted).text(label, cx, ry + 2, { width: 110 });
          // Long values (an email) shrink to stay on one line.
          const valueW = half - 130;
          let size = 9;
          doc.font("Helvetica-Bold");
          while (size > 6.5 && doc.fontSize(size).widthOfString(String(value)) > valueW) size -= 0.25;
          doc.fontSize(size).fillColor(C.ink).text(String(value), cx + 112, ry + 2 + (9 - size) / 2, { width: valueW, lineBreak: false });
        });
      });

      // ── Earnings | Deductions ──
      y += boxH + 16;
      const earnings = [
        ["Basic Salary", slip.basicSalary],
        ["Home Allowance", slip.homeAllowance],
        ["Travel Allowance", slip.travelAllowance],
        ["Other Allowance", slip.otherAllowance],
      ];
      const deductionsList = [
        ["Provident Fund (PF)", slip.pf],
        [`Leave Deduction (${leaves} day${leaves === 1 ? "" : "s"})`, slip.leaveDeduction || 0],
        ["Other Deductions", slip.deductions],
      ];
      const lineCount = Math.max(earnings.length, deductionsList.length);
      const headH = 24;
      const lineH = 22;
      const totalH = 26;
      const tableH = headH + lineCount * lineH + totalH;
      const colW = W / 2;
      const amountW = 92;

      doc.rect(X, y, W, headH).fill(C.navy);
      [["EARNINGS", 0], ["DEDUCTIONS", colW]].forEach(([title, off]) => {
        doc.font("Helvetica-Bold").fontSize(8.6).fillColor("#ffffff").text(title, X + off + 12, y + 8, { characterSpacing: 0.8 });
        doc.text("AMOUNT (Rs.)", X + off + colW - amountW - 12, y + 8, { width: amountW, align: "right", characterSpacing: 0.4 });
      });
      for (let i = 0; i < lineCount; i++) {
        const ly = y + headH + i * lineH;
        if (i % 2 === 1) doc.rect(X, ly, W, lineH).fill(C.soft);
        [[earnings[i], 0], [deductionsList[i], colW]].forEach(([item, off]) => {
          if (!item) return;
          doc.font("Helvetica").fontSize(9.2).fillColor(C.text).text(item[0], X + off + 12, ly + 7, { width: colW - amountW - 30 });
          doc.font("Helvetica").fontSize(9.2).fillColor(C.ink).text(formatAmount(item[1]), X + off + colW - amountW - 12, ly + 7, { width: amountW, align: "right" });
        });
      }
      const ty = y + headH + lineCount * lineH;
      doc.rect(X, ty, W, totalH).fill(C.warm);
      [["Gross Earnings", totalEarnings, 0], ["Total Deductions", totalDeductions, colW]].forEach(([label, value, off]) => {
        doc.font("Helvetica-Bold").fontSize(9.6).fillColor(C.ink).text(label, X + off + 12, ty + 8);
        doc.text(formatAmount(value), X + off + colW - amountW - 12, ty + 8, { width: amountW, align: "right" });
      });
      doc.rect(X, y, W, tableH).lineWidth(0.8).strokeColor(C.line).stroke();
      doc.moveTo(X + colW, y + headH).lineTo(X + colW, y + tableH).lineWidth(0.8).strokeColor(C.line).stroke();
      doc.moveTo(X, ty).lineTo(X + W, ty).lineWidth(0.8).strokeColor(C.line).stroke();

      // ── Net pay ──
      y += tableH + 16;
      const netH = 62;
      doc.roundedRect(X, y, W, netH, 6).fill(C.navy);
      doc.rect(X, y + 6, 4, netH - 12).fill(C.orange);
      doc.font("Helvetica-Bold").fontSize(9).fillColor(C.orange).text("NET PAY (IN HAND)", X + 18, y + 12, { characterSpacing: 1 });
      doc.font("Helvetica").fontSize(8.6).fillColor("#c9d4e6").text(`Gross Earnings ${formatAmount(totalEarnings)}  -  Total Deductions ${formatAmount(totalDeductions)}`, X + 18, y + 27, { width: 300 });
      doc.font("Helvetica-Oblique").fontSize(8.6).fillColor("#ffffff").text(amountInWords(slip.inHand), X + 18, y + 41, { width: 330, lineBreak: false, ellipsis: true });
      doc.font("Helvetica-Bold").fontSize(21).fillColor("#ffffff").text(`Rs. ${formatAmount(slip.inHand)}`, X + W - 210, y + 20, { width: 194, align: "right" });

      // ── Footer ──
      const fy = 772;
      doc.moveTo(X, fy).lineTo(X + W, fy).lineWidth(0.6).strokeColor(C.line).stroke();
      doc.font("Helvetica-Oblique").fontSize(9).fillColor(C.text)
        .text("This is an electronically generated salary slip and does not require a signature.", X, fy + 10, { width: W, align: "center" });
      doc.font("Helvetica").fontSize(7.6).fillColor(C.muted)
        .text(`${COMPANY.name} ${COMPANY.unit}  ·  Private & Confidential`, X, fy + 25, { width: W, align: "center" });
      doc.rect(0, 834, PAGE_W, 2).fill(C.orange);
      doc.rect(0, 836, PAGE_W, 6).fill(C.navy);

      doc.end();
    } catch (error) {
      reject(error);
    }
  });

const SLIP_USER_FIELDS = "name email role empCode designation department doj pan bankAccount";

/** GET /api/salary/slips?month=YYYY-MM&userId= — paid slips (HR / super admin). */
exports.listSlips = async (req, res) => {
  try {
    const filter = {};
    if (/^\d{4}-\d{2}$/.test(String(req.query.month || ""))) filter.salaryMonth = req.query.month;
    if (req.query.userId) {
      if (!mongoose.isValidObjectId(req.query.userId)) return res.json({ slips: [] });
      filter.userId = req.query.userId;
    }
    const slips = await SalarySlip.find(filter).sort({ paidAt: -1 }).limit(1000).select("-__v").lean();
    return res.json({ slips });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to load salary slips" });
  }
};

/** GET /api/salary/slips/:id/pdf — the slip PDF again (HR / super admin, or the employee's own). */
exports.downloadSlip = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Slip not found" });
    const slip = await SalarySlip.findById(req.params.id).lean();
    if (!slip) return res.status(404).json({ message: "Slip not found" });
    const isOwn = String(slip.userId) === String(req.user.id);
    if (!isOwn && !["admin", "hr"].includes(req.user.role)) return res.status(403).json({ message: "Access denied" });
    const user = (await User.findById(slip.userId).select(SLIP_USER_FIELDS).lean()) || { name: "Former employee", email: "" };
    const pdf = await generateSalarySlipPdf({ user, slip });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `${req.query.inline === "1" ? "inline" : "attachment"}; filename="SalarySlip-${String(slip.salaryMonth).replace(/[^a-z0-9-_]/gi, "-")}-${String(user.name).replace(/[^a-z0-9]+/gi, "-")}.pdf"`);
    return res.end(pdf);
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to build the slip" });
  }
};

exports.paySalary = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select(SLIP_USER_FIELDS);

    if (!user || user.role === "admin") {
      return res.status(404).json({ message: "Regular user not found" });
    }

    const salaryMonth = String(req.body.salaryMonth || "").trim();
    const basicSalary = parseMoney(req.body.basicSalary);
    const homeAllowance = parseMoney(req.body.homeAllowance);
    const travelAllowance = parseMoney(req.body.travelAllowance);
    const otherAllowance = parseMoney(req.body.otherAllowance);
    const leaves = Math.max(0, Number(req.body.leaves) || 0);
    const pf = parseMoney(req.body.pf);
    const deductions = parseMoney(req.body.deductions);

    if (!salaryMonth) {
      return res.status(400).json({ message: "Salary month is required" });
    }

    if (basicSalary <= 0) {
      return res.status(400).json({ message: "Basic salary must be greater than 0" });
    }

    const salaryBreakdown = calculateSalaryBreakdown({
      salaryMonth,
      basicSalary,
      homeAllowance,
      travelAllowance,
      otherAllowance,
      leaves,
      pf,
      deductions,
    });

    const transporter = createTransporter();
    const slipData = {
      userId: user._id.toString(),
      slipNumber: buildSlipNumber(),
      salaryMonth,
      basicSalary,
      homeAllowance,
      travelAllowance,
      otherAllowance,
      leaves: salaryBreakdown.normalizedLeaves,
      leaveDeduction: salaryBreakdown.leaveDeduction,
      pf,
      deductions,
      inHand: salaryBreakdown.inHand,
      paidAt: new Date(),
      emailedAt: new Date(),
    };
    const fromName = process.env.SMTP_FROM_NAME || "Bharat Bizmart CRM";
    const fromEmail = process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER;
    const pdfBuffer = await generateSalarySlipPdf({ user, slip: slipData });
    const safeMonth = salaryMonth.replace(/[^a-z0-9-_]/gi, "-");

    await transporter.sendMail({
      from: `"${fromName}" <${fromEmail}>`,
      to: user.email,
      subject: `Salary Slip for ${salaryMonth}`,
      html: `
        <div style="font-family: Arial, sans-serif; padding: 24px; background: #f8fafc; color: #0f172a;">
          <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 18px; padding: 28px;">
            <h2 style="margin: 0 0 10px; color: #0f172a;">Salary Slip Attached</h2>
            <p style="margin: 0; font-size: 14px; line-height: 1.7; color: #475569;">
              Your salary slip for <strong>${salaryMonth}</strong> is attached as a PDF.
            </p>
          </div>
        </div>
      `,
      attachments: [
        {
          filename: `SalarySlip-${safeMonth}.pdf`,
          content: pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    });

    const slip = await SalarySlip.create(slipData);

    // Every paid salary is a company expense — record it automatically.
    // The slip is already paid and emailed, so a failure here is logged, not returned.
    try {
      await Expense.create({
        title: `Salary - ${user.name} (${salaryMonthLabel(salaryMonth)})`,
        category: "Salary",
        amount: slip.inHand,
        expenseDate: slip.paidAt,
        paymentMethod: "Other",
        notes: `Auto-added from salary slip ${slip.slipNumber}${user.empCode ? ` · Emp Code ${user.empCode}` : ""}`,
        createdBy: req.user.id,
        salarySlip: slip._id,
      });
    } catch (expenseError) {
      console.error("Salary paid but the expense entry failed:", expenseError);
    }

    return res.status(201).json({
      message: "Salary slip emailed successfully",
      slip,
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message || "Failed to process salary payment" });
  }
};

exports.getMySalarySlips = async (req, res) => {
  try {
    const slips = await SalarySlip.find({ userId: req.user.id })
      .sort({ paidAt: -1, createdAt: -1 })
      .select("-__v");

    return res.json(slips);
  } catch (error) {
    return res.status(500).json({ message: error.message || "Failed to load salary slips" });
  }
};
