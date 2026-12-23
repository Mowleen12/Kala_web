import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  FileText,
  Megaphone,
  Pencil,
  Plus,
  QrCode,
  Trash2,
  Users,
  type LucideIcon,
} from 'lucide-react';
import {
  canSession,
  gatewayList,
  gatewayCreate,
  gatewayUpdate,
  gatewayDelete,
  type AdminSession,
} from '../lib/adminGateway';
import type { AdminListState, AdminListUpdate } from '../lib/adminUrl';
import {
  Avatar,
  BarChart,
  Card,
  CardHeader,
  Donut,
  EmptyRow,
  HeaderChip,
  IconBadge,
  LegendDot,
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
  formatMonthKey,
  formatShortDate,
  formatWhole,
} from './ui';

interface ProfileRow {
  id: string;
  role: string | null;
  display_name: string | null;
  avatar_url: string | null;
  updated_at: string;
}

interface OppLite {
  id: string;
  organiser_id: string;
  organiser_name: string | null;
  title: string;
  category: string;
  status: string;
  call_type: string | null;
  deadline: string | null;
  applicant_count: number;
  created_at: string;
}

interface AppLite {
  id: string;
  opportunity_id: string;
  applicant_id: string;
  skills: string | null;
  status: string;
  rating: number | null;
  created_at: string;
}

interface AuditLite {
  id: string;
  admin_email: string | null;
  entity: string;
  action: string;
  entity_id: string | null;
  created_at: string;
}

interface Overview {
  profiles: ProfileRow[];
  profileCount: number;
  opps: OppLite[];
  oppCount: number;
  apps: AppLite[];
  appCount: number;
  audit: AuditLite[];
}

const EMPTY_OVERVIEW: Overview = {
  profiles: [],
  profileCount: 0,
  opps: [],
  oppCount: 0,
  apps: [],
  appCount: 0,
  audit: [],
};

const PAGE_SIZE = 25;

const ENTITY_META: Record<string, { label: string; icon: LucideIcon }> = {
  profiles: { label: 'profile', icon: Users },
  opportunities: { label: 'production call', icon: Megaphone },
  applications: { label: 'application', icon: FileText },
};

const ACTION_LABEL: Record<string, string> = {
  create: 'Created',
  update: 'Updated',
  delete: 'Deleted',
};

function lastSixMonths() {
  const now = new Date();
  return Array.from({ length: 6 }, (_, idx) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (5 - idx), 1);
    return {
      key: formatMonthKey(date),
      label: date.toLocaleDateString('en-US', { month: 'short' }),
      date,
    };
  });
}

export function ProfilesView({
  state,
  update,
  session,
}: {
  state: AdminListState;
  update: AdminListUpdate;
  session: AdminSession;
}) {
  const [rows, setRows] = useState<ProfileRow[]>([]);
  const [count, setCount] = useState(0);
  const { q: search, filter: role, page } = state;
  const canCreate = canSession(session, 'profiles', 'create');
  const canUpdate = canSession(session, 'profiles', 'update');
  const canDelete = canSession(session, 'profiles', 'delete');
  const hasActions = canUpdate || canDelete;
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ProfileRow | 'new' | null>(null);
  const [deleting, setDeleting] = useState<ProfileRow | null>(null);
  const [overview, setOverview] = useState<Overview>(EMPTY_OVERVIEW);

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

  const loadOverview = useCallback(async () => {
    const [profilesRes, oppsRes, appsRes, auditRes] = await Promise.all([
      gatewayList<ProfileRow>('profiles', { pageSize: 100 }),
      gatewayList<OppLite>('opportunities', { pageSize: 100 }),
      gatewayList<AppLite>('applications', { pageSize: 100 }),
      gatewayList<AuditLite>('audit_log', { pageSize: 100 }),
    ]);
    setOverview({
      profiles: profilesRes.rows,
      profileCount: profilesRes.count,
      opps: oppsRes.rows,
      oppCount: oppsRes.count,
      apps: appsRes.rows,
      appCount: appsRes.count,
      audit: auditRes.rows,
    });
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  const { profiles: allProfiles, opps, apps, audit } = overview;
  const profileTotal = overview.profileCount || count;
  const artistCount = allProfiles.filter((p) => p.role === 'artist').length;
  const organiserCount = allProfiles.filter((p) => p.role === 'organiser').length;
  const activeOpps = opps.filter((o) => o.status === 'active');
  const activeOppCount = activeOpps.length;
  const auditions = activeOpps.filter((o) => o.call_type === 'audition').length;
  const residencies = activeOpps.filter((o) => o.call_type === 'residency').length;
  const soonCutoff = Date.now() + 30 * 86_400_000;
  const closingSoon = activeOpps.filter(
    (o) => o.deadline && new Date(o.deadline).getTime() <= soonCutoff
  ).length;
  const shortlisted = apps.filter((a) => a.status === 'shortlisted').length;
  const selected = apps.filter((a) => a.status === 'selected').length;
  const rated = apps.filter((a) => a.rating !== null);
  const ratedPct = apps.length ? Math.round((rated.length / apps.length) * 100) : 0;
  const juryPanels = new Set(rated.map((a) => a.opportunity_id)).size;

  const month30 = Date.now() - 30 * 86_400_000;
  const month60 = Date.now() - 60 * 86_400_000;
  const profilesUpdatedRecently = allProfiles.filter(
    (p) => new Date(p.updated_at).getTime() >= month30
  ).length;
  const profilesGrowth = profileTotal
    ? Math.round((profilesUpdatedRecently / profileTotal) * 100)
    : 0;
  const appsRecent = apps.filter((a) => new Date(a.created_at).getTime() >= month30).length;
  const appsPrev = apps.filter((a) => {
    const t = new Date(a.created_at).getTime();
    return t >= month60 && t < month30;
  }).length;
  const appsBadge = appsPrev
    ? `${appsRecent >= appsPrev ? '+' : ''}${Math.round(((appsRecent - appsPrev) / appsPrev) * 100)}%`
    : `${appsRecent} new`;

  const months = lastSixMonths();
  const appsByMonth = new Map<string, number>();
  for (const a of apps) {
    const key = formatMonthKey(new Date(a.created_at));
    appsByMonth.set(key, (appsByMonth.get(key) ?? 0) + 1);
  }
  const profilesByMonth = new Map<string, number>();
  for (const p of allProfiles) {
    const key = formatMonthKey(new Date(p.updated_at));
    profilesByMonth.set(key, (profilesByMonth.get(key) ?? 0) + 1);
  }
  const activityData = months.map((m) => ({
    label: m.label,
    value: appsByMonth.get(m.key) ?? 0,
  }));
  const activityLine = months.map((m) => profilesByMonth.get(m.key) ?? 0);
  const rangeLabel = (() => {
    const first = months[0].date;
    const last = months[5].date;
    if (first.getFullYear() === last.getFullYear()) {
      return `${first.toLocaleDateString('en-US', { month: 'short' })} – ${last.toLocaleDateString('en-US', { month: 'short' })} ${last.getFullYear()}`;
    }
    return `${first.toLocaleDateString('en-US', { month: 'short' })} ${first.getFullYear()} – ${last.toLocaleDateString('en-US', { month: 'short' })} ${last.getFullYear()}`;
  })();

  const categoryCounts = new Map<string, number>();
  for (const o of opps) {
    if (o.category) categoryCounts.set(o.category, (categoryCounts.get(o.category) ?? 0) + 1);
  }
  const topCategories = [...categoryCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const categoryTotal = Math.max(1, opps.length);
  const categoryColors = ['#D9521E', '#E8794A', '#2B2724', '#D9D2C9'];
  const artistPct = profileTotal ? Math.round((artistCount / Math.max(1, allProfiles.length)) * 100) : 0;
  const organiserPct = 100 - artistPct;

  const appByApplicant = new Map<string, AppLite>();
  for (const a of apps) if (!appByApplicant.has(a.applicant_id)) appByApplicant.set(a.applicant_id, a);
  const oppByOrganiser = new Map<string, OppLite>();
  for (const o of opps) if (!oppByOrganiser.has(o.organiser_id)) oppByOrganiser.set(o.organiser_id, o);
  const disciplineFor = (r: ProfileRow) => {
    if (r.role === 'organiser') return oppByOrganiser.get(r.id)?.category ?? '—';
    const skills = appByApplicant.get(r.id)?.skills;
    if (skills) return skills.split(/[,;\n]/)[0]?.trim() || '—';
    return '—';
  };

  const topOpportunities = [...opps]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 4);
  const recentAudit = audit.slice(0, 4);

  return (
    <div>
      <PageHeader
        title="Admin Overview & Profiles"
        subtitle={`${formatWhole(profileTotal)} total profiles • ${formatWhole(activeOppCount)} active opportunities • ${formatWhole(overview.appCount)} applications this cycle`}
      >
        <HeaderChip icon={CalendarDays}>{rangeLabel}</HeaderChip>
        {canCreate && (
          <PrimaryButton icon={Plus} onClick={() => setEditing('new')}>
            New profile
          </PrimaryButton>
        )}
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Profiles"
          value={formatWhole(profileTotal)}
          icon={Users}
          badge={`${profilesGrowth >= 0 ? '+' : ''}${profilesGrowth}% mo`}
          tone="orange"
          hint={`${artistCount} Artists • ${organiserCount} Organisers`}
        />
        <StatCard
          label="Active Opportunities"
          value={formatWhole(activeOppCount)}
          icon={Megaphone}
          badge={`${closingSoon} closing`}
          tone="neutral"
          hint={`${auditions} Auditions • ${residencies} Residencies`}
        />
        <StatCard
          label="Applications Submitted"
          value={formatWhole(overview.appCount)}
          icon={FileText}
          badge={appsBadge}
          tone="orange"
          hint={`${shortlisted} Shortlisted • ${selected} Selected`}
        />
        <StatCard
          label="Jury QR Evaluations"
          value={formatWhole(rated.length)}
          icon={QrCode}
          badge={`${ratedPct}% done`}
          tone="green"
          hint={`${juryPanels} active jury panels`}
        />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.85fr_1fr]">
        <Card>
          <CardHeader
            title="Monthly Activity & Applications"
            subtitle={`Submissions received vs. verified profile registrations (${rangeLabel})`}
            right={
              <div className="flex items-center gap-4 pt-1">
                <LegendDot color="#D9521E">Applications</LegendDot>
                <LegendDot color="#2B2724">New Profiles</LegendDot>
              </div>
            }
          />
          <div className="px-4 pb-5 sm:px-6">
            <BarChart data={activityData} line={activityLine} />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Network Composition"
            subtitle="Role distribution & top artistic disciplines"
          />
          <div className="px-6 pb-6">
            <div className="flex items-center gap-5">
              <Donut
                segments={[
                  { value: artistCount, color: '#D9521E' },
                  { value: organiserCount, color: '#2B2724' },
                ]}
                center={formatWhole(profileTotal)}
                centerSub="TOTAL"
              />
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-[#D9521E]" />
                  <span className="text-[11.5px] text-[#57534E]">
                    Artists{' '}
                    <span className="font-semibold text-[#2A2622]">({artistPct}%)</span>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-[#2B2724]" />
                  <span className="text-[11.5px] text-[#57534E]">
                    Organisers{' '}
                    <span className="font-semibold text-[#2A2622]">({organiserPct}%)</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-6 space-y-3.5">
              {topCategories.map(([name, n], i) => (
                <div key={name}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate text-[11.5px] font-medium text-[#3A3531]">{name}</span>
                    <span className="shrink-0 text-[11px] font-semibold text-[#8A847D]">
                      {Math.round((n / categoryTotal) * 100)}%
                    </span>
                  </div>
                  <Meter
                    value={(n / categoryTotal) * 100}
                    color={categoryColors[i % categoryColors.length]}
                    className="mt-2"
                  />
                </div>
              ))}
              {!topCategories.length && (
                <p className="text-[11.5px] text-[#A39C94]">No categories recorded yet.</p>
              )}
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.05fr_1fr]">
        <Card>
          <CardHeader
            title="Active Opportunities & Calls"
            subtitle="Recent production calls and venue verification queue"
            right={<Pill tone="orange">{activeOppCount} LIVE</Pill>}
          />
          <div className="pb-2">
            {topOpportunities.map((o) => {
              const soon =
                o.deadline && new Date(o.deadline).getTime() <= soonCutoff &&
                new Date(o.deadline).getTime() >= Date.now();
              const tone = o.status === 'active' ? (o.deadline ? 'green' : 'orange') : 'neutral';
              const label =
                o.status !== 'active' ? 'Closed' : !o.deadline ? 'Review' : soon ? 'Review' : 'Active';
              return (
                <div
                  key={o.id}
                  className="flex items-start justify-between gap-4 border-t border-[#F0ECE7] px-6 py-4 first:border-t-0"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold leading-snug text-[#1F1B18]">
                      {o.title}
                    </div>
                    <div className="mt-1 text-[11.5px] text-[#8A847D]">
                      {o.organiser_name || '—'} • {o.applicant_count} applications
                    </div>
                  </div>
                  <Pill tone={tone}>{label}</Pill>
                </div>
              );
            })}
            {!topOpportunities.length && (
              <p className="px-6 pb-5 text-[12px] text-[#A39C94]">No opportunities yet.</p>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Recent Audit Log"
            subtitle="Latest administrative actions across portals"
            right={<Pill tone="neutral">LIVE LOG</Pill>}
          />
          <div className="pb-2">
            {recentAudit.map((a) => {
              const meta = ENTITY_META[a.entity] ?? { label: a.entity, icon: FileText };
              const Icon = meta.icon;
              return (
                <div
                  key={a.id}
                  className="flex items-start gap-3.5 border-t border-[#F0ECE7] px-6 py-4 first:border-t-0"
                >
                  <IconBadge icon={Icon} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-bold leading-snug text-[#1F1B18]">
                      {ACTION_LABEL[a.action] ?? a.action} {meta.label}
                      {a.entity_id ? ` · ${a.entity_id.slice(0, 8)}…` : ''}
                    </div>
                    <div className="mt-1 text-[11px] text-[#8A847D]">
                      By {a.admin_email || 'Admin'} • Portal
                    </div>
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-[10.5px] text-[#8A847D]">
                    {formatShortDate(a.created_at)}
                  </span>
                </div>
              );
            })}
            {!recentAudit.length && (
              <p className="px-6 pb-5 text-[12px] text-[#A39C94]">No audit activity yet.</p>
            )}
          </div>
        </Card>
      </div>

      <Card className="mt-5 overflow-hidden">
        <CardHeader
          title="Profiles Directory"
          subtitle={`Showing ${rows.length} of ${
            search || role ? count : profileTotal
          } total profiles`}
          right={
            <>
              <SearchField
                value={search}
                onChange={(e) => {
                  update({ q: e.target.value });
                }}
                placeholder="Search name or role..."
                className="w-full sm:w-56"
              />
              <SelectField
                value={role}
                onChange={(e) => {
                  update({ filter: e.target.value });
                }}
                className="w-full sm:w-36"
              >
                <option value="">All roles</option>
                <option value="artist">artist</option>
                <option value="organiser">organiser</option>
              </SelectField>
            </>
          }
        />

        {error && (
          <div className="mx-6 mb-4 rounded-xl bg-red-50 px-4 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        <Table minWidth={820}>
          <thead className="bg-[#FBF8F3]">
            <tr>
              <Th>Name</Th>
              <Th>Role</Th>
              <Th>Discipline / Org</Th>
              <Th>ID</Th>
              <Th>Updated</Th>
              {hasActions && <Th className="text-right">Actions</Th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-[#F0ECE7] transition-colors hover:bg-[#FCFAF8]">
                <Td>
                  <span className="flex items-center gap-3">
                    <Avatar name={r.display_name} src={r.avatar_url} size={36} />
                    <span className="font-bold text-[#1F1B18]">{r.display_name || '—'}</span>
                  </span>
                </Td>
                <Td>
                  <Pill tone={r.role === 'organiser' ? 'orange' : 'neutral'}>
                    {r.role ?? 'unknown'}
                  </Pill>
                </Td>
                <Td className="text-[#6B655F]">{disciplineFor(r)}</Td>
                <Td className="font-mono text-[11.5px] text-[#8A847D]">{r.id.slice(0, 8)}…</Td>
                <Td className="whitespace-nowrap text-[11.5px] text-[#6B655F]">
                  {formatShortDate(r.updated_at)}
                </Td>
                {hasActions && (
                  <Td className="whitespace-nowrap text-right">
                    {canUpdate && (
                      <RowAction
                        icon={Pencil}
                        onClick={() => setEditing(r)}
                        className={canDelete ? 'mr-4' : ''}
                      >
                        Edit
                      </RowAction>
                    )}
                    {canDelete && (
                      <RowAction icon={Trash2} tone="red" onClick={() => setDeleting(r)}>
                        Delete
                      </RowAction>
                    )}
                  </Td>
                )}
              </tr>
            ))}
            {!rows.length && (
              <EmptyRow colSpan={5 + (hasActions ? 1 : 0)}>No profiles found.</EmptyRow>
            )}
          </tbody>
        </Table>
        <div className="border-t border-[#F0ECE7]">
          <Pagination page={page} pages={pages} onPage={(p) => update({ page: p })} />
        </div>
      </Card>

      {editing && (
        <ProfileForm
          row={editing === 'new' ? null : editing}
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
          title={`Delete ${deleting.display_name || 'profile'}?`}
          body="This deletes the account and everything it owns: their opportunities, applications, and messages. This cannot be undone."
          onCancel={() => setDeleting(null)}
          onConfirm={async () => {
            const { error } = await gatewayDelete('profiles', deleting.id);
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
