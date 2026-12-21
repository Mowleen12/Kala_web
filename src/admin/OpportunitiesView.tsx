import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Trash2, Plus, Search, Star } from 'lucide-react';
import { gatewayList, gatewayGet, gatewayCreate, gatewayUpdate, gatewayDelete } from '../lib/adminGateway';
import { ConfirmDelete, Field } from './ProfilesView';

interface OpportunityRow {
  id: string;
  organiser_id: string;
  organiser_name: string | null;
  title: string;
  category: string;
  status: string;
  featured: boolean;
  deadline: string | null;
  applicant_count: number;
}

const PAGE_SIZE = 25;

const CALL_TYPES = [
  'audition',
  'competition',
  'event',
  'showcase',
  'festival',
  'exhibition',
  'stage_production',
  'residency',
  'workshop',
  'commission',
];

function toIso(v: string): string | null {
  return v ? new Date(v).toISOString() : null;
}

function fromIso(v: string | null): string {
  if (!v) return '';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface OrganiserOption {
  id: string;
  display_name: string | null;
}

export function OpportunitiesView() {
  const [rows, setRows] = useState<OpportunityRow[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<OpportunityRow | 'new' | null>(null);
  const [deleting, setDeleting] = useState<OpportunityRow | null>(null);
  const [organisers, setOrganisers] = useState<OrganiserOption[]>([]);

  const load = useCallback(async () => {
    const filters = status ? { status } : undefined;
    const { rows, count, error } = await gatewayList<OpportunityRow>('opportunities', {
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
  }, [search, status, page]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    gatewayList<OrganiserOption>('profiles', { filters: { role: 'organiser' }, pageSize: 100 })
      .then(({ rows }) => setOrganisers(rows))
      .catch(() => setOrganisers([]));
  }, []);

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">Opportunities</h1>
          <div className="text-xs text-zinc-500">{count} total</div>
        </div>
        <button
          onClick={() => setEditing('new')}
          className="flex items-center gap-2 bg-[#E45826] text-white rounded-xl px-4 py-2 text-sm font-medium hover:bg-[#d04d1f]"
        >
          <Plus className="w-4 h-4" /> New opportunity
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
            placeholder="Search title, category, city…"
            className="w-full rounded-xl border border-zinc-200 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
          className="rounded-xl border border-zinc-200 px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          <option value="active">active</option>
          <option value="closed">closed</option>
        </select>
      </div>

      {error && (
        <div className="bg-red-50 text-red-700 rounded-xl px-4 py-2 text-xs mb-4">{error}</div>
      )}

      <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wide text-zinc-500">
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Organiser</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Featured</th>
              <th className="px-4 py-3">Deadline</th>
              <th className="px-4 py-3">Applicants</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-zinc-100 hover:bg-zinc-50">
                <td className="px-4 py-3 font-medium max-w-[220px] truncate">{r.title}</td>
                <td className="px-4 py-3 text-zinc-500">{r.category}</td>
                <td className="px-4 py-3 text-zinc-500">{r.organiser_name || '—'}</td>
                <td className="px-4 py-3">
                  <span
                    className={`text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full ${
                      r.status === 'active'
                        ? 'bg-green-100 text-green-700'
                        : 'bg-zinc-100 text-zinc-500'
                    }`}
                  >
                    {r.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {r.featured ? (
                    <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                  ) : (
                    <span className="text-zinc-300">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-zinc-500">
                  {r.deadline ? new Date(r.deadline).toLocaleDateString() : '—'}
                </td>
                <td className="px-4 py-3 text-zinc-500">{r.applicant_count}</td>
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
                <td colSpan={8} className="text-center text-zinc-400 text-sm py-16">
                  No opportunities found.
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
        <OpportunityForm
          row={editing === 'new' ? null : editing}
          organisers={organisers}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
      {deleting && (
        <ConfirmDelete
          title={`Delete “${deleting.title}”?`}
          body="This removes the opportunity and cascades to every application on it. This cannot be undone."
          onCancel={() => setDeleting(null)}
          onConfirm={async () => {
            const { error } = await gatewayDelete('opportunities', deleting.id);
            if (error) setError(error);
            setDeleting(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function OpportunityForm({
  row,
  organisers,
  onClose,
  onSaved,
}: {
  row: OpportunityRow | null;
  organisers: OrganiserOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const isCreate = !row;
  const [organiserId, setOrganiserId] = useState(row?.organiser_id ?? '');
  const [title, setTitle] = useState(row?.title ?? '');
  const [category, setCategory] = useState(row?.category ?? '');
  const [callType, setCallType] = useState('');
  const [opStatus, setOpStatus] = useState(row?.status ?? 'active');
  const [featured, setFeatured] = useState(row?.featured ?? false);
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');
  const [location, setLocation] = useState('');
  const [venue, setVenue] = useState('');
  const [city, setCity] = useState('');
  const [dateRange, setDateRange] = useState('');
  const [deadline, setDeadline] = useState('');
  const [compensation, setCompensation] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [organiserType, setOrganiserType] = useState('');
  const [collegeName, setCollegeName] = useState('');
  const [festName, setFestName] = useState('');
  const [collegeOnly, setCollegeOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Edit loads the full row (list view only fetches display columns).
  const [loaded, setLoaded] = useState(!row);
  useEffect(() => {
    if (!row) return;
    gatewayGetFull(row.id).then((full) => {
      if (full) {
        setDescription(full.description ?? '');
        setCallType(full.call_type ?? '');
        setRequirements((full.requirements ?? []).join('\n'));
        setLocation(full.location ?? '');
        setVenue(full.venue ?? '');
        setCity(full.city ?? '');
        setDateRange(full.date_range ?? '');
        setDeadline(fromIso(full.deadline));
        setCompensation(full.compensation ?? '');
        setImageUrl(full.image_url ?? '');
        setOrganiserType(full.organiser_type ?? '');
        setCollegeName(full.college_name ?? '');
        setFestName(full.fest_name ?? '');
        setCollegeOnly(Boolean(full.college_only));
      }
      setLoaded(true);
    });
  }, [row]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreate && !organiserId) {
      setError('Pick an organiser.');
      return;
    }
    setBusy(true);
    setError(null);
    const payload: Record<string, unknown> = {
      title,
      category,
      call_type: callType || null,
      status: opStatus,
      featured,
      description,
      requirements: requirements
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      location,
      venue,
      city,
      date_range: dateRange,
      compensation,
      image_url: imageUrl,
      organiser_type: organiserType || null,
      college_name: collegeName,
      fest_name: festName,
      college_only: collegeOnly,
      deadline: toIso(deadline),
    };
    if (isCreate) payload.organiser_id = organiserId;
    const { error } = isCreate
      ? await gatewayCreate('opportunities', payload)
      : await gatewayUpdate('opportunities', row.id, payload);
    setBusy(false);
    if (error) setError(error);
    else onSaved();
  };

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 px-4">
      <form
        onSubmit={submit}
        className="bg-white rounded-2xl p-6 w-full max-w-2xl flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
      >
        <h2 className="font-extrabold text-lg tracking-tight">
          {isCreate ? 'New opportunity' : 'Edit opportunity'}
        </h2>

        {isCreate && (
          <Field label="Organiser">
            <select
              required
              value={organiserId}
              onChange={(e) => setOrganiserId(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            >
              <option value="">Select organiser…</option>
              {organisers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.display_name || o.id.slice(0, 8)}
                </option>
              ))}
            </select>
          </Field>
        )}

        <div className="grid grid-cols-2 gap-4">
          <Field label="Title">
            <input
              required
              minLength={3}
              maxLength={300}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Category">
            <input
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Call type">
            <select
              value={callType}
              onChange={(e) => setCallType(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            >
              <option value="">—</option>
              {CALL_TYPES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Status">
            <select
              value={opStatus}
              onChange={(e) => setOpStatus(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            >
              <option value="active">active</option>
              <option value="closed">closed</option>
            </select>
          </Field>
          <Field label="Venue">
            <input
              required
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="City">
            <input
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Date range">
            <input
              required
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              placeholder="12–14 Mar 2027"
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Deadline">
            <input
              type="datetime-local"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Location">
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Compensation">
            <input
              value={compensation}
              onChange={(e) => setCompensation(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Organiser type">
            <input
              value={organiserType}
              onChange={(e) => setOrganiserType(e.target.value)}
              placeholder="venue / society"
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Image URL">
            <input
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://…"
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="College">
            <input
              value={collegeName}
              onChange={(e) => setCollegeName(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Fest name">
            <input
              value={festName}
              onChange={(e) => setFestName(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
        </div>

        <Field label="Description">
          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          />
        </Field>
        <Field label="Requirements (one per line)">
          <textarea
            rows={3}
            value={requirements}
            onChange={(e) => setRequirements(e.target.value)}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          />
        </Field>

        <div className="flex gap-6">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={featured}
              onChange={(e) => setFeatured(e.target.checked)}
            />
            Featured
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={collegeOnly}
              onChange={(e) => setCollegeOnly(e.target.checked)}
            />
            College only
          </label>
        </div>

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
            disabled={busy || !loaded}
            className="px-4 py-2 text-sm rounded-xl bg-[#E45826] text-white font-medium disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}

interface FullOpportunity {
  description: string | null;
  call_type: string | null;
  requirements: string[] | null;
  location: string | null;
  venue: string;
  city: string;
  date_range: string;
  deadline: string | null;
  compensation: string | null;
  image_url: string;
  organiser_type: string | null;
  college_name: string | null;
  fest_name: string | null;
  college_only: boolean;
}

async function gatewayGetFull(id: string): Promise<FullOpportunity | null> {
  const { row, error } = await gatewayGet<FullOpportunity>('opportunities', id);
  return error ? null : row;
}
