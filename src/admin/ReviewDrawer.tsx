import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Paperclip, Star, Trash2, X } from 'lucide-react';
import {
  canSession,
  gatewayCreate,
  gatewayDelete,
  gatewayGet,
  gatewayList,
  gatewayUpdate,
  type AdminSession,
} from '../lib/adminGateway';
import {
  normalizeJurySubmissions,
  summarizeApplicationJury,
} from '../lib/adminJury';
import { Avatar, Pill, PrimaryButton, formatShortDate, type Tone } from './ui';

interface ApplicationFull {
  id: string;
  opportunity_id: string;
  applicant_id: string;
  applicant_name: string;
  applicant_avatar: string | null;
  applicant_role?: string | null;
  applicant_city?: string | null;
  applicant_college?: string | null;
  skills?: string | null;
  experience_years?: string | null;
  statement?: string | null;
  portfolio_url?: string | null;
  reel_url?: string | null;
  file_name?: string | null;
  media_attachments?: unknown;
  status: string;
  rating: number | null;
  created_at: string;
  updated_at?: string | null;
}

interface ReviewNote {
  id: string;
  application_id: string;
  author_id?: string | null;
  author_email?: string | null;
  body: string;
  created_at: string;
}

const STATUS_OPTIONS = [
  'under_review',
  'interview',
  'shortlisted',
  'selected',
  'rejected',
  'withdrawn',
];

const DECISION_TONE: Record<string, Tone> = {
  selected: 'green',
  shortlisted: 'orange',
  under_review: 'neutral',
  not_selected: 'red',
  rejected: 'red',
};

function mediaLinks(raw: unknown): { label: string; url: string }[] {
  if (!raw || typeof raw !== 'object') return [];
  const o = raw as Record<string, unknown>;
  const out: { label: string; url: string }[] = [];
  const safe = (value: unknown): string | null => {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : null;
  };
  const push = (label: string, value: unknown) => {
    const url = safe(value);
    if (url) out.push({ label, url });
  };

  if (Array.isArray(o.photographs)) {
    o.photographs.forEach((item, i) => {
      if (typeof item === 'string') push(`Photograph ${i + 1}`, item);
      else if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        push(`Photograph ${i + 1}`, obj.url ?? obj.src);
      }
    });
  }
  for (const key of ['videos', 'scripts'] as const) {
    const arr = o[key];
    if (!Array.isArray(arr)) continue;
    const fallback = key === 'videos' ? 'Video' : 'Script';
    arr.forEach((item, i) => {
      if (typeof item === 'string') {
        push(`${fallback} ${i + 1}`, item);
      } else if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : `${fallback} ${i + 1}`;
        push(title, obj.url);
      }
    });
  }
  return out;
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8A847D]">
      {children}
    </label>
  );
}

export function ReviewDrawer({
  application,
  opportunityTitle,
  session,
  onClose,
  onChanged,
}: {
  application: {
    id: string;
    applicant_name: string;
    skills?: string | null;
    status: string;
    rating: number | null;
    opportunity_id: string;
  };
  opportunityTitle: string;
  session: AdminSession;
  onClose: () => void;
  onChanged: () => void;
}) {
  const canUpdate = canSession(session, 'applications', 'update');
  const canAddNote = canSession(session, 'review_notes', 'create');
  const canDeleteNote = canSession(session, 'review_notes', 'delete');

  const [full, setFull] = useState<ApplicationFull | null>(null);
  const [juryRows, setJuryRows] = useState<unknown[]>([]);
  const [notes, setNotes] = useState<ReviewNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [fullError, setFullError] = useState<string | null>(null);
  const [juryError, setJuryError] = useState<string | null>(null);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [status, setStatus] = useState(application.status);
  const [ratingValue, setRatingValue] = useState(
    application.rating !== null ? String(application.rating) : ''
  );
  const [saving, setSaving] = useState(false);

  const [noteBody, setNoteBody] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);

  const closeRef = useRef<HTMLButtonElement | null>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    previousFocus.current = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previousFocus.current?.focus?.();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFullError(null);
    setJuryError(null);
    setNotesError(null);
    Promise.all([
      gatewayGet<ApplicationFull>('applications', application.id),
      gatewayList<unknown>('jury_submissions', {
        filters: { opportunity_id: application.opportunity_id },
        pageSize: 100,
      }),
      gatewayList<ReviewNote>('review_notes', {
        filters: { application_id: application.id },
        pageSize: 100,
      }),
    ]).then(([fullRes, juryRes, notesRes]) => {
      if (cancelled) return;
      if (fullRes.error || !fullRes.row) {
        setFullError(fullRes.error ?? 'Application not found.');
      } else {
        setFull(fullRes.row);
        setStatus(fullRes.row.status);
        setRatingValue(fullRes.row.rating !== null ? String(fullRes.row.rating) : '');
      }
      if (juryRes.error) setJuryError(juryRes.error);
      else setJuryRows(juryRes.rows);
      if (notesRes.error) setNotesError(notesRes.error);
      else setNotes(notesRes.rows);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [application.id, application.opportunity_id, reloadKey]);

  const reloadNotes = useCallback(async () => {
    const { rows, error } = await gatewayList<ReviewNote>('review_notes', {
      filters: { application_id: application.id },
      pageSize: 100,
    });
    if (error) setNotesError(error);
    else {
      setNotes(rows);
      setNotesError(null);
    }
  }, [application.id]);

  const jury = useMemo(
    () => summarizeApplicationJury(application.id, normalizeJurySubmissions(juryRows)),
    [application.id, juryRows]
  );
  const links = useMemo(() => mediaLinks(full?.media_attachments), [full?.media_attachments]);

  const displayName = full?.applicant_name || application.applicant_name;
  const displayStatus = full?.status ?? application.status;
  const avatar = full?.applicant_avatar ?? null;
  const skills = full?.skills ?? application.skills;

  async function saveReview() {
    setSaving(true);
    setActionError(null);
    const { error } = await gatewayUpdate('applications', application.id, {
      status,
      rating: ratingValue === '' ? null : Number(ratingValue),
    });
    setSaving(false);
    if (error) {
      setActionError(error);
      return;
    }
    setReloadKey((k) => k + 1);
    onChanged();
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    const body = noteBody.trim();
    if (!body || body.length > 2000) {
      setNoteError('Write a note between 1 and 2000 characters.');
      return;
    }
    setNoteBusy(true);
    setNoteError(null);
    const { error } = await gatewayCreate('review_notes', {
      application_id: application.id,
      body,
    });
    setNoteBusy(false);
    if (error) {
      setNoteError(error);
      return;
    }
    setNoteBody('');
    await reloadNotes();
    onChanged();
  }

  async function deleteNote(noteId: string) {
    setDeletingNoteId(noteId);
    setNoteError(null);
    const { error } = await gatewayDelete('review_notes', noteId);
    setDeletingNoteId(null);
    if (error) {
      setNoteError(error);
      return;
    }
    await reloadNotes();
    onChanged();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/30"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Application review"
        className="flex h-full w-full max-w-[600px] flex-col bg-[#FAF8F5] shadow-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-[#EDE7DF] bg-white px-5 py-5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={displayName} src={avatar} size={44} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-[17px] font-extrabold tracking-[-0.02em] text-[#1F1B18]">
                  {displayName}
                </h2>
                <Pill tone={DECISION_TONE[displayStatus] ?? 'neutral'}>
                  {displayStatus.replace(/_/g, ' ')}
                </Pill>
              </div>
              <p className="mt-0.5 truncate text-[12px] text-[#7A746D]">{opportunityTitle}</p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close application review"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#EDE7DF] bg-white text-[#7A746D] transition-colors hover:border-[#D9521E] hover:text-[#D9521E]"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {loading && !full && (
            <p className="text-sm text-[#8A847D]">Loading application…</p>
          )}
          {fullError && (
            <div className="rounded-xl bg-red-50 px-4 py-3 text-xs text-red-700">{fullError}</div>
          )}
          {actionError && (
            <div className="rounded-xl bg-red-50 px-4 py-3 text-xs text-red-700">{actionError}</div>
          )}

          <section className="rounded-[20px] border border-[#EDE7DF] bg-white p-5">
            <h3 className="text-[13px] font-bold text-[#1F1B18]">Candidate</h3>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-[12px]">
              <div>
                <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#A39C94]">
                  Role
                </dt>
                <dd className="mt-0.5 text-[#3A3531]">{full?.applicant_role || '—'}</dd>
              </div>
              <div>
                <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#A39C94]">
                  Location
                </dt>
                <dd className="mt-0.5 text-[#3A3531]">{full?.applicant_city || '—'}</dd>
              </div>
              <div>
                <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#A39C94]">
                  College
                </dt>
                <dd className="mt-0.5 text-[#3A3531]">{full?.applicant_college || '—'}</dd>
              </div>
              <div>
                <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#A39C94]">
                  Experience
                </dt>
                <dd className="mt-0.5 text-[#3A3531]">
                  {full?.experience_years ? `${full.experience_years} yrs` : '—'}
                </dd>
              </div>
            </dl>

            {skills && (
              <div className="mt-4">
                <FieldLabel>Skills</FieldLabel>
                <div className="flex flex-wrap gap-1.5">
                  {skills
                    .split(/[,;\n]/)
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .map((skill) => (
                      <Pill key={skill} tone="neutral">
                        {skill}
                      </Pill>
                    ))}
                </div>
              </div>
            )}

            {full?.statement && (
              <div className="mt-4">
                <FieldLabel>Statement</FieldLabel>
                <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-[#57534E]">
                  {full.statement}
                </p>
              </div>
            )}

            {(full?.portfolio_url || full?.reel_url || links.length > 0 || full?.file_name) && (
              <div className="mt-4 space-y-2">
                <FieldLabel>Portfolio & media</FieldLabel>
                <div className="flex flex-wrap gap-2">
                  {safeLink(full?.portfolio_url) && (
                    <MediaLink label="Portfolio" url={safeLink(full?.portfolio_url)!} />
                  )}
                  {safeLink(full?.reel_url) && (
                    <MediaLink label="Reel" url={safeLink(full?.reel_url)!} />
                  )}
                  {links.map((link) => (
                    <MediaLink key={`${link.label}-${link.url}`} label={link.label} url={link.url} />
                  ))}
                </div>
                {full?.file_name && (
                  <p className="flex items-center gap-1.5 text-[11.5px] text-[#8A847D]">
                    <Paperclip className="h-3.5 w-3.5" /> {full.file_name}
                  </p>
                )}
              </div>
            )}
          </section>

          <section className="rounded-[20px] border border-[#EDE7DF] bg-white p-5">
            <h3 className="text-[13px] font-bold text-[#1F1B18]">Review decision</h3>
            {canUpdate ? (
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <div className="min-w-[160px] flex-1">
                  <FieldLabel>Status</FieldLabel>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#EDE7DF] bg-white px-3 text-[12.5px] text-[#3A3531] outline-none focus:border-[#D9521E]"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="w-[120px]">
                  <FieldLabel>Rating</FieldLabel>
                  <select
                    value={ratingValue}
                    onChange={(e) => setRatingValue(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#EDE7DF] bg-white px-3 text-[12.5px] text-[#3A3531] outline-none focus:border-[#D9521E]"
                  >
                    <option value="">No rating</option>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={String(n)}>
                        {n} / 5
                      </option>
                    ))}
                  </select>
                </div>
                <PrimaryButton onClick={saveReview} disabled={saving}>
                  {saving ? 'Saving…' : 'Save review'}
                </PrimaryButton>
              </div>
            ) : (
              <div className="mt-2 flex items-center gap-3 text-[12.5px] text-[#57534E]">
                <Pill tone={DECISION_TONE[displayStatus] ?? 'neutral'}>
                  {displayStatus.replace(/_/g, ' ')}
                </Pill>
                <span>
                  {application.rating !== null ? `${application.rating} / 5` : 'No rating'}
                </span>
              </div>
            )}
          </section>

          <section className="rounded-[20px] border border-[#EDE7DF] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[13px] font-bold text-[#1F1B18]">Jury scorecard</h3>
              <Pill tone={jury.ratingsCount ? 'orange' : 'neutral'}>
                {jury.ratingsCount} {jury.ratingsCount === 1 ? 'judge' : 'judges'}
              </Pill>
            </div>
            {juryError && (
              <div className="mt-3 rounded-xl bg-red-50 px-4 py-2.5 text-xs text-red-700">
                {juryError}
              </div>
            )}
            {jury.ratingsCount > 0 ? (
              <>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  <div className="rounded-[16px] bg-[#FAF8F5] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A39C94]">
                      Average
                    </div>
                    <div className="mt-1 text-[18px] font-extrabold text-[#1F1B18]">
                      {jury.averageScore}
                      <span className="text-[11px] font-semibold text-[#8A847D]">
                        {' '}
                        / {jury.maxScore}
                      </span>
                    </div>
                  </div>
                  <div className="rounded-[16px] bg-[#FAF8F5] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A39C94]">
                      Percentage
                    </div>
                    <div className="mt-1 text-[18px] font-extrabold text-[#D9521E]">
                      {jury.percentage}%
                    </div>
                  </div>
                  <div className="rounded-[16px] bg-[#FAF8F5] p-3">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#A39C94]">
                      Votes
                    </div>
                    <div className="mt-1 text-[12px] font-semibold text-[#3A3531]">
                      {jury.shortlistCount} shortlist · {jury.selectCount} select
                    </div>
                  </div>
                </div>
                <div className="mt-4 space-y-3">
                  {jury.judges.map((j) => (
                    <article
                      key={j.judgeId}
                      className="rounded-[16px] border border-[#F0ECE7] p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-[12.5px] font-bold text-[#1F1B18]">
                            {j.judgeName}
                          </div>
                          {j.judgeTitle && (
                            <div className="text-[11px] text-[#8A847D]">{j.judgeTitle}</div>
                          )}
                        </div>
                        <Pill tone={DECISION_TONE[j.decision] ?? 'neutral'}>
                          {j.decision.replace(/_/g, ' ')}
                        </Pill>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11.5px] text-[#57534E]">
                        <span className="font-bold text-[#1F1B18]">
                          {j.score} / {j.maxScore}
                        </span>
                        <span className="text-[#D9521E] font-semibold">{j.percentage}%</span>
                        <span className="inline-flex items-center gap-0.5">
                          {Array.from({ length: 5 }, (_, i) => (
                            <Star
                              key={i}
                              className={`h-3 w-3 ${
                                i < j.rating ? 'fill-[#E45826] text-[#E45826]' : 'text-[#DDD6CE]'
                              }`}
                            />
                          ))}
                        </span>
                        <span className="text-[#A39C94]">{formatShortDate(j.evaluatedAt)}</span>
                      </div>
                      {j.feedback && (
                        <p className="mt-2 text-[12px] leading-relaxed text-[#57534E]">
                          {j.feedback}
                        </p>
                      )}
                      {j.strengths && (
                        <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#57534E]">
                          <span className="font-semibold text-[#2F7A50]">Strengths:</span>{' '}
                          {j.strengths}
                        </p>
                      )}
                      {j.recommendations && (
                        <p className="mt-1 text-[11.5px] leading-relaxed text-[#57534E]">
                          <span className="font-semibold text-[#C64716]">Recommendations:</span>{' '}
                          {j.recommendations}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              </>
            ) : (
              <p className="mt-2 text-[12px] text-[#8A847D]">
                {loading ? 'Loading jury scores…' : 'No jury scorecards for this application yet.'}
              </p>
            )}
          </section>

          <section className="rounded-[20px] border border-[#EDE7DF] bg-white p-5">
            <h3 className="text-[13px] font-bold text-[#1F1B18]">Review notes</h3>
            {notesError && (
              <div className="mt-3 rounded-xl bg-red-50 px-4 py-2.5 text-xs text-red-700">
                {notesError}
              </div>
            )}
            <div className="mt-3 space-y-2.5">
              {notes.map((note) => (
                <article
                  key={note.id}
                  className="rounded-[14px] border border-[#F0ECE7] bg-[#FCFAF8] px-3.5 py-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 text-[10.5px] text-[#8A847D]">
                      <span className="font-semibold text-[#57534E]">
                        {note.author_email || 'Admin'}
                      </span>{' '}
                      · {formatShortDate(note.created_at)}
                    </div>
                    {canDeleteNote && (
                      <button
                        type="button"
                        disabled={deletingNoteId === note.id}
                        onClick={() => deleteNote(note.id)}
                        aria-label="Delete review note"
                        title="Delete review note"
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[#A39C94] transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-[12.5px] leading-relaxed text-[#3A3531]">
                    {note.body}
                  </p>
                </article>
              ))}
              {!notes.length && !notesError && (
                <p className="text-[12px] text-[#8A847D]">
                  {loading ? 'Loading notes…' : 'No review notes yet.'}
                </p>
              )}
            </div>

            {canAddNote && (
              <form onSubmit={addNote} className="mt-4">
                <FieldLabel>Add a note</FieldLabel>
                <textarea
                  rows={3}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Share jury observations, follow-ups, or decision context…"
                  maxLength={2000}
                  className="w-full rounded-xl border border-[#EDE7DF] bg-white px-3 py-2.5 text-[12.5px] text-[#3A3531] outline-none placeholder:text-[#B5AEA6] focus:border-[#D9521E]"
                />
                <div className="mt-1.5 flex items-center justify-between gap-3">
                  <span className="text-[10.5px] text-[#A39C94]">{noteBody.length} / 2000</span>
                  {noteError && <span className="text-[11px] text-red-600">{noteError}</span>}
                  <PrimaryButton type="submit" disabled={noteBusy}>
                    {noteBusy ? 'Adding…' : 'Add note'}
                  </PrimaryButton>
                </div>
              </form>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}

function safeLink(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

function MediaLink({ label, url }: { label: string; url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 rounded-full border border-[#EDE7DF] bg-[#FAF8F5] px-3 py-1.5 text-[11.5px] font-semibold text-[#3A3531] transition-colors hover:border-[#D9521E] hover:text-[#D9521E]"
    >
      {label} <ExternalLink className="h-3 w-3" />
    </a>
  );
}
