import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BellRing, Building2, Clock, Phone, PhoneCall, X } from "lucide-react";
import API from "../../services/api";
import { fmtTime } from "./teleUi";

// Follow-up call reminders for the telecaller: a popup 5 minutes before a
// scheduled follow-up, and again 1 minute before. The list is refreshed from
// the server every minute (and whenever the panel's data changes); the timing
// itself runs locally every second, corrected for the server's clock.

const POLL_MS = 60 * 1000;
const FIVE_MIN = 5 * 60 * 1000;
const ONE_MIN = 60 * 1000;
const LATE_GRACE = 60 * 1000; // still show the 1-minute popup up to a minute after it's due
const SEEN_KEY = "tc-followup-alerts";

/** Which reminders were already shown (survives reloads, so they don't repeat). */
function loadSeen() {
  try {
    const raw = JSON.parse(localStorage.getItem(SEEN_KEY) || "{}");
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    return Object.fromEntries(Object.entries(raw).filter(([, at]) => at > cutoff));
  } catch {
    return {};
  }
}
const saveSeen = (seen) => { try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* storage full / blocked */ } };
const alertKey = (lead, stage) => `${lead._id}|${lead.nextFollowUpAt}|${stage}`;

/** A short two-tone chime (silently skipped if the browser blocks audio). */
function chime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [[880, 0], [1175, 0.18]].forEach(([freq, at]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + at);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + at);
      osc.stop(ctx.currentTime + at + 0.4);
    });
    setTimeout(() => ctx.close(), 1000);
  } catch { /* no audio */ }
}

/** Also a system notification when the CRM tab isn't in front (if allowed). */
function systemNotify(lead, stage) {
  try {
    if (typeof Notification === "undefined" || Notification.permission !== "granted" || !document.hidden) return;
    new Notification(`Follow-up call in ${stage === 1 ? "1 minute" : "5 minutes"}`, {
      body: `${lead.name}${lead.company ? ` · ${lead.company}` : ""} — ${lead.phone}`,
      tag: alertKey(lead, stage),
    });
  } catch { /* not supported */ }
}

function fmtCountdown(ms) {
  if (ms <= 0) return "Due now";
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function FollowUpReminder({ refreshKey, onLogCall }) {
  const [leads, setLeads] = useState([]);
  const [queue, setQueue] = useState([]); // [{ lead, stage: 5 | 1 }]
  const [now, setNow] = useState(() => Date.now());
  const offsetRef = useRef(0); // server time − browser time
  const seenRef = useRef(loadSeen());

  const load = useCallback(async () => {
    try {
      const started = Date.now();
      const { data } = await API.get("/telecalling/follow-ups/upcoming");
      if (data?.serverTime) offsetRef.current = new Date(data.serverTime).getTime() - Math.round((started + Date.now()) / 2);
      setLeads(Array.isArray(data?.leads) ? data.leads : []);
    } catch { /* offline or logged out — try again next minute */ }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const id = setInterval(load, POLL_MS);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => { clearTimeout(first); clearInterval(id); window.removeEventListener("focus", onFocus); };
  }, [load, refreshKey]);

  // Ask once for permission to show system notifications (for when the tab is in the background).
  useEffect(() => {
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  }, []);

  // Every second: raise the 5-minute / 1-minute popups that are due.
  useEffect(() => {
    const tick = () => {
      const t = Date.now() + offsetRef.current;
      setNow(t);
      const fresh = [];
      leads.forEach((lead) => {
        const left = new Date(lead.nextFollowUpAt).getTime() - t;
        const seen = seenRef.current;
        let stage = null;
        if (left <= ONE_MIN && left > -LATE_GRACE) stage = 1;
        else if (left <= FIVE_MIN && left > ONE_MIN) stage = 5;
        if (!stage || seen[alertKey(lead, stage)]) return;
        seen[alertKey(lead, stage)] = Date.now();
        if (stage === 1) seen[alertKey(lead, 5)] = seen[alertKey(lead, 5)] || Date.now(); // never show "5 min" after "1 min"
        fresh.push({ lead, stage });
      });
      if (!fresh.length) return;
      saveSeen(seenRef.current);
      fresh.forEach(({ lead, stage }) => systemNotify(lead, stage));
      chime();
      setQueue((q) => {
        // A newer popup for the same lead replaces the older one.
        const ids = new Set(fresh.map((f) => f.lead._id));
        return [...q.filter((x) => !ids.has(x.lead._id)), ...fresh];
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [leads]);

  // Skip a popup whose follow-up was moved, logged or closed meanwhile.
  const live = queue.filter((x) => leads.some((l) => l._id === x.lead._id && l.nextFollowUpAt === x.lead.nextFollowUpAt));
  const current = live[0];
  const dismiss = useCallback(() => setQueue((q) => q.filter((x) => x !== current)), [current]);
  useEffect(() => {
    if (!current) return undefined;
    const onKey = (e) => { if (e.key === "Escape") dismiss(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, dismiss]);

  if (!current) return null;
  const { lead, stage } = current;
  const left = new Date(lead.nextFollowUpAt).getTime() - now;
  const urgent = stage === 1;
  const accent = urgent ? "#dc2626" : "#f7931e";
  const accentSoft = urgent ? "#fef2f2" : "#fff7ed";

  return createPortal(
    <div role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) dismiss(); }} data-followup-overlay
      style={{ position: "fixed", inset: 0, zIndex: 1200, background: "rgba(15,23,42,.45)", backdropFilter: "blur(2px)", display: "grid", placeItems: "center", padding: 16, animation: "fuFade .15s ease-out" }}>
      <style>{`
        @keyframes fuFade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes fuPop { from { opacity: 0; transform: translateY(10px) scale(.97) } to { opacity: 1; transform: none } }
        @keyframes fuRing { 0%,100% { transform: rotate(0) } 10%,30% { transform: rotate(-14deg) } 20%,40% { transform: rotate(14deg) } 50% { transform: rotate(0) } }
        @keyframes fuPulse { 0% { box-shadow: 0 0 0 0 ${accent}55 } 100% { box-shadow: 0 0 0 16px ${accent}00 } }
      `}</style>
      <div role="alertdialog" aria-modal="true" aria-labelledby="fu-title" data-followup-popup={stage}
        style={{ width: "100%", maxWidth: 420, background: "#fff", borderRadius: 20, boxShadow: "0 24px 60px -12px rgba(15,23,42,.35)", overflow: "hidden", animation: "fuPop .2s ease-out", fontFamily: "inherit" }}>
        <div style={{ height: 4, background: accent }} />
        <div style={{ padding: "20px 22px 0", display: "flex", alignItems: "flex-start", gap: 14 }}>
          <span style={{ width: 48, height: 48, borderRadius: 14, background: accentSoft, color: accent, display: "grid", placeItems: "center", flexShrink: 0, animation: "fuPulse 1.4s ease-out infinite" }}>
            <BellRing size={24} strokeWidth={2.1} style={{ animation: "fuRing 1.6s ease-in-out infinite", transformOrigin: "50% 10%" }} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".08em", textTransform: "uppercase", color: accent }}>Follow-up reminder</div>
            <h2 id="fu-title" style={{ fontSize: 18, fontWeight: 800, color: "#0f172a", margin: "3px 0 0", lineHeight: 1.3 }}>
              {left <= 0 ? "Follow-up call is due now" : left <= ONE_MIN ? "Call in 1 minute" : `Call in ${Math.ceil(left / ONE_MIN)} minutes`}
            </h2>
          </div>
          <button type="button" onClick={dismiss} aria-label="Close reminder" style={{ border: "none", background: "#f1f5f9", color: "#64748b", width: 30, height: 30, borderRadius: 9, display: "grid", placeItems: "center", cursor: "pointer", flexShrink: 0 }}>
            <X size={16} />
          </button>
        </div>

        <div style={{ margin: "16px 22px 0", padding: "14px 16px", borderRadius: 14, border: "1px solid #e2e8f0", background: "#f8fafc" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#0f172a", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} data-followup-name>{lead.name}</div>
              {lead.company && <div style={{ fontSize: 12.5, color: "#64748b", display: "flex", alignItems: "center", gap: 5, marginTop: 2 }}><Building2 size={12} />{lead.company}{lead.city ? ` · ${lead.city}` : ""}</div>}
            </div>
            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: accent, fontVariantNumeric: "tabular-nums", lineHeight: 1.1 }} data-followup-countdown>{fmtCountdown(left)}</div>
              <div style={{ fontSize: 11, color: "#64748b", display: "inline-flex", alignItems: "center", gap: 4 }}><Clock size={11} />at {fmtTime(lead.nextFollowUpAt)}</div>
            </div>
          </div>
          <a href={`tel:${lead.phone}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 10, fontSize: 14, fontWeight: 700, color: "#0f172a", textDecoration: "none" }}>
            <Phone size={14} color="#16a34a" />{lead.phone}
          </a>
          {lead.requirement && <div style={{ fontSize: 12.5, color: "#475569", marginTop: 8, lineHeight: 1.5, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{lead.requirement}</div>}
        </div>

        <div style={{ display: "flex", gap: 10, padding: "16px 22px 20px", flexWrap: "wrap" }}>
          <a href={`tel:${lead.phone}`} data-followup-call
            style={{ flex: 1, minWidth: 140, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, height: 42, borderRadius: 11, background: "#16a34a", color: "#fff", fontSize: 14, fontWeight: 700, textDecoration: "none" }}>
            <PhoneCall size={16} />Call now
          </a>
          {onLogCall && (
            <button type="button" data-followup-log onClick={() => { dismiss(); onLogCall(lead); }}
              style={{ flex: 1, minWidth: 140, height: 42, borderRadius: 11, border: "1px solid #e2e8f0", background: "#fff", color: "#0f172a", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
              Log call
            </button>
          )}
        </div>
        {live.length > 1 && (
          <div style={{ padding: "0 22px 16px", marginTop: -6, fontSize: 12, color: "#64748b", textAlign: "center" }}>
            {live.length - 1} more reminder{live.length - 1 === 1 ? "" : "s"} after this
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
