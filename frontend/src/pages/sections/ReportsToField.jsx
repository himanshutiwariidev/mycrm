import React from "react";
import { Users } from "lucide-react";
import { FieldIcon, FormField, baseInp } from "./shared";

/**
 * "Team (Branch Sales Manager)" picker on the user form: which Branch Sales
 * Manager a sales person / telecaller works under. Hidden for other roles.
 * `users` = active users (deactivated managers aren't offered).
 */
export default function ReportsToField({ form, setForm, users = [], selfId }) {
  if (!["sales", "telecaller"].includes(form.role)) return null;
  const managers = users.filter((u) => u.role === "bsm" && u._id !== selfId);
  return (
    <FormField label="Team — Branch Sales Manager" span2>
      <div style={{ position: "relative" }}>
        <FieldIcon icon={Users} />
        <select className="inp" style={{ ...baseInp, appearance: "none" }} value={form.reportsTo || ""}
          onChange={(e) => setForm({ ...form, reportsTo: e.target.value })}>
          <option value="">No team (reports to the branch manager)</option>
          {managers.map((m) => <option key={m._id} value={m._id}>{m.name}{m.empCode ? ` · ${m.empCode}` : ""}</option>)}
        </select>
      </div>
      {managers.length === 0 && (
        <div style={{ fontSize: 11.5, color: "#94a3b8", marginTop: 5 }}>No Branch Sales Manager yet — create one with the role "Branch Sales Manager".</div>
      )}
    </FormField>
  );
}
