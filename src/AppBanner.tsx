import { useEffect, useState } from 'react';
import { BellRing, ExternalLink, X } from 'lucide-react';
import { api } from './api';
import type { AppLink } from './types';

const DISMISS_KEY = 'gocity_app_banner_dismissed';
const isDismissed = () => { try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; } };

/** One request per page load; every banner on the page shares it. */
let request: Promise<AppLink | null> | null = null;
const loadLink = () => (request ??= api.appLink().catch(() => null));

const platform = (): 'ios' | 'android' | 'desktop' => {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  return 'desktop';
};

/**
 * "Get price alerts in the Aviasales app": partner links from the Travelpayouts dashboard,
 * tracked by the backend. Hidden when none is configured, and once dismissed on this device.
 */
export function AppBanner() {
  const [link, setLink] = useState<AppLink | null>(null);
  const [dismissed, setDismissed] = useState(isDismissed);

  useEffect(() => {
    if (dismissed) return;
    let live = true;
    loadLink().then((l) => { if (live) setLink(l); });
    return () => { live = false; };
  }, [dismissed]);

  if (dismissed || !link?.available) return null;

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* private mode: hidden until reload */ }
    setDismissed(true);
  };

  // Phones get their own store; desktop gets both stores, else the "all apps" page.
  const p = platform();
  const buttons: { href: string; label: string }[] = [];
  if (p === 'ios') buttons.push({ href: link.iosUrl ?? link.url ?? '', label: 'Get it on the App Store' });
  else if (p === 'android') buttons.push({ href: link.androidUrl ?? link.url ?? '', label: 'Get it on Google Play' });
  else {
    if (link.iosUrl) buttons.push({ href: link.iosUrl, label: 'App Store' });
    if (link.androidUrl) buttons.push({ href: link.androidUrl, label: 'Google Play' });
    if (!buttons.length && link.url) buttons.push({ href: link.url, label: 'Get the app' });
  }
  const shown = buttons.filter((b) => b.href);
  if (!shown.length) return null;

  return <aside className="app-banner" aria-label="Aviasales app">
    <BellRing size={22} className="app-banner-icon" aria-hidden="true"/>
    <div className="app-banner-text">
      <strong>Get price alerts in the Aviasales app</strong>
      <small>Track fares for your route and book on the go. Partner app; GoCity may earn a commission.</small>
    </div>
    <div className="app-banner-actions">
      {shown.map((b) => <a key={b.label} className="primary compact" href={b.href} target="_blank" rel="noreferrer sponsored">{b.label} <ExternalLink size={13}/></a>)}
    </div>
    <button type="button" className="app-banner-close" onClick={dismiss} aria-label="Hide the app banner"><X size={16}/></button>
  </aside>;
}
