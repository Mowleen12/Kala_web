import React, { useState } from 'react';
import { motion } from 'motion/react';
import { FileText, Calendar, MapPin, CheckCircle2, Clock, AlertCircle, MessageSquare, Play, ExternalLink, ArrowRight, Upload, X, XCircle } from 'lucide-react';
import { KalaStar } from './KalaLogo';
import { MediaPreview } from './MediaPreview';
import { Application, Opportunity, ScriptAttachment, Thread, VideoAttachment } from '../types';
import { isUnread } from '../lib/threads';
import { getOptimizedCloudinaryUrl, uploadToCloudinary } from '../lib/cloudinary';
import { isDirectMediaUrl, isDeviceLocalUrl, mediaKind, linkHost, safeHttpUrl } from '../lib/media';
import { IMAGE_MAX_BYTES, VIDEO_MAX_BYTES, formatMB } from '../lib/limits';
import { ApplicationMediaUpdate } from '../lib/listings';
import { canWithdrawApplication } from '../lib/applicationStatus';
import { StudentTag } from './HostTypeTag';

interface ApplicationsViewProps {
  applications: Application[];
  opportunities: Opportunity[];
  threads: Thread[];
  onOpenThread?: (opportunityId: string) => void;
  onRepairMedia?: (
    applicationId: string,
    media: ApplicationMediaUpdate
  ) => Promise<{ error: string | null }>;
  onWithdrawApplication?: (applicationId: string) => Promise<{ error: string | null }>;
  onExplore: () => void;
}

export const ApplicationsView: React.FC<ApplicationsViewProps> = ({
  applications,
  opportunities,
  threads,
  onOpenThread,
  onRepairMedia,
  onWithdrawApplication,
  onExplore,
}) => {
  const [confirmingWithdrawalId, setConfirmingWithdrawalId] = useState<string | null>(null);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);
  const [withdrawalError, setWithdrawalError] = useState<{ id: string; message: string } | null>(null);

  const confirmWithdrawal = async (applicationId: string) => {
    if (!onWithdrawApplication || withdrawingId) return;
    setWithdrawingId(applicationId);
    setWithdrawalError(null);
    try {
      const { error } = await onWithdrawApplication(applicationId);
      if (error) {
        setWithdrawalError({ id: applicationId, message: error });
        return;
      }
      setConfirmingWithdrawalId(null);
    } catch (error) {
      setWithdrawalError({
        id: applicationId,
        message: error instanceof Error ? error.message : 'Could not withdraw the application. Please try again.',
      });
    } finally {
      setWithdrawingId(null);
    }
  };

  const getStatusBadge = (status: Application['status']) => {
    switch (status) {
      case 'interview':
      case 'shortlisted':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-600 border border-amber-200 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" /> Interview Stage
          </span>
        );
      case 'selected':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> Selected
          </span>
        );
      case 'rejected':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-600 border border-rose-200 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5" /> Not Selected
          </span>
        );
      case 'withdrawn':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-zinc-100 text-zinc-500 border border-zinc-200 flex items-center gap-1.5">
            <XCircle className="w-3.5 h-3.5" /> Withdrawn
          </span>
        );
      case 'under_review':
      default:
        return (
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-zinc-100 text-zinc-600 border border-zinc-200">
            Under Review
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <KalaStar size={20} className="text-[#E45826]" />
            <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-950 tracking-tight">
              My Applications & Registrations
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-zinc-500 mt-1">
            Track your submissions, event registrations, and organizer updates.
          </p>
        </div>

        <button
          onClick={onExplore}
          className="px-5 py-2 rounded-full bg-[#E45826] hover:bg-[#D44716] active:scale-98 text-white text-xs font-semibold shadow-xs self-start sm:self-auto cursor-pointer"
        >
          Find More Opportunities
        </button>
      </div>

      {/* Applications List */}
      <div className="space-y-4">
        {applications.length === 0 && (
          <div className="rounded-3xl border border-dashed border-[#E0D7CB] bg-white px-6 py-12 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FDEEE7] text-[#E45826] flex items-center justify-center mb-4">
              <FileText className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-zinc-900">No applications yet</h2>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1 max-w-sm mx-auto leading-relaxed">
              Once you register for an event, competition, or commission, it shows up here with its status,
              your submitted materials, and any messages from the organiser.
            </p>
            <button
              onClick={onExplore}
              className="mt-5 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#E45826] hover:bg-[#D44716] active:scale-98 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
            >
              <span>Browse open calls</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {applications.map((app) => {
          const oppBanner = opportunities.find((o) => o.id === app.opportunityId)?.imageUrl;
          const hasDeviceLocalMedia = [
            app.mediaUrl,
            app.portfolioUrl,
            ...(app.photographs || []),
            ...(app.videos || []).map((video) => video.url),
            ...(app.scripts || []).map((script) => script.url),
          ].some((url) => Boolean(url && isDeviceLocalUrl(url)));
          return (
          <motion.div
            key={app.id}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            whileHover={{ y: -5 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="bg-white rounded-2xl p-5 sm:p-6 border border-[#EDE8E0] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FAF2EB] text-[#E45826]">
                  {app.category}
                </span>
                <span className="text-xs text-zinc-400">
                  Applied on {app.appliedDate}
                </span>
                <StudentTag college={app.artistCollege} />
              </div>

              <div className="flex items-start gap-3.5">
                {oppBanner && (
                  <img
                    src={oppBanner}
                    alt=""
                    className="w-14 h-14 rounded-xl object-cover shrink-0"
                  />
                )}
                <div className="space-y-1 min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-zinc-900">
                    {app.opportunityTitle}
                  </h3>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-500">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-zinc-400" />
                      {app.location}
                    </span>
                    <span className="font-bold text-[#E45826]">
                      {app.compensation}
                    </span>
                  </div>
                </div>
              </div>

              {app.mediaUrl && (
                <div className="pt-1">
                  {isDeviceLocalUrl(app.mediaUrl) ? (
                    <p className="text-[11px] text-zinc-500 italic">
                      This file was stored only on the device that submitted it.
                    </p>
                  ) : isDirectMediaUrl(app.mediaUrl) ? (
                    mediaKind(app.mediaUrl) === 'image' ? (
                      <MediaPreview
                        src={getOptimizedCloudinaryUrl(app.mediaUrl, { width: 400, quality: 'auto' })}
                        alt="Your submitted work"
                        wrapperClassName="relative block w-full max-w-xs h-28 rounded-xl overflow-hidden bg-zinc-100"
                        mediaClassName="w-full h-full object-cover"
                      />
                    ) : mediaKind(app.mediaUrl) === 'audio' ? (
                      <audio controls preload="metadata" src={app.mediaUrl} className="w-full max-w-xs" />
                    ) : (
                      <MediaPreview
                        src={getOptimizedCloudinaryUrl(app.mediaUrl, { width: 640, quality: 'auto' })}
                        alt="Your submitted reel"
                        wrapperClassName="relative block w-full max-w-xs h-28 rounded-xl overflow-hidden bg-black"
                        mediaClassName="w-full h-full object-contain"
                      />
                    )
                  ) : safeHttpUrl(app.mediaUrl) ? (
                    <a
                      href={safeHttpUrl(app.mediaUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF2EB] border border-[#FAD7C8] text-[#E45826] text-[11px] font-bold hover:bg-[#FCE4D9] transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Submitted reel</span>
                      <span className="text-zinc-400 font-medium">{linkHost(app.mediaUrl)}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <p className="text-[11px] text-zinc-500 italic">
                      Submitted link is not a valid web address.
                    </p>
                  )}
                </div>
              )}
              {hasDeviceLocalMedia && (!app.mediaUrl || !isDeviceLocalUrl(app.mediaUrl)) && (
                <p className="pt-1 text-[11px] text-zinc-500 italic">
                  Some older attachments were stored only on the device that submitted them.
                </p>
              )}
              {hasDeviceLocalMedia && onRepairMedia && (
                <LegacyMediaRepair application={app} onSave={onRepairMedia} />
              )}
            </div>

            <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-zinc-100">
              {(() => {
                const thread = threads.find((t) => t.opportunityId === app.opportunityId);
                const unread = thread ? isUnread(thread, 'artist') : false;
                return (
                  <button
                    onClick={() => onOpenThread?.(app.opportunityId)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FDEEE7] border border-[#FAD7C8] text-[#E45826] text-[11px] font-bold hover:bg-[#FCE4D9] transition-colors cursor-pointer shrink-0"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Messages</span>
                    {unread && <span className="w-2 h-2 rounded-full bg-[#E45826] animate-pulse" />}
                  </button>
                );
              })()}
              <div>{getStatusBadge(app.status)}</div>
              {onWithdrawApplication && canWithdrawApplication(app.status) && (
                confirmingWithdrawalId === app.id ? (
                  <div className="max-w-56 text-right">
                    <p className="text-[11px] text-zinc-600">
                      This removes the application from active review. You can apply again if the call remains open.
                    </p>
                    {withdrawalError?.id === app.id && (
                      <p role="alert" className="mt-1 text-[11px] text-red-600">{withdrawalError.message}</p>
                    )}
                    <div className="mt-2 flex justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={withdrawingId === app.id}
                        onClick={() => void confirmWithdrawal(app.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer disabled:cursor-wait"
                      >
                        {withdrawingId === app.id ? 'Withdrawing…' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        disabled={withdrawingId === app.id}
                        onClick={() => {
                          setConfirmingWithdrawalId(null);
                          setWithdrawalError(null);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 disabled:opacity-60 text-zinc-700 text-[11px] font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmingWithdrawalId(app.id);
                      setWithdrawalError(null);
                    }}
                    className="px-3 py-1.5 rounded-full border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-600 text-[11px] font-semibold cursor-pointer"
                  >
                    Withdraw
                  </button>
                )
              )}
              <span className="hidden sm:inline text-[11px] text-zinc-400">
                ID: {app.id.toUpperCase()}
              </span>
            </div>
          </motion.div>
          );
        })}
      </div>
    </div>
  );
};

function LegacyMediaRepair({
  application,
  onSave,
}: {
  application: Application;
  onSave: NonNullable<ApplicationsViewProps['onRepairMedia']>;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [photos, setPhotos] = useState<File[]>([]);
  const [videos, setVideos] = useState<File[]>([]);
  const [documents, setDocuments] = useState<File[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSaving) return;
    if (photos.length + videos.length + documents.length === 0) {
      setError('Choose at least one original file to restore this submission.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      for (const file of photos) {
        if (file.size > IMAGE_MAX_BYTES) {
          throw new Error(`${file.name} exceeds the ${formatMB(IMAGE_MAX_BYTES)} image limit.`);
        }
      }
      for (const file of videos) {
        if (file.size > VIDEO_MAX_BYTES) {
          throw new Error(`${file.name} exceeds the ${formatMB(VIDEO_MAX_BYTES)} video limit.`);
        }
      }

      const uploadedPhotos: string[] = [];
      for (const file of photos) {
        const uploaded = await uploadToCloudinary(file, {
          folder: 'kala-applications',
          resourceType: 'image',
        });
        uploadedPhotos.push(uploaded.secureUrl);
      }

      const uploadedVideos: VideoAttachment[] = [];
      for (const file of videos) {
        const uploaded = await uploadToCloudinary(file, {
          folder: 'kala-applications',
          resourceType: 'video',
        });
        uploadedVideos.push({
          title: file.name.replace(/\.[^/.]+$/, ''),
          url: uploaded.secureUrl,
        });
      }

      const uploadedDocuments: ScriptAttachment[] = [];
      for (const file of documents) {
        const uploaded = await uploadToCloudinary(file, {
          folder: 'kala-applications',
          resourceType: 'raw',
        });
        uploadedDocuments.push({
          name: file.name,
          title: file.name,
          url: uploaded.secureUrl,
          size: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
        });
      }

      const keptPhotos = (application.photographs || []).filter((url) => !isDeviceLocalUrl(url));
      const keptVideos = (application.videos || []).filter((video) => !isDeviceLocalUrl(video.url));
      const keptDocuments = (application.scripts || []).filter((script) => !isDeviceLocalUrl(script.url));
      const media: ApplicationMediaUpdate = {
        photographs: [...keptPhotos, ...uploadedPhotos],
        videos: [...keptVideos, ...uploadedVideos],
        scripts: [...keptDocuments, ...uploadedDocuments],
      };
      const result = await onSave(application.id, media);
      if (result.error) {
        setError(result.error);
        return;
      }
      setIsOpen(false);
      setPhotos([]);
      setVideos([]);
      setDocuments([]);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Media recovery failed. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="pt-2">
      {!isOpen ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF2EB] border border-[#FAD7C8] text-[#E45826] text-[11px] font-bold hover:bg-[#FCE4D9] transition-colors cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          Restore missing media
        </button>
      ) : (
        <form onSubmit={save} className="mt-2 p-3 rounded-xl border border-[#EDE8E0] bg-[#FAF8F5] space-y-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[11px] text-zinc-600">
              Select the original files again. They will be uploaded to shared storage and attached to this submission.
            </p>
            <button type="button" onClick={() => setIsOpen(false)} aria-label="Cancel media recovery" className="text-zinc-400 hover:text-zinc-700 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <label className="block text-[11px] font-semibold text-zinc-700">
            Photos
            <input type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={(event) => setPhotos(Array.from(event.target.files || []))} className="mt-1 block w-full text-[11px] font-normal" />
          </label>
          <label className="block text-[11px] font-semibold text-zinc-700">
            Videos
            <input type="file" accept="video/mp4,video/quicktime,video/webm" multiple onChange={(event) => setVideos(Array.from(event.target.files || []))} className="mt-1 block w-full text-[11px] font-normal" />
          </label>
          <label className="block text-[11px] font-semibold text-zinc-700">
            Documents
            <input type="file" accept=".pdf,.doc,.docx,.txt" multiple onChange={(event) => setDocuments(Array.from(event.target.files || []))} className="mt-1 block w-full text-[11px] font-normal" />
          </label>
          {error && <p role="alert" className="text-[11px] text-red-600">{error}</p>}
          <button type="submit" disabled={isSaving} className="px-3 py-1.5 rounded-full bg-[#E45826] hover:bg-[#D44716] disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer disabled:cursor-wait">
            {isSaving ? 'Uploading…' : 'Upload and restore'}
          </button>
        </form>
      )}
    </div>
  );
}
