import React, { useEffect, useState } from "react";
import {
  BadgeCheck, Briefcase, Building2, CalendarDays, Download, Droplet, Mail, Phone, PhoneCall, RotateCw, ShieldCheck, NotebookPen, CheckCircle2, Clock3,
  MapPin, Fingerprint, CreditCard, Landmark, Wallet, Eye, EyeOff,
} from "lucide-react";
import API from "../services/api";
import { IdCardView, IdCardDownloadDialog } from "./EmployeeIdCard";
import { todayIST } from "./dailyReportShared";

// Top of an employee's dashboard: a greeting with today's daily-report status,
// their ID card, and their profile details. Flat white cards, no gradients.

const INK = "#0f172a";
const MUTED = "#64748b";
const FAINT = "#94a3b8";
const LINE = "#e8eaf0";
const ROLE_LABEL = { user: "Team Member", hr: "HR", sales: "Sales", salesmanager: "Branch Manager", bsm: "Branch Sales Manager", telecaller: "Telecaller", manager: "Branch Manager" };

const card = { background: "#fff", border: `1px solid ${LINE}`, borderRadius: 16, boxShadow: "0 1px 2px rgba(15,23,42,.04)" };
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** "1 yr 4 mo" since the joining date. */
function tenure(doj) {
  if (!doj) return "";
  const start = new Date(doj);
  const now = new Date();
  let months = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
  if (now.getDate() < start.getDate()) months -= 1;
  if (months < 1) return "Joined this month";
  const y = Math.floor(months / 12);
  const m = months % 12;
  return [y ? `${y} yr${y > 1 ? "s" : ""}` : "", m ? `${m} mo` : ""].filter(Boolean).join(" ");
}

// Aadhaar / PAN / account: only the last 4 characters until "Show" is pressed.
const mask = (v) => {
  const t = String(v || "").replace(/\s+/g, "");
  if (!t) return "";
  return t.length <= 4 ? t : `${"•".repeat(Math.min(8, t.length - 4))} ${t.slice(-4)}`;
};
const fmtAadhaar = (v) => String(v || "").replace(/\s+/g, "").replace(/(\d{4})(?=\d)/g, "$1 ");
const inr = (v) => `₹${Number(v).toLocaleString("en-IN")}`;

function GroupTitle({ children, right }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, margin: "12px 0 0", paddingBottom: 0 }}>
      <span style={{ fontSize: 11, fontWeight: 700, color: "#f7931e", letterSpacing: ".1em", textTransform: "uppercase" }}>{children}</span>
      {right}
    </div>
  );
}

function Detail({ Icon, label, value, color = "#2563eb", wide = false }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 0", borderBottom: `1px solid #f1f3f7`, minWidth: 0, gridColumn: wide ? "1 / -1" : undefined }}>
      <span style={{ width: 32, height: 32, borderRadius: 9, display: "grid", placeItems: "center", background: `${color}14`, color, flexShrink: 0 }}>
        <Icon size={16} strokeWidth={2} />
      </span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: FAINT, textTransform: "uppercase", letterSpacing: ".06em" }}>{label}</div>
        <div style={{ fontSize: 13.5, fontWeight: 600, color: value ? INK : FAINT, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: wide ? "normal" : "nowrap", lineHeight: 1.4 }} title={value || ""}>{value || "Not added"}</div>
      </div>
    </div>
  );
}

export default function EmployeeHome({ onOpenDailyReport }) {
  const [user, setUser] = useState(null);
  const [todayReport, setTodayReport] = useState(undefined); // undefined = loading, null = none
  const [flipped, setFlipped] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [showPrivate, setShowPrivate] = useState(false);

  useEffect(() => {
    let alive = true;
    API.get("/users/me").then(({ data }) => { if (alive) setUser(data.user); }).catch(() => {});
    API.get("/daily-reports/mine")
      .then(({ data }) => { if (alive) setTodayReport((data.reports || []).find((r) => r.date === todayIST()) || null); })
      .catch(() => { if (alive) setTodayReport(null); });
    return () => { alive = false; };
  }, []);

  const firstName = (user?.name || localStorage.getItem("userName") || "").split(" ")[0];
  const dateLine = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const doneTasks = (todayReport?.tasks || []).length;

  // Today's daily-report status: in the greeting on desktop, below the
  // details on phones (so it isn't the first thing on a small screen).
  const reportBox = todayReport === undefined ? null : (
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderRadius: 12, border: `1px solid ${todayReport ? "#bbf7d0" : "#fde68a"}`, background: todayReport ? "#f0fdf4" : "#fffbeb" }} data-today-report>
            {todayReport ? <CheckCircle2 size={20} color="#16a34a" /> : <Clock3 size={20} color="#d97706" />}
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: todayReport ? "#166534" : "#92400e" }}>
                {todayReport ? "Today's report submitted" : "Today's report pending"}
              </div>
              <div style={{ fontSize: 12, color: todayReport ? "#15803d" : "#b45309" }}>
                {todayReport ? `${doneTasks} task${doneTasks === 1 ? "" : "s"} logged` : "Add what you worked on today"}
              </div>
            </div>
            {onOpenDailyReport && (
              <button type="button" onClick={onOpenDailyReport}
                style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 12px", borderRadius: 9, border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 12.5, fontWeight: 700, color: "#fff", background: todayReport ? "#16a34a" : "#f7931e" }}>
                <NotebookPen size={14} /> {todayReport ? "View" : "Add report"}
              </button>
            )}
          </div>
  );

  return (
    <div data-employee-home style={{ display: "grid", gap: 18, marginBottom: 22 }}>
      {/* Greeting + today's report */}
      <div style={{ ...card, padding: "18px 22px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 12.5, color: FAINT, fontWeight: 500 }}>{dateLine}</div>
          <h2 className="eh-greet" style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 22, color: INK, margin: "4px 0 0" }}>
            {greeting()}{firstName ? `, ${firstName}` : ""}
          </h2>
          <div style={{ fontSize: 13, color: MUTED, marginTop: 3 }}>
            {user ? [user.designation || ROLE_LABEL[user.role], user.department].filter(Boolean).join(" · ") : " "}
          </div>
        </div>
        <div className="eh-report-top">{reportBox}</div>
      </div>

      {/* ID card + profile */}
      <div className="eh-row" style={{ display: "grid", gridTemplateColumns: "340px minmax(0, 1fr)", gap: 18, alignItems: "stretch" }}>
        {/* Both boxes stretch to the same height; the card is centred in its box. */}
        <div style={{ ...card, padding: 16, display: "grid", gap: 14, alignContent: "center", justifyItems: "center" }}>
          {user ? (
            <div style={{ width: 306, maxWidth: "100%" }}>
              <IdCardView user={user} flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
            </div>
          ) : (
            <div style={{ width: 306, maxWidth: "100%", aspectRatio: "274 / 445", borderRadius: 20, background: "#f1f5f9" }} />
          )}
          <div style={{ display: "flex", gap: 8, width: 306, maxWidth: "100%" }}>
            <button type="button" onClick={() => setFlipped((f) => !f)} disabled={!user}
              style={{ flex: 1, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "9px 10px", borderRadius: 10, border: `1px solid ${LINE}`, background: "#fff", color: "#475569", cursor: "pointer", fontFamily: "inherit", fontSize: 12.5, fontWeight: 600 }}>
              <RotateCw size={14} /> {flipped ? "Front" : "Back"}
            </button>
            <button type="button" onClick={() => setDownloading(true)} disabled={!user} data-home-id-download
              style={{ flex: 1.4, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "9px 10px", borderRadius: 10, border: "none", background: "#0d2b55", color: "#fff", cursor: "pointer", fontFamily: "inherit", fontSize: 12.5, fontWeight: 700 }}>
              <Download size={14} /> Download
            </button>
          </div>
        </div>

        <div style={{ ...card, padding: "18px 22px", minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 6 }}>
            <div>
              <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 16, color: INK }}>My Details</div>
              <div style={{ fontSize: 12.5, color: FAINT, marginTop: 2 }}>As recorded by HR</div>
            </div>
            {user && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, padding: "5px 11px", borderRadius: 99, color: user.isActive === false ? "#b91c1c" : "#15803d", background: user.isActive === false ? "#fef2f2" : "#f0fdf4", border: `1px solid ${user.isActive === false ? "#fecaca" : "#bbf7d0"}` }}>
                <ShieldCheck size={13} /> {user.isActive === false ? "Inactive" : "Active employee"}
              </span>
            )}
          </div>
          <GroupTitle>Work</GroupTitle>
          <div className="eh-details" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", columnGap: 28 }}>
            <Detail Icon={BadgeCheck} label="Employee Code" value={user?.empCode} color="#7c3aed" />
            <Detail Icon={Briefcase} label="Designation" value={user?.designation || ROLE_LABEL[user?.role]} color="#f7931e" />
            <Detail Icon={Building2} label="Department" value={user?.department} color="#0891b2" />
            <Detail Icon={CalendarDays} label="Date of Joining" value={user?.doj ? `${fmtDate(user.doj)} · ${tenure(user.doj)}` : ""} color="#16a34a" />
          </div>

          <GroupTitle>Contact &amp; Personal</GroupTitle>
          <div className="eh-details" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", columnGap: 28 }}>
            <Detail Icon={Mail} label="Email" value={user?.email} color="#2563eb" />
            <Detail Icon={Phone} label="Phone" value={user?.phone} color="#0d2b55" />
            <Detail Icon={PhoneCall} label="Emergency Contact" value={user?.emergencyContact} color="#db2777" />
            <Detail Icon={Droplet} label="Blood Group" value={user?.bloodGroup} color="#dc2626" />
            <Detail Icon={MapPin} label="Address" value={user?.address} color="#ea580c" wide />
          </div>

          <GroupTitle right={user && (
            <button type="button" onClick={() => setShowPrivate((v) => !v)} data-show-private
              style={{ display: "inline-flex", alignItems: "center", gap: 5, border: `1px solid ${LINE}`, background: "#fff", borderRadius: 8, padding: "4px 9px", cursor: "pointer", fontFamily: "inherit", fontSize: 11.5, fontWeight: 600, color: MUTED }}>
              {showPrivate ? <EyeOff size={13} /> : <Eye size={13} />} {showPrivate ? "Hide" : "Show"}
            </button>
          )}>KYC &amp; Bank</GroupTitle>
          <div className="eh-details" data-kyc style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", columnGap: 28 }}>
            <Detail Icon={Fingerprint} label="Aadhaar No." value={user?.aadhar ? (showPrivate ? fmtAadhaar(user.aadhar) : mask(user.aadhar)) : ""} color="#0f766e" />
            <Detail Icon={CreditCard} label="PAN" value={user?.pan ? (showPrivate ? user.pan : mask(user.pan)) : ""} color="#7c3aed" />
            <Detail Icon={Landmark} label="Bank Account No." value={user?.bankAccount ? (showPrivate ? user.bankAccount : mask(user.bankAccount)) : ""} color="#2563eb" />
            <Detail Icon={Wallet} label="Monthly Salary" value={user?.salary ? (showPrivate ? inr(user.salary) : "₹ ••••••") : ""} color="#16a34a" />
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
            <span style={{ fontSize: 12, color: FAINT }}>Something wrong or missing? Ask HR to update your profile.</span>
          </div>
        </div>
      </div>

      <div className="eh-report-bottom">{reportBox}</div>

      {downloading && user && <IdCardDownloadDialog user={user} onClose={() => setDownloading(false)} />}
      <style>{`
        [data-employee-home] .eh-report-bottom { display: none; }
        @media (max-width: 900px) {
          [data-employee-home] .eh-row { grid-template-columns: 1fr !important; }
        }
        @media (max-width: 768px) {
          [data-employee-home] .eh-report-top { display: none; }
          [data-employee-home] .eh-report-bottom { display: block; }
          [data-employee-home] .eh-report-bottom > div { justify-content: flex-start; }
          [data-employee-home] .eh-greet { font-size: 17px !important; }
        }
        @media (max-width: 560px) {
          [data-employee-home] .eh-details { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
