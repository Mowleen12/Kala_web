import React, { useState } from 'react';
import { adminSupabase } from '../lib/adminSupabase';
import { authErrorMessage } from '../lib/supabase';
import { KalaLogo } from '../components/KalaLogo';

export function AdminSignIn({ onSuccess }: { onSuccess: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminSupabase) {
      setError('Admin database is not configured.');
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await adminSupabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (err) setError(authErrorMessage(err.message));
    else onSuccess();
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-zinc-900 flex items-center justify-center px-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm bg-white rounded-2xl border border-zinc-200 p-8 shadow-sm flex flex-col gap-4"
      >
        <div className="flex flex-col items-center gap-1 mb-2">
          <KalaLogo starSize={30} textSize="text-3xl" />
          <div className="text-[10px] uppercase tracking-[0.35em] text-zinc-500">Admin</div>
        </div>
        <input
          type="email"
          required
          placeholder="Admin email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="rounded-xl border border-zinc-200 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#E45826]/40"
        />
        <input
          type="password"
          required
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="rounded-xl border border-zinc-200 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#E45826]/40"
        />
        {error && <div className="text-xs text-red-600">{error}</div>}
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-[#E45826] text-white py-3 text-sm font-medium hover:bg-[#d04d1f] disabled:opacity-60"
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
