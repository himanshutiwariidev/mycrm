import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  KeyRound, Globe2, Building2, CalendarClock, AlertTriangle, Plus, Download, Search, X, Eye, EyeOff, Copy, Pencil, Trash2,
  ChevronLeft, ChevronRight, ShieldCheck, ExternalLink,
} from "lucide-react";
import { T } from "./shared";

// Credentials (super admin): client logins (with passwords hidden until shown)
// and domain / website renewal details, with what's due soon.

const PAGE_SIZE = 10;
const LINE = "#e8eaf0";
const card = { background: "#fff", border: `1px solid ${LINE}`, borderRadius: 16, boxShadow: "0 1px 2px rgba(15,23,42,.04)" };
const th = { textAlign: "left", padding: "11px 16px", fontSize: 10.5, fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: ".07em", borderBottom: `1px solid ${LINE}`, background: "#fafbfd", whiteSpace: "nowrap" };
const td = { padding: "13px 16px", fontSize: 13, color: T.textPrimary, borderBottom: "1px solid #f1f3f7", verticalAlign: "top" };

const categoryOf = (p) => p.projectCategory || "allProjects";
const credentialsOf = (p) => {
  if (p.credentials?.length) return p.credentials;
  if (p.credentialType || p.userId || p.password) return [{ credentialType: p.credentialType, userId: p.userId, password: p.password }];
  return [];
};
const initials = (name) => String(name || "?").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const daysUntil = (d) => {
  if (!d) return null;
  const t = new Date(d); t.setHours(0, 0, 0, 0);
  const n = new Date(); n.setHours(0, 0, 0, 0);
  return Math.round((t - n) / 86400000);
};
const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const hrefFor = (domain) => (domain ? (/^https?:\/\//i.test(domain) ? domain : `https://${domain}`) : "");

function DueBadge({ date }) {
  const d = daysUntil(date);
  if (d === null) return <span style={{ color: T.textMuted }}>—</span>;
  const [color, bg, text] = d < 0 ? ["#b91c1c", "#fef2f2", `${Math.abs(d)} day${Math.abs(d) === 1 ? "" : "s"} overdue`]
    : d <= 30 ? ["#b45309", "#fffbeb", d === 0 ? "Due today" : `In ${d} day${d === 1 ? "" : "s"}`]
      : ["#15803d", "#f0fdf4", `In ${d} days`];
  return (
    <div>
      <div style={{ fontWeight: 600 }}>{fmt(date)}</div>
      <span style={{ display: "inline-block", marginTop: 4, fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 99, color, background: bg }}>{text}</span>
    </div>
  );
}

function Kpi({ Icon, label, value, color, sub }) {
  return (
    <div style={{ ...card, padding: "14px 16px", display: "flex", alignItems: "center", gap: 12 }}>
      <span style={{ width: 40, height: 40, borderRadius: 11, display: "grid", placeItems: "center", background: `${color}14`, color, flexShrink: 0 }}><Icon size={18} /></span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: T.textMuted }}>{label}</div>
        <div style={{ fontSize: 21, fontWeight: 700, color: T.textPrimary, lineHeight: 1.2 }}>{value}</div>
        {sub && <div style={{ fontSize: 11, color: T.textMuted }}>{sub}</div>}
      </div>
    </div>
  );
}

function IconAction({ Icon, title, onClick, danger }) {
  return (
    <button type="button" title={title} aria-label={title} onClick={onClick}
      style={{ width: 30, height: 30, borderRadius: 8, border: `1px solid ${LINE}`, background: "#fff", display: "grid", placeItems: "center", cursor: "pointer", color: danger ? "#dc2626" : T.textSecondary }}>
      <Icon size={14} />
    </button>
  );
}

function CompanyCell({ p }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
      <span style={{ width: 34, height: 34, borderRadius: 10, display: "grid", placeItems: "center", background: "#eef2f8", color: "#0d2b55", fontWeight: 700, fontSize: 12, flexShrink: 0 }}>{initials(p.companyName)}</span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.companyName || "—"}</div>
        {p.domain ? (
          <a href={hrefFor(p.domain)} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: "#2563eb", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}>
            {p.domain} <ExternalLink size={11} />
          </a>
        ) : <div style={{ fontSize: 12, color: T.textMuted }}>No domain</div>}
      </div>
    </div>
  );
}

export default function CredentialsSection({
  projects, openCreateProject, handleDownloadProjectsCsv, projectDueChartData, setDeleteProject, openEditProject, activeProjectTab, setActiveProjectTab,
}) {
  const tab = activeProjectTab === "domainDetails" ? "domainDetails" : "credentials";
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [revealed, setRevealed] = useState({}); // "rowId:index" -> true

  const credRows = useMemo(() => projects.filter((p) => categoryOf(p) === "credentials"), [projects]);
  const domainRows = useMemo(() => projects.filter((p) => categoryOf(p) === "domainDetails"), [projects]);
  const loginCount = credRows.reduce((n, p) => n + credentialsOf(p).length, 0);

  const renewals = useMemo(() => {
    const due = (projectDueChartData || []).flatMap((b) => (b.projects || []).map((x) => ({ ...x, bucket: b.id })));
    const seen = new Set();
    return due
      .filter((x) => { const k = `${x.type}-${x.name}-${x.date}`; if (seen.has(k)) return false; seen.add(k); return true; })
      .sort((a, b) => new Date(a.date) - new Date(b.date));
  }, [projectDueChartData]);
  const overdueCount = renewals.filter((r) => daysUntil(r.date) < 0).length;
  const dueSoonCount = renewals.length - overdueCount;

  const rows = tab === "credentials" ? credRows : domainRows;
  const q = query.trim().toLowerCase();
  const filtered = q
    ? rows.filter((p) => [p.companyName, p.domain, ...credentialsOf(p).flatMap((c) => [c.credentialType, c.userId])].some((v) => String(v || "").toLowerCase().includes(q)))
    : rows;
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const pageRows = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  const switchTab = (id) => { setActiveProjectTab(id); setPage(1); };
  const copy = async (text, what) => {
    try { await navigator.clipboard.writeText(String(text || "")); toast.success(`${what} copied`); } catch { toast.error("Couldn't copy"); }
  };
  const btn = (primary) => ({
    display: "inline-flex", alignItems: "center", gap: 7, padding: "9px 15px", borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap",
    ...(primary ? { border: "none", background: "#f7931e", color: "#fff" } : { border: `1px solid ${LINE}`, background: "#fff", color: T.textSecondary }),
  });

  return (
    <div className="fade-up" data-credentials-page>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 14, flexWrap: "wrap", marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ width: 44, height: 44, borderRadius: 12, display: "grid", placeItems: "center", background: "#0d2b55", color: "#fbbf72" }}><ShieldCheck size={21} /></span>
          <div>
            <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 21, color: T.textPrimary, margin: 0 }}>Credentials</h2>
            <p style={{ fontSize: 13, color: T.textMuted, margin: "3px 0 0" }}>Client logins, domains and renewals in one place.</p>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" style={btn(false)} onClick={() => handleDownloadProjectsCsv(tab)}><Download size={15} /> Export CSV</button>
          <button type="button" style={btn(true)} onClick={() => openCreateProject(tab)} data-cred-add><Plus size={15} /> {tab === "credentials" ? "Add Credential" : "Add Domain"}</button>
        </div>
      </div>

      {/* KPIs */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12, marginBottom: 16 }}>
        <Kpi Icon={Building2} label="Companies" value={credRows.length} sub="with saved logins" color="#0d2b55" />
        <Kpi Icon={KeyRound} label="Logins" value={loginCount} sub="IDs & passwords" color="#7c3aed" />
        <Kpi Icon={Globe2} label="Domains" value={domainRows.length} sub="being tracked" color="#0891b2" />
        <Kpi Icon={CalendarClock} label="Due in 30 days" value={dueSoonCount} sub="domain / website" color="#d97706" />
        <Kpi Icon={AlertTriangle} label="Overdue" value={overdueCount} sub={overdueCount ? "renew now" : "all clear"} color={overdueCount ? "#dc2626" : "#16a34a"} />
      </div>

      {/* Upcoming renewals */}
      {renewals.length > 0 && (
        <div style={{ ...card, padding: "14px 16px", marginBottom: 16 }} data-cred-renewals>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: 14, color: T.textPrimary, marginBottom: 10 }}>
            <CalendarClock size={16} color="#d97706" /> Upcoming renewals
            <span style={{ fontSize: 12, fontWeight: 500, color: T.textMuted }}>· next 30 days & overdue</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 10 }}>
            {renewals.slice(0, 8).map((r, i) => {
              const d = daysUntil(r.date);
              const late = d < 0;
              return (
                <div key={i} style={{ border: `1px solid ${late ? "#fecaca" : LINE}`, background: late ? "#fff7f7" : "#fff", borderRadius: 12, padding: "10px 12px", display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.name}</div>
                    <div style={{ fontSize: 12, color: T.textMuted, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.type} · {r.domain || "no domain"}</div>
                  </div>
                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: late ? "#b91c1c" : "#b45309" }}>{late ? `${Math.abs(d)}d overdue` : d === 0 ? "Today" : `${d}d left`}</div>
                    <div style={{ fontSize: 11.5, color: T.textMuted }}>{fmt(r.date)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Table card */}
      <div style={card}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "12px 14px", borderBottom: `1px solid ${LINE}` }}>
          <div style={{ display: "flex", gap: 3, background: "#f1f5f9", padding: 3, borderRadius: 10 }} role="tablist">
            {[["credentials", "Credentials", credRows.length, KeyRound], ["domainDetails", "Domain Details", domainRows.length, Globe2]].map(([id, label, count, Icon]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => switchTab(id)} data-cred-tab={id}
                style={{ display: "inline-flex", alignItems: "center", gap: 7, border: "none", borderRadius: 8, padding: "7px 13px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
                  background: tab === id ? "#fff" : "transparent", color: tab === id ? T.textPrimary : T.textSecondary, boxShadow: tab === id ? "0 1px 3px rgba(0,0,0,.08)" : "none" }}>
                <Icon size={14} /> {label}
                <span style={{ fontSize: 11, fontWeight: 700, padding: "1px 7px", borderRadius: 99, background: tab === id ? "#fff4e6" : "#e2e8f0", color: tab === id ? "#c2410c" : T.textSecondary }}>{count}</span>
              </button>
            ))}
          </div>
          <div style={{ position: "relative", flex: "0 1 300px", minWidth: 200 }}>
            <Search size={14} color={T.textMuted} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)" }} />
            <input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder={tab === "credentials" ? "Search company, domain or login ID" : "Search company or domain"}
              style={{ width: "100%", boxSizing: "border-box", border: `1px solid ${LINE}`, borderRadius: 10, padding: "8px 30px 8px 32px", fontFamily: "inherit", fontSize: 13, background: "#fff" }} />
            {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear" style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", border: "none", background: "none", cursor: "pointer", color: T.textMuted, display: "flex" }}><X size={14} /></button>}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div style={{ textAlign: "center", padding: "56px 20px", color: T.textMuted }}>
            {tab === "credentials" ? <KeyRound size={38} strokeWidth={1.3} style={{ margin: "0 auto 10px", display: "block" }} /> : <Globe2 size={38} strokeWidth={1.3} style={{ margin: "0 auto 10px", display: "block" }} />}
            <div style={{ fontSize: 14, fontWeight: 600, color: T.textSecondary }}>{q ? "Nothing matches your search" : tab === "credentials" ? "No credentials saved yet" : "No domains added yet"}</div>
            {!q && <div style={{ fontSize: 12.5, marginTop: 4 }}>Use “{tab === "credentials" ? "Add Credential" : "Add Domain"}” to save the first one.</div>}
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            {tab === "credentials" ? (
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 760 }} data-cred-table>
                <thead><tr><th style={th}>Company</th><th style={th}>Logins</th><th style={{ ...th, textAlign: "right" }}>Actions</th></tr></thead>
                <tbody>
                  {pageRows.map((p) => {
                    const creds = credentialsOf(p);
                    return (
                      <tr key={p._id}>
                        <td style={{ ...td, width: "32%" }}><CompanyCell p={p} /></td>
                        <td style={td}>
                          {creds.length === 0 ? <span style={{ color: T.textMuted }}>No logins saved</span> : (
                            <div style={{ display: "grid", gap: 6 }}>
                              {creds.map((c, i) => {
                                const key = `${p._id}:${i}`;
                                const shown = Boolean(revealed[key]);
                                return (
                                  <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(90px, 140px) minmax(0, 1fr) minmax(0, 1fr)", gap: 10, alignItems: "center", padding: "7px 10px", borderRadius: 10, background: "#f8fafc", border: "1px solid #eef1f6" }} data-cred-login>
                                    <span style={{ fontSize: 11.5, fontWeight: 700, color: "#7c3aed", textTransform: "uppercase", letterSpacing: ".04em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.credentialType || "Login"}</span>
                                    <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                                      <span style={{ fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={c.userId || ""}>{c.userId || "—"}</span>
                                      {c.userId && <button type="button" title="Copy ID" onClick={() => copy(c.userId, "ID")} style={{ border: "none", background: "none", cursor: "pointer", color: T.textMuted, display: "flex", padding: 2 }}><Copy size={13} /></button>}
                                    </span>
                                    <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                                      <span style={{ fontFamily: shown ? "inherit" : "monospace", fontSize: 13, letterSpacing: shown ? 0 : 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} data-cred-password>
                                        {c.password ? (shown ? c.password : "••••••••") : "—"}
                                      </span>
                                      {c.password && (
                                        <>
                                          <button type="button" title={shown ? "Hide password" : "Show password"} onClick={() => setRevealed((r) => ({ ...r, [key]: !shown }))} style={{ border: "none", background: "none", cursor: "pointer", color: T.textMuted, display: "flex", padding: 2 }} data-cred-reveal>
                                            {shown ? <EyeOff size={13} /> : <Eye size={13} />}
                                          </button>
                                          <button type="button" title="Copy password" onClick={() => copy(c.password, "Password")} style={{ border: "none", background: "none", cursor: "pointer", color: T.textMuted, display: "flex", padding: 2 }}><Copy size={13} /></button>
                                        </>
                                      )}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </td>
                        <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap" }}>
                          <div style={{ display: "inline-flex", gap: 6 }}>
                            <IconAction Icon={Pencil} title="Edit" onClick={() => openEditProject(p)} />
                            <IconAction Icon={Trash2} title="Delete" onClick={() => setDeleteProject(p)} danger />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 820 }} data-domain-table>
                <thead><tr><th style={th}>Company</th><th style={th}>Domain renewal</th><th style={th}>Website renewal</th><th style={th}>Ownership</th><th style={{ ...th, textAlign: "right" }}>Actions</th></tr></thead>
                <tbody>
                  {pageRows.map((p) => (
                    <tr key={p._id}>
                      <td style={td}><CompanyCell p={p} /></td>
                      <td style={td}><DueBadge date={p.domainDueDate} /></td>
                      <td style={td}><DueBadge date={p.websiteDueDate} /></td>
                      <td style={td}>
                        {p.domainOwnership ? (
                          <span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 99, color: p.domainOwnership === "Company" ? "#0d2b55" : "#7c3aed", background: p.domainOwnership === "Company" ? "#eef2f8" : "#f3efff" }}>{p.domainOwnership}</span>
                        ) : <span style={{ color: T.textMuted }}>—</span>}
                      </td>
                      <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap" }}>
                        <div style={{ display: "inline-flex", gap: 6 }}>
                          <IconAction Icon={Pencil} title="Edit" onClick={() => openEditProject(p)} />
                          <IconAction Icon={Trash2} title="Delete" onClick={() => setDeleteProject(p)} danger />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {filtered.length > PAGE_SIZE && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "10px 14px", borderTop: `1px solid ${LINE}`, fontSize: 12.5, color: T.textMuted }}>
            <span>Showing {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, filtered.length)} of {filtered.length}</span>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <button type="button" disabled={current <= 1} onClick={() => setPage(current - 1)} style={{ ...btn(false), padding: 7, opacity: current <= 1 ? 0.4 : 1 }} aria-label="Previous page"><ChevronLeft size={14} /></button>
              <span style={{ color: T.textPrimary, fontWeight: 600 }}>{current} / {pages}</span>
              <button type="button" disabled={current >= pages} onClick={() => setPage(current + 1)} style={{ ...btn(false), padding: 7, opacity: current >= pages ? 0.4 : 1 }} aria-label="Next page"><ChevronRight size={14} /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
