import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Coins } from 'lucide-react';
import { api, apiError } from './api';
import type { TokenPackage, TokenPurchase, WalletSummary } from './types';
import './tokens.css';

/** Fired after the balance changed (purchase credited, programme paid) so every badge reloads. */
export const WALLET_CHANGED = 'gocity:wallet-changed';
export const walletChanged = () => window.dispatchEvent(new Event(WALLET_CHANGED));

/** Shared Traveler token balance (same wallet as SmartTravel). Null while loading or when unavailable. */
export function useWallet() {
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  useEffect(() => {
    let active = true;
    const load = () => api.walletMe().then((value) => { if (active) setWallet(value); }).catch(() => undefined);
    void load();
    // SmartTravel spends from the same wallet: refresh when the traveler comes back to this tab.
    const onFocus = () => { if (document.visibilityState !== 'hidden') void load(); };
    window.addEventListener(WALLET_CHANGED, load);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => { active = false; window.removeEventListener(WALLET_CHANGED, load); window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onFocus); };
  }, []);
  return wallet;
}

/** Top-bar chip with the shared balance; opens the tokens page. */
export function TokenBadge() {
  const wallet = useWallet();
  if (!wallet?.enabled) return null;
  return <Link className="app-topbar-tokens" to="/tokens" title="Traveler tokens, shared with SmartTravel" aria-label={wallet.linked ? `${wallet.availableTokens} Traveler tokens` : 'Traveler tokens'}>
    <Coins size={17}/><b>{wallet.linked ? wallet.availableTokens : '–'}</b><span>tokens</span>
  </Link>;
}

/** Sidebar card: shared balance and a "Buy tokens" button that opens the token deals page. */
export function SidebarTokenButton() {
  const wallet = useWallet();
  return <div className="side-tokens">
    <span className="side-tokens-head"><Coins size={18}/><strong>Traveler tokens</strong></span>
    <b>{wallet?.linked ? wallet.availableTokens : '–'}<small> available</small></b>
    <Link className="side-tokens-button" to="/tokens"><Coins size={15}/> Buy tokens</Link>
  </div>;
}

/** Profile stat: tokens left in the shared wallet. */
export function TokenStat() {
  const wallet = useWallet();
  if (!wallet?.enabled || !wallet.linked) return null;
  return <div title="Shared with SmartTravel"><b>{wallet.availableTokens}</b><small>Tokens</small></div>;
}

/** Shown before generating an AI programme: what it costs and what the traveler has. */
export function ProgrammeCostNote() {
  const wallet = useWallet();
  if (!wallet?.enabled) return null;
  const cost = wallet.prices.tripPlan ?? 0;
  if (!wallet.linked) return <p className="create-flow-cost warning">The AI programme uses Traveler tokens. Sign in with your email and password or Google to connect your Traveler account.</p>;
  const short = wallet.availableTokens < cost;
  return <p className={`create-flow-cost${short ? ' warning' : ''}`}>
    The AI programme costs <b>{cost} tokens</b> · you have <b>{wallet.availableTokens}</b> (shared with SmartTravel).
    {short && <> <Link to="/tokens">Buy tokens</Link>, or skip the programme for now.</>}
  </p>;
}

const money = (amount: number, currency: string) => {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount); } catch { return `${amount.toFixed(2)} ${currency}`; }
};

/**
 * /tokens — "Token deals & wallet recharge", the GoCity version of SmartTravel's token page:
 * same packages (managed in SmartTravel's admin), same shared wallet. After Moyasar's checkout
 * the traveler comes back to /tokens?purchase=<id>, which shows the payment result.
 */
export function TokensPage() {
  const wallet = useWallet();
  const [params, setParams] = useSearchParams();
  const purchaseId = Number(params.get('purchase')) || 0;
  const [packages, setPackages] = useState<TokenPackage[] | null>(null);
  const [canPay, setCanPay] = useState(true);
  const [history, setHistory] = useState<TokenPurchase[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.tokenPackages().then((value) => { setPackages(value.packages); setCanPay(value.available); }).catch((reason) => { setPackages([]); setError(apiError(reason, 'Token packages are not available right now.')); });
    api.tokenPurchases().then(setHistory).catch(() => undefined);
  }, [purchaseId]);

  const buy = async (item: TokenPackage) => {
    setBusy(item.id); setError('');
    try {
      const { checkoutUrl } = await api.startTokenPurchase(item.id);
      const url = new URL(checkoutUrl);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('The payment provider returned an invalid checkout URL.');
      // Same tab: Moyasar returns to /tokens?purchase=<id>, which verifies the payment server-side.
      window.location.assign(url.href);
    } catch (reason) {
      setError(reason instanceof Error && !(reason as { response?: unknown }).response ? reason.message : apiError(reason, 'Payment could not be completed. Please try again.'));
      setBusy(null);
    }
  };

  if (purchaseId) return <PurchaseResult id={purchaseId} onDone={() => { params.delete('purchase'); setParams(params, { replace: true }); }} />;
  if (packages === null) return <TokenDealsSkeleton />;

  const notConnected = wallet?.enabled && !wallet.linked;
  return <section className="token-deals">
    <header className="token-deals-head">
      <span className="token-deals-icon"><Coins size={24}/></span>
      <h1>Token deals &amp; wallet recharge</h1>
      <p>Buy tokens once and spend them only when you use an AI feature — in GoCity and SmartTravel.</p>
      <span className="token-deals-balance">{wallet?.linked ? `${wallet.availableTokens} tokens available` : wallet ? 'Traveler account not connected' : 'Loading balance…'}</span>
      {wallet?.enabled && wallet.prices.tripPlan != null && <small>An AI trip programme costs {wallet.prices.tripPlan} tokens.</small>}
    </header>

    {notConnected && <p className="token-deals-notice">Sign out and sign in again with your email and password or Google to connect your Traveler account, then buy tokens.</p>}
    {wallet && !wallet.enabled && <p className="token-deals-notice">Tokens are not enabled on this server.</p>}
    {!canPay && <p className="token-deals-notice">Online payment is not available right now.</p>}
    {error && <p className="token-deals-error">{error}</p>}

    {packages.length === 0 ? <p className="muted token-deals-empty">No token deals are available yet.</p> :
      <div className="token-deals-grid">{packages.map((item) => <article key={item.id} className="token-deal">
        <h3>{item.name}</h3>
        {item.description && <p>{item.description}</p>}
        <strong>{item.price.toFixed(2)}<span>{item.currency}</span></strong>
        <b>{item.tokenCount} tokens</b>
        <button type="button" className="primary" disabled={busy !== null || !canPay || !wallet?.linked} onClick={() => buy(item)}>
          {busy === item.id ? 'Redirecting…' : <><Check size={16}/> Buy tokens</>}
        </button>
      </article>)}</div>}

    {history.length > 0 && <div className="token-deals-history">
      <h2>Recent purchases in GoCity</h2>
      <ul>{history.map((item) => <li key={item.id}>
        <span>{item.tokenCount} tokens · {money(item.amount, item.currency)}</span>
        <small>{new Date(item.createdAt).toLocaleString()}</small>
        <b className={item.status}>{item.status === 'paid' ? (item.credited ? 'Added' : 'Paid') : item.status === 'failed' ? 'Failed' : 'Pending'}</b>
      </li>)}</ul>
    </div>}
  </section>;
}

/** Payment result after Moyasar's checkout, like SmartTravel's /payment-result. */
function PurchaseResult({ id, onDone }: { id: number; onDone: () => void }) {
  const [purchase, setPurchase] = useState<TokenPurchase | null>(null);
  const [failed, setFailed] = useState('');
  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const check = (attempt: number) => api.verifyTokenPurchase(id).then((value) => {
      if (cancelled) return;
      setPurchase(value);
      if (value.status === 'paid' && value.credited) walletChanged();
      // Moyasar can take a moment to confirm; keep checking for about half a minute.
      else if (attempt < 10 && (value.status === 'initiated' || (value.status === 'paid' && !value.credited))) timer = window.setTimeout(() => check(attempt + 1), 3000);
    }).catch((reason) => { if (!cancelled) setFailed(apiError(reason, 'We could not check this payment.')); });
    void check(0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [id]);

  const state = failed ? 'missing' : !purchase ? 'checking' : purchase.status === 'paid' ? (purchase.credited ? 'success' : 'pending') : purchase.status === 'failed' ? 'incomplete' : 'pending';
  const copy = {
    checking: ['Confirming your payment', 'Please wait while we verify your token purchase.'],
    success: ['Tokens added', `Your payment was successful and ${purchase?.tokenCount ?? ''} tokens were added to your Traveler wallet (shared with SmartTravel).`],
    pending: ['Payment is still pending', 'We have not received confirmation yet. Your wallet will update automatically once payment is confirmed.'],
    incomplete: ['Payment was not completed', `No tokens were added${purchase?.message ? ` (${purchase.message})` : ''}. You can try again whenever you are ready.`],
    missing: ['Payment reference missing', failed || 'Open the token page to start a new purchase.'],
  }[state];
  return <section className="token-deals token-result">
    <span className={`token-deals-icon ${state}`}>{state === 'success' ? <Check size={24}/> : <Coins size={24}/>}</span>
    <h1>{copy[0]}</h1>
    <p>{copy[1]}</p>
    <div className="token-result-actions">
      <button type="button" className="primary" onClick={onDone}>Back to token deals</button>
      <Link to="/trips">Back to my trips</Link>
    </div>
  </section>;
}

function TokenDealsSkeleton() {
  return <section className="token-deals" aria-busy="true" aria-label="Loading token packages">
    <header className="token-deals-head"><span className="token-skel circle"/><span className="token-skel title"/><span className="token-skel line"/><span className="token-skel pill"/></header>
    <div className="token-deals-grid">{[0, 1, 2].map((i) => <article key={i} className="token-deal"><span className="token-skel short"/><span className="token-skel line"/><span className="token-skel price"/><span className="token-skel button"/></article>)}</div>
  </section>;
}
