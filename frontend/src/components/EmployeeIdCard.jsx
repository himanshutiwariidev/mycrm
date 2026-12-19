import React, { useEffect, useState } from "react";
import { BadgeCheck, Building2, Droplet, Globe, Mail, RotateCw } from "lucide-react";
import cybertrickLogo from "../assets/cybertrick.png";
import { getWhiteCybertricksLogoUrl } from "../utils/cybertricksWhiteLogo";
import { idCardBackSvg } from "../utils/idCardBackSvg";
import { uploadedFileUrl } from "../utils/uploads";
import { downloadUserIdCard } from "../utils/idCardDownload";
import { Modal, T } from "../pages/sections/shared";
import "../pages/sections/UsersSection.css";

// The employee ID card (front + back), shared by the Users page and each
// employee's own "My ID Card" view, plus the PDF / PNG / JPEG download dialog.

const ROLE_LABELS = { manager: "Branch Manager", hr: "HR", sales: "Sales", salesmanager: "Branch Manager", bsm: "Branch Sales Manager", telecaller: "Telecaller", user: "User", client: "Client", admin: "Admin" };
const idCardRoleLabel = (role) => ROLE_LABELS[role] || role || "";

const getInitials = (name) => (name ? name.trim().split(/\s+/).map((n) => n[0]).join("").toUpperCase().slice(0, 2) : "??");

/** The passport photo (or initials) used on the card and in user lists. */
export function PassportPhoto({ user, className = "cm-id-photo", width, height, radius, darkFrame = false }) {
  const src = user.photo ? uploadedFileUrl("user-photos", user.photo) : "";
  const customStyle = width ? { width, height, borderRadius: radius } : undefined;
  return (
    <div
      className={className}
      style={{
        ...customStyle,
        ...(darkFrame ? { background: "rgba(255,255,255,0.14)", border: "2px solid rgba(255,255,255,0.35)" } : null),
      }}
    >
      {src ? (
        <img src={src} alt={user.name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
      ) : (
        <span style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: width ? Math.round(width * 0.32) : 28, color: darkFrame ? "#fff" : "#0d2b55" }}>
          {getInitials(user.name)}
        </span>
      )}
    </div>
  );
}

/** The white Cybertricks logo for the card front (falls back to the coloured one). */
function useWhiteLogo() {
  const [url, setUrl] = useState(cybertrickLogo);
  useEffect(() => {
    let active = true;
    getWhiteCybertricksLogoUrl().then((u) => { if (active && u) setUrl(u); });
    return () => { active = false; };
  }, []);
  return url;
}

/**
 * The card itself. `flipped` shows the back; `onFlip` toggles it; `menu` is
 * an optional actions menu next to the flip button. Other props (onClick,
 * role, tabIndex, style…) go on the outer card element.
 */
export function IdCardView({ user, flipped = false, onFlip, menu = null, className = "", ...rest }) {
  const whiteLogoUrl = useWhiteLogo();
  const roleLabel = idCardRoleLabel;
  return (
    <div
      className={`cm-id-card${user.isActive === false ? " is-inactive" : ""}${flipped ? " is-flipped" : ""}${className ? ` ${className}` : ""}`}
      {...rest}
    >
      <div className="cm-id-inner">
        {/* Front Side */}
        <div className="cm-id-face cm-id-front">
          {/* Deep-navy curved header with golden/orange wave swoosh */}
          <svg className="cm-id-header-bg" viewBox="0 0 274 176" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id={`cmHdrGold-${user._id}`} x1="0" y1="1" x2="1" y2="0">
                <stop offset="0%" stopColor="#d97706" />
                <stop offset="45%" stopColor="#f59e0b" />
                <stop offset="75%" stopColor="#fde047" />
                <stop offset="100%" stopColor="#f7931e" />
              </linearGradient>
              <linearGradient id={`cmHdrNavy-${user._id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0d2b55" />
                <stop offset="100%" stopColor="#0a2348" />
              </linearGradient>
            </defs>
            <path d="M0,0 L274,0 L274,98 Q205,126 135,128 Q58,130 0,164 Z" fill={`url(#cmHdrGold-${user._id})`} />
            <path d="M0,0 L274,0 L274,76 Q218,120 135,122 Q58,124 0,152 Z" fill={`url(#cmHdrNavy-${user._id})`} />
          </svg>

          <div className="cm-id-top-bar">
            <div className="cm-id-slot" />
            <div className="cm-id-actions" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="cm-id-menu-btn"
                title="Show backside"
                aria-label={`Flip ${user.name} ID card`}
                onClick={onFlip}
              >
                <RotateCw size={14} strokeWidth={2} />
              </button>
              {menu}
            </div>
          </div>

          <div className="cm-id-logo-wrap">
            <img src={whiteLogoUrl} alt="Cybertricks Media Pvt Ltd" className="cm-id-logo" />
          </div>

          <div className="cm-id-photo-wrap">
            <PassportPhoto user={user} />
          </div>

          <div className="cm-id-name" title={user.name}>
            <span className="cm-id-name-text">{user.name}</span>
            {user.isActive === false && <span className="cm-id-inactive-dot" title="Inactive" aria-label="Inactive" />}
          </div>
          <div className="cm-id-pill-wrap">
            <span className="cm-id-pill-line" />
            <span className="cm-id-pill" title={user.designation || roleLabel(user.role)}>
              {user.designation || roleLabel(user.role)}
            </span>
            <span className="cm-id-pill-line" />
          </div>

          <div className="cm-id-divider" />

          <div className="cm-id-details">
            {/* Three short facts side by side, then the email on its own line. */}
            <div className="cm-id-trio">
              <div className="cm-id-stat">
                <span className="cm-id-circle"><BadgeCheck size={13} strokeWidth={2.1} /></span>
                <div className="cm-id-label">Emp Code</div>
                <div className="cm-id-value" title={user.empCode || ""}>{user.empCode || "—"}</div>
              </div>
              <div className="cm-id-stat">
                <span className="cm-id-circle"><Building2 size={13} strokeWidth={2.1} /></span>
                <div className="cm-id-label">Department</div>
                <div className="cm-id-value" title={user.department || roleLabel(user.role)}>{user.department || roleLabel(user.role)}</div>
              </div>
              <div className="cm-id-stat">
                <span className="cm-id-circle"><Droplet size={13} strokeWidth={2.1} /></span>
                <div className="cm-id-label">Blood Group</div>
                <div className="cm-id-value">{user.bloodGroup || "—"}</div>
              </div>
            </div>

            <div className="cm-id-item cm-id-email">
              <span className="cm-id-circle"><Mail size={14} strokeWidth={2.1} /></span>
              <span className="cm-id-email-divider" />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="cm-id-label">Email ID</div>
                <div className="cm-id-value" title={user.email}>{user.email}</div>
              </div>
            </div>
          </div>

          <div className="cm-id-footer">
            <svg className="cm-id-footer-wave" viewBox="0 0 274 56" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id={`cmFtrGold-${user._id}`} x1="0" y1="0.8" x2="1" y2="0.2">
                  <stop offset="0%" stopColor="#f7931e" />
                  <stop offset="25%" stopColor="#fbbf24" />
                  <stop offset="50%" stopColor="#fde047" />
                  <stop offset="75%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#f7931e" />
                </linearGradient>
                <linearGradient id={`cmFtrNavy-${user._id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0d2b55" />
                  <stop offset="100%" stopColor="#0a2348" />
                </linearGradient>
              </defs>
              {/* Smooth silk-ribbon golden wave: wider sweeping wings on left & right */}
              <path d="M0,56 L0,40 C28,12 72,15 137,16 C202,17 244,14 274,0 L274,56 Z" fill={`url(#cmFtrGold-${user._id})`} />
              {/* Deep navy foreground wave with smooth S-curve */}
              <path d="M0,56 L0,49 C26,18 74,18 137,19 C200,20 244,18 274,8 L274,56 Z" fill={`url(#cmFtrNavy-${user._id})`} />
            </svg>
            <Globe size={14} strokeWidth={2} color="#f59e0b" />
            <span style={{ opacity: 0.45 }}>|</span>
            <span>www.cybertricksmedia.com</span>
          </div>
        </div>

        {/* Back Side */}
        <div className="cm-id-face cm-id-back">
          <div className="cm-id-actions" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="cm-id-menu-btn"
              title="Show front"
              aria-label={`Flip ${user.name} ID card to front`}
              onClick={onFlip}
            >
              <RotateCw size={14} strokeWidth={2} />
            </button>
          </div>
          {/* Drawn in code (utils/idCardBackSvg.js); brand logos embedded from idCardBrandLogos.js. */}
          <div className="cm-id-back-img" role="img" aria-label="Bharat BizMart ID card back" dangerouslySetInnerHTML={{ __html: idCardBackSvg(user) }} />
        </div>
      </div>
    </div>
  );
}

/** Choose PDF / PNG / JPEG and download the card (front + back). */
export function IdCardDownloadDialog({ user, onClose }) {
  const [downloadingFormat, setDownloadingFormat] = useState(null);
  const run = async (format) => {
    if (downloadingFormat) return;
    setDownloadingFormat(format);
    try {
      await downloadUserIdCard(user, idCardRoleLabel(user.role), format);
      onClose();
    } finally {
      setDownloadingFormat(null);
    }
  };
  return (
    <Modal title="Download ID Card" onClose={() => !downloadingFormat && onClose()} width={420}>
      <div style={{ fontSize: 13, color: T.textSecondary, marginBottom: 14 }}>
        Choose format for <strong style={{ color: T.textPrimary }}>{user.name}</strong>&apos;s ID Card (HD Front &amp; Back):
      </div>
      <div style={{ display: "grid", gap: 10 }}>
        {[
          { id: "pdf", label: "PDF Document (.pdf)", desc: "Print-ready high-resolution PDF", color: "#dc2626", bg: "#fef2f2", border: "#fecaca" },
          { id: "png", label: "PNG Image (.png)", desc: "Lossless HD image with sharp text", color: "#2563eb", bg: "#eff6ff", border: "#bfdbfe" },
          { id: "jpeg", label: "JPEG Image (.jpg)", desc: "High-quality compressed photo format", color: "#16a34a", bg: "#f0fdf4", border: "#bbf7d0" },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            disabled={Boolean(downloadingFormat)}
            onClick={() => run(opt.id)}
            style={{
              display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12,
              padding: "12px 14px", borderRadius: 12, border: `1.5px solid ${opt.border}`,
              background: opt.bg, cursor: downloadingFormat ? "wait" : "pointer",
              textAlign: "left", fontFamily: "inherit", transition: "transform 0.12s ease",
            }}
          >
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: T.textPrimary }}>{opt.label}</div>
              <div style={{ fontSize: 11.5, color: T.textSecondary, marginTop: 2 }}>{opt.desc}</div>
            </div>
            <span style={{ fontSize: 12, fontWeight: 700, color: opt.color, whiteSpace: "nowrap" }}>
              {downloadingFormat === opt.id ? "Saving…" : "Download →"}
            </span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
