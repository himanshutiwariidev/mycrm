import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { Ban, X } from "lucide-react";
import { setRenewalCase } from "../services/clientApi";

const REASONS = ["Client not renewing", "Service paused by client", "Moved to another plan", "Business closed"];
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "");

/**
 * "Close case" for a recurring contract the client isn't renewing: it stops
 * showing as a renewal due on every dashboard (it can be reopened from the
 * client's Contracts list). `contract` = { _id / contractId, projectName,
 * clientName / companyName, validUntil / renewalDate }.
 */
export default function CloseRenewalDialog({ contract, onClose, onClosed }) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const id = contract._id || contract.contractId;
  const who = contract.companyName || contract.clientName;
  const ends = contract.validUntil || contract.renewalDate;

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose?.();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async () => {
    setSaving(true);
    setError("");
    try {
      const { data } = await setRenewalCase(id, { closed: true, reason: reason.trim() });
      toast.success(data.message);
      onClosed?.(data.contract);
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't close the case");
      setSaving(false);
    }
  };

  return createPortal(
    <div
      onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(15,23,42,.45)", display: "grid", placeItems: "center", padding: 16 }}
    >
      <div role="dialog" aria-modal="true" aria-label="Close renewal case" data-close-renewal
        style={{ width: "100%", maxWidth: 460, background: "#fff", borderRadius: 16, boxShadow: "0 24px 60px rgba(15,23,42,.25)", overflow: "hidden", fontFamily: "inherit" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "18px 20px 12px" }}>
          <span style={{ width: 38, height: 38, borderRadius: 10, background: "#fee2e2", color: "#dc2626", display: "grid", placeItems: "center", flexShrink: 0 }}><Ban size={18} /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#0f172a" }}>Close case — not renewing</div>
            <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 3 }}>
              {[who, contract.projectName, ends ? `ends ${fmtDate(ends)}` : ""].filter(Boolean).join(" · ")}
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" style={{ border: "none", background: "none", color: "#94a3b8", cursor: "pointer", padding: 4 }}><X size={18} /></button>
        </div>

        <div style={{ padding: "4px 20px 18px" }}>
          <p style={{ fontSize: 13, color: "#475569", margin: "0 0 14px", lineHeight: 1.5 }}>
            This contract won't show as a renewal due on the dashboards anymore. You can reopen it any time from the client's Contracts list.
          </p>
          <div style={{ fontSize: 12, fontWeight: 600, color: "#475569", marginBottom: 6 }}>Reason (optional)</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
            {REASONS.map((r) => (
              <button key={r} type="button" onClick={() => setReason(r)}
                style={{ padding: "5px 10px", borderRadius: 999, fontSize: 12, fontFamily: "inherit", cursor: "pointer",
                  border: `1px solid ${reason === r ? "#f7931e" : "#e2e8f0"}`, background: reason === r ? "#fff4e6" : "#fff", color: reason === r ? "#c2410c" : "#475569" }}>
                {r}
              </button>
            ))}
          </div>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={2} placeholder="e.g. Client will call back after Diwali"
            style={{ width: "100%", boxSizing: "border-box", padding: "9px 11px", borderRadius: 10, border: "1px solid #e2e8f0", fontSize: 13, fontFamily: "inherit", resize: "vertical", outline: "none" }} />
          {error && <div role="alert" style={{ marginTop: 10, color: "#dc2626", fontSize: 13, background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 10, padding: "8px 11px" }}>{error}</div>}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, padding: "12px 20px", borderTop: "1px solid #f1f5f9", background: "#fafbfc" }}>
          <button type="button" onClick={onClose} style={{ padding: "9px 16px", borderRadius: 10, border: "1px solid #e2e8f0", background: "#fff", color: "#334155", fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>Cancel</button>
          <button type="button" onClick={submit} disabled={saving} data-close-renewal-confirm
            style={{ padding: "9px 16px", borderRadius: 10, border: "none", background: "#dc2626", color: "#fff", fontWeight: 700, fontSize: 13, cursor: saving ? "default" : "pointer", opacity: saving ? 0.7 : 1, fontFamily: "inherit" }}>
            {saving ? "Closing…" : "Close case"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
