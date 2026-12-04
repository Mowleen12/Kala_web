import React from 'react';
import { motion } from 'motion/react';
import { X, MapPin, Calendar, Building, CheckCircle2, ArrowRight } from 'lucide-react';
import { Application, Opportunity } from '../types';
import { HostTypeTag, CollegeOnlyTag } from './HostTypeTag';
import { callTypeLabel } from '../lib/offer';
import { WithdrawApplicationControl } from './WithdrawApplicationControl';

interface OpportunityDetailModalProps {
  opportunity: Opportunity | null;
  isOpen: boolean;
  isApplied: boolean;
  withdrawableApplication: Pick<Application, 'id' | 'status'> | null;
  onWithdrawApplication: (applicationId: string) => Promise<{ error: string | null }>;
  onClose: () => void;
  onApply: (opp: Opportunity) => void;
  onViewOrganizerProfile?: (opp: Opportunity) => void;
}

export const OpportunityDetailModal: React.FC<OpportunityDetailModalProps> = ({
  opportunity,
  isOpen,
  isApplied,
  withdrawableApplication,
  onWithdrawApplication,
  onClose,
  onApply,
  onViewOrganizerProfile,
}) => {
  if (!isOpen || !opportunity) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-2xl bg-white rounded-3xl overflow-hidden shadow-2xl border border-[#EDE7DE] my-auto">
        {/* Close Button */}
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 z-20 w-8 h-8 rounded-full bg-white/90 hover:bg-zinc-100 text-zinc-700 flex items-center justify-center shadow-xs transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Hero Banner Image */}
        <div className="relative h-56 sm:h-64 overflow-hidden">
          <img
            src={opportunity.imageUrl}
            alt={opportunity.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
          
          <div className="absolute bottom-4 left-6 right-6 text-white">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              {opportunity.callType && (
                <span className="px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide bg-white text-zinc-900">
                  {callTypeLabel(opportunity.callType)}
                </span>
              )}
              <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-[#E45826]">
                {opportunity.category}
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {opportunity.title}
            </h2>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 sm:p-8 space-y-6 max-h-[60vh] overflow-y-auto">
          {/* Key Facts Pills */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 bg-[#FAF8F5] rounded-xl border border-[#EDE8E0]">
              <div className="text-[11px] font-semibold text-zinc-400 uppercase">Location</div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 mt-1">
                <MapPin className="w-3.5 h-3.5 text-[#E45826]" />
                <span className="truncate">{opportunity.venue}</span>
              </div>
            </div>

            <div className="p-3 bg-[#FAF8F5] rounded-xl border border-[#EDE8E0]">
              <div className="text-[11px] font-semibold text-zinc-400 uppercase">Dates</div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-800 mt-1">
                <Calendar className="w-3.5 h-3.5 text-[#E45826]" />
                <span>{opportunity.dateRange}</span>
              </div>
            </div>

            <div className="p-3 bg-[#FAF8F5] rounded-xl border border-[#EDE8E0]">
              <div className="text-[11px] font-semibold text-zinc-400 uppercase">Stipend / Grant</div>
              <div className="text-xs font-extrabold text-[#E45826] mt-1">
                {opportunity.compensation}
              </div>
            </div>
          </div>

          {/* Description */}
          <div>
            <h4 className="text-sm font-bold text-zinc-900 mb-2">About this opportunity</h4>
            <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
              {opportunity.description || 'No description has been provided for this call yet.'}
            </p>
          </div>

          {/* Requirements */}
          {opportunity.requirements && opportunity.requirements.length > 0 && (
            <div>
              <h4 className="text-sm font-bold text-zinc-900 mb-2">Eligibility & Submission Criteria</h4>
              <ul className="space-y-2">
                {opportunity.requirements.map((req, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs sm:text-sm text-zinc-600">
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                    <span>{req}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Organizer */}
          {opportunity.organizer && (
            <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-white border border-zinc-200 flex items-center justify-center font-bold text-zinc-700 shadow-2xs shrink-0 overflow-hidden">
                  {opportunity.organiserAvatar ? (
                    <img src={opportunity.organiserAvatar} alt={opportunity.organizer} className="w-full h-full object-cover" />
                  ) : (
                    <Building className="w-5 h-5 text-zinc-500" />
                  )}
                </div>
                <div>
                  <p className="text-[11px] text-zinc-400 font-semibold uppercase tracking-wider">Presented &amp; Curated by</p>
                  <p className="text-sm font-extrabold text-zinc-950">{opportunity.organizer}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <HostTypeTag organiserType={opportunity.organiserType} variant="inline" />
                    {opportunity.collegeOnly && <CollegeOnlyTag variant="inline" show />}
                  </div>
                </div>
              </div>

              {onViewOrganizerProfile && (
                <button
                  type="button"
                  onClick={() => onViewOrganizerProfile(opportunity)}
                  className="px-3.5 py-1.5 rounded-xl bg-white border border-zinc-300 hover:border-[#E45826] text-zinc-800 hover:text-[#E45826] font-bold text-xs shadow-2xs transition-all cursor-pointer self-start sm:self-auto"
                >
                  View Host Profile
                </button>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-6 bg-[#FAF8F5] border-t border-[#EDE7DE] flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs text-zinc-500 block">Total Compensation</span>
            <span className="text-base font-extrabold text-[#E45826]">{opportunity.compensation}</span>
          </div>

          <div className="flex flex-wrap justify-end gap-2.5">
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-200/60 rounded-full transition-colors cursor-pointer"
            >
              Back
            </button>
            {isApplied ? (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <span className="px-6 py-2.5 rounded-full bg-zinc-100 border border-zinc-200 text-zinc-500 text-xs font-semibold flex items-center gap-2">
                  Applied
                </span>
                {withdrawableApplication && (
                  <WithdrawApplicationControl
                    applicationId={withdrawableApplication.id}
                    status={withdrawableApplication.status}
                    onWithdraw={onWithdrawApplication}
                    compact
                  />
                )}
              </div>
            ) : (
              <button
                onClick={() => {
                  onClose();
                  onApply(opportunity);
                }}
                className="px-6 py-2.5 rounded-full bg-[#E45826] hover:bg-[#D44716] active:scale-95 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer flex items-center gap-2"
              >
                <span>Apply Now</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
