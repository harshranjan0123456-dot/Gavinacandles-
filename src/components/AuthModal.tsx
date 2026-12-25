import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { LogOut, X } from 'lucide-react';
import { auth } from '../lib/firebase';
import type { StoreUser } from '../types/store';

interface AuthModalProps {
  open: boolean;
  user: StoreUser | null;
  onClose: () => void;
  onSignOut: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export default function AuthModal({
  open,
  user,
  onClose,
  onSignOut,
  onNotify,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) {
      onNotify('Enter a valid email and a password of at least 6 characters.', 'error');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        onNotify('Welcome back!', 'success');
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim() });
        }
        onNotify('Account created successfully.', 'success');
      }
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message.replace(/^Firebase:\s*/i, '') : 'Authentication failed.';
      onNotify(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#14110f]/60 p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Customer account"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-sm rounded-2xl bg-[#faf8f5] p-6 shadow-2xl border border-[#e4ddd3]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 rounded-full p-1.5 text-[#6b6058] hover:bg-[#f2ede6] hover:text-[#1f1a17]"
        >
          <X className="h-4 w-4" />
        </button>

        {user ? (
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#1f1a17]">Your Account</h2>
            <p className="mt-2 text-sm text-[#6b6058]">Signed in as</p>
            <p className="text-sm font-semibold text-[#1f1a17] mt-0.5">{user.name}</p>
            <p className="text-xs text-[#6b6058]">{user.email}</p>
            <button
              type="button"
              onClick={() => {
                onSignOut();
                onClose();
              }}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg border border-[#e4ddd3] py-2.5 text-sm font-medium text-[#1f1a17] hover:bg-[#f2ede6]"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        ) : (
          <>
            <h2 className="font-display text-3xl font-semibold text-[#1f1a17]">
              {mode === 'login' ? 'Sign In' : 'Create Account'}
            </h2>
            <p className="mt-1 text-xs text-[#6b6058]">
              Sync your bag and view all past orders in one place.
            </p>

            <div className="mt-4 grid grid-cols-2 rounded-lg bg-[#f2ede6] p-1">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                  mode === 'login' ? 'bg-white text-[#1f1a17] shadow-sm' : 'text-[#6b6058]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setMode('signup')}
                className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                  mode === 'signup' ? 'bg-white text-[#1f1a17] shadow-sm' : 'text-[#6b6058]'
                }`}
              >
                Register
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              {mode === 'signup' && (
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-medium text-[#1f1a17] mb-1">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-lg border border-[#e4ddd3] bg-white px-3 py-2 text-sm focus:border-[#b6893a] focus:outline-none"
                  />
                </div>
              )}
              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-[#1f1a17] mb-1">
                  Email *
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-[#e4ddd3] bg-white px-3 py-2 text-sm focus:border-[#b6893a] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="auth-pass" className="block text-xs font-medium text-[#1f1a17] mb-1">
                  Password *
                </label>
                <input
                  id="auth-pass"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-lg border border-[#e4ddd3] bg-white px-3 py-2 text-sm focus:border-[#b6893a] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#1f1a17] py-2.5 text-sm font-medium text-[#faf8f5] hover:bg-[#352d27] disabled:opacity-60 transition-colors"
              >
                {loading
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
