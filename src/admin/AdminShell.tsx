import React, { useState } from 'react';
import { Users, Megaphone, FileText, History, LogOut, ArrowLeft } from 'lucide-react';
import { KalaLogo } from '../components/KalaLogo';
import { canSession, type AdminRole, type AdminSession, type GatewayEntity } from '../lib/adminGateway';

export type AdminTab = 'profiles' | 'opportunities' | 'applications' | 'audit';

const TABS: { id: AdminTab; label: string; icon: React.ElementType; entity: GatewayEntity }[] = [
  { id: 'profiles', label: 'Profiles & Overview', icon: Users, entity: 'profiles' },
  { id: 'opportunities', label: 'Opportunities', icon: Megaphone, entity: 'opportunities' },
  { id: 'applications', label: 'Applications', icon: FileText, entity: 'applications' },
  { id: 'audit', label: 'Audit log', icon: History, entity: 'audit_log' },
];

const ROLE_LABEL: Record<AdminRole, string> = {
  admin: 'Network Admin',
  reviewer: 'Jury Reviewer',
  auditor: 'Audit Viewer',
};

export function AdminShell({
  email,
  session,
  onSignOut,
  renderView,
}: {
  email: string;
  session: AdminSession;
  onSignOut: () => void;
  renderView: (tab: AdminTab) => React.ReactNode;
}) {
  const tabs = TABS.filter((t) => canSession(session, t.entity, 'list'));
  const [tab, setTab] = useState<AdminTab>(tabs[0]?.id ?? 'profiles');
  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1F1B18] md:flex">
      <aside className="flex w-full shrink-0 flex-col border-b border-[#ECE6DE] bg-[#FBFAF8] md:sticky md:top-0 md:h-screen md:w-[260px] md:border-b-0 md:border-r">
        <div className="flex items-start justify-between gap-3 px-6 pb-5 pt-6 md:block md:pb-7 md:pt-7">
          <div>
            <KalaLogo starSize={25} textSize="text-[27px]" />
            <div className="mt-1 pl-[33px] text-[9.5px] font-semibold uppercase tracking-[0.3em] text-[#7A746D]">
              Admin
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            title="Sign out"
            className="grid h-9 w-9 place-items-center rounded-xl text-[#8A847D] transition-colors hover:bg-white hover:text-[#D9521E] md:hidden"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex gap-1.5 overflow-x-auto px-4 pb-4 md:flex-1 md:flex-col md:overflow-visible md:px-4 md:pb-0">
          {tabs.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex shrink-0 items-center gap-2.5 rounded-[13px] px-3.5 py-2.5 text-left text-[13px] transition-colors md:w-full md:text-[13.5px] ${
                  active
                    ? 'bg-[#FBEDE5] font-semibold text-[#D9521E]'
                    : 'font-medium text-[#57534E] hover:bg-white/80 hover:text-[#2A2622]'
                }`}
              >
                <Icon className="h-[17px] w-[17px] shrink-0" strokeWidth={active ? 2.3 : 2} />
                {label}
              </button>
            );
          })}
        </nav>

        <div className="hidden px-4 pb-5 md:block">
          <div className="border-t border-[#EEE9E2] pt-4">
            <div className="flex items-center gap-3 rounded-[16px] border border-[#EFEAE3] bg-white px-3 py-3 shadow-[0_1px_2px_rgba(28,25,23,0.03)]">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#FBEDE6] text-[11px] font-bold text-[#D9521E]">
                KA
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-semibold text-[#2A2622]">
                  {ROLE_LABEL[session.role]}
                </div>
                <div className="truncate text-[10.5px] text-[#8A847D]">Role-scoped access</div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                title="Sign out"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#8A847D] transition-colors hover:bg-[#F7F2EC] hover:text-[#D9521E]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3.5 flex items-center justify-between gap-2 px-1.5">
              <a
                href="/"
                className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#57534E] transition-colors hover:text-[#D9521E]"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Kalā Site
              </a>
              <span className="max-w-[96px] truncate text-[10px] text-[#A39C94]" title={email}>
                {email}
              </span>
            </div>
          </div>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-[1240px] px-5 py-7 sm:px-7 md:px-9 md:py-9 xl:px-12 xl:py-10">
          {renderView(tab)}
        </div>
      </main>
    </div>
  );
}
