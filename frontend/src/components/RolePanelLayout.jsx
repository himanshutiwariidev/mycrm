import React, { useState } from "react";
import { Menu } from "lucide-react";
import logo from "../assets/logo.png";
import { NAV_PALETTE } from "../utils/navColors";
import SaasSidebar from "./SaasSidebar";
import "./RolePanelLayout.css";

/**
 * Sidebar layout shared by the sales person, sales manager and telecaller
 * panels — the same dark left sidebar as the super admin dashboard. On phones
 * the sidebar becomes a ☰ drawer (styles/mobile.css: .m-sidebar etc.).
 *
 * views: [{ id, label, Icon, section? }]; sections: [{ key, label, collapsible? }] (optional);
 * `view` is the open one; `onSelect(id)` opens another. The sidebar is the
 * same SaaS-style one as the super admin console (components/SaasSidebar).
 */
export default function RolePanelLayout({ roleLabel, views, sections, view, onSelect, onLogout, children }) {
  const [navOpen, setNavOpen] = useState(false);
  const current = views.find((v) => v.id === view);
  const userName = localStorage.getItem("userName") || roleLabel;
  const initials = userName.trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  // Group the views (each may name its `section`); colours by position.
  const sectionList = (sections && sections.length ? sections : [{ key: "main", label: "Menu", collapsible: false }]);
  const items = views.map((v, i) => ({ ...v, section: v.section || sectionList[0].key, color: v.color || NAV_PALETTE[i % NAV_PALETTE.length] }));

  return (
    <div className="rpl">
      {navOpen && <div className="m-overlay" onClick={() => setNavOpen(false)} />}
      <SaasSidebar
        logo={logo}
        sections={sectionList}
        items={items}
        activeId={view}
        onSelect={onSelect}
        userName={userName}
        userRole={roleLabel}
        onLogout={onLogout}
        open={navOpen}
        onClose={() => setNavOpen(false)}
      />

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
