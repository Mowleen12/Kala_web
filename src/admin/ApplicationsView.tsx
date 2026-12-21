import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Trash2, Plus, Search, Star } from 'lucide-react';
import { gatewayList, gatewayGet, gatewayCreate, gatewayUpdate, gatewayDelete } from '../lib/adminGateway';
import { ConfirmDelete, Field } from './ProfilesView';

interface ApplicationRow {
  id: string;
  opportunity_id: string;
  applicant_id: string;
  applicant_name: string;
  applicant_avatar: string | null;
  status: string;
  rating: number | null;
  created_at: string;
}

interface OpportunityOption {
  id: string;
  title: string;
}

interface ProfileOption {
  id: string;
  display_name: string | null;
}

const PAGE_SIZE = 25;

const STATUSES = [
  'under_review',
  'interview',
  'shortlisted',
  'selected',
  'rejected',
  'withdrawn',
];

const STATUS_STYLES: Record<string, string> = {
  under_review: 'bg-zinc-100 text-zinc-600',
  interview: 'bg-sky-100 text-sky-700',
  shortlisted: 'bg-amber-100 text-amber-700',
  selected: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
  withdrawn: 'bg-zinc-100 text-zinc-400',
};

export function ApplicationsView() {
  const [rows, setRows] = useState<ApplicationRow[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ApplicationRow | 'new' | null>(null);
  const [deleting, setDeleting] = useState<ApplicationRow | null>(null);
  const [opportunities, setOpportunities] = useState<OpportunityOption[]>([]);

  const load = useCallback(async () => {
    const filters = status ? { status } : undefined;
    const { rows, count, error } = await gatewayList<ApplicationRow>('applications', {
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
    gatewayList<OpportunityOption>('opportunities', { pageSize: 100 }).then(({ rows }) =>
      setOpportunities(rows)
    );
  }, []);

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const oppTitle = (id: string) => opportunities.find((o) => o.id === id)?.title ?? id.slice(0, 8) + '…';

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">Applications</h1>
          <div className="text-xs text-zinc-500">{count} total</div>
        </div>
        <button
          onClick={() => setEditing('new')}
          className="flex items-center gap-2 bg-[#E45826] text-white rounded-xl px-4 py-2 text-sm font-medium hover:bg-[#d04d1f]"
        >
          <Plus className="w-4 h-4" /> New application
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
            placeholder="Search applicant or skills…"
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
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="bg-red-50 text-red-700 rounded-xl px-4 py-2 text-xs mb-4">{error}</div>
      )}

      <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wide text-zinc-500">
              <th className="px-4 py-3">Applicant</th>
              <th className="px-4 py-3">Opportunity</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Rating</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-zinc-100 hover:bg-zinc-50">
                <td className="px-4 py-3">
                  <span className="flex items-center gap-2">
                    {r.applicant_avatar ? (
                      <img
                        src={r.applicant_avatar}
                        alt=""
                        className="w-6 h-6 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-6 h-6 rounded-full bg-zinc-100" />
                    )}
                    {r.applicant_name}
                  </span>
                </td>
                <td className="px-4 py-3 text-zinc-500 max-w-[220px] truncate">
                  {oppTitle(r.opportunity_id)}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full ${
                      STATUS_STYLES[r.status] ?? 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {r.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {r.rating ? (
                    <span className="inline-flex items-center gap-1 text-xs text-amber-600">
                      <Star className="w-3 h-3 fill-amber-500 text-amber-500" /> {r.rating}
                    </span>
                  ) : (
                    <span className="text-zinc-300">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-zinc-500">
                  {new Date(r.created_at).toLocaleDateString()}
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
                <td colSpan={6} className="text-center text-zinc-400 text-sm py-16">
                  No applications found.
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
        <ApplicationForm
          row={editing === 'new' ? null : editing}
          opportunities={opportunities}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
      {deleting && (
        <ConfirmDelete
          title={`Delete application by ${deleting.applicant_name}?`}
          body="This removes the application record. The artist can apply again while the opportunity is open. This cannot be undone."
          onCancel={() => setDeleting(null)}
          onConfirm={async () => {
            const { error } = await gatewayDelete('applications', deleting.id);
            if (error) setError(error);
            setDeleting(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function ApplicationForm({
  row,
  opportunities,
  onClose,
  onSaved,
}: {
  row: ApplicationRow | null;
  opportunities: OpportunityOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const isCreate = !row;
  const [opportunityId, setOpportunityId] = useState(row?.opportunity_id ?? '');
  const [applicantId, setApplicantId] = useState(row?.applicant_id ?? '');
  const [applicantSearch, setApplicantSearch] = useState('');
  const [applicantHits, setApplicantHits] = useState<ProfileOption[]>([]);
  const [applicantPicked, setApplicantPicked] = useState<ProfileOption | null>(
    row ? { id: row.applicant_id, display_name: row.applicant_name } : null
  );
  const [appStatus, setAppStatus] = useState(row?.status ?? 'under_review');
  const [rating, setRating] = useState(row?.rating ? String(row.rating) : '');
  const [statement, setStatement] = useState('');
  const [skills, setSkills] = useState('');
  const [experienceYears, setExperienceYears] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [reelUrl, setReelUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!row) return;
    let cancelled = false;
    gatewayGet<Record<string, unknown>>('applications', row.id).then(({ row: full }) => {
      if (cancelled || !full) return;
      setStatement((full.statement as string) ?? '');
      setSkills((full.skills as string) ?? '');
      setExperienceYears(
        full.experience_years === null || full.experience_years === undefined
          ? ''
          : String(full.experience_years)
      );
      setPortfolioUrl((full.portfolio_url as string) ?? '');
      setReelUrl((full.reel_url as string) ?? '');
    });
    return () => {
      cancelled = true;
    };
  }, [row]);

  useEffect(() => {
    if (!applicantSearch.trim()) {
      setApplicantHits([]);
      return;
    }
    const t = setTimeout(() => {
      gatewayList<ProfileOption>('profiles', { search: applicantSearch, pageSize: 8 }).then(
        ({ rows }) => setApplicantHits(rows)
      );
    }, 300);
    return () => clearTimeout(t);
  }, [applicantSearch]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreate && (!applicantId || !opportunityId)) {
      setError('Pick both an applicant and an opportunity.');
      return;
    }
    const years = experienceYears === '' ? null : Number(experienceYears);
    if (years !== null && (Number.isNaN(years) || years < 0 || years > 80)) {
      setError('Experience years must be between 0 and 80.');
      return;
    }
    setBusy(true);
    setError(null);
    const payload: Record<string, unknown> = {
      status: appStatus,
      rating: rating ? Number(rating) : null,
      statement,
      skills,
      experience_years: years,
      portfolio_url: portfolioUrl || null,
      reel_url: reelUrl || null,
    };
    if (isCreate) {
      payload.applicant_id = applicantId;
      payload.opportunity_id = opportunityId;
    }
    const { error } = isCreate
      ? await gatewayCreate('applications', payload)
      : await gatewayUpdate('applications', row.id, payload);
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
        <h2 className="font-extrabold text-lg tracking-tight">{isCreate ? 'New application' : 'Edit application'}</h2>

        {isCreate && (
          <>
            <Field label="Opportunity">
              <select
                required
                value={opportunityId}
                onChange={(e) => setOpportunityId(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
              >
                <option value="">Select opportunity…</option>
                {opportunities.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.title}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Applicant">
              {applicantPicked ? (
                <div className="flex items-center gap-2 rounded-xl border border-zinc-200 px-3 py-2 text-sm">
                  <span className="flex-1">{applicantPicked.display_name || applicantPicked.id.slice(0, 8)}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setApplicantPicked(null);
                      setApplicantId('');
                      setApplicantSearch('');
                    }}
                    className="text-xs text-zinc-400 hover:text-zinc-600"
                  >
                    change
                  </button>
                </div>
              ) : (
                <>
                  <input
                    value={applicantSearch}
                    onChange={(e) => setApplicantSearch(e.target.value)}
                    placeholder="Search profiles by name…"
                    className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
                  />
                  {applicantHits.length > 0 && (
                    <div className="border border-zinc-200 rounded-xl divide-y divide-zinc-100 max-h-40 overflow-y-auto">
                      {applicantHits.map((p) => (
                        <button
                          type="button"
                          key={p.id}
                          onClick={() => {
                            setApplicantPicked(p);
                            setApplicantId(p.id);
                            setApplicantHits([]);
                          }}
                          className="block w-full text-left px-3 py-2 text-sm hover:bg-zinc-50"
                        >
                          {p.display_name || p.id.slice(0, 8)}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </Field>
          </>
        )}

        <div className="grid grid-cols-2 gap-4">
          <Field label="Status">
            <select
              value={appStatus}
              onChange={(e) => setAppStatus(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Rating">
            <select
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            >
              <option value="">—</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Skills">
            <input
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Experience years">
            <input
              type="number"
              min={0}
              max={80}
              value={experienceYears}
              onChange={(e) => setExperienceYears(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Portfolio URL">
            <input
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
              placeholder="https://…"
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
          <Field label="Reel URL">
            <input
              value={reelUrl}
              onChange={(e) => setReelUrl(e.target.value)}
              placeholder="https://…"
              className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
            />
          </Field>
        </div>

        <Field label="Statement">
          <textarea
            rows={4}
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
            className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm"
          />
        </Field>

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
