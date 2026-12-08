"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { formatWhen, titleCase } from "@/lib/format";
import { useAuth } from "@/components/dashboard/auth-provider";
import type { AuditLog } from "@/types/api";

export default function AuditPage() {
  const { token } = useAuth();
  const [logs, setLogs] = useState<AuditLog[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    let active = true;
    api
      .auditLogs(token)
      .then((next) => {
        if (active) setLogs(next);
      })
      .catch((caught) => {
        if (!active) return;
        setError(
          caught instanceof ApiError
            ? caught.message
            : "Could not load the audit log.",
        );
        setLogs([]);
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (logs === null) {
    return <p className="text-sm text-slate-500">Loading audit log...</p>;
  }

  return (
    <div className="space-y-6 sm:space-y-7">
      <div>
        <p className="text-sm font-medium text-blue-600">History</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
          Audit log
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Booking and payment actions recorded for this provider.
        </p>
      </div>

      {error && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {/* Mobile card list */}
      <div className="space-y-3 md:hidden">
        {logs.map((log) => (
          <div
            key={log.id}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold text-slate-900">
                {titleCase(log.action)}
              </p>
              <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                {titleCase(log.entity_type)}
                {log.entity_id ? ` #${log.entity_id}` : ""}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {formatWhen(log.created_at)}
            </p>
            {log.details && (
              <p className="mt-2 break-words rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                {log.details}
              </p>
            )}
          </div>
        ))}
        {logs.length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center text-sm text-slate-500">
            No audit records yet.
          </div>
        )}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs uppercase tracking-wide text-slate-400">
                <th className="px-5 py-4 font-medium">When</th>
                <th className="px-5 py-4 font-medium">Action</th>
                <th className="px-5 py-4 font-medium">Record</th>
                <th className="px-5 py-4 font-medium">Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr
                  key={log.id}
                  className="border-b border-slate-100 last:border-0"
                >
                  <td className="px-5 py-4 text-sm text-slate-600">
                    {formatWhen(log.created_at)}
                  </td>
                  <td className="px-5 py-4 text-sm font-semibold text-slate-800">
                    {titleCase(log.action)}
                  </td>
                  <td className="px-5 py-4 text-sm text-slate-600">
                    {titleCase(log.entity_type)}
                    {log.entity_id ? ` #${log.entity_id}` : ""}
                  </td>
                  <td className="px-5 py-4 text-xs text-slate-500">
                    {log.details || "—"}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-12 text-center text-sm text-slate-500"
                  >
                    No audit records yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
