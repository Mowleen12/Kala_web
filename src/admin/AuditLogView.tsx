import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { gatewayList } from '../lib/adminGateway';

interface AuditRow {
  id: string;
  admin_id: string;
  admin_email: string | null;
  entity: string;
  action: string;
  entity_id: string | null;
  detail: Record<string, unknown>;
  created_at: string;
}

const PAGE_SIZE = 25;

const ACTION_STYLES: Record<string, string> = {
  create: 'bg-green-100 text-green-700',
  update: 'bg-amber-100 text-amber-700',
  delete: 'bg-red-100 text-red-700',
};

export function AuditLogView() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { rows, count, error } = await gatewayList<AuditRow>('audit_log', {
      page,
      pageSize: PAGE_SIZE,
    });
    if (error) setError(error);
    else {
      setRows(rows);
      setCount(count);
      setError(null);
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  return (
    <div className="p-8">
      <div className="mb-6">
        <h1 className="text-xl font-extrabold tracking-tight">Audit log</h1>
        <div className="text-xs text-zinc-500">{count} entries — every admin mutation</div>
      </div>

      {error && (
        <div className="bg-red-50 text-red-700 rounded-xl px-4 py-2 text-xs mb-4">{error}</div>
      )}

      <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wide text-zinc-500">
              <th className="px-4 py-3">When</th>
              <th className="px-4 py-3">Admin</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity ID</th>
              <th className="px-4 py-3 text-right">Detail</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <React.Fragment key={r.id}>
                <tr className="border-t border-zinc-100 hover:bg-zinc-50">
                  <td className="px-4 py-3 text-xs text-zinc-500 whitespace-nowrap">
                    {new Date(r.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-zinc-600">{r.admin_email || r.admin_id.slice(0, 8)}</td>
                  <td className="px-4 py-3">
                    <span className="text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600">
                      {r.entity}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full ${
                        ACTION_STYLES[r.action] ?? 'bg-zinc-100 text-zinc-600'
                      }`}
                    >
                      {r.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-400 font-mono">
                    {r.entity_id ? `${r.entity_id.slice(0, 8)}…` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => setExpanded(expanded === r.id ? null : r.id)}
                      className="text-[#E45826] text-xs font-medium inline-flex items-center gap-1"
                    >
                      {expanded === r.id ? (
                        <>
                          <ChevronDown className="w-3 h-3" /> Hide
                        </>
                      ) : (
                        <>
                          <ChevronRight className="w-3 h-3" /> View
                        </>
                      )}
                    </button>
                  </td>
                </tr>
                {expanded === r.id && (
                  <tr className="border-t border-zinc-100">
                    <td colSpan={6} className="px-4 py-3 bg-zinc-50">
                      <pre className="text-xs bg-white border border-zinc-200 rounded-xl p-3 overflow-x-auto max-h-64">
                        {JSON.stringify(r.detail, null, 2)}
                      </pre>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={6} className="text-center text-zinc-400 text-sm py-16">
                  No audit entries yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-end gap-3 mt-4 text-xs text-zinc-500">
        <button
          disabled={page <= 1}
          onClick={() => setPage((p) => p - 1)}
          className="px-3 py-1.5 rounded-lg border border-zinc-200 disabled:opacity-40"
        >
          Prev
        </button>
        <span>
          Page {page} of {pages}
        </span>
        <button
          disabled={page >= pages}
          onClick={() => setPage((p) => p + 1)}
          className="px-3 py-1.5 rounded-lg border border-zinc-200 disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}
