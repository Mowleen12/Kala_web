import React, { useCallback, useEffect, useState } from 'react';
import {
  BadgeCheck,
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  QrCode,
  Star,
  Trash2,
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
import {
  buildBuckets,
  countInBuckets,
  formatPeriodLabel,
  rangeToTimestamps,
  resolveDateRange,
} from '../lib/adminDates';
import type { AdminListState, AdminListUpdate } from '../lib/adminUrl';
import { runBulk } from '../lib/adminBulk';
import { ReviewDrawer } from './ReviewDrawer';
import { ConfirmDelete, Field } from './ProfilesView';
import { DateRangeControls } from './DateRangeControls';
import {
  Avatar,
  Card,
  CardHeader,
  EmptyRow,
  HeaderChip,
  LineChart,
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
  type Tone,
} from './ui';

interface ApplicationRow {
  id: string;
  opportunity_id: string;
  applicant_id: string;
  applicant_name: string;
  applicant_avatar: string | null;
  applicant_role?: string | null;
  skills?: string | null;
  status: string;
  rating: number | null;
  created_at: string;
}

interface ApplicationLite {
  id: string;
  opportunity_id: string;
  applicant_name: string;
  status: string;
  rating: number | null;
  created_at: string;
}

interface OpportunityOption {
  id: string;
  title: string;
  status?: string;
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

const STATUS_META: Record<string, { label: string; tone: Tone }> = {
  under_review: { label: 'Submitted', tone: 'neutral' },
  interview: { label: 'Interview', tone: 'orange' },
  shortlisted: { label: 'Shortlisted', tone: 'orange' },
  selected: { label: 'Selected', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' },
};

function statusMeta(status: string) {
  return STATUS_META[status] ?? { label: status.replace(/_/g, ' '), tone: 'neutral' as Tone };
}

export function ApplicationsView({
  state,
  update,
  session,
}: {
  state: AdminListState;
  update: AdminListUpdate;
  session: AdminSession;
}) {
  const [rows, setRows] = useState<ApplicationRow[]>([]);
  const [count, setCount] = useState(0);
  const { q: search, filter: status, page, from, to } = state;
  const range = resolveDateRange(from, to);
  const rangeLabel = formatPeriodLabel(range);
  const { dateFrom, dateTo } = rangeToTimestamps(range);
  const [activeFunnel, setActiveFunnel] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ApplicationRow | 'new' | null>(null);
  const [reviewing, setReviewing] = useState<ApplicationRow | null>(null);
  const [deleting, setDeleting] = useState<ApplicationRow | null>(null);
  const canCreate = canSession(session, 'applications', 'create');
  const canUpdate = canSession(session, 'applications', 'update');
  const canDelete = canSession(session, 'applications', 'delete');
  const [opportunities, setOpportunities] = useState<OpportunityOption[]>([]);
  const [allApps, setAllApps] = useState<ApplicationLite[]>([]);
  const [appTotal, setAppTotal] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);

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
      gatewayUpdate('applications', id, { status: nextStatus })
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

  const loadOverview = useCallback(async () => {
    const { rows, count } = await gatewayListAll<ApplicationLite>('applications', {
      dateFrom,
      dateTo,
    });
    setAllApps(rows);
    setAppTotal(count);
  }, [dateFrom, dateTo]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    gatewayList<OpportunityOption>('opportunities', { pageSize: 100 }).then(({ rows }) =>
      setOpportunities(rows)
    );
  }, []);

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const oppTitle = (id: string) =>
    opportunities.find((o) => o.id === id)?.title ?? id.slice(0, 8) + '…';

  const total = appTotal;
  const activeOppCount = opportunities.filter((o) => o.status === 'active').length;
  const shortlistedCount = allApps.filter(
    (a) => a.status === 'shortlisted' || a.status === 'selected'
  ).length;
  const selectedCount = allApps.filter((a) => a.status === 'selected').length;
  const screenedCount = allApps.filter((a) =>
    ['interview', 'shortlisted', 'selected', 'rejected'].includes(a.status)
  ).length;
  const ratedApps = allApps.filter((a) => a.rating !== null);
  const completionPct = allApps.length ? Math.round((ratedApps.length / allApps.length) * 100) : 0;
  const pctOf = (n: number) =>
    allApps.length ? Math.round((n / allApps.length) * 1000) / 10 : 0;

  const day = 86_400_000;
  const recentCount = allApps.filter(
    (a) => new Date(a.created_at).getTime() >= Date.now() - 30 * day
  ).length;
  const prevCount = allApps.filter((a) => {
    const t = new Date(a.created_at).getTime();
    return t >= Date.now() - 60 * day && t < Date.now() - 30 * day;
  }).length;
  const growthBadge =
    prevCount > 0
      ? `${recentCount >= prevCount ? '+' : ''}${((recentCount - prevCount) / prevCount * 100).toFixed(1)}%`
      : `${recentCount} new`;

  const juryPanelCount = new Set(
    (ratedApps.length ? ratedApps : allApps).map((a) => a.opportunity_id)
  ).size;

  const funnel = [
    { label: '1. Submitted Portfolios', value: total, pct: 100, color: '#E45826' },
    {
      label: '2. Jury Screened',
      value: screenedCount,
      pct: pctOf(screenedCount),
      color: '#C65324',
    },
    {
      label: '3. Shortlisted for Audition',
      value: shortlistedCount,
      pct: pctOf(shortlistedCount),
      color: '#2B2724',
    },
    {
      label: '4. Selected & Confirmed',
      value: selectedCount,
      pct: pctOf(selectedCount),
      color: '#2F7A50',
    },
  ];

  const selectedFunnel = activeFunnel !== null ? funnel[activeFunnel] : null;
  const buckets = buildBuckets(range);
  const bucketCounts = countInBuckets(allApps.map((a) => a.created_at), buckets);
  const velocityData = buckets.map((bucket, i) => ({
    label: bucket.label,
    value: bucketCounts[i],
    hint: `${bucket.rangeLabel} · ${formatWhole(bucketCounts[i])} applications received`,
  }));

  function exportSummary() {
    const header = ['Applicant', 'Opportunity', 'Status', 'Rating', 'Submitted'];
    const lines = allApps.map((a) => [
      a.applicant_name,
      oppTitle(a.opportunity_id),
      statusMeta(a.status).label,
      a.rating ?? '',
      formatShortDate(a.created_at),
    ]);
    const csv = [header, ...lines]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kala-applications-summary.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <PageHeader
        title="Applications & Jury Evaluations"
        subtitle={`${formatWhole(total)} applications this period • ${formatWhole(shortlistedCount)} shortlisted • ${formatWhole(selectedCount)} selected`}
      >
        <HeaderChip icon={QrCode}>{juryPanelCount} active jury panels</HeaderChip>
        {canCreate && (
          <button
            type="button"
            onClick={() => setEditing('new')}
            className="inline-flex h-10 items-center gap-2 rounded-[12px] border border-[#EDE7DF] bg-white px-3.5 text-[12.5px] font-semibold text-[#3A3531] shadow-[0_1px_2px_rgba(28,25,23,0.03)] transition-colors hover:border-[#D9521E] hover:text-[#D9521E]"
          >
            <Plus className="h-4 w-4 text-[#D9521E]" /> New application
          </button>
        )}
        <PrimaryButton icon={Download} onClick={exportSummary}>
          Export summary
        </PrimaryButton>
      </PageHeader>

      <DateRangeControls
        range={range}
        onChange={(next) => update({ from: next.from, to: next.to })}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Applications Submitted"
          value={formatWhole(total)}
          icon={FileText}
          badge={growthBadge}
          tone="orange"
          hint={`Across ${activeOppCount} active calls`}
        />
        <StatCard
          label="Shortlisted"
          value={formatWhole(shortlistedCount)}
          icon={Star}
          badge={`${pctOf(shortlistedCount).toFixed(1)}%`}
          tone="neutral"
          hint="Awaiting final audition"
        />
        <StatCard
          label="Selected Artists"
          value={formatWhole(selectedCount)}
          icon={BadgeCheck}
          badge="Confirmed"
          tone="green"
          hint={`${pctOf(selectedCount).toFixed(1)}% overall selection rate`}
        />
        <StatCard
          label="Jury Completion"
          value={`${completionPct}%`}
          icon={QrCode}
          badge={`${ratedApps.length} / ${allApps.length}`}
          tone="green"
          hint="QR scorecards submitted"
        />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Application Funnel"
            subtitle={`Stage-by-stage progression (${rangeLabel})`}
          />
          <div className="space-y-2 px-4 pb-5 sm:px-6">
            {funnel.map((row, i) => (
              <button
                key={row.label}
                type="button"
                aria-pressed={activeFunnel === i}
                onMouseEnter={() => setActiveFunnel(i)}
                onFocus={() => setActiveFunnel(i)}
                onClick={() => setActiveFunnel(i)}
                className={`block w-full rounded-[14px] px-2 py-2 text-left transition-colors ${
                  activeFunnel === i ? 'bg-[#FDF4EE]' : 'hover:bg-[#FBF8F3]'
                }`}
              >
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-[12.5px] font-bold text-[#2A2622]">{row.label}</span>
                  <span
                    className={`shrink-0 text-[11.5px] font-bold ${
                      i === funnel.length - 1 ? 'text-[#2F7A50]' : 'text-[#3A3531]'
                    }`}
                  >
                    {formatWhole(row.value)} ({row.pct}%)
                  </span>
                </div>
                <Meter value={row.pct} color={row.color} className="mt-2.5" />
              </button>
            ))}
            <div
              aria-live="polite"
              className="mt-2 min-h-[38px] rounded-[12px] bg-[#FBF8F3] px-3.5 py-2.5 text-[11.5px] leading-snug text-[#57534E]"
            >
              {selectedFunnel ? (
                <>
                  <span className="font-bold text-[#2A2622]">{selectedFunnel.label}</span>
                  {' · '}
                  {formatWhole(selectedFunnel.value)} of {formatWhole(total)} applications (
                  {selectedFunnel.pct}% of submissions)
                </>
              ) : (
                <span className="text-[#A39C94]">
                  Hover, focus, or tap a stage to inspect its share.
                </span>
              )}
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Application Activity"
            subtitle={`Applications received by period (${rangeLabel})`}
            right={<Pill tone="orange">{formatWhole(total)} IN PERIOD</Pill>}
          />
          <div className="px-4 pb-5 sm:px-6">
            <LineChart data={velocityData} unit="applications" />
          </div>
        </Card>
      </div>

      <Card className="mt-5 overflow-hidden">
        <CardHeader
          title="Applications Queue"
          subtitle={`Showing ${rows.length} of ${formatWhole(count)} applications`}
          right={
            <>
              <SearchField
                value={search}
                onChange={(e) => {
                  update({ q: e.target.value });
                }}
                placeholder="Search artist or call..."
                className="w-full sm:w-56"
              />
              <SelectField
                value={status}
                onChange={(e) => {
                  update({ filter: e.target.value });
                }}
                className="w-full sm:w-40"
              >
                <option value="">All stages</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.replace(/_/g, ' ')}
                  </option>
                ))}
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
              onClick={() => applyBulk('shortlisted')}
              className="inline-flex h-8 items-center rounded-lg bg-[#D9521E] px-3 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#C44616] disabled:opacity-60"
            >
              Shortlist
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => applyBulk('selected')}
              className="inline-flex h-8 items-center rounded-lg border border-[#EDE7DF] bg-white px-3 text-[11.5px] font-semibold text-[#3A3531] transition-colors hover:border-[#D9521E] hover:text-[#D9521E] disabled:opacity-60"
            >
              Select
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => applyBulk('rejected')}
              className="inline-flex h-8 items-center rounded-lg border border-[#EDE7DF] bg-white px-3 text-[11.5px] font-semibold text-[#B91C1C] transition-colors hover:border-[#B91C1C] disabled:opacity-60"
            >
              Reject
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

        <Table minWidth={canUpdate ? 940 : 900}>
          <thead className="bg-[#FBF8F3]">
            <tr>
              {canUpdate && (
                <Th className="w-10">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    aria-label="Select all applications on this page"
                    className="h-4 w-4 accent-[#D9521E]"
                  />
                </Th>
              )}
              <Th>Applicant</Th>
              <Th>Opportunity</Th>
              <Th>Jury Score</Th>
              <Th>Stage</Th>
              <Th>Submitted</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const meta = statusMeta(r.status);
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
                        aria-label={`Select ${r.applicant_name}`}
                        className="h-4 w-4 accent-[#D9521E]"
                      />
                    </Td>
                  )}
                  <Td>
                    <span className="flex items-center gap-3">
                      <Avatar name={r.applicant_name} src={r.applicant_avatar} size={36} />
                      <span className="min-w-0">
                        <span className="block font-bold leading-snug text-[#1F1B18]">
                          {r.applicant_name}
                        </span>
                        {r.skills && (
                          <span className="mt-0.5 block max-w-[180px] truncate text-[11px] text-[#8A847D]">
                            {r.skills.split(/[,;\n]/)[0]}
                          </span>
                        )}
                      </span>
                    </span>
                  </Td>
                  <Td className="max-w-[220px] text-[#57534E]">{oppTitle(r.opportunity_id)}</Td>
                  <Td className="whitespace-nowrap">
                    {r.rating !== null ? (
                      <span className="font-bold text-[#1F1B18]">{r.rating} / 5</span>
                    ) : (
                      <span className="text-[11.5px] text-[#8A847D]">Pending</span>
                    )}
                  </Td>
                  <Td>
                    <Pill tone={meta.tone}>{meta.label}</Pill>
                  </Td>
                  <Td className="whitespace-nowrap text-[11.5px] text-[#6B655F]">
                    {formatShortDate(r.created_at)}
                  </Td>
                  <Td className="whitespace-nowrap text-right">
                    <RowAction icon={Eye} onClick={() => setReviewing(r)} className="mr-4">
                      Dossier
                    </RowAction>
                    {canUpdate && (
                      <RowAction icon={Pencil} onClick={() => setEditing(r)} className="mr-4">
                        Edit
                      </RowAction>
                    )}
                    {canDelete && (
                      <RowAction
                        icon={Trash2}
                        tone="red"
                        title={`Delete application by ${r.applicant_name}`}
                        onClick={() => setDeleting(r)}
                      />
                    )}
                  </Td>
                </tr>
              );
            })}
            {!rows.length && (
              <EmptyRow colSpan={6 + (canUpdate ? 1 : 0)}>No applications found.</EmptyRow>
            )}
          </tbody>
        </Table>
        <div className="border-t border-[#F0ECE7]">
          <Pagination page={page} pages={pages} onPage={(p) => update({ page: p })} />
        </div>
      </Card>

      {editing && (
        <ApplicationForm
          row={editing === 'new' ? null : editing}
          opportunities={opportunities}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
            loadOverview();
          }}
        />
      )}
      {reviewing && (
        <ReviewDrawer
          application={reviewing}
          opportunityTitle={oppTitle(reviewing.opportunity_id)}
          session={session}
          onClose={() => setReviewing(null)}
          onChanged={() => {
            load();
            loadOverview();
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
            loadOverview();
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
