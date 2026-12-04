import React, { useState } from "react";
import { LogOut, Menu } from "lucide-react";
import logo from "../assets/logo.png";
import { paletteColor } from "../utils/navColors";
import "./RolePanelLayout.css";

/**
 * Sidebar layout shared by the sales person, sales manager and telecaller
 * panels — the same dark left sidebar as the super admin dashboard. On phones
 * the sidebar becomes a ☰ drawer (styles/mobile.css: .m-sidebar etc.).
 *
 * views: [{ id, label, Icon }]; `view` is the open one; `onSelect(id)` opens another.
 */
export default function RolePanelLayout({ roleLabel, views, view, onSelect, onLogout, children }) {
  const [navOpen, setNavOpen] = useState(false);
  const current = views.find((v) => v.id === view);
  const userName = localStorage.getItem("userName") || roleLabel;
  const initials = userName.trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  return (
    <div className="rpl">
      {navOpen && <div className="m-overlay" onClick={() => setNavOpen(false)} />}
      <aside className={`rpl-sidebar m-sidebar${navOpen ? " is-open" : ""}`}>
        <div className="rpl-brand">
          <img src={logo} alt="Bharat Bizmart" />
        </div>
        <nav className="rpl-nav" aria-label={`${roleLabel} sections`} onClick={() => setNavOpen(false)}>
          <div className="rpl-nav-title">Menu</div>
          {views.map(({ id, label, Icon }, i) => (
            <button
              key={id}
              type="button"
              className={`rpl-nav-btn${view === id ? " is-active" : ""}`}
              aria-current={view === id ? "page" : undefined}
              onClick={() => onSelect(id)}
            >
              <span className="rpl-nav-icon" style={{ color: paletteColor(i), "--icon-glow": paletteColor(i) }}><Icon size={17} strokeWidth={2.2} /></span>
              {label}
              {view === id && <span className="rpl-nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="rpl-foot">
          <button type="button" className="rpl-logout" onClick={onLogout}>
            <LogOut size={15} strokeWidth={1.8} /> Sign Out
          </button>
        </div>
      </aside>

      <div className="rpl-content m-content">
        <header className="rpl-topbar m-topbar">
          <button type="button" className="m-menu-btn" aria-label="Open menu" onClick={() => setNavOpen(true)}><Menu size={20} /></button>
          <div className="rpl-title m-topbar-title">
            <h1>{current?.label || roleLabel}</h1>
            <p>{new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</p>
          </div>
          <div className="rpl-user">
            <span className="rpl-avatar">{initials}</span>
            <div className="rpl-user-text">
              <div className="rpl-user-name">{userName}</div>
              <div className="rpl-user-role">{roleLabel}</div>
            </div>
          </div>
        </header>
        <div className="rpl-main">{children}</div>
      </div>
    </div>
  );
}
