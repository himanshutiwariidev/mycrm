import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Wallet, Eye, Download, X } from "lucide-react";
import API from "../services/api";

// An employee's own salary slips (team member, sales, telecaller panels):
// each month's breakdown, the slip PDF in a preview, and a download.

const INK = "#0f172a";
const MUTED = "#64748b";
const FAINT = "#94a3b8";
const LINE = "#e8eaf0";
const NAVY = "#0d2b55";

const inr = (v) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(v) || 0);
const monthLabel = (m) => (/^\d{4}-\d{2}$/.test(m || "") ? new Date(`${m}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" }) : m);
const fileName = (slip) => `SalarySlip-${slip.salaryMonth}.pdf`;

async function fetchPdfUrl(slip) {
  const { data } = await API.get(`/salary/slips/${slip._id}/pdf`, { responseType: "blob" });
  return URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
}

function Figure({ label, value, color = INK }) {
  return (
    <div style={{ border: `1px solid ${LINE}`, borderRadius: 12, padding: "12px 14px", background: "#fff", minWidth: 0 }}>
      <div style={{ fontSize: 11, color: FAINT, textTransform: "uppercase", letterSpacing: ".07em", fontWeight: 700 }}>{label}</div>
      <div style={{ fontSize: 17, fontWeight: 700, color, marginTop: 6, whiteSpace: "nowrap" }}>{value}</div>
    </div>
  );
}

export default function MySalarySlips() {
  const [slips, setSlips] = useState(null);
  const [preview, setPreview] = useState(null); // { slip, url }
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let alive = true;
    API.get("/salary/my-slips")
      .then(({ data }) => { if (alive) setSlips(Array.isArray(data) ? data : []); })
      .catch(() => { if (alive) { setSlips([]); toast.error("Couldn't load your salary slips"); } });
    return () => { alive = false; };
  }, []);

  const view = async (slip) => {
    if (busy) return;
    setBusy(`view-${slip._id}`);
    try {
      setPreview({ slip, url: await fetchPdfUrl(slip) });
    } catch {
      toast.error("Couldn't open the salary slip");
    } finally {
      setBusy("");
    }
  };

  const download = async (slip) => {
    if (busy) return;
    setBusy(`dl-${slip._id}`);
    try {
      const reuse = preview?.slip?._id === slip._id;
      const url = reuse ? preview.url : await fetchPdfUrl(slip);
      const a = document.createElement("a");
      a.href = url; a.download = fileName(slip); document.body.appendChild(a); a.click(); a.remove();
      if (!reuse) setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      toast.error("Couldn't download the salary slip");
    } finally {
      setBusy("");
    }
  };

  const closePreview = () => {
    if (preview?.url) URL.revokeObjectURL(preview.url);
    setPreview(null);
  };

  const btn = (primary) => ({
    display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 13px", borderRadius: 10, fontSize: 12.5, fontWeight: primary ? 700 : 600,
    cursor: busy ? "wait" : "pointer", fontFamily: "inherit",
    ...(primary ? { border: "none", background: NAVY, color: "#fff" } : { border: `1px solid ${LINE}`, background: "#fff", color: MUTED }),
  });

  return (
    <div className="fade-up" data-my-salary>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, display: "grid", placeItems: "center", background: "#f0fdf4", color: "#16a34a" }}><Wallet size={19} /></div>
          <div>
            <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 19, color: INK, margin: 0 }}>Salary Slips</h2>
            <p style={{ fontSize: 12.5, color: FAINT, margin: "3px 0 0" }}>Your monthly salary slips — view the PDF or download it.</p>
          </div>
        </div>
        {slips && (
          <span style={{ fontSize: 12, fontWeight: 700, color: MUTED, background: "#fff", border: `1px solid ${LINE}`, borderRadius: 999, padding: "6px 12px" }}>
            {slips.length} slip{slips.length === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {!slips ? (
        <div style={{ fontSize: 13, color: FAINT }}>Loading…</div>
      ) : slips.length === 0 ? (
        <div style={{ textAlign: "center", padding: "70px 0", background: "#fff", border: `1px solid ${LINE}`, borderRadius: 16 }}>
          <Wallet size={42} strokeWidth={1.2} color={FAINT} style={{ margin: "0 auto 12px", display: "block" }} />
          <div style={{ fontSize: 15, fontWeight: 600, color: MUTED }}>No salary slips yet</div>
          <div style={{ fontSize: 12.5, color: FAINT, marginTop: 4 }}>Your slips will appear here once your salary is paid.</div>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 14 }}>
          {slips.map((slip) => {
            const allowances = (Number(slip.homeAllowance) || 0) + (Number(slip.travelAllowance) || 0) + (Number(slip.medicalAllowance) || 0) + (Number(slip.otherAllowance) || 0);
            const deductions = (Number(slip.pf) || 0) + (Number(slip.deductions) || 0) + (Number(slip.leaveDeduction) || 0);
            return (
              <div key={slip._id} data-slip-card style={{ background: "#fff", border: `1px solid ${LINE}`, borderRadius: 16, padding: 20, boxShadow: "0 1px 2px rgba(15,23,42,.04)" }}>
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 14, flexWrap: "wrap", marginBottom: 14 }}>
                  <div>
                    <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 17, color: INK }}>{monthLabel(slip.salaryMonth)}</div>
                    <div style={{ fontSize: 12, color: FAINT, marginTop: 3 }}>Slip No: {slip.slipNumber}</div>
                    <span style={{ display: "inline-block", marginTop: 8, fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 999, color: "#15803d", background: "#f0fdf4", border: "1px solid #bbf7d0" }}>
                      Paid on {new Date(slip.paidAt || slip.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="button" onClick={() => view(slip)} disabled={Boolean(busy)} style={btn(false)} data-slip-view>
                      <Eye size={14} /> {busy === `view-${slip._id}` ? "Opening…" : "View PDF"}
                    </button>
                    <button type="button" onClick={() => download(slip)} disabled={Boolean(busy)} style={btn(true)} data-slip-download>
                      <Download size={14} /> {busy === `dl-${slip._id}` ? "Downloading…" : "Download"}
                    </button>
                  </div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
                  <Figure label="Basic" value={inr(slip.basicSalary)} />
                  <Figure label="Allowances" value={inr(allowances)} color="#15803d" />
                  <Figure label="Deductions" value={inr(deductions)} color="#b91c1c" />
                  <Figure label="In Hand" value={inr(slip.inHand)} color={NAVY} />
                </div>
                <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 12, fontSize: 12.5, color: MUTED }}>
                  <span>HRA <strong style={{ color: INK }}>{inr(slip.homeAllowance)}</strong></span>
                  <span>Conveyance <strong style={{ color: INK }}>{inr(slip.travelAllowance)}</strong></span>
                  <span>Medical <strong style={{ color: INK }}>{inr(slip.medicalAllowance || 0)}</strong></span>
                  <span>Other <strong style={{ color: INK }}>{inr(slip.otherAllowance)}</strong></span>
                  <span>PF <strong style={{ color: INK }}>{inr(slip.pf)}</strong></span>
                  <span>Leaves <strong style={{ color: INK }}>{Number(slip.leaves) || 0}</strong></span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {preview && (
        <div onClick={closePreview} style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(15,23,42,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} data-slip-preview style={{ background: "#fff", borderRadius: 16, width: "min(860px, 100%)", height: "min(92vh, 1100px)", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 24px 80px rgba(0,0,0,.25)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "12px 16px", borderBottom: `1px solid ${LINE}` }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 15, color: INK }}>Salary Slip · {monthLabel(preview.slip.salaryMonth)}</div>
                <div style={{ fontSize: 12, color: FAINT }}>{preview.slip.slipNumber}</div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" onClick={() => download(preview.slip)} style={btn(true)}><Download size={14} /> Download</button>
                <button type="button" onClick={closePreview} aria-label="Close" style={{ display: "grid", placeItems: "center", width: 34, height: 34, borderRadius: 10, border: `1px solid ${LINE}`, background: "#fff", cursor: "pointer", color: MUTED }}>
                  <X size={16} />
                </button>
              </div>
            </div>
            <iframe title="Salary slip PDF" src={preview.url} style={{ flex: 1, width: "100%", border: "none", background: "#f1f5f9" }} />
          </div>
        </div>
      )}
    </div>
  );
}
