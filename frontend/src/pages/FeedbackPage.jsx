import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Star, CheckCircle2, Send } from "lucide-react";
import API from "../services/api";
import logo from "../assets/logo.png";

// Public feedback page (no login) — opened from the link the super admin
// shares in a client's WhatsApp group: 1–5 stars, remarks about the services,
// and an optional name.

const LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];
const INK = "#0f172a";
const MUTED = "#64748b";
const LINE = "#e2e8f0";
const ORANGE = "#f7931e";

export default function FeedbackPage() {
  const { token } = useParams();
  const [info, setInfo] = useState(null); // { clientName, services }
  const [error, setError] = useState("");
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [services, setServices] = useState([]);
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

  const toggleService = (s) => setServices((list) => (list.includes(s) ? list.filter((x) => x !== s) : [...list, s]));

  const submit = async (e) => {
    e.preventDefault();
    if (sending) return;
    if (!rating) { setFormError("Please choose a star rating."); return; }
    setFormError("");
    setSending(true);
    try {
      await API.post(`/feedback/public/${encodeURIComponent(token)}`, { rating, remarks, name, services });
      setSent(true);
    } catch (err) {
      setFormError(err.response?.data?.message || "Couldn't send your feedback. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const shown = hover || rating;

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
                <div style={{ display: "flex", justifyContent: "center", gap: 4, marginTop: 14 }}>
                  {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={22} fill={n <= rating ? "#f59e0b" : "none"} color={n <= rating ? "#f59e0b" : "#cbd5e1"} />)}
                </div>
              </div>
            ) : (
              <form onSubmit={submit}>
                <div style={{ fontSize: 12, fontWeight: 700, color: ORANGE, letterSpacing: ".1em", textTransform: "uppercase", textAlign: "center" }}>Share your feedback</div>
                <h1 style={{ fontSize: 21, fontWeight: 800, color: INK, textAlign: "center", margin: "8px 0 4px", lineHeight: 1.3 }}>How was your experience with us?</h1>
                <p style={{ fontSize: 14, color: MUTED, textAlign: "center", margin: 0 }}>For <strong style={{ color: INK }}>{info.clientName}</strong></p>

                {/* Stars */}
                <div style={{ display: "flex", justifyContent: "center", gap: 8, margin: "22px 0 6px" }} onMouseLeave={() => setHover(0)} role="radiogroup" aria-label="Rating">
                  {[1, 2, 3, 4, 5].map((n) => {
                    const on = n <= shown;
                    return (
                      <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""} — ${LABELS[n]}`}
                        onClick={() => { setRating(n); setFormError(""); }} onMouseEnter={() => setHover(n)} data-star={n}
                        style={{ border: "none", background: "none", padding: 4, cursor: "pointer", transform: on ? "scale(1.06)" : "none", transition: "transform .12s" }}>
                        <Star size={40} strokeWidth={1.6} fill={on ? "#f59e0b" : "none"} color={on ? "#f59e0b" : "#cbd5e1"} />
                      </button>
                    );
                  })}
                </div>
                <div style={{ textAlign: "center", fontSize: 14, fontWeight: 700, color: shown ? "#b45309" : "#94a3b8", minHeight: 20 }}>
                  {shown ? `${shown} star${shown > 1 ? "s" : ""} · ${LABELS[shown]}` : "Tap a star to rate"}
                </div>

                {/* Services (optional) */}
                {info.services?.length > 0 && (
                  <div style={{ marginTop: 20 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: INK, marginBottom: 8 }}>Which service is this about? <span style={{ fontWeight: 400, color: MUTED }}>(optional)</span></div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      {info.services.map((s) => {
                        const on = services.includes(s);
                        return (
                          <button key={s} type="button" onClick={() => toggleService(s)} aria-pressed={on} data-service={s}
                            style={{ padding: "7px 12px", borderRadius: 99, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
                              border: `1.5px solid ${on ? ORANGE : LINE}`, background: on ? "#fff4e6" : "#fff", color: on ? "#c2410c" : MUTED }}>
                            {s}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Remarks */}
                <div style={{ marginTop: 18 }}>
                  <label htmlFor="fb-remarks" style={{ fontSize: 13, fontWeight: 700, color: INK }}>Your remarks</label>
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
