import React, { useState } from 'react';
import { Users, Megaphone, FileText, History, LogOut } from 'lucide-react';
import { KalaLogo } from '../components/KalaLogo';

export type AdminTab = 'profiles' | 'opportunities' | 'applications' | 'audit';

const TABS: { id: AdminTab; label: string; icon: React.ElementType }[] = [
  { id: 'profiles', label: 'Profiles', icon: Users },
  { id: 'opportunities', label: 'Opportunities', icon: Megaphone },
  { id: 'applications', label: 'Applications', icon: FileText },
  { id: 'audit', label: 'Audit log', icon: History },
];

export function AdminShell({
  email,
  onSignOut,
  renderView,
}: {
  email: string;
  onSignOut: () => void;
  renderView: (tab: AdminTab) => React.ReactNode;
}) {
  const [tab, setTab] = useState<AdminTab>('profiles');
  return (
    <div className="min-h-screen bg-[#FAF8F5] text-zinc-900 flex">
      <aside className="w-56 shrink-0 border-r border-zinc-200 bg-white flex flex-col">
        <div className="px-5 py-5 border-b border-zinc-100">
          <KalaLogo starSize={22} textSize="text-xl" />
          <div className="text-[10px] uppercase tracking-[0.3em] text-zinc-500 mt-1">Admin</div>
        </div>
        <nav className="flex-1 p-3 flex flex-col gap-1">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-left transition ${
                tab === id
                  ? 'bg-[#E45826]/10 text-[#E45826] font-medium'
                  : 'text-zinc-600 hover:bg-zinc-50'
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </nav>
        <div className="p-3 border-t border-zinc-100">
          <div className="px-3 text-xs text-zinc-500 truncate mb-2">{email}</div>
          <button
            onClick={onSignOut}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-zinc-600 hover:bg-zinc-50 w-full"
          >
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 overflow-x-hidden">{renderView(tab)}</main>
    </div>
  );
}
