// Browser side of single sign-on with SmartTravel through TravelerCore.
// Core keeps the shared refresh token in its own httpOnly cookie; GoCity only handles Core tokens
// briefly while exchanging them with the GoCity API.
//
// SSO is opt-in: it is active only when VITE_TRAVELER_CORE_URL is set (Core's /api base URL,
// e.g. http://localhost:3002/api).

const coreUrl = ((import.meta.env.VITE_TRAVELER_CORE_URL as string | undefined) ?? '').replace(/\/$/, '');

/** Which Core subject this GoCity session belongs to, so a sign-out (or a different person
 * signing in) on SmartTravel ends this session too. */
const LINKED_SUBJECT_KEY = 'gocity_traveler_core_subject';
const REQUEST_TIMEOUT_MS = 5000;

export const travelerCoreSsoEnabled = Boolean(coreUrl);
/** Sign in on page load without asking. Off by default: the sign-in pages offer "Continue as …". */
export const travelerCoreAutoSignIn = travelerCoreSsoEnabled && import.meta.env.VITE_TRAVELER_CORE_AUTO_SIGN_IN === 'true';

export type TravelerCoreSession = { subject: string; email: string; accessToken: string; refreshToken: string; expiresIn: number };
export type TravelerCoreProfile = { id: string; email: string; firstName?: string; lastName?: string };
type Availability = { available: boolean; profile: TravelerCoreProfile | null };

const coreFetch = (path: string, init: RequestInit = {}) =>
  fetch(`${coreUrl}${path}`, { ...init, credentials: 'include', signal: init.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS) });

const setLinkedSubject = (subject: string | null) => {
  try { if (subject) localStorage.setItem(LINKED_SUBJECT_KEY, subject); else localStorage.removeItem(LINKED_SUBJECT_KEY); } catch { /* storage unavailable */ }
};
const getLinkedSubject = () => { try { return localStorage.getItem(LINKED_SUBJECT_KEY); } catch { return null; } };

export const rememberTravelerCoreLink = (subject: string) => setLinkedSubject(subject);
export const forgetTravelerCoreLink = () => setLinkedSubject(null);

/** Stores a Core refresh token (returned by a GoCity sign-in) in Core's httpOnly SSO cookie. */
export async function publishTravelerCoreSession(refreshToken: string): Promise<void> {
  if (!travelerCoreSsoEnabled) return;
  try {
    const response = await coreFetch('/sso/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken }) });
    if (!response.ok) { console.warn(`[SSO] TravelerCore did not store the shared session (HTTP ${response.status})`); return; }
    const data = (await response.json()) as { subject?: string };
    if (data.subject) setLinkedSubject(data.subject);
  } catch (error) {
    // Core outages never block a GoCity sign-in.
    console.warn('[SSO] Could not reach TravelerCore to share this sign-in', error);
  }
}

/** Resumes the shared session (Core rotates its cookie). Returns null when there is none. */
export async function getTravelerCoreSession(): Promise<TravelerCoreSession | null> {
  if (!travelerCoreSsoEnabled) return null;
  try {
    const response = await coreFetch('/sso/continue');
    return response.ok ? ((await response.json()) as TravelerCoreSession) : null;
  } catch {
    return null;
  }
}

/** Undefined when Core could not be reached, so nobody is signed out because Core is down. */
async function checkTravelerCoreAccount(): Promise<Availability | undefined> {
  if (!travelerCoreSsoEnabled) return undefined;
  try {
    const response = await coreFetch('/sso/available');
    return response.ok ? ((await response.json()) as Availability) : undefined;
  } catch {
    return undefined;
  }
}

/** The shared account to offer as "Continue as …", or null. */
export async function getTravelerCoreAccount(): Promise<TravelerCoreProfile | null> {
  const state = await checkTravelerCoreAccount();
  return state?.available ? state.profile : null;
}

/** True when this session is linked to Core and the shared session ended or now belongs to someone else. */
export async function linkedTravelerCoreSessionEnded(): Promise<boolean> {
  const subject = getLinkedSubject();
  if (!subject || !travelerCoreSsoEnabled) return false;
  const state = await checkTravelerCoreAccount();
  if (!state) return false;
  return !state.available || state.profile?.id !== subject;
}

/** Global sign-out: ends the shared session on every Traveler app and device. */
export function signOutOfTravelerCore(): Promise<void> {
  setLinkedSubject(null);
  if (!travelerCoreSsoEnabled) return Promise.resolve();
  return fetch(`${coreUrl}/sso/logout?everywhere=true`, { method: 'POST', credentials: 'include', keepalive: true, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
    .then(() => undefined)
    .catch(() => undefined);
}
