import React, { useState } from 'react';
import { ApplicationStatus } from '../types';
import { canWithdrawApplication } from '../lib/applicationStatus';

interface WithdrawApplicationControlProps {
  applicationId: string;
  status: ApplicationStatus;
  onWithdraw: (applicationId: string) => Promise<{ error: string | null }>;
  compact?: boolean;
}

export const WithdrawApplicationControl: React.FC<WithdrawApplicationControlProps> = ({
  applicationId,
  status,
  onWithdraw,
  compact = false,
}) => {
  const [confirming, setConfirming] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!canWithdrawApplication(status)) return null;

  const confirmWithdrawal = async () => {
    if (withdrawing) return;
    setWithdrawing(true);
    setError(null);
    try {
      const result = await onWithdraw(applicationId);
      if (result.error) {
        setError(result.error);
        return;
      }
      setConfirming(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not withdraw the application. Please try again.');
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <div className={`flex flex-col ${compact ? 'items-end' : 'items-start'} gap-1`}>
      {confirming ? (
        <>
          <p className={`text-[11px] text-zinc-600 ${compact ? 'max-w-52 text-right' : 'max-w-56'}`}>
            Withdraw this application? You can apply again if the opportunity is still open.
          </p>
          {error && <p role="alert" className="text-[11px] text-red-600">{error}</p>}
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={withdrawing}
              onClick={() => void confirmWithdrawal()}
              className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer disabled:cursor-wait"
            >
              {withdrawing ? 'Withdrawing…' : 'Confirm'}
            </button>
            <button
              type="button"
              disabled={withdrawing}
              onClick={() => {
                setConfirming(false);
                setError(null);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 disabled:opacity-60 text-zinc-700 text-[11px] font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          onClick={() => {
            setConfirming(true);
            setError(null);
          }}
          className="px-3 py-1.5 rounded-full border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-600 text-[11px] font-semibold cursor-pointer"
        >
          Withdraw
        </button>
      )}
    </div>
  );
};
