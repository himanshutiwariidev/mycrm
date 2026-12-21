import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  BadgeCheck, Briefcase, Building2, CalendarDays, CreditCard, Download, Droplet,
  Eye, EyeOff, Fingerprint, Landmark, Mail, MapPin, Phone, PhoneCall, RotateCw,
  ShieldCheck, Wallet, X,
} from "lucide-react";
import API from "../services/api";
import { uploadedFileUrl } from "../utils/uploads";
import { IdCardView, IdCardDownloadDialog } from "./EmployeeIdCard";

// Top-right corner profile trigger (photo + name + role) shared across ALL
// role panels (Super Admin, HR, Branch Manager, Sales, BSM, Telecaller, Team
// Member). Clicking it opens the user's Profile & ID Card modal.

const INK = "#0f172a";
const MUTED = "#64748b";
const FAINT = "#94a3b8";
const LINE = "#e8eaf0";
const ROLE_LABEL = {
  admin: "Super Admin",
  user: "Team Member",
  hr: "HR",
  sales: "Sales",
  salesmanager: "Branch Manager",
  bsm: "Branch Sales Manager",
  telecaller: "Telecaller",
  manager: "Branch Manager",
};

const card = {
  background: "#fff",
  border: `1px solid ${LINE}`,
  borderRadius: 16,
  boxShadow: "0 1px 2px rgba(15,23,42,.04)",
};

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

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

const mask = (v) => {
  const t = String(v || "").replace(/\s+/g, "");
  if (!t) return "";
  return t.length <= 4 ? t : `${"•".repeat(Math.min(8, t.length - 4))} ${t.slice(-4)}`;
};
const fmtAadhaar = (v) => String(v || "").replace(/\s+/g, "").replace(/(\d{4})(?=\d)/g, "$1 ");
const inr = (v) => `₹${Number(v).toLocaleString("en-IN")}`;

function GroupTitle({ children, right }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, margin: "12px 0 0" }}>
      <span style={{ fontSize: 11, fontWeight: 700, color: "#f7931e", letterSpacing: ".1em", textTransform: "uppercase" }}>
        {children}
      </span>
      {right}
    </div>
  );
}

function Detail({ Icon, label, value, color = "#2563eb", wide = false }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "8px 0",
        borderBottom: "1px solid #f1f3f7",
        minWidth: 0,
        gridColumn: wide ? "1 / -1" : undefined,
      }}
    >
      <span
        style={{
          width: 32,
          height: 32,
          borderRadius: 9,
          display: "grid",
          placeItems: "center",
          background: `${color}14`,
          color,
          flexShrink: 0,
        }}
      >
        <Icon size={16} strokeWidth={2} />
      </span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: FAINT, textTransform: "uppercase", letterSpacing: ".06em" }}>
          {label}
        </div>
        <div
          style={{
            fontSize: 13.5,
            fontWeight: 600,
            color: value ? INK : FAINT,
            marginTop: 2,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: wide ? "normal" : "nowrap",
            lineHeight: 1.4,
          }}
          title={value || ""}
        >
          {value || "Not added"}
        </div>
      </div>
    </div>
  );
}

export default function TopbarProfileButton({ roleLabel }) {
  const [user, setUser] = useState(null);
  const [open, setOpen] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [showPrivate, setShowPrivate] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    let alive = true;
    API.get("/users/me")
      .then(({ data }) => {
        if (alive && data?.user) setUser(data.user);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const displayName = user?.name || localStorage.getItem("userName") || roleLabel || "User";
  const displayRole = roleLabel || ROLE_LABEL[user?.role || localStorage.getItem("role")] || "User";
  const initials = displayName
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const photoUrl = user?.photo ? uploadedFileUrl("user-photos", user.photo) : "";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        title="View My Profile & ID Card"
        data-topbar-profile
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "4px 10px 4px 4px",
          borderRadius: 999,
          border: `1px solid ${hovered ? "#e2e8f0" : "transparent"}`,
          background: hovered ? "#f8fafc" : "transparent",
          cursor: "pointer",
          fontFamily: "inherit",
          textAlign: "left",
          transition: "background .15s, border-color .15s",
        }}
      >
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: "50%",
            overflow: "hidden",
            flexShrink: 0,
            background: "linear-gradient(135deg, #f7931e, #e8590c)",
            display: "grid",
            placeItems: "center",
            boxShadow: "0 2px 10px rgba(247, 147, 30, .28)",
            border: "2px solid #fff",
          }}
        >
          {photoUrl ? (
            <img src={photoUrl} alt={displayName} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          ) : (
            <span style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 13, color: "#fff" }}>
              {initials || "U"}
            </span>
          )}
        </div>
        <div className="rpl-user-text">
          <div style={{ fontSize: 13, fontWeight: 600, color: INK, lineHeight: 1.15 }}>{displayName}</div>
          <div style={{ fontSize: 11, color: FAINT, marginTop: 2 }}>{displayRole}</div>
        </div>
      </button>

      {open &&
        createPortal(
          <div
            onClick={() => setOpen(false)}
            data-profile-modal
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 1200,
              background: "rgba(15, 23, 42, 0.56)",
              backdropFilter: "blur(4px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 16,
            }}
          >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#f8fafc",
              borderRadius: 20,
              width: "min(980px, 100%)",
              maxHeight: "92vh",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              boxShadow: "0 24px 80px rgba(0, 0, 0, .28)",
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                padding: "16px 22px",
                background: "#fff",
                borderBottom: `1px solid ${LINE}`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: "50%",
                    overflow: "hidden",
                    flexShrink: 0,
                    background: "linear-gradient(135deg, #f7931e, #e8590c)",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  {photoUrl ? (
                    <img src={photoUrl} alt={displayName} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                  ) : (
                    <span style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 14, color: "#fff" }}>
                      {initials}
                    </span>
                  )}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 17, color: INK }}>
                    My Profile &amp; ID Card
                  </div>
                  <div style={{ fontSize: 12.5, color: MUTED }}>
                    {[displayName, user?.designation || displayRole, user?.department].filter(Boolean).join(" · ")}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close profile"
                style={{
                  display: "grid",
                  placeItems: "center",
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  border: `1px solid ${LINE}`,
                  background: "#fff",
                  cursor: "pointer",
                  color: MUTED,
                  flexShrink: 0,
                }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: 20, overflowY: "auto", flex: 1 }}>
              <div className="tpb-grid" style={{ display: "grid", gridTemplateColumns: "320px minmax(0, 1fr)", gap: 18, alignItems: "stretch" }}>
                {/* ID Card */}
                <div style={{ ...card, padding: 16, display: "grid", gap: 14, alignContent: "center", justifyItems: "center" }}>
                  {user ? (
                    <div style={{ width: 286, maxWidth: "100%" }}>
                      <IdCardView user={user} flipped={flipped} onFlip={() => setFlipped((f) => !f)} />
                    </div>
                  ) : (
                    <div style={{ width: 286, maxWidth: "100%", aspectRatio: "274 / 445", borderRadius: 20, background: "#f1f5f9" }} />
                  )}
                  <div style={{ display: "flex", gap: 8, width: 286, maxWidth: "100%" }}>
                    <button
                      type="button"
                      onClick={() => setFlipped((f) => !f)}
                      disabled={!user}
                      style={{
                        flex: 1,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                        padding: "9px 10px",
                        borderRadius: 10,
                        border: `1px solid ${LINE}`,
                        background: "#fff",
                        color: "#475569",
                        cursor: "pointer",
                        fontFamily: "inherit",
                        fontSize: 12.5,
                        fontWeight: 600,
                      }}
                    >
                      <RotateCw size={14} /> {flipped ? "Front" : "Back"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDownloading(true)}
                      disabled={!user}
                      style={{
                        flex: 1.4,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                        padding: "9px 10px",
                        borderRadius: 10,
                        border: "none",
                        background: "#0d2b55",
                        color: "#fff",
                        cursor: "pointer",
                        fontFamily: "inherit",
                        fontSize: 12.5,
                        fontWeight: 700,
                      }}
                    >
                      <Download size={14} /> Download
                    </button>
                  </div>
                </div>

                {/* Details */}
                <div style={{ ...card, padding: "18px 22px", minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 6 }}>
                    <div>
                      <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 16, color: INK }}>My Details</div>
                      <div style={{ fontSize: 12.5, color: FAINT, marginTop: 2 }}>As recorded by HR</div>
                    </div>
                    {user && (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: 12,
                          fontWeight: 700,
                          padding: "5px 11px",
                          borderRadius: 99,
                          color: user.isActive === false ? "#b91c1c" : "#15803d",
                          background: user.isActive === false ? "#fef2f2" : "#f0fdf4",
                          border: `1px solid ${user.isActive === false ? "#fecaca" : "#bbf7d0"}`,
                        }}
                      >
                        <ShieldCheck size={13} /> {user.isActive === false ? "Inactive" : "Active employee"}
                      </span>
                    )}
                  </div>

                  <GroupTitle>Work</GroupTitle>
                  <div className="tpb-details" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", columnGap: 24 }}>
                    <Detail Icon={BadgeCheck} label="Employee Code" value={user?.empCode} color="#7c3aed" />
                    <Detail Icon={Briefcase} label="Designation" value={user?.designation || displayRole} color="#f7931e" />
                    <Detail Icon={Building2} label="Department" value={user?.department} color="#0891b2" />
                    <Detail Icon={CalendarDays} label="Date of Joining" value={user?.doj ? `${fmtDate(user.doj)} · ${tenure(user.doj)}` : ""} color="#16a34a" />
                  </div>

                  <GroupTitle>Contact &amp; Personal</GroupTitle>
                  <div className="tpb-details" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", columnGap: 24 }}>
                    <Detail Icon={Mail} label="Email" value={user?.email} color="#2563eb" />
                    <Detail Icon={Phone} label="Phone" value={user?.phone} color="#0d2b55" />
                    <Detail Icon={PhoneCall} label="Emergency Contact" value={user?.emergencyContact} color="#db2777" />
                    <Detail Icon={Droplet} label="Blood Group" value={user?.bloodGroup} color="#dc2626" />
                    <Detail Icon={MapPin} label="Address" value={user?.address} color="#ea580c" wide />
                  </div>

                  <GroupTitle
                    right={
                      user && (
                        <button
                          type="button"
                          onClick={() => setShowPrivate((v) => !v)}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            border: `1px solid ${LINE}`,
                            background: "#fff",
                            borderRadius: 8,
                            padding: "4px 9px",
                            cursor: "pointer",
                            fontFamily: "inherit",
                            fontSize: 11.5,
                            fontWeight: 600,
                            color: MUTED,
                          }}
                        >
                          {showPrivate ? <EyeOff size={13} /> : <Eye size={13} />} {showPrivate ? "Hide" : "Show"}
                        </button>
                      )
                    }
                  >
                    KYC &amp; Bank
                  </GroupTitle>
                  <div className="tpb-details" style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", columnGap: 24 }}>
                    <Detail Icon={Fingerprint} label="Aadhaar No." value={user?.aadhar ? (showPrivate ? fmtAadhaar(user.aadhar) : mask(user.aadhar)) : ""} color="#0f766e" />
                    <Detail Icon={CreditCard} label="PAN" value={user?.pan ? (showPrivate ? user.pan : mask(user.pan)) : ""} color="#7c3aed" />
                    <Detail Icon={Landmark} label="Bank Account No." value={user?.bankAccount ? (showPrivate ? user.bankAccount : mask(user.bankAccount)) : ""} color="#2563eb" />
                    <Detail Icon={Wallet} label="Monthly Salary" value={user?.salary ? (showPrivate ? inr(user.salary) : "₹ ••••••") : ""} color="#16a34a" />
                  </div>

                  <div style={{ marginTop: 14, fontSize: 12, color: FAINT }}>
                    Something wrong or missing? Ask HR to update your profile.
                  </div>
                </div>
              </div>
            </div>
          </div>
          <style>{`
            @media (max-width: 860px) {
              .tpb-grid { grid-template-columns: 1fr !important; }
            }
            @media (max-width: 600px) {
              .tpb-details { grid-template-columns: 1fr !important; }
            }
          `}</style>
        </div>,
        document.body
      )}

      {downloading && user && createPortal(<IdCardDownloadDialog user={user} onClose={() => setDownloading(false)} />, document.body)}
    </>
  );
}
