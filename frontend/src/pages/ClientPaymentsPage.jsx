import React, { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, IndianRupee, Receipt, Search, Users } from "lucide-react";
import API from "../services/api";
import MonthFilter from "../components/MonthFilter";
import { currentMonthKey, monthLabel } from "../utils/taskPeriods";
import { fmtINR, fmtShortDate } from "./sections/dashboardFormat";
import "./ClientPaymentsPage.css";

// Full page behind the "Client Payments" tab of the Super Admin Dashboard's
// detailed reports: which clients paid in a chosen month, and how much.
// The month lives in the URL (?month=2026-12), so a refresh keeps it.

const EMPTY = { availableMonths: [], totalCollected: 0, clientCount: 0, clients: [] };
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function Stat({ Icon, color, bg, label, value }) {
  return (
    <div className="cpp-stat">
      <span className="cpp-stat-icon" style={{ background: bg }}><Icon size={20} color={color} strokeWidth={2.2} /></span>
      <div>
        <div className="cpp-stat-label">{label}</div>
        <div className="cpp-stat-value">{value}</div>
      </div>
    </div>
  );
}

export default function ClientPaymentsPage() {
  const [params, setParams] = useSearchParams();
  const wanted = params.get("month");
  const month = MONTH_RE.test(wanted || "") ? wanted : currentMonthKey();
  const [result, setResult] = useState({ month: null, data: EMPTY, error: "" });
  const [search, setSearch] = useState("");

  useEffect(() => {
    let alive = true;
    API.get("/clients/monthly-payments", { params: { month } })
      .then((res) => { if (alive) setResult({ month, data: { ...EMPTY, ...res.data }, error: "" }); })
      .catch((err) => {
        if (alive) setResult((prev) => ({ month, data: { ...EMPTY, availableMonths: prev.data.availableMonths }, error: err.response?.data?.message || "Couldn't load client payments. Please try again." }));
      });
    return () => { alive = false; };
  }, [month]);

  const { data, error } = result;
  const ready = result.month === month && !error;
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.clients;
    return data.clients.filter((c) => `${c.companyName || ""} ${c.clientName || ""}`.toLowerCase().includes(q));
  }, [data.clients, search]);
  const payments = data.clients.reduce((sum, c) => sum + c.paymentCount, 0);
  const shownTotal = rows.reduce((sum, c) => sum + c.totalPaid, 0);
  const label = monthLabel(month, true);

  return (
    <div className="cpp-page">
      <header className="cpp-header">
        <Link to="/admin?tab=dashboard" className="cpp-back"><ArrowLeft size={16} /> Dashboard</Link>
        <div className="cpp-title">
          <h1>Client Payments</h1>
          <p>Payments received in {label}</p>
        </div>
        <MonthFilter value={month} months={data.availableMonths} onChange={(m) => setParams({ month: m }, { replace: true })} />
      </header>

      <main className="cpp-main">
        <div className="cpp-stats">
          <Stat Icon={IndianRupee} color="#16a34a" bg="#dcfce7" label="Total Collected" value={ready ? fmtINR(data.totalCollected) : "—"} />
          <Stat Icon={Users} color="#2563eb" bg="#dbeafe" label="Clients Paid" value={ready ? data.clientCount : "—"} />
          <Stat Icon={Receipt} color="#ea580c" bg="#ffedd5" label="Payments" value={ready ? payments : "—"} />
        </div>

        <section className="cpp-card">
          <label className="cpp-search">
            <Search size={15} color="#94a3b8" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search client or company…" aria-label="Search client or company" />
          </label>

          {result.month !== month ? (
            <div className="cpp-empty">Loading payments…</div>
          ) : error ? (
            <div className="cpp-empty cpp-error" role="alert">{error}</div>
          ) : !rows.length ? (
            <div className="cpp-empty">{search.trim() ? "No client matches your search" : `No client payments recorded in ${label}`}</div>
          ) : (
            <div className="cpp-table-wrap">
              <table className="cpp-table">
                <thead>
                  <tr><th>#</th><th>Client</th><th className="cpp-num">Payments</th><th>Method</th><th>Last Payment</th><th className="cpp-num">Amount Paid</th></tr>
                </thead>
                <tbody>
                  {rows.map((c, i) => {
                    const name = c.companyName || c.clientName;
                    return (
                      <tr key={c.clientId}>
                        <td>{i + 1}</td>
                        <td>
                          {/* "unknown" = the client was deleted, so there's no page to open */}
                          {c.clientId === "unknown" ? <span className="cpp-name">{name}</span> : <Link className="cpp-name" to={`/clients/${c.clientId}`}>{name}</Link>}
                          {c.companyName && c.clientName !== c.companyName && <div className="cpp-sub">{c.clientName}</div>}
                        </td>
                        <td className="cpp-num">{c.paymentCount}</td>
                        <td>{c.methods?.length ? c.methods.join(", ") : "—"}</td>
                        <td>{fmtShortDate(c.lastPaymentDate)}</td>
                        <td className="cpp-num cpp-amount">{fmtINR(c.totalPaid)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr><td colSpan={5}>Total</td><td className="cpp-num">{fmtINR(shownTotal)}</td></tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
