import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Trash2, Plus, Search } from 'lucide-react';
import {
  gatewayList,
  gatewayCreate,
  gatewayUpdate,
  gatewayDelete,
} from '../lib/adminGateway';

interface ProfileRow {
  id: string;
  role: string | null;
  display_name: string | null;
  avatar_url: string | null;
  updated_at: string;
}

const PAGE_SIZE = 25;

export function ProfilesView() {
  const [rows, setRows] = useState<ProfileRow[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ProfileRow | 'new' | null>(null);
  const [deleting, setDeleting] = useState<ProfileRow | null>(null);

  const load = useCallback(async () => {
    const filters = role ? { role } : undefined;
    const { rows, count, error } = await gatewayList<ProfileRow>('profiles', {
      search,
      filters,
      page,
      pageSize: PAGE_SIZE,
    });
    if (error) setError(error);
    else {
      setRows(rows);
      setCount(count);
      setError(null);
    }
  }, [search, role, page]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">Profiles</h1>
          <div className="text-xs text-zinc-500">{count} total</div>
        </div>
        <button
          onClick={() => setEditing('new')}
          className="flex items-center gap-2 bg-[#E45826] text-white rounded-xl px-4 py-2 text-sm font-medium hover:bg-[#d04d1f]"
        >
          <Plus className="w-4 h-4" /> New profile
        </button>
      </div>

      <div className="flex gap-3 mb-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search name or role…"
            className="w-full rounded-xl border border-zinc-200 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={role}
          onChange={(e) => {
            setPage(1);
            setRole(e.target.value);
          }}
          className="rounded-xl border border-zinc-200 px-3 py-2 text-sm"
        >
          <option value="">All roles</option>
          <option value="artist">artist</option>
          <option value="organiser">organiser</option>
        </select>
      </div>

      {error && (
        <div className="bg-red-50 text-red-700 rounded-xl px-4 py-2 text-xs mb-4">{error}</div>
      )}

      <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wide text-zinc-500">
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Updated</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-zinc-100 hover:bg-zinc-50">
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2">
                    {r.avatar_url ? (
                      <img src={r.avatar_url} alt="" className="w-6 h-6 rounded-full object-cover" />
                    ) : (
                      <div className="w-6 h-6 rounded-full bg-zinc-100" />
                    )}
                    {r.display_name || '—'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full ${
                      r.role === 'organiser'
                        ? 'bg-[#E45826]/10 text-[#E45826]'
                        : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {r.role ?? 'unknown'}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-zinc-400 font-mono">{r.id.slice(0, 8)}…</td>
                <td className="px-4 py-3 text-xs text-zinc-500">
                  {new Date(r.updated_at).toLocaleDateString()}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  <button
                    onClick={() => setEditing(r)}
                    className="text-[#E45826] text-xs font-medium mr-3 inline-flex items-center gap-1"
                  >
                    <Pencil className="w-3 h-3" /> Edit
                  </button>
                  <button
                    onClick={() => setDeleting(r)}
                    className="text-red-600 text-xs font-medium inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" /> Delete
                  </button>
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={5} className="text-center text-zinc-400 text-sm py-16">
                  No profiles found.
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

      {editing && (
        <ProfileForm
          row={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
      {deleting && (
        <ConfirmDelete
          title={`Delete ${deleting.display_name || 'profile'}?`}
          body="This deletes the account and everything it owns: their opportunities, applications, and messages. This cannot be undone."
          onCancel={() => setDeleting(null)}
          onConfirm={async () => {
            const { error } = await gatewayDelete('profiles', deleting.id);
            if (error) setError(error);
            setDeleting(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function ProfileForm({
  row,
  onClose,
  onSaved,
}: {
  row: ProfileRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isCreate = !row;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState(row?.display_name ?? '');
  const [role, setRole] = useState(row?.role ?? 'artist');
  const [avatarUrl, setAvatarUrl] = useState(row?.avatar_url ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = isCreate
      ? await gatewayCreate('profiles', { email, password, full_name: fullName, role })
      : await gatewayUpdate('profiles', row.id, {
          display_name: fullName,
          role,
          avatar_url: avatarUrl || null,
        });
    setBusy(false);
    if (error) setError(error);
    else onSaved();
  };

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 px-4">
      <form
        onSubmit={submit}
        className="bg-white rounded-2xl p-6 w-full max-w-lg flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
      >
        <h2 className="font-extrabold text-lg tracking-tight">{isCreate ? 'New profile' : 'Edit profile'}</h2>
        {isCreate && (
          <>
            <Field label="Email">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </Field>
            <Field label="Password (min 6 chars)">
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              />
            </Field>
          </>
        )}
        <Field label="Display name">
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          />
        </Field>
        <Field label="Role">
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          >
            <option value="artist">artist</option>
            <option value="organiser">organiser</option>
          </select>
        </Field>
        {!isCreate && (
          <Field label="Avatar URL">
            <input
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://…"
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
        )}
        {error && <div className="text-xs text-red-600">{error}</div>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm rounded-xl border border-zinc-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 text-sm rounded-xl bg-[#E45826] text-white font-medium disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs uppercase tracking-wide text-zinc-500">{label}</span>
      {children}
    </label>
  );
}

export function ConfirmDelete({
  title,
  body,
  onCancel,
  onConfirm,
}: {
  title: string;
  body: string;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 px-4">
      <div className="bg-white rounded-2xl p-6 w-full max-w-md flex flex-col gap-4">
        <h2 className="font-extrabold text-lg tracking-tight">{title}</h2>
        <p className="text-sm text-zinc-600">{body}</p>
        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-sm rounded-xl border border-zinc-200"
          >
            Cancel
          </button>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onConfirm();
              setBusy(false);
            }}
            className="px-4 py-2 text-sm rounded-xl bg-red-600 text-white font-medium disabled:opacity-60"
          >
            {busy ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
