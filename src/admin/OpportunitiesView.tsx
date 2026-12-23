import React, { useCallback, useEffect, useState } from 'react';
import {
  Eye,
  Megaphone,
  Plus,
  QrCode,
  Star,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import {
  canSession,
  gatewayList,
  gatewayListAll,
  gatewayGet,
  gatewayCreate,
  gatewayUpdate,
  gatewayDelete,
  type AdminSession,
} from '../lib/adminGateway';
import { runBulk } from '../lib/adminBulk';
import { formatPeriodLabel, rangeToTimestamps, resolveDateRange } from '../lib/adminDates';
import type { AdminListState, AdminListUpdate } from '../lib/adminUrl';
import { ConfirmDelete, Field } from './ProfilesView';
import { DateRangeControls } from './DateRangeControls';
import {
  Card,
  CardHeader,
  Donut,
  EmptyRow,
  Meter,
  PageHeader,
  Pagination,
  Pill,
  PrimaryButton,
  RowAction,
  SearchField,
  SelectField,
  StatCard,
  Table,
  Td,
  Th,
  formatShortDate,
  formatWhole,
} from './ui';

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
  venue?: string;
  city?: string;
  call_type?: string | null;
  compensation?: string | null;
  created_at?: string;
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

function prettyLabel(v: string | null | undefined): string {
  if (!v) return '—';
  return v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function callStatus(deadline: string | null, status: string): { label: string; tone: 'green' | 'orange' | 'neutral' | 'red' } {
  if (status !== 'active') return { label: 'Closed', tone: 'neutral' };
  if (!deadline) return { label: 'Pending QR', tone: 'orange' };
  return { label: 'Verified', tone: 'green' };
}

interface OrganiserOption {
  id: string;
  display_name: string | null;
}

export function OpportunitiesView({
  state,
  update,
  session,
}: {
  state: AdminListState;
  update: AdminListUpdate;
  session: AdminSession;
}) {
  const [rows, setRows] = useState<OpportunityRow[]>([]);
  const [count, setCount] = useState(0);
  const { q: search, filter: status, page, from, to } = state;
  const range = resolveDateRange(from, to);
  const rangeLabel = formatPeriodLabel(range);
  const { dateFrom, dateTo } = rangeToTimestamps(range);
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);
  const [activeStatus, setActiveStatus] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<OpportunityRow | 'new' | null>(null);
  const [deleting, setDeleting] = useState<OpportunityRow | null>(null);
  const [organisers, setOrganisers] = useState<OrganiserOption[]>([]);
  const [allOpps, setAllOpps] = useState<OpportunityRow[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const canCreate = canSession(session, 'opportunities', 'create');
  const canUpdate = canSession(session, 'opportunities', 'update');
  const canDelete = canSession(session, 'opportunities', 'delete');
  const hasActions = canUpdate || canDelete;

  useEffect(() => {
    setSelected(new Set());
  }, [state.q, state.filter, state.page]);

  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggleAll = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allSelected) rows.forEach((r) => next.delete(r.id));
      else rows.forEach((r) => next.add(r.id));
      return next;
    });
  };
  const toggleRow = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const applyBulk = async (nextStatus: string) => {
    setBulkBusy(true);
    const res = await runBulk([...selected], (id) =>
      gatewayUpdate('opportunities', id, { status: nextStatus })
    );
    setBulkBusy(false);
    setSelected(new Set());
    if (res.failed.length) setError(`${res.failed.length} updates failed: ${res.failed[0].error}`);
    else setError(null);
    load();
    loadOverview();
  };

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

  const loadOverview = useCallback(async () => {
    const { rows } = await gatewayListAll<OpportunityRow>('opportunities', {
      dateFrom,
      dateTo,
    });
    setAllOpps(rows);
  }, [dateFrom, dateTo]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    gatewayList<OrganiserOption>('profiles', { filters: { role: 'organiser' }, pageSize: 100 })
      .then(({ rows }) => setOrganisers(rows))
      .catch(() => setOrganisers([]));
  }, []);

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  const activeCalls = allOpps.filter((o) => o.status === 'active');
  const activeCount = activeCalls.length;
  const auditions = activeCalls.filter((o) => o.call_type === 'audition').length;
  const residencies = activeCalls.filter((o) => o.call_type === 'residency').length;
  const newCalls = allOpps.filter(
    (o) => o.created_at && new Date(o.created_at).getTime() >= Date.now() - 30 * 86_400_000
  ).length;
  const organiserCount = new Set(allOpps.map((o) => o.organiser_id)).size;
  const soonCutoff = Date.now() + 30 * 86_400_000;
  const closingSoon = activeCalls.filter(
    (o) => o.deadline && new Date(o.deadline).getTime() <= soonCutoff
  ).length;
  const compensated = allOpps.filter((o) => (o.compensation ?? '').trim().length > 0).length;
  const pendingQr = activeCalls.filter((o) => !o.deadline || !o.call_type).length;

  const verifiedCount = activeCalls.filter((o) => o.deadline && o.call_type).length;
  const pendingCount = activeCalls.filter((o) => !o.deadline).length;
  const reviewCount = activeCalls.filter((o) => o.deadline && !o.call_type).length;
  const activeTotal = Math.max(1, activeCount);
  const verificationSegments = [
    { value: verifiedCount, color: '#D9521E', label: 'Verified' },
    { value: reviewCount, color: '#2B2724', label: 'In Review' },
    { value: pendingCount, color: '#D9D2C9', label: 'Pending QR' },
  ];
  const totalApplicants = allOpps.reduce((sum, o) => sum + (o.applicant_count ?? 0), 0);
  const avgApps = allOpps.length ? Math.round(totalApplicants / allOpps.length) : 0;
  const topCalls = [...allOpps]
    .sort((a, b) => (b.applicant_count ?? 0) - (a.applicant_count ?? 0))
    .slice(0, 5);
  const selectedCall = topCalls.find((o) => o.id === selectedCallId) ?? null;
  const maxCallApps = Math.max(1, topCalls[0]?.applicant_count ?? 1);
  const barColors = ['#D9521E', '#D9521E', '#2B2724', '#2B2724', '#CFC7BD'];

  return (
    <div>
      <PageHeader
        title="Opportunities & Production Calls"
        subtitle={`${formatWhole(activeCount)} active calls • ${formatWhole(auditions)} auditions • ${formatWhole(residencies)} residencies`}
      >
        {canCreate && (
          <PrimaryButton icon={Plus} onClick={() => setEditing('new')}>
            Publish call
          </PrimaryButton>
        )}
      </PageHeader>

      <DateRangeControls
        range={range}
        onChange={(next) => update({ from: next.from, to: next.to })}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active Calls"
          value={formatWhole(activeCount)}
          icon={Megaphone}
          badge={`+${newCalls} new`}
          tone="orange"
          hint={`Across ${organiserCount} verified organisers`}
        />
        <StatCard
          label="Open Auditions"
          value={formatWhole(auditions)}
          icon={TrendingUp}
          badge={`${closingSoon} closing`}
          tone="neutral"
          hint="Stage, music & dance calls"
        />
        <StatCard
          label="Residencies"
          value={formatWhole(residencies)}
          icon={Star}
          badge={compensated ? 'Stipend OK' : 'No stipend'}
          tone="green"
          hint={`${compensated} with honoraria listed`}
        />
        <StatCard
          label="Pending QR"
          value={formatWhole(pendingQr)}
          icon={QrCode}
          badge="Needs review"
          tone="orange"
          hint="Awaiting jury panel issuance"
        />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.65fr_1fr]">
        <Card>
          <CardHeader
            title="Submissions by Production Call"
            subtitle={`Top 5 calls ranked by verified artist applications (${rangeLabel})`}
            right={<Pill tone="neutral">{formatWhole(totalApplicants)} TOTAL</Pill>}
          />
          <div className="space-y-2 px-4 pb-5 sm:px-6">
            {topCalls.map((o, i) => {
              const pct = Math.round(((o.applicant_count ?? 0) / maxCallApps) * 100);
              const isActive = selectedCallId === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={isActive}
                  onMouseEnter={() => setSelectedCallId(o.id)}
                  onFocus={() => setSelectedCallId(o.id)}
                  onClick={() => setSelectedCallId(o.id)}
                  className={`block w-full rounded-[14px] px-2 py-2 text-left transition-colors ${
                    isActive ? 'bg-[#FDF4EE]' : 'hover:bg-[#FBF8F3]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate text-[12.5px] font-bold text-[#2A2622]">{o.title}</span>
                    <span className="shrink-0 text-[11.5px] font-semibold text-[#57534E]">
                      {o.applicant_count ?? 0} apps
                    </span>
                  </div>
                  <Meter value={pct} color={barColors[i] ?? '#D9D2C9'} className="mt-2" />
                </button>
              );
            })}
            {!topCalls.length && (
              <p className="text-[12px] text-[#A39C94]">No production calls yet.</p>
            )}
            <div
              aria-live="polite"
              className="mt-2 min-h-[42px] rounded-[12px] bg-[#FBF8F3] px-3.5 py-2.5 text-[11.5px] leading-snug text-[#57534E]"
            >
              {selectedCall ? (
                <>
                  <span className="font-bold text-[#2A2622]">
                    {selectedCall.venue || 'Venue TBD'}
                    {selectedCall.city ? `, ${selectedCall.city}` : ''}
                  </span>
                  {' · '}
                  {prettyLabel(selectedCall.call_type)} · Deadline {formatShortDate(selectedCall.deadline)} ·{' '}
                  {selectedCall.applicant_count ?? 0} applications
                </>
              ) : (
                <span className="text-[#A39C94]">
                  Hover, focus, or tap a call bar to see venue, type, and deadline.
                </span>
              )}
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Verification Status"
            subtitle="Host compliance & jury QR readiness"
          />
          <div className="px-6 pb-6">
            <div className="flex items-center gap-5">
              <Donut
                segments={verificationSegments}
                center={formatWhole(activeCount)}
                centerSub="CALLS"
                activeIndex={activeStatus}
                onActiveChange={setActiveStatus}
              />
              <div className="min-w-0 flex-1 space-y-1">
                {[
                  { label: 'Verified', value: verifiedCount, color: '#D9521E' },
                  { label: 'In Review', value: reviewCount, color: '#2B2724' },
                  { label: 'Pending QR', value: pendingCount, color: '#D9D2C9' },
                ].map((s, i) => (
                  <button
                    key={s.label}
                    type="button"
                    onMouseEnter={() => setActiveStatus(i)}
                    onFocus={() => setActiveStatus(i)}
                    onClick={() => setActiveStatus(i)}
                    className={`flex w-full items-center justify-between gap-2 rounded-[10px] px-2 py-1.5 text-[11.5px] text-[#57534E] transition-colors ${
                      activeStatus === i ? 'bg-[#FBF8F3]' : 'hover:bg-[#FBF8F3]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: s.color }}
                      />
                      {s.label} ({s.value})
                    </span>
                    <span className="text-[11px] font-semibold text-[#8A847D]">
                      {Math.round((s.value / activeTotal) * 100)}%
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-6 flex items-center justify-between gap-3 border-t border-[#F0ECE7] pt-4">
              <span className="text-[11.5px] text-[#8A847D]">Avg. applications per call</span>
              <Pill tone="green">{avgApps} apps</Pill>
            </div>
          </div>
        </Card>
      </div>

      <Card className="mt-5 overflow-hidden">
        <CardHeader
          title="All Production Calls"
          subtitle={`Showing ${rows.length} of ${formatWhole(count)} ${
            status ? `${prettyLabel(status).toLowerCase()} ` : ''
          }calls`}
          right={
            <>
              <SearchField
                value={search}
                onChange={(e) => {
                  update({ q: e.target.value });
                }}
                placeholder="Search call or venue..."
                className="w-full sm:w-56"
              />
              <SelectField
                value={status}
                onChange={(e) => {
                  update({ filter: e.target.value });
                }}
                className="w-full sm:w-40"
              >
                <option value="">All statuses</option>
                <option value="active">active</option>
                <option value="closed">closed</option>
              </SelectField>
            </>
          }
        />

        {error && (
          <div className="mx-6 mb-4 rounded-xl bg-red-50 px-4 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        {canUpdate && selected.size > 0 && (
          <div className="mx-6 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#EDE7DF] bg-[#FBF8F3] px-4 py-2.5">
            <span className="mr-1 text-[11.5px] font-bold text-[#3A3531]">
              {selected.size} selected
            </span>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => applyBulk('closed')}
              className="inline-flex h-8 items-center rounded-lg bg-[#D9521E] px-3 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#C44616] disabled:opacity-60"
            >
              Close
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => applyBulk('active')}
              className="inline-flex h-8 items-center rounded-lg border border-[#EDE7DF] bg-white px-3 text-[11.5px] font-semibold text-[#3A3531] transition-colors hover:border-[#D9521E] hover:text-[#D9521E] disabled:opacity-60"
            >
              Reopen
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => setSelected(new Set())}
              className="inline-flex h-8 items-center rounded-lg px-2.5 text-[11.5px] font-semibold text-[#7A746D] transition-colors hover:text-[#3A3531] disabled:opacity-60"
            >
              Clear
            </button>
          </div>
        )}

        <Table minWidth={canUpdate ? 900 : 860}>
          <thead className="bg-[#FBF8F3]">
            <tr>
              {canUpdate && (
                <Th className="w-10">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    aria-label="Select all opportunities on this page"
                    className="h-4 w-4 accent-[#D9521E]"
                  />
                </Th>
              )}
              <Th>Call Title &amp; Venue</Th>
              <Th>Type</Th>
              <Th>Applications</Th>
              <Th>Deadline</Th>
              <Th>Status</Th>
              {hasActions && <Th className="text-right">Actions</Th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const st = callStatus(r.deadline, r.status);
              return (
                <tr
                  key={r.id}
                  className={`border-t border-[#F0ECE7] transition-colors hover:bg-[#FCFAF8] ${
                    selected.has(r.id) ? 'bg-[#FDF8F4]' : ''
                  }`}
                >
                  {canUpdate && (
                    <Td>
                      <input
                        type="checkbox"
                        checked={selected.has(r.id)}
                        onChange={() => toggleRow(r.id)}
                        aria-label={`Select ${r.title}`}
                        className="h-4 w-4 accent-[#D9521E]"
                      />
                    </Td>
                  )}
                  <Td>
                    <div className="flex items-center gap-2">
                      <span className="font-bold leading-snug text-[#1F1B18]">{r.title}</span>
                      {r.featured && (
                        <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" />
                      )}
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-[#8A847D]">
                      {[r.venue, r.city].filter(Boolean).join(' • ') || '—'}
                    </div>
                  </Td>
                  <Td className="text-[#57534E]">{prettyLabel(r.call_type || r.category)}</Td>
                  <Td className="font-bold text-[#1F1B18]">{r.applicant_count ?? 0}</Td>
                  <Td className="whitespace-nowrap text-[11.5px] text-[#6B655F]">
                    {formatShortDate(r.deadline)}
                  </Td>
                  <Td>
                    <Pill tone={st.tone}>{st.label}</Pill>
                  </Td>
                  {hasActions && (
                    <Td className="whitespace-nowrap text-right">
                      {canUpdate && (
                        <RowAction
                          icon={Eye}
                          onClick={() => setEditing(r)}
                          className={canDelete ? 'mr-4' : ''}
                        >
                          Inspect
                        </RowAction>
                      )}
                      {canDelete && (
                        <RowAction
                          icon={Trash2}
                          tone="red"
                          title={`Delete ${r.title}`}
                          onClick={() => setDeleting(r)}
                        />
                      )}
                    </Td>
                  )}
                </tr>
              );
            })}
            {!rows.length && (
              <EmptyRow colSpan={5 + (canUpdate ? 1 : 0) + (hasActions ? 1 : 0)}>
                No opportunities found.
              </EmptyRow>
            )}
          </tbody>
        </Table>
        <div className="border-t border-[#F0ECE7]">
          <Pagination page={page} pages={pages} onPage={(p) => update({ page: p })} />
        </div>
      </Card>

      {editing && (
        <OpportunityForm
          row={editing === 'new' ? null : editing}
          organisers={organisers}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
            loadOverview();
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
            loadOverview();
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
