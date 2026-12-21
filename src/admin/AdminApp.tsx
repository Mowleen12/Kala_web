import React, { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { adminSupabase, isAdminSupabaseConfigured, adminSignOut } from '../lib/adminSupabase';
import { AdminSignIn } from './AdminSignIn';
import { AdminShell, AdminTab } from './AdminShell';
import { ProfilesView } from './ProfilesView';
import { OpportunitiesView } from './OpportunitiesView';
import { ApplicationsView } from './ApplicationsView';
import { AuditLogView } from './AuditLogView';

export function AdminApp() {
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState<Session | null>(null);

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
  return (
    <AdminShell
      email={session.user.email ?? ''}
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
