import { FileSignature, LogOut, GraduationCap } from "lucide-react";
import { toast } from "sonner";
import { T } from "./shared";

// Shared by the Salary (payroll) and Letters sections.

export const NAVY = "#0d2b55";
export const ORANGE = "#f7931e";
export const STAFF_EXCLUDED = new Set(["admin", "client"]);
export const ROLE_LABEL = { user: "Team Member", hr: "HR", sales: "Sales", salesmanager: "Branch Manager", bsm: "Branch Sales Manager", telecaller: "Telecaller", manager: "Branch Manager" };

export const LETTERS = {
  offer: { label: "Offer Letter", Icon: FileSignature, color: "#2563eb", bg: "#e8efff", hint: "For a new joiner — role, salary, joining date" },
  relieving: { label: "Relieving Letter", Icon: LogOut, color: "#dc2626", bg: "#fef2f2", hint: "When an employee leaves the company" },
  internship_offer: { label: "Internship Offer", Icon: GraduationCap, color: "#7c3aed", bg: "#f1ebff", hint: "Offer an internship — period, stipend" },
  internship_completion: { label: "Internship Certificate", Icon: GraduationCap, color: "#0f766e", bg: "#ccfbf1", hint: "Certificate after the internship ends" },
};

export const initials = (name) => (name ? name.trim().split(/\s+/).map((n) => n[0]).join("").toUpperCase().slice(0, 2) : "??");
export const dateOnly = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

export const btn = (variant = "ghost") => ({
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "8px 13px", borderRadius: 10, fontSize: 12.5, fontWeight: 600,
  cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap", border: "1px solid transparent",
  ...(variant === "primary" ? { color: "#fff", background: `linear-gradient(135deg, ${ORANGE}, #e8590c)` }
    : variant === "navy" ? { color: "#fff", background: NAVY }
      : { borderColor: T.border, color: T.textSecondary, background: "#fff" }),
});
export const th = { textAlign: "left", padding: "11px 14px", fontSize: 10.5, fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: ".07em", borderBottom: `1px solid ${T.border}`, whiteSpace: "nowrap", background: "#fafbfd" };
export const td = { padding: "12px 14px", fontSize: 13, color: T.textPrimary, borderBottom: `1px solid ${T.borderLight}`, verticalAlign: "middle" };

/** Fetch a PDF with the auth header, then open (view) or save (download) it. */
export async function openPdf(request, { download, name = "document.pdf" } = {}) {
  const win = download ? null : window.open("", "_blank");
  try {
    const { data } = await request();
    const url = URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
    if (download) {
      const a = document.createElement("a");
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    } else if (win) {
      win.location.href = url;
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (err) {
    win?.close();
    let message = "Couldn't open the PDF";
    try { message = JSON.parse(await err.response.data.text()).message || message; } catch { /* not JSON */ }
    toast.error(message);
  }
}
