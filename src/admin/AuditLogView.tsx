import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  History,
  MessageSquare,
  QrCode,
  ShieldCheck,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import { gatewayList, gatewayListAll } from '../lib/adminGateway';
import {
  buildBuckets,
  countInBuckets,
  formatPeriodLabel,
  rangeToTimestamps,
  resolveDateRange,
} from '../lib/adminDates';
import type { AdminListState, AdminListUpdate } from '../lib/adminUrl';
import { DateRangeControls } from './DateRangeControls';
import {
  BarChart,
  Card,
  CardHeader,
  EmptyRow,
  HeaderChip,
  IconBadge,
  PageHeader,
  Pagination,
  Pill,
  PrimaryButton,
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

const ENTITY_LABEL: Record<string, string> = {
  profiles: 'profile',
  opportunities: 'production call',
  applications: 'application',
  review_notes: 'review note',
};

const ENTITY_ICON: Record<string, LucideIcon> = {
  profiles: UserCheck,
  opportunities: QrCode,
  applications: FileText,
  review_notes: MessageSquare,
};

function portalFor(entity: string): string {
  if (entity === 'opportunities') return 'Organiser Portal';
  if (entity === 'profiles' || entity === 'applications') return 'Artist Portal';
  return 'Admin Portal';
}

function eventTitle(entity: string, action: string): string {
  if (entity === 'review_notes') {
    return action === 'delete' ? 'Deleted review note' : 'Added review note';
  }
  if (entity === 'opportunities') {
    if (action === 'create') return 'Published production call';
    if (action === 'delete') return 'Deleted production call';
    return 'Updated production call';
  }
  const obj = ENTITY_LABEL[entity] ?? entity;
  if (entity === 'applications' && action === 'create') return 'Filed application';
  if (action === 'create') return `Created ${obj}`;
  if (action === 'delete') return `Deleted ${obj}`;
  return `Updated ${obj}`;
}

function categoryMeta(entity: string, action: string): { label: string; tone: Tone } {
  if (entity === 'review_notes') {
    return action === 'delete'
      ? { label: 'Note Delete', tone: 'red' }
      : { label: 'Review Note', tone: 'orange' };
  }
  if (entity === 'profiles') {
    if (action === 'create') return { label: 'Verification', tone: 'green' };
    if (action === 'delete') return { label: 'Profile Delete', tone: 'red' };
    return { label: 'Profile Edit', tone: 'neutral' };
  }
  if (entity === 'opportunities') {
    if (action === 'delete') return { label: 'Call Delete', tone: 'red' };
    if (action === 'create') return { label: 'Call Publish', tone: 'orange' };
    return { label: 'Call Edit', tone: 'orange' };
  }
  if (action === 'delete') return { label: 'Application Delete', tone: 'red' };
  if (action === 'create') return { label: 'Application', tone: 'orange' };
  return { label: 'Application Edit', tone: 'neutral' };
}

export function AuditLogView({
  state,
  update,
}: {
  state: AdminListState;
  update: AdminListUpdate;
}) {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [count, setCount] = useState(0);
  const { q: search, filter: category, page, from, to } = state;
  const range = resolveDateRange(from, to);
  const rangeLabel = formatPeriodLabel(range);
  const { dateFrom, dateTo } = rangeToTimestamps(range);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [allAudit, setAllAudit] = useState<AuditRow[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);

  const load = useCallback(async () => {
    const filters = category ? { entity: category } : undefined;
    const { rows, count, error } = await gatewayList<AuditRow>('audit_log', {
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
  }, [search, category, page]);

  const loadOverview = useCallback(async () => {
    const { rows, count } = await gatewayListAll<AuditRow>('audit_log', {
      dateFrom,
      dateTo,
    });
    setAllAudit(rows);
    setAuditTotal(count);
  }, [dateFrom, dateTo]);

  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  const now = Date.now();
  const day = 86_400_000;
  const verificationEvents = allAudit.filter((r) => r.entity === 'profiles');
  const verifiedPct = verificationEvents.length
    ? Math.round(
        (verificationEvents.filter((r) => r.admin_email).length / verificationEvents.length) * 100
      )
    : 100;
  const qrEvents = allAudit.filter((r) => r.entity === 'opportunities');
  const qrRecent = qrEvents.filter((r) => new Date(r.created_at).getTime() >= now - 30 * day).length;
  const policyFlags = allAudit.filter(
    (r) => !['profiles', 'opportunities', 'applications', 'review_notes'].includes(r.entity)
  ).length;

  const buckets = buildBuckets(range);
  const bucketCounts = countInBuckets(allAudit.map((r) => r.created_at), buckets);
  const days = buckets.map((bucket, i) => ({
    label: bucket.label,
    value: bucketCounts[i],
    hint: `${bucket.rangeLabel} · ${formatWhole(bucketCounts[i])} events`,
  }));

  function downloadLog() {
    const header = ['When', 'Admin', 'Entity', 'Action', 'Entity ID', 'Detail'];
    const lines = allAudit.map((r) => [
      new Date(r.created_at).toISOString(),
      r.admin_email || r.admin_id,
      r.entity,
      r.action,
      r.entity_id ?? '',
      JSON.stringify(r.detail ?? {}),
    ]);
    const csv = [header, ...lines]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kala-admin-audit-log.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <PageHeader
        title="Admin Audit Log"
        subtitle={`${formatWhole(auditTotal)} recorded events in period • Immutable portal trail`}
      >
        <HeaderChip icon={ShieldCheck}>{policyFlags} policy flags</HeaderChip>
        <PrimaryButton icon={Download} onClick={downloadLog}>
          Download log
        </PrimaryButton>
      </PageHeader>

      <DateRangeControls
        range={range}
        onChange={(next) => update({ from: next.from, to: next.to })}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Events in Period"
          value={formatWhole(auditTotal)}
          icon={History}
          badge="IN PERIOD"
          tone="neutral"
          hint="Administrative actions"
        />
        <StatCard
          label="Verifications"
          value={formatWhole(verificationEvents.length)}
          icon={ShieldCheck}
          badge={`${verifiedPct}% signed`}
          tone="green"
          hint="Profile & identity checks"
        />
        <StatCard
          label="Jury QR Events"
          value={formatWhole(qrEvents.length)}
          icon={QrCode}
          badge={`${qrRecent} last 30d`}
          tone="orange"
          hint="Scoped to audit panels"
        />
        <StatCard
          label="Policy Flags"
          value={formatWhole(policyFlags)}
          icon={CheckCircle2}
          badge={policyFlags === 0 ? 'Clear' : 'Review'}
          tone={policyFlags === 0 ? 'green' : 'orange'}
          hint={policyFlags === 0 ? 'No anomalous access events' : 'Needs policy review'}
        />
      </div>

      <Card className="mt-5">
        <CardHeader
          title={`Audit Activity (${rangeLabel})`}
          subtitle="Administrative actions logged across Artist and Organiser portals"
          right={<Pill tone="neutral">{formatWhole(auditTotal)} EVENTS</Pill>}
        />
        <div className="px-4 pb-5 sm:px-6">
          <BarChart data={days} unit="events" />
        </div>
      </Card>

      <Card className="mt-5 overflow-hidden">
        <CardHeader
          title="System Audit Trail"
          subtitle={`Showing ${rows.length} of ${formatWhole(count)} events`}
          right={
            <>
              <SearchField
                value={search}
                onChange={(e) => {
                  update({ q: e.target.value });
                }}
                placeholder="Search event or ID..."
                className="w-full sm:w-56"
              />
              <SelectField
                value={category}
                onChange={(e) => {
                  update({ filter: e.target.value });
                }}
                className="w-full sm:w-40"
              >
                <option value="">All categories</option>
                <option value="profiles">profiles</option>
                <option value="opportunities">opportunities</option>
                <option value="applications">applications</option>
                <option value="review_notes">review_notes</option>
              </SelectField>
            </>
          }
        />

        {error && (
          <div className="mx-6 mb-4 rounded-xl bg-red-50 px-4 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        <Table minWidth={900}>
          <thead className="bg-[#FBF8F3]">
            <tr>
              <Th>Event</Th>
              <Th>Portal</Th>
              <Th>Target ID</Th>
              <Th>Category</Th>
              <Th>Date</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const meta = categoryMeta(r.entity, r.action);
              const Icon = ENTITY_ICON[r.entity] ?? FileText;
              const isOpen = expanded === r.id;
              return (
                <React.Fragment key={r.id}>
                  <tr className="border-t border-[#F0ECE7] transition-colors hover:bg-[#FCFAF8]">
                    <Td>
                      <div className="flex items-center gap-3.5">
                        <IconBadge
                          icon={Icon}
                          className={
                            meta.label === 'Verification'
                              ? 'bg-[#EAF4EE] text-[#2F7A50]'
                              : meta.tone === 'red'
                                ? 'bg-[#FBEAEA] text-[#B93A2B]'
                                : meta.label === 'Profile Edit'
                                  ? 'bg-[#F4F0EB] text-[#57534E]'
                                  : ''
                          }
                        />
                        <button
                          type="button"
                          onClick={() => setExpanded(isOpen ? null : r.id)}
                          aria-expanded={isOpen}
                          className="min-w-0 text-left"
                        >
                          <span className="flex items-center gap-1.5 text-[12.5px] font-bold leading-snug text-[#1F1B18]">
                            {eventTitle(r.entity, r.action)}
                            {isOpen ? (
                              <ChevronDown className="h-3.5 w-3.5 text-[#8A847D]" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 text-[#C4BEB7]" />
                            )}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-[#8A847D]">
                            Actor: {r.admin_email || 'Network Admin'}
                          </span>
                        </button>
                      </div>
                    </Td>
                    <Td className="text-[11.5px] text-[#57534E]">{portalFor(r.entity)}</Td>
                    <Td className="font-mono text-[11.5px] text-[#8A847D]">
                      {r.entity_id ? `${r.entity_id.slice(0, 8)}…` : '—'}
                    </Td>
                    <Td>
                      <Pill tone={meta.tone}>{meta.label}</Pill>
                    </Td>
                    <Td className="whitespace-nowrap text-[11.5px] text-[#6B655F]">
                      {formatShortDate(r.created_at)}
                    </Td>
                  </tr>
                  {isOpen && (
                    <tr className="border-t border-[#F0ECE7]">
                      <td colSpan={5} className="bg-[#FCFAF8] px-6 py-4">
                        <pre className="max-h-64 overflow-auto rounded-xl border border-[#EAE4DC] bg-white p-3.5 text-[11px] leading-relaxed text-[#57534E]">
                          {JSON.stringify(r.detail, null, 2)}
                        </pre>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
            {!rows.length && <EmptyRow colSpan={5}>No audit entries yet.</EmptyRow>}
          </tbody>
        </Table>
        <div className="border-t border-[#F0ECE7]">
          <Pagination page={page} pages={pages} onPage={(p) => update({ page: p })} />
        </div>
      </Card>
    </div>
  );
}
