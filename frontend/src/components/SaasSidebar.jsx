import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, LogOut, Plus } from "lucide-react";
import { vividColor } from "../utils/navColors";

// SaaS-style sidebar for the super admin / HR / manager console: logo,
// grouped collapsible sections, a "Create new" nested dropdown at
// the end of the menu, and the signed-in user with sign-out at the bottom.

const C = {
  bg: "#071637",
  panel: "rgba(255,255,255,0.04)",
  line: "rgba(255,255,255,0.08)",
  text: "#dbe3ef",
  muted: "#8a95a8",
  label: "#7d8aa0",
  hover: "rgba(255,255,255,0.06)",
  active: "rgba(247,147,30,0.14)",
  brand: "#f7931e",
};

const STORAGE_KEY = "crm_sidebar_collapsed_v2";
const loadCollapsed = () => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {}; } catch { return {}; }
};

export default function SaasSidebar({
  logo, glow = false, sections, items, createItems = [], activeId, onSelect, onCreate, userName, userRole, onLogout, open, onClose,
}) {
  const [collapsed, setCollapsed] = useState(loadCollapsed);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(collapsed)); } catch { /* private mode */ }
  }, [collapsed]);

  const grouped = useMemo(() => sections
    .map((s) => ({ ...s, items: items.filter((t) => t.section === s.key) }))
    .filter((s) => s.items.length), [sections, items]);
  const usableCreate = createItems.filter((c) => !c.disabled);
  const initials = String(userName || "U").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  const go = (id) => { onSelect(id); onClose?.(); };
  const create = (id) => { setCreateOpen(false); onCreate(id); onClose?.(); };

  return (
    <aside className={`m-sidebar saas-sb${open ? " is-open" : ""}`} data-saas-sidebar
      style={{ position: "fixed", left: 0, top: 0, bottom: 0, width: 248, background: C.bg, borderRight: `1px solid ${C.line}`, display: "flex", flexDirection: "column", zIndex: 100 }}>
      <style>{`
        .saas-sb button { font-family: inherit; }
        .saas-sb .sb-item { display: flex; align-items: center; gap: 10px; width: 100%; height: 34px; padding: 0 10px; border: none; border-radius: 8px; background: transparent; color: ${C.text}; font-size: 13px; font-weight: 500; text-align: left; cursor: pointer; position: relative; transition: background .14s, color .14s; }
        .saas-sb .sb-item:hover:not(:disabled) { background: ${C.hover}; color: #fff; }
        .saas-sb .sb-item.is-active { background: ${C.active}; color: #fff; font-weight: 600; }
        .saas-sb .sb-item.is-active::before { content: ""; position: absolute; left: -10px; top: 7px; bottom: 7px; width: 3px; border-radius: 0 3px 3px 0; background: ${C.brand}; }
        .saas-sb .sb-item:disabled { opacity: .38; cursor: not-allowed; }
        .saas-sb .sb-group { border: none; background: transparent; width: 100%; display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; border-radius: 7px; cursor: pointer; color: ${C.label}; }
        .saas-sb .sb-group:hover { color: #c3cddc; }
        .saas-sb .sb-create-item { display: flex; align-items: center; gap: 10px; width: 100%; height: 32px; padding: 0 10px; border: none; border-radius: 7px; background: transparent; color: ${C.text}; font-size: 12.5px; cursor: pointer; text-align: left; }
        .saas-sb .sb-create-item:hover { background: ${C.hover}; color: #fff; }
        .saas-sb .sb-scroll { scrollbar-width: thin; scrollbar-color: rgba(255,255,255,.12) transparent; }
        .saas-sb .sb-scroll::-webkit-scrollbar { width: 6px; }
        .saas-sb .sb-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,.12); border-radius: 6px; }
        .saas-sb .sb-icon-btn:hover { background: rgba(220,38,38,.16) !important; color: #fca5a5 !important; }
      `}</style>

      {/* Brand */}
      <div style={{ padding: "18px 16px 14px" }}>
        <img src={logo} alt="Bharat Bizmart" style={{ height: 30, width: "auto", display: "block" }} />
      </div>

      {/* Navigation */}
      <nav className="sb-scroll" style={{ flex: "1 1 0%", minHeight: 0, overflowY: "auto", padding: "4px 10px 14px" }} aria-label="Main menu">
        {grouped.map((section) => {
          const hasActive = section.items.some((t) => t.id === activeId);
          const isCollapsed = section.collapsible !== false && collapsed[section.key] && !hasActive;
          return (
            <div key={section.key} style={{ marginTop: 10 }} data-sb-section={section.key}>
              {section.collapsible === false ? (
                <div style={{ padding: "6px 10px", fontSize: 10.5, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: C.label }}>{section.label}</div>
              ) : (
                <button type="button" className="sb-group" onClick={() => setCollapsed((c) => ({ ...c, [section.key]: !isCollapsed }))} aria-expanded={!isCollapsed}>
                  <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: ".1em", textTransform: "uppercase", color: hasActive ? "#fbbf72" : undefined }}>{section.label}</span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    {isCollapsed && <span style={{ fontSize: 10, color: C.muted, background: C.panel, borderRadius: 99, padding: "0 6px" }}>{section.items.length}</span>}
                    <ChevronDown size={13} style={{ transform: isCollapsed ? "rotate(-90deg)" : "none", transition: "transform .18s" }} />
                  </span>
                </button>
              )}
              {!isCollapsed && (
                <div style={{ display: "grid", gap: 1, marginTop: 2, paddingLeft: 10 }}>
                  {section.items.map(({ id, label, Icon, color, disabled, badge }) => {
                    const active = id === activeId;
                    const iconColor = disabled ? C.muted : vividColor(color || C.brand);
                    return (
                      <button key={id} type="button" className={`sb-item${active ? " is-active" : ""}`} disabled={disabled} onClick={() => go(id)}
                        title={disabled ? "Not available for your role" : undefined} aria-current={active ? "page" : undefined} data-sb-item={id}>
                        {/* Sharp icon; with `glow` only a soft halo behind it (no tight shadow that blurs the edges). */}
                        <Icon size={16} strokeWidth={glow ? 2.3 : 2.1} color={iconColor}
                          style={glow && !disabled ? { filter: `drop-shadow(0 0 6px color-mix(in srgb, ${iconColor} 45%, transparent))` } : undefined} />
                        <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
                        {badge ? <span style={{ fontSize: 10.5, fontWeight: 700, color: "#fff", background: "#dc2626", borderRadius: 99, padding: "0 6px", lineHeight: "17px" }}>{badge}</span> : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Create new — a nested dropdown at the end of the menu */}
        {usableCreate.length > 0 && (
          <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${C.line}` }}>
            <button type="button" className="sb-item" onClick={() => setCreateOpen((v) => !v)} aria-expanded={createOpen} data-sb-create>
              <Plus size={16} strokeWidth={2.4} color="#fbbf72" style={glow ? { filter: "drop-shadow(0 0 6px rgba(251,191,114,.45))" } : undefined} />
              <span style={{ flex: 1, textAlign: "left" }}>Create new</span>
              <ChevronDown size={14} color={C.muted} style={{ transform: createOpen ? "rotate(180deg)" : "none", transition: "transform .18s" }} />
            </button>
            {createOpen && (
              <div style={{ display: "grid", gap: 1, marginTop: 2, marginLeft: 18, paddingLeft: 10, borderLeft: `1px solid ${C.line}` }} data-sb-create-menu>
                {usableCreate.map(({ id, label, Icon, color }) => (
                  <button key={id} type="button" className="sb-create-item" onClick={() => create(id)}>
                    <Icon size={15} color={vividColor(color || C.brand)} style={glow ? { filter: `drop-shadow(0 0 6px color-mix(in srgb, ${vividColor(color || C.brand)} 45%, transparent))` } : undefined} /> {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </nav>

      {/* Signed-in user */}
      <div style={{ padding: 12, borderTop: `1px solid ${C.line}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 8px 8px 10px", borderRadius: 11, background: C.panel, border: `1px solid ${C.line}` }}>
          <span style={{ width: 32, height: 32, borderRadius: "50%", display: "grid", placeItems: "center", background: "#1e3a6b", color: "#fff", fontSize: 12, fontWeight: 700, flexShrink: 0 }}>{initials}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{userName || "Signed in"}</div>
            <div style={{ fontSize: 11, color: C.muted }}>{userRole}</div>
          </div>
          <button type="button" className="sb-icon-btn" onClick={onLogout} title="Sign out" aria-label="Sign out" data-sb-logout
            style={{ width: 30, height: 30, borderRadius: 8, border: "none", background: "transparent", color: C.muted, display: "grid", placeItems: "center", cursor: "pointer", transition: "background .14s, color .14s" }}>
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </aside>
  );
}
