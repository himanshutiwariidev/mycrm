const mongoose = require("mongoose");
const IssuedLetter = require("../models/IssuedLetter");
const User = require("../models/User");
const { generateLetterPdf, LETTER_TYPES } = require("../services/letterPdf");
const { createTransporter } = require("../services/clientService");
const { COMPANY } = require("../utils/company");

const SALUTATIONS = ["Mr.", "Ms.", "Mrs.", ""];
const TEXT_FIELDS = [
  "salutation", "name", "email", "address", "designation", "department",
  "joiningDate", "relievingDate", "startDate", "endDate", "acceptBy",
  "workingHours", "workLocation", "reportingTo", "noticePeriod", "responsibilities", "notes",
];
const NUMBER_FIELDS = ["monthlySalary", "probationMonths", "stipend"];
const REQUIRED = {
  offer: [["designation", "Designation"], ["joiningDate", "Date of joining"]],
  relieving: [["designation", "Designation"], ["joiningDate", "Date of joining"], ["relievingDate", "Relieving date"]],
  internship_offer: [["designation", "Internship role"], ["startDate", "Start date"], ["endDate", "End date"]],
  internship_completion: [["designation", "Internship role"], ["startDate", "Start date"], ["endDate", "End date"]],
};

/** Clean the posted form into the letter's stored data (or an error message). */
function buildData(body) {
  const type = String(body.type || "");
  if (!LETTER_TYPES[type]) return { error: "Choose the letter type" };
  const data = {};
  TEXT_FIELDS.forEach((k) => {
    const v = body[k];
    // xss-clean escapes "<" in request bodies; the PDF needs the plain text back.
    if (v !== undefined && v !== null && String(v).trim() !== "") data[k] = String(v).replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim().slice(0, k === "responsibilities" || k === "notes" ? 3000 : 300);
  });
  NUMBER_FIELDS.forEach((k) => {
    const n = Number(body[k]);
    if (body[k] !== "" && body[k] !== undefined && Number.isFinite(n) && n >= 0) data[k] = n;
  });
  if (body.duesCleared === false || body.duesCleared === "false") data.duesCleared = false;
  if (!SALUTATIONS.includes(data.salutation || "")) data.salutation = "";
  if (!data.name) return { error: "Enter the person's name" };
  const missing = REQUIRED[type].find(([k]) => !data[k]);
  if (missing) return { error: `${missing[1]} is required` };
  if (data.startDate && data.endDate && new Date(data.endDate) < new Date(data.startDate)) return { error: "End date is before the start date" };
  if (data.joiningDate && data.relievingDate && new Date(data.relievingDate) < new Date(data.joiningDate)) return { error: "Relieving date is before the joining date" };
  if (data.email && !/^\S+@\S+\.\S+$/.test(data.email)) return { error: "Enter a valid email" };
  return { type, data };
}

async function nextRefNo(type) {
  const year = new Date().getFullYear();
  const prefix = `BBM/HR/${LETTER_TYPES[type].code}/${year}/`;
  const count = await IssuedLetter.countDocuments({ refNo: { $regex: `^${prefix.replace(/\//g, "\\/")}` } });
  return `${prefix}${String(count + 1).padStart(4, "0")}`;
}

const fileName = (letter) => `${LETTER_TYPES[letter.type].title.replace(/\s+/g, "-")}-${String(letter.recipientName).replace(/[^a-z0-9]+/gi, "-")}.pdf`;

function sendPdf(res, buffer, name, inline) {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `${inline ? "inline" : "attachment"}; filename="${name}"`);
  res.setHeader("Content-Length", buffer.length);
  return res.end(buffer);
}

async function emailLetter(letter) {
  if (!letter.recipientEmail) {
    const error = new Error("No email address for this person");
    error.statusCode = 400;
    throw error;
  }
  const meta = LETTER_TYPES[letter.type];
  const pdf = await generateLetterPdf(letter);
  const transporter = createTransporter();
  const fromName = process.env.SMTP_FROM_NAME || COMPANY.name;
  const fromEmail = process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER;
  await transporter.sendMail({
    from: `"${fromName}" <${fromEmail}>`,
    to: letter.recipientEmail,
    subject: `${meta.title} - ${COMPANY.name}`,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 24px; background: #f8fafc; color: #0f172a;">
        <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 26px;">
          <p style="margin: 0 0 12px; font-size: 14px;">Dear ${String(letter.recipientName).replace(/</g, "&lt;")},</p>
          <p style="margin: 0 0 12px; font-size: 14px; line-height: 1.7; color: #334155;">Please find attached your <strong>${meta.title}</strong> (Ref. No. ${letter.refNo}).</p>
          <p style="margin: 0; font-size: 14px; line-height: 1.7; color: #334155;">Regards,<br/>HR Team, ${COMPANY.name}</p>
        </div>
      </div>`,
    attachments: [{ filename: fileName(letter), content: pdf, contentType: "application/pdf" }],
  });
  letter.emailedAt = new Date();
  await letter.save();
}

/** POST /api/letters/preview — the PDF for the form as it is, nothing saved. */
exports.previewLetter = async (req, res) => {
  try {
    const built = buildData(req.body);
    if (built.error) return res.status(400).json({ message: built.error });
    const pdf = await generateLetterPdf({ type: built.type, refNo: "PREVIEW", issueDate: req.body.issueDate || new Date(), data: built.data });
    return sendPdf(res, pdf, "preview.pdf", true);
  } catch (error) {
    console.error("Error previewing letter:", error);
    return res.status(500).json({ message: "Couldn't build the preview" });
  }
};

/** POST /api/letters { type, userId?, ...fields, sendEmail? } — issue (save) a letter. */
exports.createLetter = async (req, res) => {
  try {
    const built = buildData(req.body);
    if (built.error) return res.status(400).json({ message: built.error });
    let user = null;
    if (req.body.userId) {
      if (!mongoose.isValidObjectId(req.body.userId)) return res.status(400).json({ message: "Unknown employee" });
      user = await User.findById(req.body.userId).select("_id");
      if (!user) return res.status(400).json({ message: "Unknown employee" });
    }
    const me = await User.findById(req.user.id).select("name").lean();
    let letter;
    for (let attempt = 0; attempt < 3 && !letter; attempt++) {
      try {
        letter = await IssuedLetter.create({
          type: built.type,
          refNo: await nextRefNo(built.type),
          issueDate: req.body.issueDate ? new Date(req.body.issueDate) : new Date(),
          user: user?._id,
          recipientName: built.data.name,
          recipientEmail: built.data.email,
          data: built.data,
          issuedBy: req.user.id,
          issuedByName: me?.name,
        });
      } catch (err) {
        if (err?.code !== 11000) throw err; // ref no. taken at the same moment — try the next one
      }
    }
    if (!letter) return res.status(500).json({ message: "Couldn't number the letter, try again" });

    let emailNote = "";
    if (req.body.sendEmail) {
      try {
        await emailLetter(letter);
        emailNote = ` and emailed to ${letter.recipientEmail}`;
      } catch (err) {
        emailNote = ` (email not sent: ${err.message})`;
      }
    }
    return res.status(201).json({ message: `${LETTER_TYPES[letter.type].title} issued${emailNote}`, letter });
  } catch (error) {
    console.error("Error issuing letter:", error);
    return res.status(500).json({ message: "Couldn't issue the letter" });
  }
};

/** GET /api/letters?type= — issued letters, newest first. */
exports.listLetters = async (req, res) => {
  try {
    const filter = LETTER_TYPES[req.query.type] ? { type: req.query.type } : {};
    const letters = await IssuedLetter.find(filter).sort({ createdAt: -1 }).limit(500).lean();
    return res.json({ letters });
  } catch (error) {
    console.error("Error listing letters:", error);
    return res.status(500).json({ message: "Couldn't load letters" });
  }
};

/** GET /api/letters/:id/pdf — download (or ?inline=1 to view). */
exports.downloadLetter = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Letter not found" });
    const letter = await IssuedLetter.findById(req.params.id);
    if (!letter) return res.status(404).json({ message: "Letter not found" });
    const pdf = await generateLetterPdf(letter);
    return sendPdf(res, pdf, fileName(letter), req.query.inline === "1");
  } catch (error) {
    console.error("Error downloading letter:", error);
    return res.status(500).json({ message: "Couldn't build the PDF" });
  }
};

/** POST /api/letters/:id/email — (re)send it to the person. */
exports.emailLetterById = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Letter not found" });
    const letter = await IssuedLetter.findById(req.params.id);
    if (!letter) return res.status(404).json({ message: "Letter not found" });
    await emailLetter(letter);
    return res.json({ message: `Emailed to ${letter.recipientEmail}`, letter });
  } catch (error) {
    console.error("Error emailing letter:", error);
    return res.status(error.statusCode || 500).json({ message: error.message || "Couldn't send the email" });
  }
};

/** DELETE /api/letters/:id */
exports.deleteLetter = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Letter not found" });
    const letter = await IssuedLetter.findByIdAndDelete(req.params.id);
    if (!letter) return res.status(404).json({ message: "Letter not found" });
    return res.json({ message: "Letter deleted" });
  } catch (error) {
    console.error("Error deleting letter:", error);
    return res.status(500).json({ message: "Couldn't delete the letter" });
  }
};
