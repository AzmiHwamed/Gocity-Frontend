import { FormEvent, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Trash2, X } from 'lucide-react';
import { api, apiError, clearSession } from './api';
import type { User } from './types';
import './delete-account.css';

/** Read by ToastHost on the next page load, so the message survives the sign-out reload. */
export const FLASH_KEY = 'gocity_flash';

/** "Danger zone" at the bottom of the profile: deleting the account, behind a confirmation popup. */
export function DangerZone({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  return <section className="danger-zone" aria-labelledby="danger-zone-title">
    <div><h2 id="danger-zone-title">Delete your account</h2><p className="muted">Permanently remove your account and personal data from GoCity. This can’t be undone.</p></div>
    <button type="button" className="danger-button" onClick={() => setOpen(true)}><Trash2 size={16}/> Delete account</button>
    {open && <DeleteAccountDialog user={user} onClose={() => setOpen(false)}/>}
  </section>;
}

function DeleteAccountDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const [password, setPassword] = useState(''); const [show, setShow] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null); const isOrganization = user.role === 'organization';
  useEffect(() => { input.current?.focus(); const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [busy, onClose]);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (!password || busy) return;
    setBusy(true); setError('');
    try {
      await api.deleteMe(password);
      clearSession();
      try { sessionStorage.setItem(FLASH_KEY, 'Your account was deleted.'); } catch { /* the message is optional */ }
      // A full reload drops every bit of signed-in state and lands on the home page.
      window.location.assign('/');
    } catch (e) {
      setError(apiError(e, 'Your account could not be deleted. Please try again.'));
      setBusy(false);
    }
  };
  return <div className="delete-account-backdrop" role="presentation" onClick={() => !busy && onClose()}>
    <form className="delete-account-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-account-title" aria-describedby="delete-account-text" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
      <header><span className="danger-icon"><AlertTriangle size={20}/></span><h3 id="delete-account-title">Delete your account?</h3><button type="button" className="icon-close" onClick={onClose} disabled={busy} aria-label="Close"><X size={18}/></button></header>
      <div id="delete-account-text">
        <p><b>This can’t be undone.</b> We’ll permanently delete:</p>
        <ul>
          <li>Your profile, photo and interests</li>
          <li>Your favorites, votes, notifications and sign-ins</li>
          <li>Trips you created that nobody else is in, with their plans, expenses and photos</li>
          {isOrganization ? <li>Your organization’s programs, with their documents, photos and group chats</li> : <li>Your places in local programs</li>}
        </ul>
        <p className="note">Trips you share with others aren’t deleted: they pass to the member who joined first. Messages you wrote in program chats stay, shown as “Deleted user”.</p>
        {isOrganization && <p className="note">An organization can’t be deleted while an upcoming program still has participants.</p>}
      </div>
      <label>Enter your password to confirm
        <span className="password-field"><input ref={input} type={show ? 'text' : 'password'} value={password} onChange={(e) => { setPassword(e.target.value); setError(''); }} autoComplete="current-password" required disabled={busy}/><button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={16}/> : <Eye size={16}/>}</button></span>
      </label>
      <p className="muted small">Signed in with Google or Facebook? Set a password first with “Forgot your password?” on the sign-in page.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <footer><button type="button" className="secondary" onClick={onClose} disabled={busy}>Cancel</button><button type="submit" className="danger-button" disabled={!password || busy}><Trash2 size={16}/>{busy ? 'Deleting…' : 'Delete my account'}</button></footer>
    </form>
  </div>;
}
