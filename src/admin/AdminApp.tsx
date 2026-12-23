import React, { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { adminSupabase, isAdminSupabaseConfigured, adminSignOut } from '../lib/adminSupabase';
import { gatewaySession, type AdminSession } from '../lib/adminGateway';
import { AdminSignIn } from './AdminSignIn';
import { AdminShell, type AdminTab } from './AdminShell';
import { ProfilesView } from './ProfilesView';
import { OpportunitiesView } from './OpportunitiesView';
import { ApplicationsView } from './ApplicationsView';
import { AuditLogView } from './AuditLogView';

export function AdminApp() {
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [roleLoading, setRoleLoading] = useState(false);
  const [sessionInfo, setSessionInfo] = useState<AdminSession | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);

  useEffect(() => {
    if (!adminSupabase) {
      setBooting(false);
      return;
    }
    adminSupabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setBooting(false);
    });
    const { data: sub } = adminSupabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) {
      setSessionInfo(null);
      setRoleError(null);
      setRoleLoading(false);
      return;
    }
    let cancelled = false;
    setRoleLoading(true);
    setRoleError(null);
    gatewaySession().then(({ session: info, error }) => {
      if (cancelled) return;
      setRoleLoading(false);
      if (error || !info) {
        setSessionInfo(null);
        setRoleError(error ?? 'Admin session not found.');
        return;
      }
      setSessionInfo(info);
    });
    return () => {
      cancelled = true;
    };
  }, [session]);

  if (!isAdminSupabaseConfigured) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center px-6 text-center text-sm text-zinc-500">
        Set VITE_ADMIN_SUPABASE_URL and VITE_ADMIN_SUPABASE_ANON_KEY to use the admin area.
      </div>
    );
  }
  if (booting) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-sm text-zinc-500">
        Loading admin…
      </div>
    );
  }
  if (!session) return <AdminSignIn onSuccess={() => {}} />;
  if (roleError) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center px-6">
        <div className="w-full max-w-md rounded-[24px] border border-[#EDE7DF] bg-white p-8 text-center">
          <h1 className="text-lg font-bold text-[#1F1B18]">Admin access unavailable</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#57534E]">{roleError}</p>
          <button
            type="button"
            onClick={() => {
              adminSignOut();
            }}
            className="mt-5 rounded-xl bg-[#E45826] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#D04D1F]"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }
  if (roleLoading || !sessionInfo) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-sm text-zinc-500">
        Checking admin access…
      </div>
    );
  }
  return (
    <AdminShell
      email={session.user.email ?? ''}
      session={sessionInfo}
      onSignOut={() => {
        adminSignOut();
      }}
      renderView={(tab: AdminTab) => {
        switch (tab) {
          case 'profiles':
            return <ProfilesView />;
          case 'opportunities':
            return <OpportunitiesView />;
          case 'applications':
            return <ApplicationsView />;
          case 'audit':
            return <AuditLogView />;
        }
      }}
    />
  );
}
