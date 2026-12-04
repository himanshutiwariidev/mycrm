import API from "../services/api";

// Shared by the employee's "Daily Report" page and the super admin's view.

export const TASK_STATUS = {
  done: { label: "Done", color: "#16a34a", bg: "#dcfce7" },
  "in-progress": { label: "In progress", color: "#d97706", bg: "#fef3c7" },
  pending: { label: "Pending", color: "#64748b", bg: "#f1f5f9" },
};

/** Today in India as "YYYY-MM-DD". */
export const todayIST = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

export const prettyDate = (key) => {
  if (!key) return "";
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
};

export const shiftDate = (key, days) => {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
};

export const totalHours = (tasks = []) => tasks.reduce((s, t) => s + (Number(t.hours) || 0), 0);

/** Open (or download) an attachment — it needs the login token, so it's fetched as a blob. */
export async function openAttachment(reportId, file, download = false) {
  const win = download ? null : window.open("", "_blank");
  try {
    const { data } = await API.get(`/daily-reports/${reportId}/files/${file.filename}`, { responseType: "blob" });
    const url = URL.createObjectURL(new Blob([data], { type: file.mimetype || data.type }));
    if (download) {
      const a = document.createElement("a");
      a.href = url; a.download = file.originalName || file.filename; document.body.appendChild(a); a.click(); a.remove();
    } else if (win) {
      win.location.href = url;
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch {
    win?.close();
    throw new Error("Couldn't open the file");
  }
}
