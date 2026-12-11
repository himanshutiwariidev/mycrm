import React, { useEffect, useRef, useState } from "react";
import API from "../../services/api";
import MonthFilter from "../../components/MonthFilter";
import { currentMonthKey, monthLabel } from "../../utils/taskPeriods";
import { fmtINR, fmtShortDate } from "./dashboardFormat";

// "Client Payments" tab of the Super Admin Dashboard's detailed reports:
// which clients paid in a chosen month, and how much.

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

export default function ClientPaymentsReport() {
  const [month, setMonth] = useState(currentMonthKey);
  const [data, setData] = useState({ loadedMonth: null, availableMonths: [], totalCollected: 0, clientCount: 0, clients: [] });
  const reqIdRef = useRef(0);

  useEffect(() => {
    const reqId = ++reqIdRef.current;
    API.get("/clients/monthly-payments", { params: { month } })
      .then((res) => {
        if (reqId === reqIdRef.current) {
          setData({
            loadedMonth: month,
            ...(res.data || { availableMonths: [], totalCollected: 0, clientCount: 0, clients: [] }),
          });
        }
      })
      .catch(() => {
        if (reqId === reqIdRef.current) {
          setData((prev) => ({ ...prev, loadedMonth: month, clients: [], totalCollected: 0, clientCount: 0 }));
        }
      });
  }, [month]);

  const loading = data.loadedMonth !== month;
  const clients = data.clients || [];

  return (
    <div className="sad-payments-card" data-client-payments>
      <div className="sad-payments-summary sad-payments-summary--report">
        <span>{plural(data.clientCount || 0, "client")} paid in {monthLabel(month, true)} · Total: <strong>{fmtINR(data.totalCollected)}</strong></span>
        <MonthFilter value={month} onChange={setMonth} months={data.availableMonths} />
      </div>
      {loading && !clients.length ? (
        <div className="sad-payments-empty">Loading payments…</div>
      ) : clients.length === 0 ? (
        <div className="sad-payments-empty">No client payments recorded in {monthLabel(month, true)}</div>
      ) : (
        <div className="sad-payments-list sad-payments-list--report">
          {clients.map((c) => {
            const name = c.companyName || c.clientName;
            const metaParts = [
              plural(c.paymentCount, "payment"),
              c.methods?.length ? c.methods.join(", ") : null,
              c.lastPaymentDate ? fmtShortDate(c.lastPaymentDate) : null,
            ].filter(Boolean);
            return (
              <div key={c.clientId} className="sad-payments-row">
                <div className="sad-payments-client">
                  <div className="sad-payments-name" title={name}>{name}</div>
                  <div className="sad-payments-meta" title={metaParts.join(" · ")}>{metaParts.join(" · ")}</div>
                </div>
                <span className="sad-payments-amount">{fmtINR(c.totalPaid)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
