import { supabase as supabaseClient, isSupabaseConfigured } from './supabase';
import { Application, ApplicationStatus, CallType, Opportunity, OpportunityStatus, OrganiserReviewStatus, OrganiserType, PlatformStats, VideoAttachment, ScriptAttachment } from '../types';
import { isCallType } from './offer';
import { isDirectMediaUrl, mediaKind } from './media';
import { isOpportunityOpen } from './opportunityStatus';

const supabase = supabaseClient!;

/* eslint-disable @typescript-eslint/no-explicit-any */

/* -------------------------------------------------------------------------- */
/* Display helpers — shared by every screen that renders a metric              */
/* -------------------------------------------------------------------------- */

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function deriveStatusBadge(opp: {
  status?: OpportunityStatus;
  deadline?: string | null;
}): { label: string; variant: 'countdown' | 'open' | 'closed' } {
  if (!isOpportunityOpen(opp)) return { label: 'Closed', variant: 'closed' };
  if (opp.deadline) {
    const remaining = new Date(opp.deadline).getTime() - Date.now();
    const days = Math.ceil(remaining / 86_400_000);
    if (days <= 7) {
      return { label: `Closes in ${days} day${days === 1 ? '' : 's'}`, variant: 'countdown' };
    }
  }
  return { label: 'Open', variant: 'open' };
}

export function daysUntil(deadline?: string | null): number | null {
  if (!deadline) return null;
  return Math.ceil((new Date(deadline).getTime() - Date.now()) / 86_400_000);
}

/** Highest money figure in a free-text compensation string ("₹2,000 – ₹10,000" → 10000). */
export function compensationValue(text?: string): number {
  if (!text) return 0;
  const numbers = text.match(/\d[\d,\s]*/g);
  if (!numbers) return 0;
  return numbers.reduce((max, n) => Math.max(max, Number(n.replace(/[,\s]/g, '')) || 0), 0);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatAppliedDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return 'today';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/* -------------------------------------------------------------------------- */
/* Row mapping                                                                 */
/* -------------------------------------------------------------------------- */

const rowToOpportunity = (r: any): Opportunity => ({
  id: r.id,
  title: r.title,
  category: r.category,
  categorySlug: slugify(r.category),
  callType: isCallType(r.call_type) ? r.call_type : undefined,
  statusBadge: deriveStatusBadge({ status: r.status, deadline: r.deadline }),
  location: r.location || r.venue || r.city || '',
  venue: r.venue || '',
  city: r.city || '',
  dateRange: r.date_range || '',
  compensation: r.compensation || '',
  imageUrl: r.image_url || '',
  featured: Boolean(r.featured),
  description: r.description || undefined,
  deadline: r.deadline || null,
  requirements: r.requirements || [],
  organizer: r.organiser_name || undefined,
  organiserType: r.organiser_type === 'society' ? 'society' : 'venue',
  organiserId: r.organiser_id,
  organiserAvatar: r.organiser_avatar || null,
  collegeName: r.college_name || undefined,
  festName: r.fest_name || undefined,
  collegeOnly: Boolean(r.college_only),
  applicantCount: r.applicant_count || 0,
  status: (r.status as OpportunityStatus) || 'active',
  createdAt: r.created_at,
});

const extraMediaKey = (appId: string) => `kala_app_extra_media_${appId}`;

export function getApplicationExtraMedia(appId: string): {
  photographs?: string[];
  videos?: VideoAttachment[];
  scripts?: ScriptAttachment[];
} | null {
  try {
    const raw = localStorage.getItem(extraMediaKey(appId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

const rowToApplication = (r: any): Application => {
  const opp = r.opportunities || {};
  const extra = getApplicationExtraMedia(r.id);
  const storedMedia =
    r.media_attachments && typeof r.media_attachments === 'object'
      ? r.media_attachments
      : {};
  const storedPhotos = Array.isArray(storedMedia.photographs) ? storedMedia.photographs : [];
  const storedVideos = Array.isArray(storedMedia.videos) ? storedMedia.videos : [];
  const storedScripts = Array.isArray(storedMedia.scripts) ? storedMedia.scripts : [];

  // Formulate multiple photos fallback from single photo if none uploaded
  let photographs: string[] =
    storedPhotos.length > 0 ? storedPhotos : r.photographs || extra?.photographs || [];
  if (photographs.length === 0 && r.reel_url && isDirectMediaUrl(r.reel_url) && mediaKind(r.reel_url) === 'image') {
    photographs = [r.reel_url];
  }

  // Formulate multiple videos fallback from reel_url if none uploaded
  let videos: VideoAttachment[] =
    storedVideos.length > 0 ? storedVideos : r.videos || extra?.videos || [];
  if (videos.length === 0 && r.reel_url && (!isDirectMediaUrl(r.reel_url) || mediaKind(r.reel_url) === 'video')) {
    videos = [{ id: `v-${r.id}-1`, title: 'Main Performance Video', url: r.reel_url }];
  }

  // Formulate multiple scripts fallback
  let scripts: ScriptAttachment[] =
    storedScripts.length > 0 ? storedScripts : r.scripts || extra?.scripts || [];
  if (scripts.length === 0 && r.portfolio_url) {
    scripts = [{ id: `doc-${r.id}-1`, name: r.file_name || 'Portfolio / Script', url: r.portfolio_url }];
  }

  return {
    id: r.id,
    opportunityId: r.opportunity_id,
    artistId: r.applicant_id,
    opportunityTitle: opp.title || 'Opportunity',
    category: opp.category || '',
    location: opp.location || opp.venue || opp.city || '',
    appliedDate: formatAppliedDate(r.created_at),
    createdAt: r.created_at,
    status: r.status as ApplicationStatus,
    compensation: opp.compensation || '',
    artistName: r.applicant_name || 'Artist',
    artistAvatar: r.applicant_avatar || null,
    artistRole: r.applicant_role || null,
    artistLocation: r.applicant_city || null,
    artistCollege: r.applicant_college || null,
    experienceYears: r.experience_years ?? null,
    skills: r.skills ? String(r.skills).split(',').map((s: string) => s.trim()).filter(Boolean) : [],
    pitch: r.statement || '',
    portfolioUrl: r.portfolio_url || null,
    reelUrl: r.reel_url || null,
    mediaUrl: r.reel_url || null,
    fileName: r.file_name || null,
    rating: r.rating ?? null,
    photographs,
    videos,
    scripts,
  };
};

/** Embeds the owning call so every consumer gets a display-ready record. */
const APPLICATION_SELECT =
  '*, opportunities(title, category, location, venue, city, compensation, status, deadline)';

/* -------------------------------------------------------------------------- */
/* Errors — never surface raw Postgres messages to users                       */
/* -------------------------------------------------------------------------- */

function friendlyListingError(raw: string | undefined | null): string {
  const msg = raw || '';
  if (
    msg.includes('media_attachments') &&
    (/column|schema cache|could not find/i.test(msg))
  ) {
    return 'Shared application media storage is not enabled yet — run the updated supabase/schema.sql in the Supabase SQL editor.';
  }
  if (msg.includes('unique constraint') || msg.includes('duplicate key')) {
    return 'You have already applied to this opportunity.';
  }
  if (msg.includes('row-level security') || msg.includes('permission denied')) {
    if (msg.includes('applications')) return 'This call is no longer accepting applications.';
    if (msg.includes('opportunities')) return "You don't have permission to do that.";
    return "You don't have permission to do that.";
  }
  if (msg.includes('violates check constraint')) return 'Some required information was missing. Please review the form.';
  if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
    return 'Network error — check your connection and try again.';
  }
  if (msg.includes('PGRST301') || msg.includes('paused')) {
    return 'The service is paused after inactivity — wake it in the Supabase dashboard.';
  }
  if (msg.includes('Could not find the table') || msg.includes('schema cache')) {
    return 'The database is missing required tables — run supabase/schema.sql.';
  }
  return 'Something went wrong. Please try again.';
}

/* -------------------------------------------------------------------------- */
/* Capability probe                                                            */
/* -------------------------------------------------------------------------- */

let domainTablesOk: boolean | null = null;

/** Live marketplace mode requires a session AND the schema from section 5. */
export async function isListingsReady(): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return false;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return false;
  if (domainTablesOk === null) {
    const { error } = await supabase.from('opportunities').select('id', { head: true });
    if (!error) domainTablesOk = true;
    else if (/does not exist|schema cache/i.test(error.message)) domainTablesOk = false;
    else return false; // transient: don't cache
  }
  return domainTablesOk;
}

/** True when section 5 of supabase/schema.sql has not been applied yet. */
export function schemaMissing(): boolean {
  return domainTablesOk === false;
}

/* -------------------------------------------------------------------------- */
/* Opportunities                                                               */
/* -------------------------------------------------------------------------- */

export async function fetchOpportunities(): Promise<{ data: Opportunity[]; error: string | null }> {
  if (!(await isListingsReady())) return { data: [], error: null };
  const { data, error } = await supabase
    .from('opportunities')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) return { data: [], error: friendlyListingError(error.message) };
  return { data: (data || []).map(rowToOpportunity), error: null };
}

export interface OpportunityInput {
  title: string;
  category: string;
  callType?: CallType;
  description: string;
  venue: string;
  city: string;
  dateRange: string;
  imageUrl: string;
  organiserType?: OrganiserType;
  requirements?: string[];
  location?: string;
  deadline?: string | null;
  compensation?: string;
  collegeName?: string;
  festName?: string;
  collegeOnly?: boolean;
}

export async function createOpportunity(
  input: OpportunityInput,
  owner: { id: string; name: string; avatar?: string | null }
): Promise<{ data: Opportunity | null; error: string | null }> {
  if (!(await isListingsReady())) {
    return { data: null, error: 'Opportunities cannot be published right now — database unavailable.' };
  }
  const { data, error } = await supabase
    .from('opportunities')
    .insert({
      organiser_id: owner.id,
      organiser_name: owner.name,
      organiser_avatar: owner.avatar || null,
      title: input.title,
      category: input.category,
      call_type: input.callType || 'competition',
      description: input.description,
      requirements: input.requirements?.length ? input.requirements : null,
      venue: input.venue,
      city: input.city,
      date_range: input.dateRange,
      image_url: input.imageUrl,
      organiser_type: input.organiserType || null,
      location: input.location || null,
      deadline: input.deadline || null,
      compensation: input.compensation || null,
      college_name: input.collegeName || null,
      fest_name: input.festName || null,
      college_only: input.collegeOnly ?? false,
      status: 'active',
      featured: false,
    })
    .select()
    .single();
  if (error) return { data: null, error: friendlyListingError(error.message) };
  return { data: rowToOpportunity(data), error: null };
}

export async function setOpportunityStatus(
  id: string,
  status: OpportunityStatus
): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Database unavailable' };
  const { error } = await supabase
    .from('opportunities')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id);
  return { error: error ? friendlyListingError(error.message) : null };
}

export async function deleteOpportunity(id: string): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Database unavailable' };
  const { error } = await supabase.from('opportunities').delete().eq('id', id);
  return { error: error ? friendlyListingError(error.message) : null };
}

/* -------------------------------------------------------------------------- */
/* Applications                                                                */
/* -------------------------------------------------------------------------- */

/** RLS scopes this: an artist sees their own filings, an organiser sees the
 *  applications to their own calls. One query, no per-row follow-ups. */
export async function fetchApplications(): Promise<{ data: Application[]; error: string | null }> {
  if (!(await isListingsReady())) return { data: [], error: null };
  const { data, error } = await supabase
    .from('applications')
    .select(APPLICATION_SELECT)
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) return { data: [], error: friendlyListingError(error.message) };
  return { data: (data || []).map(rowToApplication), error: null };
}

/** Fetch the single event and its applicant roster using a judge QR bearer code. */
export async function fetchJudgeEvent(
  accessCode: string
): Promise<{ opportunity: Opportunity; applications: Application[] } | null> {
  if (!isSupabaseConfigured || !supabaseClient) {
    throw new Error('Judge event access is unavailable because the database is not configured.');
  }

  const { data, error } = await supabaseClient.rpc('fetch_judge_event', {
    p_access_code: accessCode.trim(),
  });
  if (error) {
    if (/function.*fetch_judge_event|schema cache/i.test(error.message)) {
      throw new Error('Judge QR access is not enabled yet — run the updated supabase/schema.sql in the Supabase SQL editor.');
    }
    throw new Error('Could not load this judge event. Please ask the organizer to generate a new QR code.');
  }
  if (!data || !data.opportunity) return null;

  const opportunity = rowToOpportunity(data.opportunity);
  const applications = Array.isArray(data.applications)
    ? data.applications.map((row: any) => rowToApplication({
        ...row,
        opportunities: data.opportunity,
      }))
    : [];
  return { opportunity, applications };
}

/** Live application status: an organiser's Commission click has to reach the
 *  artist without a reload. Callers gate on isDbReady() first — local mode has
 *  no realtime (one browser, no server), so there is nothing to subscribe to. */
export function subscribeApplications(onChange: () => void): () => void {
  if (!supabaseClient) return () => {};

  const channel = supabase
    .channel('applications-list')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'applications' }, () => onChange())
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

/** A call published by any organiser has to land in every open artist tab
 *  without a reload. Same contract as subscribeApplications: callers gate on
 *  isDbReady() first, local mode has nothing to subscribe to. */
export function subscribeOpportunities(onChange: () => void): () => void {
  if (!supabaseClient) return () => {};

  const channel = supabase
    .channel('opportunities-list')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'opportunities' }, () => onChange())
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export interface ApplyInput {
  opportunityId: string;
  artistName: string;
  artistAvatar?: string | null;
  artistRole?: string | null;
  artistLocation?: string | null;
  experienceYears?: number | null;
  skills?: string[];
  statement?: string;
  portfolioUrl?: string | null;
  reelUrl?: string | null;
  fileName?: string | null;
  artistCollege?: string | null;
  photographs?: string[];
  videos?: VideoAttachment[];
  scripts?: ScriptAttachment[];
}

export interface ApplicationMediaUpdate {
  photographs: string[];
  videos: VideoAttachment[];
  scripts: ScriptAttachment[];
}

export async function applyToOpportunity(
  input: ApplyInput
): Promise<{ data: Application | null; error: string | null }> {
  if (!(await isListingsReady())) {
    return { data: null, error: 'Applications cannot be submitted right now — database unavailable.' };
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { data: null, error: 'Your session has expired — please sign in again.' };

  const firstVideo = input.videos?.[0]?.url || input.reelUrl || null;
  const firstDoc = input.scripts?.[0]?.url || input.portfolioUrl || null;
  const firstDocName = input.scripts?.[0]?.name || input.fileName || null;
  const mediaUrls = [
    ...(input.photographs || []),
    ...(input.videos || []).map((video) => video.url),
    ...(input.scripts || []).map((script) => script.url),
    input.reelUrl || '',
    input.portfolioUrl || '',
  ];
  if (mediaUrls.some((url) => url.startsWith('blob:') || url.startsWith('kala-idb:'))) {
    return {
      data: null,
      error: 'Some attachments are only available on this device. Please re-upload them before submitting.',
    };
  }

  const { data, error } = await supabase
    .from('applications')
    .insert({
      opportunity_id: input.opportunityId,
      applicant_id: user.id,
      applicant_name: input.artistName,
      applicant_avatar: input.artistAvatar || null,
      applicant_role: input.artistRole || null,
      applicant_city: input.artistLocation || null,
      applicant_college: input.artistCollege || null,
      skills: input.skills?.length ? input.skills.join(', ') : null,
      experience_years: input.experienceYears ?? null,
      statement: input.statement || null,
      portfolio_url: firstDoc,
      reel_url: firstVideo,
      file_name: firstDocName,
      media_attachments: {
        photographs: input.photographs || [],
        videos: input.videos || [],
        scripts: input.scripts || [],
      },
      status: 'under_review',
    })
    .select(APPLICATION_SELECT)
    .single();

  if (error) return { data: null, error: friendlyListingError(error.message) };

  return { data: rowToApplication(data), error: null };
}

/** Replace device-local legacy media with shared URLs uploaded by the applicant. */
export async function updateApplicationMedia(
  applicationId: string,
  media: ApplicationMediaUpdate
): Promise<{ error: string | null }> {
  if (!(await isListingsReady())) {
    return { error: 'Media recovery needs a live connection. Please try again once you are online.' };
  }
  const { error } = await supabase.rpc('update_application_media', {
    p_application_id: applicationId,
    p_reel_url: media.videos[0]?.url || media.photographs[0] || null,
    p_portfolio_url: media.scripts[0]?.url || null,
    p_file_name: media.scripts[0]?.name || media.scripts[0]?.title || null,
    p_media_attachments: media,
  });
  if (error) {
    if (/function.*update_application_media|schema cache/i.test(error.message)) {
      return {
        error: 'Media recovery is not enabled on the database yet — run the updated supabase/schema.sql in the Supabase SQL editor.',
      };
    }
    if (error.message.includes('APPLICATION_MEDIA_NOT_FOUND')) {
      return { error: 'This submission could not be found or is no longer available to your account.' };
    }
    return { error: friendlyListingError(error.message) };
  }
  return { error: null };
}

export async function withdrawApplication(
  applicationId: string
): Promise<{ error: string | null }> {
  if (!(await isListingsReady())) {
    return { error: 'Application withdrawal needs a live connection. Please try again once you are online.' };
  }
  const { error } = await supabase.rpc('withdraw_application', {
    p_application_id: applicationId,
  });
  if (!error) return { error: null };

  if (/function.*withdraw_application|schema cache/i.test(error.message)) {
    return {
      error: 'Application withdrawal is not enabled on the database yet — run the updated supabase/schema.sql in the Supabase SQL editor.',
    };
  }
  if (error.message.includes('APPLICATION_NOT_WITHDRAWABLE')) {
    return { error: 'This application has already been reviewed and can no longer be withdrawn.' };
  }
  return { error: friendlyListingError(error.message) };
}

export async function updateApplicationStatus(
  id: string,
  patch: { status?: OrganiserReviewStatus; rating?: number | null }
): Promise<{ error: string | null }> {
  // Without a live database there is no row to update — return a usable message
  // instead of throwing a TypeError out of the click handler.
  if (!(await isListingsReady())) {
    return { error: 'Changes need a live connection to the Kalā database. Please try again once you are online.' };
  }
  const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.status) payload.status = patch.status;
  if (patch.rating !== undefined) payload.rating = patch.rating;
  const { error } = await supabase.from('applications').update(payload).eq('id', id);
  return { error: error ? friendlyListingError(error.message) : null };
}

/* -------------------------------------------------------------------------- */
/* Aggregates — the only source for displayed metrics                          */
/* -------------------------------------------------------------------------- */

export async function fetchPlatformStats(): Promise<PlatformStats | null> {
  if (!(await isListingsReady())) return null;
  const { data, error } = await supabase.rpc('platform_stats');
  if (error || !data) return null;
  return {
    artists: Number(data.artists) || 0,
    organisers: Number(data.organisers) || 0,
    opportunities: Number(data.opportunities) || 0,
    applications: Number(data.applications) || 0,
    cities: Number(data.cities) || 0,
  };
}

export async function fetchCategoryCounts(): Promise<Record<string, number>> {
  if (!(await isListingsReady())) return {};
  const { data, error } = await supabase.rpc('category_counts');
  if (error || !data) return {};
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    out[key] = Number(value) || 0;
  }
  return out;
}
