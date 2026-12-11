import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArrowDown, ArrowUp, Copy, Download, Eye, FileBarChart2, ImagePlus, Loader2, Pencil, Plus, Save, Trash2, X, ChevronLeft,
} from "lucide-react";
import API from "../services/api";
import { getAllClients } from "../services/clientApi";
import { uploadedFileUrl, PHOTO_ACCEPT } from "../utils/uploads";
import DateInput from "./DateInput";

// SMO report builder: a team member fills in the client logo, period,
// summary, key numbers and — per platform — page screenshot, insight
// screenshots and numbers; the server renders the branded PDF
// (backend/services/smoReportPdf.js) with a fixed Bharat BizMart closing page.

const PLATFORMS = {
  facebook: { name: "Facebook", color: "#1877F2", metrics: ["Creatives", "Reels", "Videos", "Festive posts", "Followers", "New followers", "Page visits", "Viewers", "Organic views", "Paid views", "Total views", "Content interactions", "Shares", "WhatsApp messages"] },
  instagram: { name: "Instagram", color: "#D62976", metrics: ["Creatives", "Reels", "Videos", "Festive posts", "Followers", "New followers", "Profile visits", "Total views", "Paid views", "Organic views", "Reach", "Content interactions", "WhatsApp messages"] },
  linkedin: { name: "LinkedIn", color: "#0A66C2", metrics: ["Followers", "Creatives", "Reels", "Videos", "Festive posts", "Organic impressions", "Members reached"] },
  youtube: { name: "YouTube", color: "#FF0000", metrics: ["Subscribers", "Views", "Watch time", "Videos", "Shorts"] },
  x: { name: "X (Twitter)", color: "#111827", metrics: ["Followers", "Posts", "Impressions", "Engagements"] },
  google: { name: "Google Business", color: "#34A853", metrics: ["Profile views", "Searches", "Calls", "Direction requests", "Website clicks", "Reviews"] },
  pinterest: { name: "Pinterest", color: "#E60023", metrics: ["Followers", "Pins", "Impressions", "Outbound clicks"] },
  other: { name: "Other", color: "#6366F1", metrics: [] },
};

const card = { background: "#fff", border: "1px solid #e8eaf0", borderRadius: 16, padding: 18, boxShadow: "0 1px 3px rgba(15,23,42,.04)" };
const input = { width: "100%", boxSizing: "border-box", border: "1px solid #e2e6ef", borderRadius: 10, padding: "9px 11px", fontSize: 13, fontFamily: "inherit", background: "#f8f9fc", color: "#0f172a", outline: "none" };
const label = { display: "block", fontSize: 11.5, fontWeight: 600, color: "#64748b", marginBottom: 6 };
const btn = (kind) => ({
  display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 13px", borderRadius: 10, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap",
  ...(kind === "primary" ? { border: "none", color: "#fff", background: "linear-gradient(135deg, #f7931e, #e8590c)" }
    : kind === "danger" ? { border: "1px solid #fecaca", color: "#dc2626", background: "#fff" }
      : { border: "1px solid #e8eaf0", color: "#475569", background: "#fff" }),
});
const iconBtn = { ...btn(), padding: 7 };
const STYLES = <style>{`.spin{animation:smo-spin 1s linear infinite}@keyframes smo-spin{to{transform:rotate(360deg)}}@media(max-width:900px){.smo-two-col{grid-template-columns:minmax(0,1fr)!important}}`}</style>;

const imgUrl = (name) => (name ? uploadedFileUrl("smo-reports", name) : "");
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtDay = (v) => (v ? new Date(v).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");

/** Last full calendar month — the usual reporting period. */
function lastMonthPeriod() {
  const now = new Date();
  return { periodStart: ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)), periodEnd: ymd(new Date(now.getFullYear(), now.getMonth(), 0)) };
}

const newPlatform = (key) => ({
  key, name: "", handle: "", pageScreenshot: "", insightScreenshots: [], highlight: "", notes: "",
  metrics: PLATFORMS[key].metrics.map((l) => ({ label: l, value: "", change: "" })),
});

const blankReport = () => ({
  client: "", clientName: "", title: "Social Media Optimization Report", ...lastMonthPeriod(), logo: "", summary: "",
  highlights: [{ label: "Total views", value: "", change: "" }, { label: "New followers", value: "", change: "" }, { label: "Content interactions", value: "", change: "" }, { label: "Enquiries", value: "", change: "" }],
  platforms: [newPlatform("facebook"), newPlatform("instagram")],
});

/** Saved report → form state (dates as yyyy-mm-dd). */
function toForm(r) {
  return {
    client: r.client || "", clientName: r.clientName || "", title: r.title || "", logo: r.logo || "", summary: r.summary || "",
    periodStart: (r.periodStart || "").slice(0, 10), periodEnd: (r.periodEnd || "").slice(0, 10),
    highlights: (r.highlights || []).map((m) => ({ ...m })),
    platforms: (r.platforms || []).map((p) => ({ ...newPlatform(p.key), ...p, metrics: (p.metrics || []).map((m) => ({ ...m })), insightScreenshots: [...(p.insightScreenshots || [])] })),
  };
}

async function uploadImages(files) {
  const fd = new FormData();
  [...files].forEach((f) => fd.append("images", f));
  const { data } = await API.post("/smo-reports/images", fd);
  return data.images.map((i) => i.filename);
}

async function fetchPdf(id) {
  const { data } = await API.get(`/smo-reports/${id}/pdf`, { responseType: "blob" });
  return URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
}

// ── Image pickers ────────────────────────────────────────────────────────────
function ImageSlot({ value, onChange, title, hint, height = 120, contain }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const pick = async (files) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const [name] = await uploadImages([files[0]]);
      onChange(name);
    } catch (e) {
      toast.error(e.response?.data?.message || "Upload failed");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  };
  return (
    <div>
      {title && <span style={label}>{title}</span>}
      <input ref={ref} type="file" accept={PHOTO_ACCEPT} hidden onChange={(e) => pick(e.target.files)} />
      {value ? (
        <div style={{ position: "relative", height, borderRadius: 12, border: "1px solid #e2e6ef", background: contain ? "#fff" : "#f1f5f9", overflow: "hidden" }}>
          <img src={imgUrl(value)} alt="" style={{ width: "100%", height: "100%", objectFit: contain ? "contain" : "cover", padding: contain ? 10 : 0, boxSizing: "border-box" }} />
          <div style={{ position: "absolute", top: 6, right: 6, display: "flex", gap: 5 }}>
            <button type="button" style={{ ...iconBtn, padding: 5 }} onClick={() => ref.current?.click()} title="Replace">{busy ? <Loader2 size={13} className="spin" /> : <Pencil size={13} />}</button>
            <button type="button" style={{ ...iconBtn, padding: 5, color: "#dc2626" }} onClick={() => onChange("")} title="Remove"><X size={13} /></button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => ref.current?.click()} disabled={busy}
          style={{ width: "100%", height, borderRadius: 12, border: "1.5px dashed #cbd5e1", background: "#f8fafc", color: "#64748b", cursor: "pointer", display: "grid", placeItems: "center", fontFamily: "inherit", fontSize: 12.5 }}>
          <span style={{ display: "grid", justifyItems: "center", gap: 6 }}>
            {busy ? <Loader2 size={20} className="spin" /> : <ImagePlus size={20} />}
            <b style={{ color: "#334155" }}>{busy ? "Uploading…" : "Upload image"}</b>
            {hint && <span style={{ fontSize: 11 }}>{hint}</span>}
          </span>
        </button>
      )}
    </div>
  );
}

function ImageList({ values, onChange, max = 6 }) {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);
  const pick = async (files) => {
    if (!files?.length) return;
    const room = max - values.length;
    if (room <= 0) return;
    setBusy(true);
    try {
      const names = await uploadImages([...files].slice(0, room));
      onChange([...values, ...names]);
    } catch (e) {
      toast.error(e.response?.data?.message || "Upload failed");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  };
  return (
    <div>
      <span style={label}>Insight screenshots <span style={{ fontWeight: 500, color: "#94a3b8" }}>(analytics / Meta Business Suite — up to {max})</span></span>
      <input ref={ref} type="file" accept={PHOTO_ACCEPT} multiple hidden onChange={(e) => pick(e.target.files)} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: 8 }}>
        {values.map((v, i) => (
          <div key={v} style={{ position: "relative", height: 86, borderRadius: 10, overflow: "hidden", border: "1px solid #e2e6ef", background: "#f1f5f9" }}>
            <img src={imgUrl(v)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            <button type="button" style={{ ...iconBtn, padding: 4, position: "absolute", top: 5, right: 5, color: "#dc2626" }} onClick={() => onChange(values.filter((_, j) => j !== i))} title="Remove"><X size={12} /></button>
          </div>
        ))}
        {values.length < max && (
          <button type="button" onClick={() => ref.current?.click()} disabled={busy}
            style={{ height: 86, borderRadius: 10, border: "1.5px dashed #cbd5e1", background: "#f8fafc", color: "#64748b", cursor: "pointer", fontFamily: "inherit", fontSize: 12, display: "grid", placeItems: "center" }}>
            <span style={{ display: "grid", justifyItems: "center", gap: 4 }}>{busy ? <Loader2 size={17} className="spin" /> : <ImagePlus size={17} />}{busy ? "Uploading…" : "Add"}</span>
          </button>
        )}
      </div>
    </div>
  );
}

// ── Numbers table ────────────────────────────────────────────────────────────
function MetricRows({ rows, onChange, max, addLabel = "Add number", notePlaceholder = "+5%" }) {
  const set = (i, k, v) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.5fr) minmax(0,1fr) 92px 32px", gap: 6, fontSize: 11, fontWeight: 600, color: "#94a3b8", marginBottom: 6 }}>
        <span>Label</span><span>Value</span><span title="Small note shown beside the number, e.g. +12% or FB + IG">Note</span><span />
      </div>
      <div style={{ display: "grid", gap: 6 }}>
        {rows.map((r, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.5fr) minmax(0,1fr) 92px 32px", gap: 6 }} data-metric-row>
            <input style={input} value={r.label} maxLength={80} placeholder="e.g. Followers" onChange={(e) => set(i, "label", e.target.value)} />
            <input style={{ ...input, fontWeight: 600 }} value={r.value} maxLength={40} placeholder="e.g. 13,569" onChange={(e) => set(i, "value", e.target.value)} />
            <input style={input} value={r.change} maxLength={20} placeholder={notePlaceholder} onChange={(e) => set(i, "change", e.target.value)} />
            <button type="button" style={{ ...iconBtn, color: "#94a3b8", justifyContent: "center" }} onClick={() => onChange(rows.filter((_, j) => j !== i))} title="Remove row"><Trash2 size={13} /></button>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
        {rows.length < max ? <button type="button" style={btn()} onClick={() => onChange([...rows, { label: "", value: "", change: "" }])}><Plus size={13} /> {addLabel}</button> : <span />}
        <span style={{ fontSize: 11, color: "#94a3b8" }}>Rows without a value are left out of the PDF.</span>
      </div>
    </div>
  );
}

// ── Editor ───────────────────────────────────────────────────────────────────
function Editor({ initial, reportId, onClose, onSaved }) {
  const [form, setForm] = useState(initial);
  const [id, setId] = useState(reportId || null);
  const [clients, setClients] = useState([]);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    getAllClients().then((r) => setClients(r.data.clients || [])).catch(() => setClients([]));
  }, []);

  const update = (patch) => { setForm((f) => ({ ...f, ...patch })); setDirty(true); };
  const setPlatform = (i, patch) => update({ platforms: form.platforms.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const movePlatform = (i, d) => {
    const list = [...form.platforms];
    const [p] = list.splice(i, 1);
    list.splice(i + d, 0, p);
    update({ platforms: list });
  };

  const clientLabel = (c) => c.brandName || c.companyName || c.clientName;
  const chooseClient = (cid) => {
    const c = clients.find((x) => x._id === cid);
    update({ client: cid, clientName: c ? clientLabel(c) : form.clientName });
  };

  const save = async () => {
    if (!form.clientName.trim()) { toast.error("Enter the client / brand name"); return null; }
    if (!form.periodStart || !form.periodEnd) { toast.error("Choose the report period"); return null; }
    setSaving(true);
    try {
      const body = { ...form, client: form.client || null };
      const { data } = id ? await API.put(`/smo-reports/${id}`, body) : await API.post("/smo-reports", body);
      setId(data.report._id);
      setDirty(false);
      onSaved?.();
      return data.report._id;
    } catch (e) {
      toast.error(e.response?.data?.message || "Couldn't save the report");
      return null;
    } finally {
      setSaving(false);
    }
  };

  const saveAndView = async () => {
    // Open the tab now (still inside the click) so pop-up blockers allow it.
    const win = window.open("", "_blank");
    const saved = await save();
    if (!saved) { win?.close(); return; }
    try {
      const url = await fetchPdf(saved);
      if (win) win.location.href = url; else window.location.href = url;
      toast.success("Report saved");
    } catch {
      win?.close();
      toast.error("Couldn't build the PDF");
    }
  };

  const usedKeys = useMemo(() => new Set(form.platforms.map((p) => p.key)), [form.platforms]);

  return (
    <div className="fade-up" style={{ display: "grid", gap: 16 }} data-smo-editor>
      {STYLES}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <button type="button" style={btn()} onClick={() => { if (!dirty || window.confirm("Leave without saving your changes?")) onClose(); }}><ChevronLeft size={15} /> All reports</button>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" style={btn()} onClick={save} disabled={saving} data-smo-save>{saving ? <Loader2 size={14} className="spin" /> : <Save size={14} />} Save</button>
          <button type="button" style={btn("primary")} onClick={saveAndView} disabled={saving} data-smo-view><Eye size={14} /> Save &amp; view PDF</button>
        </div>
      </div>

      {/* Report details */}
      <section style={card}>
        <h3 style={{ fontSize: 15, fontWeight: 700, color: "#0f172a", marginBottom: 14 }}>Report details</h3>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 260px", gap: 18 }} className="smo-two-col">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 12, alignContent: "start" }}>
            <label>
              <span style={label}>Client</span>
              <select style={input} value={form.client} onChange={(e) => chooseClient(e.target.value)} data-smo-client>
                <option value="">— Not in the list / type name —</option>
                {clients.map((c) => <option key={c._id} value={c._id}>{clientLabel(c)}{c.companyName && c.clientName !== clientLabel(c) ? ` · ${c.clientName}` : ""}</option>)}
              </select>
            </label>
            <label>
              <span style={label}>Name on the report *</span>
              <input style={input} value={form.clientName} maxLength={160} placeholder="e.g. GME Snacks" onChange={(e) => update({ clientName: e.target.value })} data-smo-client-name />
            </label>
            <label style={{ gridColumn: "1 / -1" }}>
              <span style={label}>Report title</span>
              <input style={input} value={form.title} maxLength={120} onChange={(e) => update({ title: e.target.value })} />
            </label>
            <label>
              <span style={label}>Period from *</span>
              <DateInput style={input} value={form.periodStart} max={form.periodEnd || undefined} onChange={(e) => update({ periodStart: e.target.value })} data-smo-from />
            </label>
            <label>
              <span style={label}>Period to *</span>
              <DateInput style={input} value={form.periodEnd} min={form.periodStart || undefined} onChange={(e) => update({ periodEnd: e.target.value })} data-smo-to />
            </label>
          </div>
          <ImageSlot title="Client logo" hint="PNG with transparent background looks best" value={form.logo} onChange={(logo) => update({ logo })} height={150} contain />
        </div>
      </section>

      {/* Summary */}
      <section style={card}>
        <h3 style={{ fontSize: 15, fontWeight: 700, color: "#0f172a", marginBottom: 4 }}>Executive summary</h3>
        <p style={{ fontSize: 12, color: "#94a3b8", marginBottom: 14 }}>Shown on page 1: key numbers as cards (first 4 look best), the note as a short line under the platform table.</p>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 18 }} className="smo-two-col">
          <label>
            <span style={label}>Note <span style={{ fontWeight: 500, color: "#94a3b8" }}>(1–2 lines)</span></span>
            <textarea style={{ ...input, minHeight: 110, resize: "vertical", lineHeight: 1.55 }} maxLength={320} value={form.summary}
              placeholder="e.g. Totals are sums of reported platform metrics, not unique people." onChange={(e) => update({ summary: e.target.value })} data-smo-summary />
          </label>
          <div>
            <span style={label}>Key numbers <span style={{ fontWeight: 500, color: "#94a3b8" }}>(up to 8)</span></span>
            <MetricRows rows={form.highlights} max={8} notePlaceholder="FB + IG" onChange={(highlights) => update({ highlights })} />
          </div>
        </div>
      </section>

      {/* Platforms */}
      {form.platforms.map((p, i) => {
        const meta = PLATFORMS[p.key] || PLATFORMS.other;
        return (
          <section key={`${p.key}-${i}`} style={{ ...card, borderTop: `3px solid ${meta.color}` }} data-smo-platform={p.key}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
              <h3 style={{ fontSize: 15, fontWeight: 700, color: "#0f172a", display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 10, height: 10, borderRadius: 99, background: meta.color }} />{p.name || meta.name}
              </h3>
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" style={iconBtn} disabled={i === 0} onClick={() => movePlatform(i, -1)} title="Move up"><ArrowUp size={14} /></button>
                <button type="button" style={iconBtn} disabled={i === form.platforms.length - 1} onClick={() => movePlatform(i, 1)} title="Move down"><ArrowDown size={14} /></button>
                <button type="button" style={btn("danger")} onClick={() => update({ platforms: form.platforms.filter((_, j) => j !== i) })}><Trash2 size={13} /> Remove</button>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.25fr)", gap: 20 }} className="smo-two-col">
              <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <label>
                    <span style={label}>Title in PDF</span>
                    <input style={input} value={p.name} maxLength={40} placeholder={meta.name} onChange={(e) => setPlatform(i, { name: e.target.value })} />
                  </label>
                  <label>
                    <span style={label}>Page name / link</span>
                    <input style={input} value={p.handle} maxLength={120} placeholder="e.g. @brand" onChange={(e) => setPlatform(i, { handle: e.target.value })} />
                  </label>
                </div>
                <ImageSlot title="Page screenshot" hint="Optional: shown in a panel after the insight screenshots" value={p.pageScreenshot} onChange={(v) => setPlatform(i, { pageScreenshot: v })} height={150} />
                <ImageList values={p.insightScreenshots} onChange={(v) => setPlatform(i, { insightScreenshots: v })} />
                <label>
                  <span style={label}>Highlight on page 1 <span style={{ fontWeight: 500, color: "#94a3b8" }}>(optional, one line)</span></span>
                  <input style={input} value={p.highlight || ""} maxLength={160} placeholder="Leave blank to write it from the numbers, e.g. 4.28 lakh views; 651 new followers." onChange={(e) => setPlatform(i, { highlight: e.target.value })} />
                </label>
                <label>
                  <span style={label}>Note under the page <span style={{ fontWeight: 500, color: "#94a3b8" }}>(optional, 1–2 lines)</span></span>
                  <textarea style={{ ...input, minHeight: 76, resize: "vertical" }} maxLength={320} value={p.notes} placeholder="e.g. Views rose 22.9% and reach rose 28.9% this month." onChange={(e) => setPlatform(i, { notes: e.target.value })} />
                </label>
              </div>
              <div>
                <span style={label}>Numbers</span>
                <MetricRows rows={p.metrics} max={32} onChange={(metrics) => setPlatform(i, { metrics })} />
              </div>
            </div>
          </section>
        );
      })}

      <section style={{ ...card, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span style={{ fontSize: 12.5, fontWeight: 600, color: "#64748b", marginRight: 4 }}>Add platform:</span>
        {Object.entries(PLATFORMS).map(([key, meta]) => (
          <button key={key} type="button" style={{ ...btn(), opacity: usedKeys.has(key) && key !== "other" ? 0.45 : 1 }}
            onClick={() => update({ platforms: [...form.platforms, newPlatform(key)] })} disabled={form.platforms.length >= 8} data-smo-add={key}>
            <span style={{ width: 8, height: 8, borderRadius: 99, background: meta.color }} />{meta.name}
          </button>
        ))}
      </section>

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <button type="button" style={btn()} onClick={save} disabled={saving}><Save size={14} /> Save</button>
        <button type="button" style={btn("primary")} onClick={saveAndView} disabled={saving}><Eye size={14} /> Save &amp; view PDF</button>
      </div>
    </div>
  );
}

// ── List ─────────────────────────────────────────────────────────────────────
export default function SmoReports() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // { initial, id }
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data } = await API.get("/smo-reports");
      setReports(data.reports || []);
    } catch {
      toast.error("Couldn't load SMO reports");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const open = async (r, mode) => {
    setBusyId(r._id);
    try {
      const { data } = await API.get(`/smo-reports/${r._id}`);
      if (mode === "copy") {
        // Next period, same layout; numbers and screenshots start empty.
        const f = toForm(data.report);
        const end = new Date(f.periodEnd);
        f.periodStart = ymd(new Date(end.getFullYear(), end.getMonth() + 1, 1));
        f.periodEnd = ymd(new Date(end.getFullYear(), end.getMonth() + 2, 0));
        f.summary = "";
        f.highlights = f.highlights.map((m) => ({ ...m, value: "", change: "" }));
        f.platforms = f.platforms.map((p) => ({ ...p, pageScreenshot: "", insightScreenshots: [], highlight: "", notes: "", metrics: p.metrics.map((m) => ({ ...m, value: "", change: "" })) }));
        setEditing({ initial: f, id: null });
      } else {
        setEditing({ initial: toForm(data.report), id: r._id });
      }
    } catch {
      toast.error("Couldn't open the report");
    } finally {
      setBusyId(null);
    }
  };

  const download = async (r) => {
    setBusyId(r._id);
    try {
      const url = await fetchPdf(r._id);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${r.clientName} SMO Report (${fmtDay(r.periodStart)} - ${fmtDay(r.periodEnd)}).pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      toast.error("Couldn't build the PDF");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (r) => {
    if (!window.confirm(`Delete the SMO report for ${r.clientName} (${fmtDay(r.periodStart)} – ${fmtDay(r.periodEnd)})?`)) return;
    try {
      await API.delete(`/smo-reports/${r._id}`);
      toast.success("Report deleted");
      load();
    } catch (e) {
      toast.error(e.response?.data?.message || "Couldn't delete");
    }
  };

  if (editing) {
    return <Editor initial={editing.initial} reportId={editing.id} onSaved={load} onClose={() => { setEditing(null); load(); }} />;
  }

  return (
    <div className="fade-up" style={{ display: "grid", gap: 16 }} data-smo-list>
      {STYLES}
      <div style={{ ...card, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ width: 42, height: 42, borderRadius: 12, background: "#fff4e6", display: "grid", placeItems: "center" }}><FileBarChart2 size={21} color="#ea580c" /></span>
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#0f172a" }}>Generate Report</div>
            <div style={{ fontSize: 12.5, color: "#64748b" }}>Build a branded social media report for a client and download it as PDF.</div>
          </div>
        </div>
        <button type="button" style={btn("primary")} onClick={() => setEditing({ initial: blankReport(), id: null })} data-smo-new><Plus size={15} /> New report</button>
      </div>

      {loading ? (
        <div style={{ ...card, color: "#94a3b8", fontSize: 13 }}>Loading…</div>
      ) : !reports.length ? (
        <div style={{ ...card, textAlign: "center", padding: 40, color: "#64748b", fontSize: 13 }}>
          No reports yet. Click <b>New report</b> to make the first one.
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(290px, 100%), 1fr))", gap: 14 }}>
          {reports.map((r) => (
            <div key={r._id} style={{ ...card, display: "grid", gap: 12, alignContent: "space-between" }} data-smo-card>
              <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                <span style={{ width: 52, height: 52, borderRadius: 12, border: "1px solid #eef0f5", background: "#fff", display: "grid", placeItems: "center", overflow: "hidden", flexShrink: 0 }}>
                  {r.logo ? <img src={imgUrl(r.logo)} alt="" style={{ maxWidth: "88%", maxHeight: "88%", objectFit: "contain" }} /> : <FileBarChart2 size={20} color="#cbd5e1" />}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14.5, color: "#0f172a", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.clientName}</div>
                  <div style={{ fontSize: 12, color: "#64748b" }}>{fmtDay(r.periodStart)} – {fmtDay(r.periodEnd)}</div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                {(r.platforms || []).map((p, i) => {
                  const meta = PLATFORMS[p.key] || PLATFORMS.other;
                  return <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 600, color: "#334155", background: "#f8fafc", border: "1px solid #eef0f5", borderRadius: 99, padding: "3px 9px" }}><i style={{ width: 6, height: 6, borderRadius: 99, background: meta.color }} />{p.name || meta.name}</span>;
                })}
              </div>
              <div style={{ fontSize: 11.5, color: "#94a3b8" }}>
                Updated {fmtDay(r.updatedAt)}{r.createdBy?.name ? ` · by ${r.createdBy.name}` : ""}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", borderTop: "1px solid #f0f1f6", paddingTop: 12 }}>
                <button type="button" style={btn("primary")} onClick={() => download(r)} disabled={busyId === r._id} data-smo-download>{busyId === r._id ? <Loader2 size={14} className="spin" /> : <Download size={14} />} PDF</button>
                <button type="button" style={btn()} onClick={() => open(r, "edit")} disabled={busyId === r._id}><Pencil size={13} /> Edit</button>
                <button type="button" style={btn()} onClick={() => open(r, "copy")} disabled={busyId === r._id} title="Start next month's report with the same layout"><Copy size={13} /> Next month</button>
                <button type="button" style={{ ...iconBtn, color: "#dc2626", marginLeft: "auto" }} onClick={() => remove(r)} title="Delete"><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
