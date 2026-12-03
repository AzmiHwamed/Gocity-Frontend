import { Fragment, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BedDouble, CheckCircle2, Clock3, CreditCard, Lock, RefreshCw, UserPlus, X, XCircle } from 'lucide-react';
import { api, apiError } from './api';
import type { OrganizationProgram, ProgramPaymentRecord } from './types';
import './payment.css';

export const formatMoney = (amount: number, currency: string) => new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: amount % 1 ? 2 : 0 }).format(amount);

/** True when the API sent a rate into the viewer's preferred currency that differs from the program's. */
const isConverted = (program: OrganizationProgram) => !!program.converted && program.converted.currency !== (program.currency || 'SAR');

/**
 * An amount in the program's currency, shown in the viewer's preferred currency when the API sent
 * a rate: "SAR 61.22 (TND 50)". `short` leaves out the original amount.
 */
export const viewerMoney = (amount: number, program: OrganizationProgram, short = false) => {
  const base = program.currency || 'SAR';
  if (!isConverted(program)) return formatMoney(amount, base);
  const c = program.converted!;
  const converted = formatMoney(Math.round(amount * c.rate * 100) / 100, c.currency);
  return short ? converted : `${converted} (${formatMoney(amount, base)})`;
};

/** What a partial payment costs for a given total, using the program's deposit rule. */
export const depositFor = (program: OrganizationProgram, total: number) => total <= 0 ? null : program.depositPercentage != null ? Math.round(total * program.depositPercentage) / 100 : program.depositAmount ?? null;

/**
 * Joins a program that has a fee or accommodation groups. The participant first picks one option
 * per group (hotel, food…; their fees are added to the price), then pays on
 * Moyasar's hosted checkout (card, Apple Pay, stc pay). The backend creates the invoice; Moyasar
 * then sends the payer to /payment-result, where the payment is verified. When the total comes to
 * nothing, the program is joined straight away and `onJoined` is called.
 */
export function ProgramPaymentDialog({ program, onClose, onJoined }: { program: OrganizationProgram; onClose: () => void; onJoined?: () => void }) {
  const price = program.price ?? 0;
  const groups = (program.accommodationGroups ?? []).filter((g) => g.options.length);
  const currency = program.currency || 'SAR';
  // A required group with a single open option is picked for the traveller.
  const [picks, setPicks] = useState<Record<number, number | null>>(() => Object.fromEntries(groups.map((g) => { const open = g.options.filter((o) => o.spotsLeft !== 0); return [g.id, g.required && g.options.length === 1 && open.length === 1 ? open[0].id : null]; })));
  const chosen = groups.flatMap((g) => { const o = g.options.find((x) => x.id === picks[g.id]); return o ? [{ group: g, option: o }] : []; });
  const missing = groups.filter((g) => g.required && picks[g.id] == null);
  const total = price + chosen.reduce((sum, c) => sum + c.option.fee, 0);
  const deposit = depositFor(program, total);
  const canDeposit = deposit != null && deposit > 0 && deposit < total;
  const [choice, setChoice] = useState<'full' | 'deposit'>('full');
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [onClose, busy]);
  const needsPick = missing.length > 0;
  const ids = chosen.map((c) => c.option.id);

  const pay = async () => {
    if (needsPick) return setError(`Choose an option for “${missing[0].name}”.`);
    setBusy(true); setError('');
    try {
      if (total <= 0) { await api.joinProgram(program.id, 'full', ids); onJoined?.(); onClose(); return; }
      const checkout = await api.startProgramPayment(program.id, canDeposit ? choice : 'full', ids);
      window.location.assign(checkout.checkoutUrl);
    } catch (e) { setError(apiError(e)); setBusy(false); }
  };
  const now = canDeposit && choice === 'deposit' ? deposit! : total;
  const money = (n: number, short = false) => viewerMoney(n, program, short);
  const extra = (fee: number) => fee > 0 ? `+ ${money(fee)}` : 'Included';
  const rate = isConverted(program) ? program.converted! : null;

  return <div className="payment-backdrop" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <section className="payment-dialog" role="dialog" aria-modal="true" aria-labelledby="payment-title">
      <button type="button" className="payment-close" aria-label="Close" onClick={onClose} disabled={busy}><X size={20}/></button>
      <p className="eyebrow">JOIN PROGRAM</p>
      <h2 id="payment-title">{program.title}</h2>
      {groups.map((g) => <div key={g.id} className="payment-group">
        <h3 className="payment-step"><BedDouble size={15}/> {g.name}<small>{g.required ? 'choose one' : 'optional'}</small></h3>
        <div className="payment-options room-options" role="radiogroup" aria-label={g.name}>
          {!g.required && <label className={picks[g.id] == null ? 'selected' : ''}><input type="radio" name={`group-${g.id}`} disabled={busy} checked={picks[g.id] == null} onChange={() => setPicks((p) => ({ ...p, [g.id]: null }))}/><span><b>No thanks</b><small> </small></span><strong>–</strong></label>}
          {g.options.map((o) => { const full = o.spotsLeft === 0; return <label key={o.id} className={`${picks[g.id] === o.id ? 'selected' : ''} ${full ? 'disabled' : ''}`}><input type="radio" name={`group-${g.id}`} disabled={full || busy} checked={picks[g.id] === o.id} onChange={() => { setPicks((p) => ({ ...p, [g.id]: o.id })); setError(''); }}/><span><b>{o.name}</b><small>{[o.description, full ? 'Fully booked' : o.spotsLeft != null ? `${o.spotsLeft} left` : null].filter(Boolean).join(' · ') || ' '}</small></span><strong>{extra(o.fee)}</strong></label>; })}
        </div>
      </div>)}
      {groups.length > 0 && <h3 className="payment-step"><CreditCard size={15}/> Payment</h3>}
      {chosen.length > 0 && <div className="payment-breakdown">{price > 0 && <><span>Program price</span><span>{money(price)}</span></>}{chosen.map((c) => <Fragment key={c.group.id}><span>{c.group.name}: {c.option.name}</span><span>{c.option.fee > 0 ? money(c.option.fee) : 'Included'}</span></Fragment>)}</div>}
      {needsPick ? <div className="payment-summary"><span>Total</span><strong className="muted">Choose {missing.map((g) => g.name).join(' and ')}</strong></div>
        : canDeposit ? <div className="payment-options" role="radiogroup" aria-label="What to pay now">
        <label className={choice === 'full' ? 'selected' : ''}><input type="radio" name="payment" checked={choice === 'full'} onChange={() => setChoice('full')}/><span><b>Pay in full</b><small>Nothing left to pay later</small></span><strong>{money(total)}</strong></label>
        <label className={choice === 'deposit' ? 'selected' : ''}><input type="radio" name="payment" checked={choice === 'deposit'} onChange={() => setChoice('deposit')}/><span><b>Pay {program.depositPercentage != null ? `${program.depositPercentage}% now` : 'a deposit'}</b><small>{money(Math.max(0, total - deposit!))} left to pay the organizer</small></span><strong>{money(deposit!)}</strong></label>
      </div> : <div className="payment-summary"><span>Total</span><strong>{total > 0 ? money(total) : 'Free'}</strong></div>}
      <button type="button" className="primary payment-pay" disabled={busy || needsPick} onClick={pay}>{total > 0 || needsPick ? <CreditCard size={16}/> : <UserPlus size={16}/>}{busy ? (total > 0 ? 'Opening checkout…' : 'Joining…') : needsPick ? `Choose ${missing[0].name}` : total > 0 ? `Pay ${money(now, true)}` : 'Join for free'}</button>
      {(total > 0 || needsPick) && <p className="payment-secure"><Lock size={13}/> You’ll pay on Moyasar’s secure checkout (card, Apple Pay or stc pay). GoCity never sees your card details.</p>}
      {rate && (total > 0 || needsPick) && <p className="payment-secure">Prices are converted from {currency} at today’s rate (1 {currency} = {rate.rate} {rate.currency}). The checkout shows the exact amount and currency your card is charged in.</p>}
      {error && <p className="apply-result error" role="alert">{error}</p>}
    </section>
  </div>;
}

/** Moyasar sends the payer back here with ?payment=<id>&program=<id>; the backend checks the invoice with Moyasar. */
export function ProgramPaymentReturn() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const paymentId = Number(params.get('payment')); const programId = Number(params.get('program'));
  const [result, setResult] = useState<ProgramPaymentRecord | null>(null); const [error, setError] = useState(''); const [checking, setChecking] = useState(true);
  const check = () => {
    if (!paymentId || !programId) { setChecking(false); setError('This payment link is incomplete.'); return; }
    setChecking(true); setError('');
    api.verifyProgramPayment(programId, paymentId).then(setResult).catch((e) => setError(apiError(e))).finally(() => setChecking(false));
  };
  useEffect(check, [paymentId, programId]); // eslint-disable-line react-hooks/exhaustive-deps
  const back = programId ? `/programs/${programId}` : '/programs';
  const status = result?.status;
  return <main className="payment-return">
    <section className="payment-return-card">
      {checking ? <><Clock3 size={42} className="pending"/><h1>Confirming your payment…</h1><p className="muted">This only takes a moment.</p></>
        : error ? <><XCircle size={42} className="failed"/><h1>We couldn’t confirm this payment</h1><p className="muted">{error}</p><div className="payment-actions"><button type="button" className="primary" onClick={check}><RefreshCw size={15}/> Check again</button><Link className="secondary" to={back}>Back to the program</Link></div></>
        : status === 'paid' ? <><CheckCircle2 size={42} className="paid"/><h1>You’re in!</h1><p>{formatMoney(result!.displayAmount, result!.currency)}{result!.programCurrency && result!.programCurrency !== result!.currency && result!.programAmount != null ? ` (${formatMoney(result!.programAmount, result!.programCurrency)})` : ''} paid{result!.payment === 'deposit' ? ' as a deposit' : ''}. Your place{result!.accommodationSelections?.length ? ` (${result!.accommodationSelections.map((x) => x.optionName).join(', ')})` : ''} is booked.</p>{result!.moyasarPaymentId && <p className="muted receipt">Receipt {result!.moyasarPaymentId}</p>}<div className="payment-actions"><Link className="primary" to={back}>Open the program</Link><Link className="secondary" to="/my-programs">My programs</Link></div></>
        : status === 'initiated' ? <><Clock3 size={42} className="pending"/><h1>Payment not finished</h1><p className="muted">We haven’t received this payment yet. If you paid, check again in a moment; otherwise go back and try again.</p><div className="payment-actions"><button type="button" className="primary" onClick={check}><RefreshCw size={15}/> Check again</button><Link className="secondary" to={back}>Back to the program</Link></div></>
        : <><XCircle size={42} className="failed"/><h1>{status === 'refunded' || status === 'voided' ? 'This payment was cancelled' : 'Payment failed'}</h1><p className="muted">{result?.message || 'Nothing was charged. You can try again with another card or method.'}</p><div className="payment-actions"><Link className="primary" to={back}>Try again</Link></div></>}
    </section>
  </main>;
}
