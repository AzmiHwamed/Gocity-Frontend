import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, apiError, clearSession, saveSession } from './api';
import type { AuthResult, User } from './types';
import { getTravelerCoreAccount, getTravelerCoreSession, linkedTravelerCoreSessionEnded, rememberTravelerCoreLink, travelerCoreAutoSignIn, travelerCoreSsoEnabled, type TravelerCoreProfile } from './travelerCoreSso';

const SIGNED_OUT_PAGES = /^\/(welcome|onboarding|login|register)?\/?$/;

/** Exchanges the shared TravelerCore session for a GoCity session. Throws when there is none. */
async function continueWithSharedSession(acceptTerms: boolean, quiet: boolean): Promise<AuthResult> {
  const shared = await getTravelerCoreSession();
  if (!shared) throw new Error('Your session on the other Traveler app has ended. Please sign in.');
  const session = await api.continueWithTravelerCore(shared.accessToken, acceptTerms, quiet);
  saveSession(session);
  // Core's cookie was already rotated by /sso/continue; just remember whose session this is.
  rememberTravelerCoreLink(shared.subject);
  return session;
}

/**
 * Single sign-on with SmartTravel.
 * - Signed out, with VITE_TRAVELER_CORE_AUTO_SIGN_IN=true: silently signs in when a shared
 *   TravelerCore session exists (returns `checking` while that runs).
 * - Signed in through / shared with Core: signs out when the traveler signs out on SmartTravel or
 *   someone else signs in there.
 */
export function useTravelerCoreSso(user: User | null, setUser: (user: User | null) => void): boolean {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Automatic sign-on is optional (VITE_TRAVELER_CORE_AUTO_SIGN_IN); by default the sign-in and
  // register pages offer "Continue as …" instead.
  const [checking, setChecking] = useState(() => travelerCoreAutoSignIn && !localStorage.getItem('gocity_access_token'));
  const started = useRef(false);

  useEffect(() => {
    if (!checking || started.current) return;
    started.current = true;
    continueWithSharedSession(false, true)
      .then((session) => {
        setUser(session.user);
        if (SIGNED_OUT_PAGES.test(pathname)) navigate(session.user.role === 'admin' ? '/admin' : '/trips', { replace: true });
      })
      // No shared session, or this needs the user's consent (new account / new terms): the login
      // page then offers "Continue as …".
      .catch(() => undefined)
      .finally(() => setChecking(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checking]);

  useEffect(() => {
    if (!travelerCoreSsoEnabled || !user) return;
    let busy = false;
    const check = async () => {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      try {
        if (await linkedTravelerCoreSessionEnded()) { clearSession(); setUser(null); }
      } finally { busy = false; }
    };
    void check();
    const interval = window.setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => { window.clearInterval(interval); document.removeEventListener('visibilitychange', check); window.removeEventListener('focus', check); };
  }, [user?.id, setUser]);

  return checking;
}

/** "Continue as …" on the sign-in and register pages when the traveler already signed in (or
 * created an account) on SmartTravel in this browser. */
export function ContinueWithTraveler({ setUser, acceptTerms }: { setUser: (user: User) => void; acceptTerms: boolean }) {
  const navigate = useNavigate();
  const [account, setAccount] = useState<TravelerCoreProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (travelerCoreSsoEnabled) void getTravelerCoreAccount().then(setAccount); }, []);
  if (!account) return null;
  const name = [account.firstName, account.lastName].filter(Boolean).join(' ') || account.email;
  const onContinue = async () => {
    if (!acceptTerms) { setError('Tick “I agree to the Terms of Use and the Privacy Policy” below before continuing.'); return; }
    setBusy(true); setError('');
    try {
      const session = await continueWithSharedSession(true, true);
      setUser(session.user);
      navigate(session.user.role === 'admin' ? '/admin' : '/trips');
    } catch (reason) {
      setError(reason instanceof Error && !(reason as { response?: unknown }).response ? reason.message : apiError(reason, 'Could not continue with your Traveler account.'));
      void getTravelerCoreAccount().then(setAccount);
    } finally { setBusy(false); }
  };
  return <div className="traveler-continue">
    <p>You're already signed in on SmartTravel</p>
    <button type="button" className="traveler-continue-account" onClick={onContinue} disabled={busy}>
      <span className="traveler-continue-avatar">{name.trim().charAt(0).toUpperCase() || '?'}</span>
      <span><strong>{busy ? 'Connecting…' : `Continue as ${name}`}</strong><small>{account.email}</small></span>
    </button>
    <button type="button" className="traveler-continue-other" onClick={() => setAccount(null)}>Use a different account</button>
    {error && <p className="error">{error}</p>}
  </div>;
}
