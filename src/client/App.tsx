import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Library, LogOut, Type } from 'lucide-react';
import { apiFetch, getToken, setToken, clearToken } from './lib/api';
import ReadingTracker from './components/ReadingTracker';
import LibraryManager from './components/LibraryManager';
import { ToastBanner } from './components/ui/GlassPrimitives';

type MeResponse = {
  user: { id: string; username: string; displayName: string };
  libraries: { id: string; name: string; isPersonal: number; role: string }[];
};

const TEXT_SIZE_KEY = 'thabyay_nyo_large_text';

export default function App() {
  const queryClient = useQueryClient();
  const [navTab, setNavTab] = useState<'reading' | 'libraries'>('reading');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [largeText, setLargeText] = useState(() => {
    return localStorage.getItem(TEXT_SIZE_KEY) === 'true';
  });

  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'error';
  } | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('large-text', largeText);
    localStorage.setItem(TEXT_SIZE_KEY, String(largeText));
  }, [largeText]);

  function notify(message: string, type: 'success' | 'error' = 'success') {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 2800);
  }

  const { data: me, isLoading } = useQuery({
    queryKey: ['me'],
    queryFn: () => apiFetch<MeResponse>('/api/auth/me'),
    enabled: Boolean(getToken()),
    retry: false,
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login'
          ? { username, password }
          : { username, displayName, password };

      const res = await apiFetch<{ token: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setToken(res.token);
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      notify(mode === 'login' ? 'Welcome back!' : 'Account created!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  }

  function handleLogout() {
    clearToken();
    queryClient.clear();
    notify('Signed out safely.');
  }

  return (
    <div className="min-h-dvh bg-[#2A1016]/10 flex justify-center">
      <div className="liquid-shell relative w-full max-w-[480px] min-h-dvh shadow-2xl flex flex-col">
        <ToastBanner toast={toast} />

        {/* Liquid Glass Top Header */}
        <header className="glass-bar sticky top-0 z-20 border-b px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#872939] to-[#4E121D] text-white flex items-center justify-center shadow-md shrink-0">
              <BookOpen className="w-5 h-5" strokeWidth={2.3} />
            </div>
            <div className="min-w-0">
              <h1 className="font-brand text-xl font-bold text-[#4E121D] leading-none">
                Thabyay Nyo
              </h1>
              {me && (
                <p className="text-xs font-semibold text-[#5B3840] truncate mt-1">
                  Hello, {me.user.displayName}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Senior Accessibility: Large Text Toggle */}
            <button
              type="button"
              onClick={() => {
                setLargeText((v) => !v);
                notify(!largeText ? 'Large text enabled' : 'Standard text size');
              }}
              aria-label="Toggle larger text size"
              title="Toggle larger text size"
              className={`btn-press min-h-11 px-3 rounded-xl text-xs font-bold flex items-center gap-1 ${
                largeText ? 'btn-maroon' : 'btn-glass'
              }`}
            >
              <Type className="w-4 h-4" />
              <span>{largeText ? 'A+' : 'A'}</span>
            </button>

            {me && (
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign Out"
                className="btn-glass btn-press min-h-11 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                <LogOut className="w-4 h-4" />
                <span>Exit</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Scroll Content */}
        <main className="flex-1 p-4 pb-28">
          {isLoading ? (
            <div className="glass-card rounded-3xl p-8 text-center text-[#5B3840] font-semibold mt-8">
              Opening Thabyay Nyo...
            </div>
          ) : me ? (
            navTab === 'reading' ? (
              <ReadingTracker onNotify={notify} />
            ) : (
              <LibraryManager onNotify={notify} />
            )
          ) : (
            /* Auth Screen */
            <div className="mt-6 space-y-5 animate-card-enter">
              <div className="text-center space-y-2 px-2">
                <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-[#872939] to-[#4E121D] text-white flex items-center justify-center shadow-lg border border-white/30">
                  <BookOpen className="w-8 h-8" strokeWidth={2.2} />
                </div>
                <h2 className="font-brand text-3xl font-bold text-[#4E121D]">
                  Thabyay Nyo
                </h2>
                <p className="text-sm font-medium text-[#5B3840]">
                  Your personal reading shelf &amp; lending library
                </p>
              </div>

              <form
                onSubmit={handleSubmit}
                className="glass-card rounded-3xl p-5 space-y-4"
              >
                {/* Sign In / Create Account Switch */}
                <div className="bg-[#6E1E2B]/10 rounded-2xl p-1 grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                    }}
                    className={`btn-press min-h-11 rounded-xl text-sm font-bold ${
                      mode === 'login' ? 'btn-maroon' : 'text-[#5B3840]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError('');
                    }}
                    className={`btn-press min-h-11 rounded-xl text-sm font-bold ${
                      mode === 'register' ? 'btn-maroon' : 'text-[#5B3840]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                {error && (
                  <div className="rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm font-semibold text-red-800">
                    {error}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block text-sm font-bold text-[#240D12]">
                    Username
                  </label>
                  <input
                    className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
                    placeholder="e.g. aungaung"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                  />
                </div>

                {mode === 'register' && (
                  <div className="space-y-1.5">
                    <label className="block text-sm font-bold text-[#240D12]">
                      Display Name
                    </label>
                    <input
                      className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
                      placeholder="e.g. U Aung Aung"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      required
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block text-sm font-bold text-[#240D12]">
                    Password
                  </label>
                  <input
                    type="password"
                    minLength={6}
                    className="glass-input w-full min-h-12 rounded-2xl px-4 text-base"
                    placeholder="At least 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-maroon btn-press w-full min-h-14 rounded-2xl text-base font-bold disabled:opacity-60"
                >
                  {submitting
                    ? 'Please wait...'
                    : mode === 'login'
                      ? 'Sign In'
                      : 'Create Account'}
                </button>
              </form>
            </div>
          )}
        </main>

        {/* Floating Liquid Glass Bottom Navigation */}
        {me && (
          <nav className="fixed bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-[456px] z-20">
            <div className="glass-bar rounded-[26px] border p-1.5 grid grid-cols-2 gap-1.5 shadow-xl">
              <button
                type="button"
                onClick={() => setNavTab('reading')}
                className={`btn-press min-h-14 rounded-[20px] flex items-center justify-center gap-2 text-sm font-bold ${
                  navTab === 'reading'
                    ? 'btn-maroon'
                    : 'text-[#5B3840] hover:bg-white/60'
                }`}
              >
                <BookOpen className="w-5 h-5" strokeWidth={2.3} />
                <span>My Shelf</span>
              </button>
              <button
                type="button"
                onClick={() => setNavTab('libraries')}
                className={`btn-press min-h-14 rounded-[20px] flex items-center justify-center gap-2 text-sm font-bold ${
                  navTab === 'libraries'
                    ? 'btn-maroon'
                    : 'text-[#5B3840] hover:bg-white/60'
                }`}
              >
                <Library className="w-5 h-5" strokeWidth={2.3} />
                <span>Libraries</span>
              </button>
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}