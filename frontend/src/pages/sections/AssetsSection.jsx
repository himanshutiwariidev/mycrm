import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Smartphone, Laptop, CreditCard, Plus, Search, UserCheck, Undo2, History, Pencil, Trash2, RefreshCw, PackageOpen,
} from "lucide-react";
import API from "../../services/api";
import { ConfirmModal, FormField, IconBtn, Modal, T, baseInpNoIcon, fmtShortDate } from "./shared";
import DateInput from "../../components/DateInput";

// Company assets handed to employees — SIM cards, laptops and mobile phones:
// who has which one, since when, and the handover history.

const TYPES = {
  sim: {
    label: "SIM Cards", one: "SIM card", Icon: CreditCard, color: "#0891b2", bg: "#e0f7fb",
    name: "Mobile number", namePh: "e.g. 9876543210", identifier: "SIM / ICCID no.", identifierPh: "e.g. 8991 0000 1234 5678",
  },
  laptop: {
    label: "Laptops", one: "Laptop", Icon: Laptop, color: "#7c3aed", bg: "#f1ebff",
    name: "Brand & model", namePh: "e.g. Dell Latitude 5420", identifier: "Serial no.", identifierPh: "e.g. 5CG1234XYZ",
  },
  mobile: {
    label: "Mobile Phones", one: "Mobile phone", Icon: Smartphone, color: "#f7931e", bg: "#fff4e6",
    name: "Brand & model", namePh: "e.g. Samsung Galaxy M34", identifier: "IMEI no.", identifierPh: "e.g. 356938035643809",
  },
};
const OPERATORS = ["Jio", "Airtel", "Vi", "BSNL", "Other"];
const today = () => new Date().toISOString().slice(0, 10);
const dateInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : today());

const btn = (variant = "ghost") => ({
  display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 9, fontSize: 12.5, fontWeight: 600,
  cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap",
  ...(variant === "primary"
    ? { border: "none", color: "#fff", background: "linear-gradient(135deg, #f7931e, #e8590c)" }
    : { border: `1px solid ${T.border}`, color: T.textSecondary, background: "#fff" }),
});
const th = { textAlign: "left", padding: "10px 12px", fontSize: 11, fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: ".06em", borderBottom: `1px solid ${T.border}`, whiteSpace: "nowrap" };
const td = { padding: "11px 12px", fontSize: 13, color: T.textPrimary, borderBottom: `1px solid ${T.borderLight}`, verticalAlign: "middle" };

function employeeOptions(users) {
  return (users || [])
    .filter((u) => u.role !== "client")
    .sort((a, b) => (a.isActive === false) - (b.isActive === false) || a.name.localeCompare(b.name));
}

function EmployeeSelect({ users, value, onChange }) {
  return (
    <select className="inp" style={{ ...baseInpNoIcon, appearance: "auto" }} value={value} onChange={(e) => onChange(e.target.value)} data-asset-employee>
      <option value="">Select employee</option>
      {employeeOptions(users).map((u) => (
        <option key={u._id} value={u._id}>{u.name}{u.empCode ? ` · ${u.empCode}` : ""}{u.isActive === false ? " (inactive)" : ""}</option>
      ))}
    </select>
  );
}

/** Add or edit an asset (adding can also give it to someone straight away). */
function AssetForm({ type, asset, users, onClose, onSaved }) {
  const meta = TYPES[type];
  const editing = Boolean(asset);
  const [form, setForm] = useState({
    name: asset?.name || "", identifier: asset?.identifier || "", operator: asset?.operator || "", notes: asset?.notes || "",
    assignedTo: "", assignedOn: dateInput(asset?.assignedOn),
  });
  const [saving, setSaving] = useState(false);
  const lock = useRef(false); // stops a double click sending twice
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setSaving(true);
    try {
      const payload = { type, name: form.name, identifier: form.identifier, notes: form.notes, ...(type === "sim" ? { operator: form.operator } : {}) };
      const { data } = editing
        ? await API.put(`/assets/${asset._id}`, { ...payload, ...(asset.assignedTo ? { assignedOn: form.assignedOn } : {}) })
        : await API.post("/assets", { ...payload, ...(form.assignedTo ? { assignedTo: form.assignedTo, assignedOn: form.assignedOn } : {}) });
      toast.success(data.message);
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't save");
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal title={editing ? `Edit ${meta.one}` : `Add ${meta.one}`} onClose={onClose} width={520}>
      <form onSubmit={submit} style={{ display: "grid", gap: 14 }} data-asset-form>
        <FormField label={`${meta.name} *`}>
          <input className="inp" style={baseInpNoIcon} value={form.name} onChange={set("name")} placeholder={meta.namePh} required autoFocus data-asset-name />
        </FormField>
        <div style={{ display: "grid", gridTemplateColumns: type === "sim" ? "1fr 1fr" : "1fr", gap: 12 }}>
          <FormField label={meta.identifier}>
            <input className="inp" style={baseInpNoIcon} value={form.identifier} onChange={set("identifier")} placeholder={meta.identifierPh} data-asset-identifier />
          </FormField>
          {type === "sim" && (
            <FormField label="Operator">
              <select className="inp" style={{ ...baseInpNoIcon, appearance: "auto" }} value={form.operator} onChange={set("operator")} data-asset-operator>
                <option value="">Select operator</option>
                {OPERATORS.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </FormField>
          )}
        </div>
        {!editing && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 150px", gap: 12 }}>
            <FormField label="Give to (optional)">
              <EmployeeSelect users={users} value={form.assignedTo} onChange={(v) => setForm((f) => ({ ...f, assignedTo: v }))} />
            </FormField>
            <FormField label="Given on">
              <DateInput className="inp" style={baseInpNoIcon} value={form.assignedOn} onChange={set("assignedOn")} disabled={!form.assignedTo} />
            </FormField>
          </div>
        )}
        {editing && asset.assignedTo && (
          <FormField label={`Given to ${asset.assignedTo.name} on`}>
            <DateInput className="inp" style={baseInpNoIcon} value={form.assignedOn} onChange={set("assignedOn")} />
          </FormField>
        )}
        <FormField label="Notes">
          <textarea className="inp" style={{ ...baseInpNoIcon, minHeight: 64, paddingTop: 10, resize: "vertical" }} value={form.notes} onChange={set("notes")} placeholder={type === "laptop" ? "e.g. i5, 16 GB RAM, with charger & bag" : type === "sim" ? "e.g. Plan ₹299 / month, company paid" : "e.g. With charger & cover"} />
        </FormField>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" style={btn()} onClick={onClose}>Cancel</button>
          <button type="submit" style={{ ...btn("primary"), opacity: saving ? 0.6 : 1 }} disabled={saving} data-asset-save>{saving ? "Saving…" : editing ? "Save changes" : `Add ${meta.one}`}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Give the asset to an employee (or hand it over from the current holder). */
function AssignModal({ asset, users, onClose, onSaved }) {
  const [userId, setUserId] = useState("");
  const [date, setDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const lock = useRef(false); // stops a double click sending twice
  const submit = async (e) => {
    e.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setSaving(true);
    try {
      const { data } = await API.put(`/assets/${asset._id}/assign`, { userId, date });
      toast.success(data.message);
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't assign");
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };
  return (
    <Modal title={asset.assignedTo ? "Hand over to someone else" : `Give ${TYPES[asset.type].one}`} onClose={onClose} width={460}>
      <form onSubmit={submit} style={{ display: "grid", gap: 14 }}>
        <div style={{ fontSize: 13, color: T.textSecondary }}>
          <strong style={{ color: T.textPrimary }}>{asset.name}</strong>{asset.identifier ? ` · ${asset.identifier}` : ""}
          {asset.assignedTo && <div style={{ marginTop: 4 }}>Currently with <strong>{asset.assignedTo.name}</strong> — they&apos;ll be recorded as returned on this date.</div>}
        </div>
        <FormField label="Employee *"><EmployeeSelect users={users} value={userId} onChange={setUserId} /></FormField>
        <FormField label="Given on"><DateInput className="inp" style={baseInpNoIcon} value={date} onChange={(e) => setDate(e.target.value)} /></FormField>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" style={btn()} onClick={onClose}>Cancel</button>
          <button type="submit" style={{ ...btn("primary"), opacity: !userId || saving ? 0.6 : 1 }} disabled={!userId || saving} data-asset-assign-save>{saving ? "Saving…" : "Give"}</button>
        </div>
      </form>
    </Modal>
  );
}

function ReturnModal({ asset, onClose, onSaved }) {
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const lock = useRef(false); // stops a double click sending twice
  const submit = async (e) => {
    e.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setSaving(true);
    try {
      const { data } = await API.put(`/assets/${asset._id}/return`, { date, note });
      toast.success(data.message);
      onSaved();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't mark returned");
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };
  return (
    <Modal title={`Return from ${asset.assignedTo?.name}`} onClose={onClose} width={440}>
      <form onSubmit={submit} style={{ display: "grid", gap: 14 }}>
        <div style={{ fontSize: 13, color: T.textSecondary }}><strong style={{ color: T.textPrimary }}>{asset.name}</strong>{asset.identifier ? ` · ${asset.identifier}` : ""} comes back to the office.</div>
        <FormField label="Returned on"><DateInput className="inp" style={baseInpNoIcon} value={date} onChange={(e) => setDate(e.target.value)} /></FormField>
        <FormField label="Note (optional)"><input className="inp" style={baseInpNoIcon} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Left the company, screen scratched" /></FormField>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" style={btn()} onClick={onClose}>Cancel</button>
          <button type="submit" style={{ ...btn("primary"), opacity: saving ? 0.6 : 1 }} disabled={saving} data-asset-return-save>{saving ? "Saving…" : "Mark returned"}</button>
        </div>
      </form>
    </Modal>
  );
}

function HistoryModal({ asset, onClose }) {
  const rows = [
    ...(asset.assignedTo ? [{ name: asset.assignedTo.name, from: asset.assignedOn, to: null, note: "Current" }] : []),
    ...[...(asset.history || [])].reverse().map((h) => ({ name: h.user?.name || h.userName || "—", from: h.from, to: h.to, note: h.note })),
  ];
  return (
    <Modal title={`History · ${asset.name}`} onClose={onClose} width={520}>
      {rows.length === 0 ? (
        <p style={{ fontSize: 13, color: T.textMuted }}>Never given to anyone yet.</p>
      ) : (
        <div style={{ display: "grid", gap: 8 }} data-asset-history>
          {rows.map((r, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 12px", borderRadius: 10, background: i === 0 && !r.to ? "#ecfdf3" : "#f8fafc", border: `1px solid ${T.border}` }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 13, color: T.textPrimary }}>{r.name}</div>
                {r.note && <div style={{ fontSize: 12, color: T.textMuted, marginTop: 2 }}>{r.note}</div>}
              </div>
              <div style={{ fontSize: 12, color: T.textSecondary, textAlign: "right", whiteSpace: "nowrap" }}>
                {fmtShortDate(r.from)} → {r.to ? fmtShortDate(r.to) : <strong style={{ color: T.green }}>now</strong>}
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

export default function AssetsSection({ users }) {
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState("sim");
  const [filter, setFilter] = useState("all"); // all | given | available
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState(null); // { kind, asset }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await API.get("/assets");
      setAssets(data.assets || []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't load assets");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const saved = () => { setModal(null); load(); };
  const counts = useMemo(() => Object.fromEntries(Object.keys(TYPES).map((k) => {
    const list = assets.filter((a) => a.type === k);
    return [k, { total: list.length, given: list.filter((a) => a.assignedTo).length }];
  })), [assets]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets
      .filter((a) => a.type === type)
      .filter((a) => (filter === "given" ? a.assignedTo : filter === "available" ? !a.assignedTo : true))
      .filter((a) => !q || [a.name, a.identifier, a.operator, a.assignedTo?.name, a.assignedTo?.empCode].some((v) => String(v || "").toLowerCase().includes(q)));
  }, [assets, type, filter, query]);

  const meta = TYPES[type];

  const remove = async () => {
    const a = modal.asset;
    setModal(null);
    try {
      const { data } = await API.delete(`/assets/${a._id}`);
      toast.success(data.message);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't delete");
    }
  };

  return (
    <div className="fade-up" data-assets>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 18 }}>
        <div>
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 19, color: T.textPrimary }}>Company Assets</h2>
          <p style={{ fontSize: 12.5, color: T.textMuted, marginTop: 3 }}>Which SIM card, laptop and mobile phone is with which employee.</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" style={btn()} onClick={load} disabled={loading}><RefreshCw size={13} /> Refresh</button>
          <button type="button" style={btn("primary")} onClick={() => setModal({ kind: "add" })} data-asset-add><Plus size={14} /> Add {meta.one}</button>
        </div>
      </div>

      {/* One tile per kind — also the tabs. */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 16 }}>
        {Object.entries(TYPES).map(([k, m]) => {
          const active = k === type;
          return (
            <button key={k} type="button" onClick={() => setType(k)} data-asset-tab={k} aria-pressed={active}
              style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", borderRadius: 14, cursor: "pointer", fontFamily: "inherit", textAlign: "left",
                background: "#fff", border: `1.5px solid ${active ? m.color : T.border}`, boxShadow: active ? `0 0 0 3px ${m.color}22` : "0 1px 3px rgba(0,0,0,.04)" }}>
              <div style={{ width: 40, height: 40, borderRadius: 11, display: "grid", placeItems: "center", background: m.bg, color: m.color }}><m.Icon size={19} /></div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: T.textPrimary }}>{m.label}</div>
                <div style={{ fontSize: 12, color: T.textMuted, marginTop: 2 }}>
                  <strong style={{ color: T.textPrimary }}>{counts[k]?.given || 0}</strong> given · {(counts[k]?.total || 0) - (counts[k]?.given || 0)} available
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div style={{ background: "#fff", border: `1px solid ${T.border}`, borderRadius: 16, padding: 14 }}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
          <div style={{ position: "relative", flex: "1 1 220px" }}>
            <Search size={14} color={T.textMuted} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)" }} />
            <input className="inp" style={{ ...baseInpNoIcon, paddingLeft: 32 }} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${meta.label.toLowerCase()} or employee`} />
          </div>
          <div style={{ display: "flex", gap: 4, background: "#f1f5f9", padding: 3, borderRadius: 10 }}>
            {[["all", "All"], ["given", "Given"], ["available", "Available"]].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setFilter(k)}
                style={{ border: "none", borderRadius: 8, padding: "6px 12px", fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
                  background: filter === k ? "#fff" : "transparent", color: filter === k ? T.textPrimary : T.textSecondary, boxShadow: filter === k ? "0 1px 3px rgba(0,0,0,.08)" : "none" }}>{l}</button>
            ))}
          </div>
        </div>

        {!loading && rows.length === 0 ? (
          <div style={{ textAlign: "center", padding: "50px 0", color: T.textMuted }}>
            <PackageOpen size={40} strokeWidth={1.2} style={{ margin: "0 auto 10px", display: "block" }} />
            <div style={{ fontSize: 14, color: T.textSecondary, fontWeight: 600 }}>No {meta.label.toLowerCase()} {filter === "given" ? "given out" : filter === "available" ? "available" : "added yet"}</div>
            {filter === "all" && !query && <div style={{ fontSize: 12.5, marginTop: 4 }}>Add one with “Add {meta.one}”.</div>}
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 760 }} data-asset-table>
              <thead>
                <tr>
                  <th style={th}>{meta.name}</th>
                  {type === "sim" && <th style={th}>Operator</th>}
                  <th style={th}>{meta.identifier}</th>
                  <th style={th}>Given to</th>
                  <th style={th}>Since</th>
                  <th style={{ ...th, textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a._id} data-asset-row={a.name}>
                    <td style={td}>
                      <div style={{ fontWeight: 700 }}>{a.name}</div>
                      {a.notes && <div style={{ fontSize: 11.5, color: T.textMuted, marginTop: 2, maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={a.notes}>{a.notes}</div>}
                    </td>
                    {type === "sim" && <td style={td}>{a.operator || "—"}</td>}
                    <td style={{ ...td, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12.5 }}>{a.identifier || "—"}</td>
                    <td style={td}>
                      {a.assignedTo ? (
                        <div>
                          <div style={{ fontWeight: 600 }}>{a.assignedTo.name}</div>
                          <div style={{ fontSize: 11.5, color: T.textMuted }}>{[a.assignedTo.empCode, a.assignedTo.designation].filter(Boolean).join(" · ") || a.assignedTo.email}</div>
                        </div>
                      ) : (
                        <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 99, color: T.green, background: T.greenBg }}>Available</span>
                      )}
                    </td>
                    <td style={{ ...td, whiteSpace: "nowrap", color: T.textSecondary }}>{a.assignedTo ? fmtShortDate(a.assignedOn) : "—"}</td>
                    <td style={{ ...td, textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                        {a.assignedTo ? (
                          <>
                            <button type="button" style={btn()} onClick={() => setModal({ kind: "assign", asset: a })} title="Give to someone else"><UserCheck size={13} /> Hand over</button>
                            <button type="button" style={btn()} onClick={() => setModal({ kind: "return", asset: a })} data-asset-return><Undo2 size={13} /> Return</button>
                          </>
                        ) : (
                          <button type="button" style={{ ...btn(), color: meta.color, borderColor: meta.color }} onClick={() => setModal({ kind: "assign", asset: a })} data-asset-give><UserCheck size={13} /> Give</button>
                        )}
                        <IconBtn icon={History} color={T.textSecondary} bg="#f1f5f9" hoverBg="#e2e8f0" onClick={() => setModal({ kind: "history", asset: a })} title="History" />
                        <IconBtn icon={Pencil} color="#2563eb" bg="#eff6ff" hoverBg="#dbeafe" onClick={() => setModal({ kind: "edit", asset: a })} title="Edit" />
                        <IconBtn icon={Trash2} color={T.red} bg={T.redBg} hoverBg={T.redBorder} onClick={() => setModal({ kind: "delete", asset: a })} title="Delete" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal?.kind === "add" && <AssetForm type={type} users={users} onClose={() => setModal(null)} onSaved={saved} />}
      {modal?.kind === "edit" && <AssetForm type={modal.asset.type} asset={modal.asset} users={users} onClose={() => setModal(null)} onSaved={saved} />}
      {modal?.kind === "assign" && <AssignModal asset={modal.asset} users={users} onClose={() => setModal(null)} onSaved={saved} />}
      {modal?.kind === "return" && <ReturnModal asset={modal.asset} onClose={() => setModal(null)} onSaved={saved} />}
      {modal?.kind === "history" && <HistoryModal asset={modal.asset} onClose={() => setModal(null)} />}
      {modal?.kind === "delete" && (
        <ConfirmModal
          title={`Delete ${TYPES[modal.asset.type].one}`}
          message={`Delete "${modal.asset.name}"${modal.asset.assignedTo ? ` (currently with ${modal.asset.assignedTo.name})` : ""} and its history? This can't be undone.`}
          onConfirm={remove}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}
