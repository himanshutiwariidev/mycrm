import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Star, MessageSquareHeart, Link2, Copy, Plus, RefreshCw, Trash2, Power, Users, Search, X } from "lucide-react";
import API from "../../services/api";
import { ConfirmModal, Modal, T } from "./shared";

// Super admin: create a feedback link for a client, share it in their
// WhatsApp group, and read the star ratings and remarks that come back.

const LINE = "#e8eaf0";
const card = { background: "#fff", border: `1px solid ${LINE}`, borderRadius: 16, boxShadow: "0 1px 2px rgba(15,23,42,.04)" };
const linkUrl = (token) => `${window.location.origin}/feedback/${token}`;
const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const nameOf = (c) => c?.companyName || c?.clientName || "Client";

function Stars({ value, size = 15 }) {
  return (
    <span style={{ display: "inline-flex", gap: 2 }} aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} fill={n <= Math.round(value) ? "#f59e0b" : "none"} color={n <= Math.round(value) ? "#f59e0b" : "#d6dbe3"} />)}
    </span>
  );
}

function WhatsAppIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2zm5.8 14.08c-.24.68-1.42 1.3-1.95 1.34-.5.05-.97.23-3.28-.68-2.78-1.1-4.55-3.95-4.69-4.13-.14-.18-1.12-1.49-1.12-2.85 0-1.35.71-2.02.96-2.29.25-.27.55-.34.73-.34h.52c.17 0 .4-.06.62.48.24.56.8 1.94.87 2.08.07.14.12.3.02.48-.09.18-.14.3-.27.46-.14.16-.29.36-.41.48-.14.14-.28.28-.12.56.16.27.71 1.17 1.52 1.9 1.05.93 1.93 1.22 2.2 1.36.27.14.43.12.59-.07.16-.18.68-.79.86-1.07.18-.27.36-.23.61-.14.25.09 1.59.75 1.86.89.27.14.45.2.52.32.07.11.07.66-.17 1.34z" />
    </svg>
  );
}

const shareText = (link) =>
  `Hello ${link.clientName} team 🙏\n\nWe'd love to hear how we're doing. Please take a minute to rate our services and share your remarks:\n${linkUrl(link.token)}\n\nThank you!\n— Team Bharat Bizmart`;

function CreateLinkModal({ clients, onClose, onCreated }) {
  const [clientId, setClientId] = useState("");
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (clients || []).filter((c) => !s || [c.companyName, c.clientName].some((v) => String(v || "").toLowerCase().includes(s))).slice(0, 200);
  }, [clients, q]);
  const create = async () => {
    if (!clientId || saving) return;
    setSaving(true);
    try {
      const { data } = await API.post("/feedback/links", { clientId });
      toast.success(data.message);
      onCreated(data.link);
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't create the link");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal title="New feedback link" onClose={onClose} width={500}>
      <p style={{ fontSize: 13, color: T.textSecondary, margin: "0 0 12px" }}>Pick the client. You'll get a link to share in their WhatsApp group — anyone with it can leave a rating.</p>
      <div style={{ position: "relative", marginBottom: 10 }}>
        <Search size={14} color={T.textMuted} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)" }} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search client" autoFocus
          style={{ width: "100%", boxSizing: "border-box", border: `1px solid ${LINE}`, borderRadius: 10, padding: "9px 11px 9px 32px", fontSize: 13, fontFamily: "inherit" }} />
      </div>
      <div style={{ maxHeight: 280, overflowY: "auto", border: `1px solid ${LINE}`, borderRadius: 12 }} data-fb-client-list>
        {list.length === 0 ? <div style={{ padding: 16, fontSize: 13, color: T.textMuted }}>No clients found.</div> : list.map((c) => (
          <label key={c._id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderBottom: "1px solid #f1f3f7", cursor: "pointer", background: clientId === c._id ? "#fff8ef" : "#fff" }}>
            <input type="radio" name="fb-client" checked={clientId === c._id} onChange={() => setClientId(c._id)} />
            <span style={{ fontSize: 13, fontWeight: 600, color: T.textPrimary }}>{nameOf(c)}</span>
            {c.companyName && c.clientName && <span style={{ fontSize: 12, color: T.textMuted }}>· {c.clientName}</span>}
          </label>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14 }}>
        <button type="button" onClick={onClose} style={{ padding: "9px 16px", borderRadius: 10, border: `1px solid ${LINE}`, background: "#fff", color: T.textSecondary, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>Cancel</button>
        <button type="button" onClick={create} disabled={!clientId || saving} data-fb-create-confirm
          style={{ padding: "9px 16px", borderRadius: 10, border: "none", background: "#f7931e", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer", opacity: !clientId || saving ? 0.6 : 1, fontFamily: "inherit" }}>
          {saving ? "Creating…" : "Create link"}
        </button>
      </div>
    </Modal>
  );
}

function ShareModal({ link, onClose }) {
  const url = linkUrl(link.token);
  const copy = async (text, what) => {
    try { await navigator.clipboard.writeText(text); toast.success(`${what} copied`); } catch { toast.error("Couldn't copy"); }
  };
  return (
    <Modal title={`Share with ${link.clientName}`} onClose={onClose} width={520}>
      <p style={{ fontSize: 13, color: T.textSecondary, margin: "0 0 12px" }}>Send this link in the client's WhatsApp group. They can rate 1–5 stars and add remarks — no login needed.</p>
      <div style={{ display: "flex", gap: 8, alignItems: "center", padding: "10px 12px", borderRadius: 12, background: "#f8fafc", border: `1px solid ${LINE}` }}>
        <Link2 size={15} color={T.textMuted} />
        <span style={{ flex: 1, minWidth: 0, fontSize: 13, color: T.textPrimary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} data-fb-url>{url}</span>
        <button type="button" onClick={() => copy(url, "Link")} style={{ display: "inline-flex", alignItems: "center", gap: 5, border: `1px solid ${LINE}`, background: "#fff", borderRadius: 8, padding: "6px 10px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", color: T.textSecondary }}>
          <Copy size={13} /> Copy
        </button>
      </div>
      <div style={{ fontSize: 12, fontWeight: 700, color: T.textMuted, margin: "14px 0 6px", textTransform: "uppercase", letterSpacing: ".06em" }}>Message</div>
      <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: 13, color: T.textPrimary, background: "#f8fafc", border: `1px solid ${LINE}`, borderRadius: 12, padding: 12, margin: 0 }}>{shareText(link)}</pre>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14, flexWrap: "wrap" }}>
        <button type="button" onClick={() => copy(shareText(link), "Message")} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 14px", borderRadius: 10, border: `1px solid ${LINE}`, background: "#fff", color: T.textSecondary, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
          <Copy size={14} /> Copy message
        </button>
        <a href={`https://wa.me/?text=${encodeURIComponent(shareText(link))}`} target="_blank" rel="noreferrer" data-fb-whatsapp
          style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "9px 14px", borderRadius: 10, background: "#16a34a", color: "#fff", fontSize: 13, fontWeight: 700, textDecoration: "none" }}>
          <WhatsAppIcon /> Share on WhatsApp
        </a>
      </div>
    </Modal>
  );
}

export default function FeedbackSection({ clients }) {
  const [links, setLinks] = useState([]);
  const [responses, setResponses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [sharing, setSharing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [clientFilter, setClientFilter] = useState("");
  const [ratingFilter, setRatingFilter] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [l, r] = await Promise.all([API.get("/feedback/links"), API.get("/feedback/responses")]);
      setLinks(l.data.links || []);
      setResponses(r.data.responses || []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't load feedback");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const avg = responses.length ? responses.reduce((s, r) => s + r.rating, 0) / responses.length : 0;
  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, count: responses.filter((r) => r.rating === n).length }));
  const happy = responses.length ? Math.round((responses.filter((r) => r.rating >= 4).length / responses.length) * 100) : 0;
  const shown = responses.filter((r) => (!clientFilter || r.client?._id === clientFilter) && (!ratingFilter || r.rating === ratingFilter));
  // Average per service (from per-service ratings), for the current client filter.
  const byService = useMemo(() => {
    const m = new Map();
    responses.filter((r) => !clientFilter || r.client?._id === clientFilter).forEach((r) => (r.serviceRatings || []).forEach((x) => {
      const cur = m.get(x.service) || { service: x.service, sum: 0, count: 0, low: 0 };
      cur.sum += x.rating; cur.count += 1; if (x.rating <= 2) cur.low += 1;
      m.set(x.service, cur);
    }));
    return [...m.values()].map((x) => ({ ...x, avg: x.sum / x.count })).sort((a, b) => a.avg - b.avg);
  }, [responses, clientFilter]);
  const feedbackClients = useMemo(() => {
    const m = new Map();
    responses.forEach((r) => { if (r.client) m.set(r.client._id, r.client.name); });
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [responses]);

  const toggle = async (link) => {
    try {
      const { data } = await API.patch(`/feedback/links/${link._id}`, { active: !link.active });
      toast.success(data.message);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't update");
    }
  };
  const remove = async () => {
    const r = deleting;
    setDeleting(null);
    try {
      const { data } = await API.delete(`/feedback/responses/${r._id}`);
      toast.success(data.message);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't delete");
    }
  };

  const smallBtn = { display: "inline-flex", alignItems: "center", gap: 5, padding: "6px 10px", borderRadius: 8, border: `1px solid ${LINE}`, background: "#fff", color: T.textSecondary, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" };

  return (
    <div className="fade-up" data-feedback-admin>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 14, flexWrap: "wrap", marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ width: 44, height: 44, borderRadius: 12, display: "grid", placeItems: "center", background: "#fff7e6", color: "#f59e0b" }}><MessageSquareHeart size={21} /></span>
          <div>
            <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 21, color: T.textPrimary, margin: 0 }}>Client Feedback</h2>
            <p style={{ fontSize: 13, color: T.textMuted, margin: "3px 0 0" }}>Share a link in the client's WhatsApp group and collect star ratings & remarks.</p>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={load} disabled={loading} style={{ ...smallBtn, padding: "9px 14px", fontSize: 13 }}><RefreshCw size={14} /> Refresh</button>
          <button type="button" onClick={() => setCreating(true)} data-fb-new
            style={{ display: "inline-flex", alignItems: "center", gap: 7, padding: "9px 15px", borderRadius: 10, border: "none", background: "#f7931e", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
            <Plus size={15} /> New feedback link
          </button>
        </div>
      </div>

      {/* Summary */}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.4fr)", gap: 14, marginBottom: 16 }} className="pc-row">
        <div style={{ ...card, padding: 18, display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ textAlign: "center", minWidth: 110 }}>
            <div style={{ fontSize: 38, fontWeight: 800, color: T.textPrimary, lineHeight: 1 }} data-fb-avg>{responses.length ? avg.toFixed(1) : "—"}</div>
            <div style={{ marginTop: 6 }}><Stars value={avg} size={16} /></div>
            <div style={{ fontSize: 12, color: T.textMuted, marginTop: 4 }}>{responses.length} review{responses.length === 1 ? "" : "s"}</div>
          </div>
          <div style={{ flex: 1, display: "grid", gap: 6 }}>
            {dist.map(({ n, count }) => (
              <button key={n} type="button" onClick={() => setRatingFilter(ratingFilter === n ? 0 : n)} title={`Show ${n}-star reviews`}
                style={{ display: "grid", gridTemplateColumns: "28px 1fr 28px", alignItems: "center", gap: 8, border: "none", background: "none", padding: 0, cursor: "pointer", fontFamily: "inherit", opacity: ratingFilter && ratingFilter !== n ? 0.45 : 1 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: T.textSecondary, display: "inline-flex", alignItems: "center", gap: 2 }}>{n}<Star size={11} fill="#f59e0b" color="#f59e0b" /></span>
                <span style={{ height: 8, borderRadius: 99, background: "#f1f3f7", overflow: "hidden" }}><span style={{ display: "block", height: "100%", width: `${responses.length ? (count / responses.length) * 100 : 0}%`, background: n >= 4 ? "#16a34a" : n === 3 ? "#f59e0b" : "#dc2626" }} /></span>
                <span style={{ fontSize: 12, color: T.textMuted, textAlign: "right" }}>{count}</span>
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 12 }}>
          {[
            { label: "Happy clients", value: `${happy}%`, sub: "rated 4★ or 5★", color: "#16a34a" },
            { label: "Active links", value: links.filter((l) => l.active).length, sub: `of ${links.length} created`, color: "#2563eb" },
            { label: "Clients reviewed", value: feedbackClients.length, sub: "gave feedback", color: "#7c3aed" },
          ].map((k) => (
            <div key={k.label} style={{ ...card, padding: "16px 16px" }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: T.textMuted }}>{k.label}</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: k.color, marginTop: 4 }}>{k.value}</div>
              <div style={{ fontSize: 11.5, color: T.textMuted }}>{k.sub}</div>
            </div>
          ))}
        </div>
      </div>

      {byService.length > 0 && (
        <div style={{ ...card, padding: "14px 16px", marginBottom: 16 }} data-fb-by-service>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: T.textPrimary }}>Ratings by service</div>
            <div style={{ fontSize: 12, color: T.textMuted }}>{clientFilter ? feedbackClients.find(([id]) => id === clientFilter)?.[1] : "All clients"} · lowest first</div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }}>
            {byService.map((x) => {
              const tone = x.avg >= 4 ? "#16a34a" : x.avg >= 3 ? "#d97706" : "#dc2626";
              return (
                <div key={x.service} style={{ border: `1px solid ${LINE}`, borderRadius: 12, padding: "10px 12px", display: "flex", alignItems: "center", gap: 12 }} data-fb-service-avg={x.service}>
                  <div style={{ fontSize: 22, fontWeight: 800, color: tone, minWidth: 40 }}>{x.avg.toFixed(1)}</div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: T.textPrimary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{x.service}</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                      <Stars value={x.avg} size={11} />
                      <span style={{ fontSize: 11.5, color: T.textMuted }}>{x.count} rating{x.count === 1 ? "" : "s"}{x.low ? ` · ${x.low} low` : ""}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.5fr) minmax(300px, 1fr)", gap: 16, alignItems: "start" }} className="pc-row">
        {/* Responses */}
        <div style={card}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "12px 16px", borderBottom: `1px solid ${LINE}` }}>
            <div style={{ fontWeight: 700, fontSize: 15, color: T.textPrimary }}>Feedback received <span style={{ fontWeight: 500, fontSize: 12.5, color: T.textMuted }}>· {shown.length}</span></div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              {ratingFilter ? <button type="button" onClick={() => setRatingFilter(0)} style={smallBtn}>{ratingFilter}★ only <X size={12} /></button> : null}
              <select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} style={{ border: `1px solid ${LINE}`, borderRadius: 9, padding: "7px 10px", fontSize: 12.5, fontFamily: "inherit", background: "#fff", maxWidth: 200 }}>
                <option value="">All clients</option>
                {feedbackClients.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </div>
          </div>
          {shown.length === 0 ? (
            <div style={{ textAlign: "center", padding: "50px 20px", color: T.textMuted }}>
              <MessageSquareHeart size={36} strokeWidth={1.3} style={{ margin: "0 auto 8px", display: "block" }} />
              <div style={{ fontSize: 14, fontWeight: 600, color: T.textSecondary }}>{responses.length ? "Nothing matches the filter" : "No feedback yet"}</div>
              {!responses.length && <div style={{ fontSize: 12.5, marginTop: 4 }}>Create a link and share it in a client's WhatsApp group.</div>}
            </div>
          ) : (
            <div style={{ display: "grid" }} data-fb-responses>
              {shown.map((r) => (
                <div key={r._id} style={{ padding: "14px 16px", borderBottom: "1px solid #f1f3f7" }} data-fb-response>
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <Stars value={r.rating} />
                        <span style={{ fontWeight: 700, fontSize: 13.5, color: T.textPrimary }}>{r.client?.name || "Client"}</span>
                      </div>
                      <div style={{ fontSize: 12, color: T.textMuted, marginTop: 3 }}>{r.name ? `by ${r.name} · ` : ""}{fmt(r.createdAt)}</div>
                    </div>
                    <button type="button" onClick={() => setDeleting(r)} title="Delete" aria-label="Delete feedback" style={{ ...smallBtn, padding: 6, color: "#dc2626" }}><Trash2 size={13} /></button>
                  </div>
                  {r.serviceRatings?.length > 0 && (
                    <div style={{ display: "grid", gap: 6, marginTop: 10 }} data-fb-service-ratings>
                      {r.serviceRatings.map((x) => (
                        <div key={x.service} style={{ background: "#f8fafc", border: "1px solid #eef1f5", borderRadius: 10, padding: "8px 10px" }}>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                            <span style={{ fontSize: 12.5, fontWeight: 700, color: T.textPrimary }}>{x.service}</span>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                              <Stars value={x.rating} size={12} />
                              <span style={{ fontSize: 11.5, fontWeight: 700, color: x.rating >= 4 ? "#16a34a" : x.rating === 3 ? "#d97706" : "#dc2626" }}>{x.rating}/5</span>
                            </span>
                          </div>
                          {x.remarks && <div style={{ fontSize: 12.5, color: T.textSecondary, marginTop: 4, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{x.remarks}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                  {!r.serviceRatings?.length && r.services?.length > 0 && (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                      {r.services.map((s) => <span key={s} style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 99, background: "#fff4e6", color: "#c2410c" }}>{s}</span>)}
                    </div>
                  )}
                  {r.remarks ? (
                    <p style={{ fontSize: 13.5, color: T.textPrimary, margin: "8px 0 0", lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{r.remarks}</p>
                  ) : !r.serviceRatings?.some((x) => x.remarks) && <p style={{ fontSize: 12.5, color: T.textMuted, margin: "8px 0 0", fontStyle: "italic" }}>No remarks</p>}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Links */}
        <div style={card}>
          <div style={{ padding: "12px 16px", borderBottom: `1px solid ${LINE}`, fontWeight: 700, fontSize: 15, color: T.textPrimary, display: "flex", alignItems: "center", gap: 7 }}>
            <Link2 size={16} color="#2563eb" /> Feedback links
          </div>
          {links.length === 0 ? (
            <div style={{ padding: 20, fontSize: 13, color: T.textMuted }}>No links yet. Use “New feedback link”.</div>
          ) : (
            <div style={{ display: "grid" }} data-fb-links>
              {links.map((l) => (
                <div key={l._id} style={{ padding: "12px 16px", borderBottom: "1px solid #f1f3f7", opacity: l.active ? 1 : 0.6 }} data-fb-link={l.clientName}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <div style={{ fontWeight: 700, fontSize: 13.5, color: T.textPrimary, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.clientName}</div>
                    <span style={{ fontSize: 10.5, fontWeight: 700, padding: "2px 8px", borderRadius: 99, color: l.active ? "#15803d" : "#64748b", background: l.active ? "#f0fdf4" : "#f1f5f9", flexShrink: 0 }}>{l.active ? "Active" : "Off"}</span>
                  </div>
                  <div style={{ fontSize: 12, color: T.textMuted, marginTop: 3, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <Users size={12} /> {l.responses} response{l.responses === 1 ? "" : "s"}
                    {l.average ? <> · <Stars value={l.average} size={11} /> {l.average}</> : null}
                    {" · "}{fmt(l.createdAt)}
                  </div>
                  <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                    {l.active && <button type="button" onClick={() => setSharing(l)} style={{ ...smallBtn, color: "#15803d", borderColor: "#bbf7d0" }} data-fb-share><WhatsAppIcon size={13} /> Share</button>}
                    {l.active && (
                      <button type="button" style={smallBtn} onClick={async () => { try { await navigator.clipboard.writeText(linkUrl(l.token)); toast.success("Link copied"); } catch { toast.error("Couldn't copy"); } }}>
                        <Copy size={12} /> Copy link
                      </button>
                    )}
                    <button type="button" style={smallBtn} onClick={() => toggle(l)} data-fb-toggle><Power size={12} /> {l.active ? "Turn off" : "Turn on"}</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {creating && <CreateLinkModal clients={clients} onClose={() => setCreating(false)} onCreated={(link) => { setCreating(false); setSharing(link); load(); }} />}
      {sharing && <ShareModal link={sharing} onClose={() => setSharing(null)} />}
      {deleting && <ConfirmModal title="Delete feedback" message={`Delete this ${deleting.rating}-star feedback from ${deleting.client?.name || "the client"}? This can't be undone.`} onConfirm={remove} onClose={() => setDeleting(null)} />}
    </div>
  );
}
