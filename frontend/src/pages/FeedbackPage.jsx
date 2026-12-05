import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Star, CheckCircle2, Send } from "lucide-react";
import API from "../services/api";
import logo from "../assets/logo.png";

// Public feedback page (no login) — opened from the link the super admin
// shares in a client's WhatsApp group: a 1–5 star rating for each service
// (e.g. SEO 5★, SMO 2★) with its own remark, an overall rating, remarks and
// an optional name.

const LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];
const INK = "#0f172a";
const MUTED = "#64748b";
const LINE = "#e2e8f0";
const ORANGE = "#f7931e";
const STAR = "#f59e0b";

/** A row of 5 tappable stars. */
function StarPicker({ value, onChange, size = 40, label, testId }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div style={{ display: "flex", gap: size > 30 ? 8 : 4 }} onMouseLeave={() => setHover(0)} role="radiogroup" aria-label={label} data-stars={testId}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = n <= shown;
        return (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? "s" : ""} — ${LABELS[n]}`}
            onClick={() => onChange(value === n && size <= 30 ? 0 : n)} onMouseEnter={() => setHover(n)} data-star={n}
            style={{ border: "none", background: "none", padding: size > 30 ? 4 : 3, cursor: "pointer", transform: on ? "scale(1.06)" : "none", transition: "transform .12s", lineHeight: 0 }}>
            <Star size={size} strokeWidth={1.6} fill={on ? STAR : "none"} color={on ? STAR : "#cbd5e1"} />
          </button>
        );
      })}
    </div>
  );
}

export default function FeedbackPage() {
  const { token } = useParams();
  const [info, setInfo] = useState(null); // { clientName, services }
  const [error, setError] = useState("");
  const [rating, setRating] = useState(0);
  const [svc, setSvc] = useState({}); // { [service]: { rating, remarks } }
  const [remarks, setRemarks] = useState("");
  const [name, setName] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    let alive = true;
    API.get(`/feedback/public/${encodeURIComponent(token)}`)
      .then(({ data }) => { if (alive) setInfo(data); })
      .catch((err) => { if (alive) setError(err.response?.data?.message || "This feedback link could not be opened."); });
    return () => { alive = false; };
  }, [token]);

  const setService = (name, patch) => { setFormError(""); setSvc((m) => ({ ...m, [name]: { ...m[name], ...patch } })); };
  const serviceRatings = (info?.services || [])
    .filter((name) => svc[name]?.rating)
    .map((name) => ({ service: name, rating: svc[name].rating, remarks: svc[name].remarks || "" }));
  const hasServices = info?.services?.length > 0;

  const submit = async (e) => {
    e.preventDefault();
    if (sending) return;
    if (!rating && !serviceRatings.length) {
      setFormError(hasServices ? "Please rate at least one service (or your overall experience)." : "Please choose a star rating.");
      return;
    }
    setFormError("");
    setSending(true);
    try {
      await API.post(`/feedback/public/${encodeURIComponent(token)}`, { rating: rating || undefined, remarks, name, serviceRatings });
      setSent(true);
    } catch (err) {
      setFormError(err.response?.data?.message || "Couldn't send your feedback. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", background: "#f5f6fa", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "32px 16px", fontFamily: "'Inter', system-ui, sans-serif", boxSizing: "border-box" }}>
      <div style={{ width: "100%", maxWidth: 520 }} data-feedback-page>
        <div style={{ textAlign: "center", marginBottom: 18 }}>
          <img src={logo} alt="Bharat Bizmart" style={{ height: 34, width: "auto" }} />
        </div>

        <div style={{ background: "#fff", border: `1px solid ${LINE}`, borderRadius: 18, boxShadow: "0 8px 30px rgba(15,23,42,.06)", overflow: "hidden" }}>
          <div style={{ height: 4, background: ORANGE }} />
          <div style={{ padding: "26px 24px 24px" }}>
            {error ? (
              <div style={{ textAlign: "center", padding: "20px 0" }}>
                <div style={{ fontSize: 17, fontWeight: 700, color: INK }}>Link not available</div>
                <p style={{ fontSize: 14, color: MUTED, marginTop: 8 }}>{error}</p>
              </div>
            ) : !info ? (
              <div style={{ textAlign: "center", color: MUTED, fontSize: 14, padding: "30px 0" }}>Loading…</div>
            ) : sent ? (
              <div style={{ textAlign: "center", padding: "18px 0" }} data-feedback-thanks>
                <CheckCircle2 size={52} color="#16a34a" style={{ margin: "0 auto 12px", display: "block" }} />
                <div style={{ fontSize: 20, fontWeight: 800, color: INK }}>Thank you!</div>
                <p style={{ fontSize: 14, color: MUTED, marginTop: 8, lineHeight: 1.6 }}>Your feedback has been shared with the Bharat Bizmart team. We really appreciate it.</p>
                {rating > 0 && (
                  <div style={{ display: "flex", justifyContent: "center", gap: 4, marginTop: 14 }}>
                    {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={22} fill={n <= rating ? STAR : "none"} color={n <= rating ? STAR : "#cbd5e1"} />)}
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={submit}>
                <div style={{ fontSize: 12, fontWeight: 700, color: ORANGE, letterSpacing: ".1em", textTransform: "uppercase", textAlign: "center" }}>Share your feedback</div>
                <h1 style={{ fontSize: 21, fontWeight: 800, color: INK, textAlign: "center", margin: "8px 0 4px", lineHeight: 1.3 }}>How was your experience with us?</h1>
                <p style={{ fontSize: 14, color: MUTED, textAlign: "center", margin: 0 }}>For <strong style={{ color: INK }}>{info.clientName}</strong></p>

                {/* Per-service ratings */}
                {hasServices && (
                  <div style={{ marginTop: 22 }} data-service-ratings>
                    <div style={{ fontSize: 13, fontWeight: 700, color: INK }}>Rate each service</div>
                    <div style={{ fontSize: 12.5, color: MUTED, marginTop: 2, marginBottom: 10 }}>Give every service its own stars. Skip any you don't want to rate.</div>
                    <div style={{ display: "grid", gap: 10 }}>
                      {info.services.map((name) => {
                        const cur = svc[name] || {};
                        return (
                          <div key={name} data-service-card={name}
                            style={{ border: `1.5px solid ${cur.rating ? "#fcd9a8" : LINE}`, background: cur.rating ? "#fffaf3" : "#fff", borderRadius: 14, padding: "12px 14px", transition: "border-color .15s, background .15s" }}>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: 14, fontWeight: 700, color: INK }}>{name}</div>
                                <div style={{ fontSize: 12, fontWeight: 600, color: cur.rating ? "#b45309" : "#94a3b8", marginTop: 1 }}>{cur.rating ? `${cur.rating} star${cur.rating > 1 ? "s" : ""} · ${LABELS[cur.rating]}` : "Not rated"}</div>
                              </div>
                              <StarPicker value={cur.rating || 0} onChange={(n) => setService(name, { rating: n })} size={26} label={`Rating for ${name}`} testId={name} />
                            </div>
                            {cur.rating > 0 && (
                              <textarea value={cur.remarks || ""} onChange={(e) => setService(name, { remarks: e.target.value })} maxLength={1000} rows={2}
                                placeholder={`Anything about ${name}? (optional)`} data-service-remarks={name}
                                style={{ display: "block", width: "100%", boxSizing: "border-box", marginTop: 10, padding: "9px 11px", borderRadius: 10, border: `1.5px solid ${LINE}`, fontSize: 13.5, fontFamily: "inherit", color: INK, resize: "vertical", outline: "none", background: "#fff" }} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Overall */}
                <div style={{ marginTop: 22, textAlign: "center", ...(hasServices ? { borderTop: `1px solid ${LINE}`, paddingTop: 18 } : {}) }}>
                  {hasServices && <div style={{ fontSize: 13, fontWeight: 700, color: INK, marginBottom: 4 }}>Overall experience <span style={{ fontWeight: 400, color: MUTED }}>(optional)</span></div>}
                  <div style={{ display: "flex", justifyContent: "center", margin: "6px 0" }}>
                    <StarPicker value={rating} onChange={(n) => { setRating(n); setFormError(""); }} size={hasServices ? 34 : 40} label="Overall rating" testId="overall" />
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: rating ? "#b45309" : "#94a3b8", minHeight: 20 }}>
                    {rating ? `${rating} star${rating > 1 ? "s" : ""} · ${LABELS[rating]}` : hasServices ? "Rate us overall" : "Tap a star to rate"}
                  </div>
                </div>

                {/* Remarks */}
                <div style={{ marginTop: 18 }}>
                  <label htmlFor="fb-remarks" style={{ fontSize: 13, fontWeight: 700, color: INK }}>{hasServices ? "Anything else?" : "Your remarks"}</label>
                  <textarea id="fb-remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={3000} data-feedback-remarks
                    placeholder="What did you like? What can we do better?"
                    style={{ display: "block", width: "100%", boxSizing: "border-box", marginTop: 8, minHeight: 110, padding: "11px 13px", borderRadius: 12, border: `1.5px solid ${LINE}`, fontSize: 14, fontFamily: "inherit", color: INK, resize: "vertical", outline: "none" }} />
                </div>

                {/* Name */}
                <div style={{ marginTop: 14 }}>
                  <label htmlFor="fb-name" style={{ fontSize: 13, fontWeight: 700, color: INK }}>Your name <span style={{ fontWeight: 400, color: MUTED }}>(optional)</span></label>
                  <input id="fb-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="e.g. Rahul Sharma" data-feedback-name
                    style={{ display: "block", width: "100%", boxSizing: "border-box", marginTop: 8, padding: "11px 13px", borderRadius: 12, border: `1.5px solid ${LINE}`, fontSize: 14, fontFamily: "inherit", color: INK, outline: "none" }} />
                </div>

                {formError && <div role="alert" style={{ marginTop: 14, fontSize: 13, color: "#b91c1c", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 10, padding: "9px 12px" }}>{formError}</div>}

                <button type="submit" disabled={sending} data-feedback-submit
                  style={{ marginTop: 18, width: "100%", height: 48, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, border: "none", borderRadius: 12, background: ORANGE, color: "#fff", fontSize: 15, fontWeight: 700, cursor: sending ? "wait" : "pointer", opacity: sending ? 0.75 : 1, fontFamily: "inherit" }}>
                  <Send size={17} /> {sending ? "Sending…" : "Submit feedback"}
                </button>
              </form>
            )}
          </div>
        </div>
        <p style={{ textAlign: "center", fontSize: 12, color: "#94a3b8", marginTop: 16 }}>Bharat Bizmart · A Unit of Cybertricks Media Pvt. Ltd.</p>
      </div>
    </div>
  );
}
