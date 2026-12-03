import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, BarChart3, CalendarDays, CalendarPlus, Check, ChevronDown, ChevronUp, Clock3, Eye, EyeOff, FileText, Image as ImageIcon, LogOut, MapPin, MessageCircle, Pencil, Plus, ReceiptText, RefreshCw, Search, Sparkles, Trash2, UserPlus, Users, X } from 'lucide-react';
import { api, apiError, assetUrl } from './api';
import type { OrganizationAnalytics, OrganizationProgram, ProgramBookingRow, ProgramBookingsOverview, ProgramParticipant, ProgramStop, Trip } from './types';
import { roleOf } from './types';
import { ProgramEditor } from './ProgramEditor';
import { ProgramDocumentsManager } from './ProgramDocuments';
import './organization.css';
import './program-cards.css';
import { CardSkeletons } from './Loading';
import { ProgramPaymentDialog, formatMoney, viewerMoney } from './ProgramPayment';

/** The price in the viewer's preferred currency when the API converted it, with the original in brackets. */
export const programPrice = (program: OrganizationProgram) => program.price == null ? null : viewerMoney(program.price, program);
export const programStops = (program: OrganizationProgram) => (Array.isArray(program.content) ? program.content : [program.content]) as ProgramStop[];
export const organizationName = (program: OrganizationProgram) => program.organization?.organizationName || program.organization?.firstName || 'Local partner';
const cover = (program: OrganizationProgram) => program.images?.[0];
const today = () => new Date().toISOString().slice(0, 10);
/** "12 Mar – 15 Mar 2027" for a dated program, or null. */
export const programDates = (program: OrganizationProgram) => { if (!program.departureStartDate) return null; const f = (d: string, year: boolean) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) }); const end = program.departureEndDate && program.departureEndDate.slice(0, 10) !== program.departureStartDate.slice(0, 10) ? program.departureEndDate : null; return end ? `${f(program.departureStartDate, false)} – ${f(end, true)}` : f(program.departureStartDate, true); };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
/** Single activities are added to a trip; full programs (`trip`) are joined and paid as a whole. */
export const isActivity = (program: OrganizationProgram) => program.programType === 'activity';
export const programKindLabel = (program: OrganizationProgram) => (isActivity(program) ? 'ACTIVITY' : 'FULL PROGRAM');
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
/** An activity's length in minutes; activities saved before durations existed use their saved times. */
export const activityMinutes = (program: OrganizationProgram) => { if (program.durationMinutes) return program.durationMinutes; const first = programStops(program)[0]; const saved = first?.startTime && first?.endTime ? minutesOf(first.endTime) - minutesOf(first.startTime) : 0; return saved > 0 ? saved : null; };
/** 90 → "1 h 30 min", 1440 → "Full day". */
export const formatDuration = (minutes: number) => { if (minutes >= 1440) return 'Full day'; const h = Math.floor(minutes / 60), m = minutes % 60; return [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' '); };
export const activityDuration = (program: OrganizationProgram) => { const m = activityMinutes(program); return m ? formatDuration(m) : null; };
const addMinutes = (time: string, minutes: number) => { const t = minutesOf(time) + minutes; return t > 1440 ? null : t === 1440 ? '23:59' : `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
const dayMs = 86_400_000;
const isoDay = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`);
const tripDayLabel = (trip: Trip, day: number) => new Date(isoDay(trip.startDate) + (day - 1) * dayMs).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const cityKey = (v?: string | null) => (v ?? '').split(',')[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
/** Same rule as the API: Google city ids when both are known, else city names (case, accents and country ignored). */
const activityCity = (program: OrganizationProgram) => program.city || program.destination || null;
const sameCity = (program: OrganizationProgram, trip: Trip) => { const city = activityCity(program); if (!city) return true; if (program.cityPlaceId && trip.cityPlaceId) return program.cityPlaceId === trip.cityPlaceId; return !!trip.city && cityKey(city) === cityKey(trip.city); };
const signedIn = () => { try { return !!localStorage.getItem('gocity_user'); } catch { return false; } };

/** "Add to my trip" for a single activity: pick one of your trips, the day and the start time. */
export function AddToTripButton({ program }: { program: OrganizationProgram }) {
  const [open, setOpen] = useState(false); const [added, setAdded] = useState<{ trip: Trip; day: number } | null>(null);
  if (!signedIn()) return <div className="join-box"><Link className="primary compact" to="/login"><CalendarPlus size={15}/> Sign in to add it to a trip</Link></div>;
  return <div className="join-box">
    {added && <p className="joined-badge"><Check size={14}/> Added to {added.trip.name}, day {added.day}</p>}
    <button type="button" className={added ? 'secondary compact' : 'primary compact'} onClick={() => setOpen(true)}><CalendarPlus size={15}/> {added ? 'Add to another trip' : 'Add to my trip'}</button>
    {added && <p className="apply-result ok" role="status"><Link to={`/trips/${added.trip.id}`}>Open {added.trip.name}</Link></p>}
    {open && <AddToTripDialog program={program} onClose={() => setOpen(false)} onAdded={(trip, day) => { setAdded({ trip, day }); setOpen(false); }}/>}
  </div>;
}

function AddToTripDialog({ program, onClose, onAdded }: { program: OrganizationProgram; onClose: () => void; onAdded: (trip: Trip, day: number) => void }) {
  const [trips, setTrips] = useState<Trip[] | null>(null); const [tripId, setTripId] = useState<number | null>(null); const [day, setDay] = useState(1); const [start, setStart] = useState('09:00'); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  // The trip currently happening (or the next one) is picked first.
  useEffect(() => { api.myTrips().then((x) => { const today = new Date().toISOString().slice(0, 10); const list = x.filter((t) => roleOf(t) !== 'viewer').sort((a, b) => a.startDate.localeCompare(b.startDate)); setTrips(list); const fitting = list.filter((t) => sameCity(program, t)); const current = fitting.find((t) => t.endDate.slice(0, 10) >= today) ?? fitting[fitting.length - 1]; setTripId(current?.id ?? null); if (current && current.startDate.slice(0, 10) <= today && today <= current.endDate.slice(0, 10)) setDay(Math.round((isoDay(today) - isoDay(current.startDate)) / dayMs) + 1); }).catch((e) => { setTrips([]); setError(apiError(e)); }); }, []);
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [onClose, busy]);
  const trip = trips?.find((t) => t.id === tripId) ?? null;
  const tripDays = trip ? Math.max(1, Math.round((isoDay(trip.endDate) - isoDay(trip.startDate)) / dayMs) + 1) : 1;
  const pickedDay = Math.min(day, tripDays); const minutes = activityMinutes(program) ?? 120; const end = start ? addMinutes(start, minutes) : null;
  const submit = async () => {
    if (!trip || !start) return; if (!end) return setError(`This activity takes ${formatDuration(minutes)}, so it would end after midnight. Pick an earlier start time.`);
    setBusy(true); setError('');
    try { const stop = await api.addProgramToTrip(program.id, { tripId: trip.id, dayNumber: pickedDay, startTime: start }); onAdded(trip, stop.dayNumber ?? pickedDay); }
    catch (e) { setError(apiError(e)); } finally { setBusy(false); }
  };
  return <div className="payment-backdrop" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <section className="payment-dialog add-trip-dialog" role="dialog" aria-modal="true" aria-labelledby="add-trip-title">
      <button type="button" className="payment-close" aria-label="Close" onClick={onClose} disabled={busy}><X size={20}/></button>
      <p className="eyebrow">ADD TO MY TRIP</p>
      <h2 id="add-trip-title">{program.title}</h2>
      <p className="muted">{[activityCity(program), activityDuration(program), program.meetingPoint].filter(Boolean).join(' · ')}</p>
      {trips === null ? <p className="muted">Loading your trips…</p> : !trips.length ? <div className="add-trip-empty"><p>You don’t have a trip you can edit yet.</p><Link className="primary compact" to="/create"><Plus size={15}/> Create a trip</Link></div> : <>
        <fieldset className="add-trip-list"><legend>Which trip?</legend>{trips.map((t) => { const ok = sameCity(program, t); return <label key={t.id} className={`${tripId === t.id ? 'active' : ''} ${ok ? '' : 'disabled'}`}><input type="radio" name="add-trip" checked={tripId === t.id} disabled={!ok} onChange={() => { setTripId(t.id); setDay(1); }}/><span><b>{t.name}</b><small>{t.city ? `${t.city} · ` : ''}{new Date(`${t.startDate.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – {new Date(`${t.endDate.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}{ok ? '' : ' · different city'}</small></span></label>; })}</fieldset>
        {!trips.some((t) => sameCity(program, t)) && <p className="muted">None of your trips goes to {activityCity(program)}. <Link to="/create">Create a trip to {activityCity(program)}</Link> to add this activity.</p>}
        {trip && <div className="add-trip-when"><label className="add-trip-day">Day of the trip<select value={pickedDay} onChange={(e) => setDay(Number(e.target.value))}>{Array.from({ length: tripDays }, (_, i) => <option key={i + 1} value={i + 1}>Day {i + 1} · {tripDayLabel(trip, i + 1)}</option>)}</select></label><label className="add-trip-day">Start time<input type="time" required value={start} onChange={(e) => setStart(e.target.value)}/></label></div>}
        {trip && start && <p className="muted add-trip-ends">{end ? `Ends at ${end} (${formatDuration(minutes)}).` : `Takes ${formatDuration(minutes)}: start earlier so it ends before midnight.`}</p>}
      </>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="leave-actions"><button type="button" className="secondary compact" onClick={onClose} disabled={busy}>Cancel</button><button type="button" className="primary compact" onClick={submit} disabled={busy || !trip || !start}><CalendarPlus size={15}/>{busy ? 'Adding…' : 'Add to trip'}</button></div>
    </section>
  </div>;
}

/** Join or leave a program. Programs are joined, not copied into a trip; joined ones are listed under My programs. */
export function JoinButton({ program, onChange }: { program: OrganizationProgram; onChange?: (joined: boolean) => void }) {
  const [state, setState] = useState({ joined: !!program.isParticipating, count: program.participantCount ?? 0 }); const [busy, setBusy] = useState(false); const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null); const [paying, setPaying] = useState(false); const [confirmingLeave, setConfirmingLeave] = useState(false);
  const spotsLeft = program.maxGroupSize ? Math.max(0, program.maxGroupSize - state.count) : null;
  const started = !!program.departureStartDate && program.departureStartDate.slice(0, 10) < today(); const price = programPrice(program);
  const toggle = async () => {
    // Leaving asks first in a popup that shows the organizer's refund policy.
    if (state.joined && !confirmingLeave) { setResult(null); setConfirmingLeave(true); return; }
    setConfirmingLeave(false);
    // A program with a fee is joined by paying with Moyasar; the payment page confirms the place.
    // A program with accommodation groups opens the same dialog so the traveller picks options first.
    if (!state.joined && ((program.price ?? 0) > 0 || (program.accommodationGroups?.length ?? 0) > 0)) { setResult(null); setPaying(true); return; }
    setBusy(true); setResult(null);
    try {
      if (state.joined) { await api.leaveProgram(program.id); setState((s) => ({ joined: false, count: Math.max(0, s.count - 1) })); setResult({ ok: true, text: 'You left this program.' }); onChange?.(false); }
      else { await api.joinProgram(program.id); setState((s) => ({ joined: true, count: s.count + 1 })); setResult({ ok: true, text: 'You’re in! Find it under My programs.' }); onChange?.(true); }
    } catch (e) { setResult({ ok: false, text: apiError(e) }); } finally { setBusy(false); }
  };
  return <div className="join-box">
    <p className="join-count"><Users size={14}/>{plural(state.count, 'participant')}{spotsLeft != null && <span>{spotsLeft ? ` · ${plural(spotsLeft, 'spot')} left` : ' · Full'}</span>}</p>
    {state.joined && <p className="joined-badge"><Check size={14}/> You’re participating</p>}
    {started ? <p className="apply-result">This program has already started.</p> : <button type="button" className={state.joined ? 'secondary compact leave-button' : 'primary compact'} disabled={busy || (!state.joined && spotsLeft === 0)} onClick={toggle}>{state.joined ? <><LogOut size={15}/>{busy ? 'Leaving…' : 'Leave program'}</> : <><UserPlus size={15}/>{busy ? 'Joining…' : spotsLeft === 0 ? 'Program full' : `Join${price ? ` · ${price}` : ''}`}</>}</button>}
    {confirmingLeave && <LeaveDialog program={program} busy={busy} onCancel={() => setConfirmingLeave(false)} onConfirm={toggle}/>}
    {paying && <ProgramPaymentDialog program={program} onClose={() => setPaying(false)} onJoined={() => { setState((s) => ({ joined: true, count: s.count + 1 })); setResult({ ok: true, text: 'You’re in! Find it under My programs.' }); onChange?.(true); }}/>}
    {result && <p className={`apply-result ${result.ok ? 'ok' : 'error'}`} role="status">{result.text}{result.ok && state.joined && <> <Link to="/my-programs">Open My programs</Link></>}</p>}
  </div>;
}

/** Asks before leaving a program, showing the organizer's refund policy when there is one. */
function LeaveDialog({ program, busy, onCancel, onConfirm }: { program: OrganizationProgram; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onCancel(); }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [onCancel, busy]);
  const policy = program.refundPolicy?.trim();
  const paid = (program.price ?? 0) > 0 || (program.accommodationGroups?.length ?? 0) > 0;
  return <div className="payment-backdrop" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
    <section className="payment-dialog leave-dialog" role="alertdialog" aria-modal="true" aria-labelledby="leave-title" aria-describedby="leave-text">
      <button type="button" className="payment-close" aria-label="Close" onClick={onCancel} disabled={busy}><X size={20}/></button>
      <p className="eyebrow">LEAVE PROGRAM</p>
      <h2 id="leave-title">Are you sure you want to leave “{program.title}”?</h2>
      <p id="leave-text" className="muted">Your place will be given up{program.maxGroupSize ? ' and may go to someone else' : ''}.</p>
      {policy ? <div className="refund-policy"><h3><ReceiptText size={15}/> Refund policy</h3><p>{policy}</p>{paid && <small>Refunds are made by {organizationName(program)} according to this policy.</small>}</div>
        : paid ? <p className="muted refund-none">{organizationName(program)} hasn’t published a refund policy. Contact them about a refund for what you paid.</p> : null}
      <div className="leave-actions"><button type="button" className="secondary compact" onClick={onCancel} disabled={busy}>Stay in the program</button><button type="button" className="primary compact danger-button" onClick={onConfirm} disabled={busy}><LogOut size={15}/>{busy ? 'Leaving…' : 'Leave program'}</button></div>
    </section>
  </div>;
}

/** Organizer panel to manage one program's documents, folded away until opened. */
function StudioDocuments({ program }: { program: OrganizationProgram }) {
  const [open, setOpen] = useState(false); const [count, setCount] = useState(program.documentCount ?? 0);
  return <div className="studio-documents"><button type="button" onClick={() => setOpen(!open)} aria-expanded={open}><FileText size={15}/> {plural(count, 'document')}{open ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}</button>{open && <ProgramDocumentsManager program={program} onCountChange={setCount}/>}</div>;
}

/** Organizer view of who joined one program. */
function Participants({ program }: { program: OrganizationProgram }) {
  const [open, setOpen] = useState(false); const [people, setPeople] = useState<ProgramParticipant[] | null>(null); const [error, setError] = useState('');
  const toggle = () => { setOpen(!open); if (!open && people === null) api.programParticipants(program.id).then(setPeople).catch((e) => setError(apiError(e))); };
  return <div className="studio-participants"><button type="button" onClick={toggle} aria-expanded={open}><Users size={15}/> {plural(program.participantCount ?? 0, 'participant')}{open ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}</button>
    {open && (error ? <p className="error">{error}</p> : people === null ? <p className="muted">Loading…</p> : people.length ? <ul>{people.map((p) => <li key={p.id}><span className="partner-mark">{(p.user?.firstName?.[0] ?? '') + (p.user?.lastName?.[0] ?? '')}</span><div><b>{p.user?.firstName} {p.user?.lastName}</b><small>{p.user?.email} · joined {new Date(p.joinedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</small></div></li>)}</ul> : <p className="muted">Nobody has joined yet.</p>)}
  </div>;
}

const STATUS_LABEL: Record<ProgramBookingRow['paymentStatus'], string> = { paid: 'Paid in full', partial: 'Partial', pending: 'Pending', free: 'Free', refunded: 'Refunded' };
const shortDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '');

/**
 * Organizer overview of one program's bookings: who chose which accommodation, what they paid,
 * and who left after paying (a refund to make in the Moyasar dashboard). Read-only.
 */
function BookingsOverview({ program, onClose }: { program: OrganizationProgram; onClose: () => void }) {
  const [data, setData] = useState<ProgramBookingsOverview | null>(null); const [error, setError] = useState(''); const [loading, setLoading] = useState(true); const [filter, setFilter] = useState<'all' | 'joined' | 'refund' | 'left'>('all');
  const load = () => { setLoading(true); setError(''); api.programBookings(program.id).then(setData).catch((e) => setError(apiError(e))).finally(() => setLoading(false)); };
  useEffect(load, [program.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [onClose]);
  const money = (n: number | null | undefined, currency = data?.currency || program.currency || 'SAR') => (n == null ? '–' : formatMoney(n, currency));
  const rows = (data?.bookings ?? []).filter((r) => filter === 'all' || (filter === 'joined' ? r.status === 'joined' : filter === 'refund' ? r.needsRefund : r.status === 'left'));
  const s = data?.summary;
  return <div className="payment-backdrop" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="bookings-dialog" role="dialog" aria-modal="true" aria-labelledby="bookings-title">
      <header className="bookings-head"><div><p className="eyebrow">BOOKINGS &amp; PAYMENTS</p><h2 id="bookings-title">{program.title}</h2></div><div className="bookings-head-actions"><button type="button" className="icon-button" onClick={load} disabled={loading} aria-label="Refresh"><RefreshCw size={16} className={loading ? 'spin' : ''}/></button><button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X size={18}/></button></div></header>
      {error ? <p className="error">{error}</p> : !data ? <p className="muted">Loading bookings…</p> : <>
        <div className="bookings-summary"><div><small>Participants</small><b>{s!.participants}</b></div><div><small>Collected</small><b>{money(s!.collected)}</b></div><div><small>Still due</small><b>{money(s!.outstanding)}</b></div><div className={s!.refundsNeeded ? 'alert' : ''}><small>Refunds to make</small><b>{s!.refundsNeeded ? `${s!.refundsNeeded} · ${money(s!.refundAmount)}` : 'None'}</b></div></div>
        {s!.refundsNeeded > 0 && <p className="bookings-note"><AlertTriangle size={15}/> {s!.refundsNeeded === 1 ? 'One participant' : `${s!.refundsNeeded} participants`} left after paying. Refunds aren’t automatic: refund them in the Moyasar dashboard (search by the receipt number). The flag clears once Moyasar shows the payment as refunded.</p>}
        <div className="bookings-filters" role="tablist">{([['all', `All (${data.bookings.length})`], ['joined', `Participating (${s!.participants})`], ['refund', `Refund needed (${s!.refundsNeeded})`], ['left', `Left (${s!.left})`]] as const).map(([key, text]) => <button key={key} type="button" role="tab" aria-selected={filter === key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>{text}</button>)}</div>
        {rows.length ? <div className="bookings-table-wrap"><table className="bookings-table"><thead><tr><th>Participant</th><th>Accommodation</th><th className="num">Total</th><th className="num">Paid</th><th className="num">Due</th><th>Payment</th><th>Status</th></tr></thead><tbody>
          {rows.map((r) => <tr key={`${r.kind}-${r.id}`} className={r.needsRefund ? 'needs-refund' : r.status !== 'joined' ? 'inactive' : ''}>
            <td><b>{r.user ? `${r.user.firstName ?? ''} ${r.user.lastName ?? ''}`.trim() || 'Traveller' : 'Traveller'}</b><small>{r.user?.email}</small></td>
            <td>{r.accommodations.length ? <>{r.accommodations.map((a) => <span key={a.groupId} className="pick"><small>{a.groupName}</small>{a.optionName}{a.fee ? ` · ${money(a.fee, r.currency)}` : ''}</span>)}</> : <span className="muted">–</span>}</td>
            <td className="num">{money(r.total, r.currency)}</td>
            <td className="num">{money(r.amountPaid, r.currency)}</td>
            <td className="num">{r.kind === 'checkout' ? '–' : money(r.amountDue, r.currency)}</td>
            <td><span className={`pay-chip ${r.paymentStatus}`}>{STATUS_LABEL[r.paymentStatus]}</span>{r.payment === 'deposit' && r.kind === 'booking' && <small>deposit</small>}{r.receipt && r.amountPaid > 0 && <small className="receipt" title="Moyasar receipt">{r.receipt}</small>}</td>
            <td>{r.kind === 'checkout' ? <><span className="state-chip pending">Checkout started</span><small>{shortDate(r.joinedAt)} · {money(r.amountDue, r.currency)}</small></> : r.status === 'joined' ? <><span className="state-chip joined">Participating</span><small>since {shortDate(r.joinedAt)}</small></> : <>{r.needsRefund ? <span className="state-chip refund"><AlertTriangle size={12}/> Left · refund {money(r.refundAmount, r.currency)}</span> : <span className="state-chip left">Left</span>}<small>{shortDate(r.leftAt)}</small></>}</td>
          </tr>)}
        </tbody></table></div> : <p className="muted bookings-empty">{data.bookings.length ? 'Nobody matches this filter.' : 'No bookings yet.'}</p>}
      </>}
    </section>
  </div>;
}

export function OrganizationDashboard() {
  const [programs, setPrograms] = useState<OrganizationProgram[] | null>(null); const [analytics, setAnalytics] = useState<OrganizationAnalytics | null>(null); const [error, setError] = useState(''); const [editing, setEditing] = useState<OrganizationProgram | null>(null); const [busy, setBusy] = useState<number | null>(null); const [bookingsOf, setBookingsOf] = useState<OrganizationProgram | null>(null);
  const load = () => Promise.all([api.organizationPrograms(), api.organizationAnalytics()]).then(([p, a]) => { setPrograms(p); setAnalytics(a); }).catch((e) => setError(apiError(e)));
  useEffect(() => { load(); }, []);
  const saved = () => { setEditing(null); load(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const togglePublish = async (program: OrganizationProgram) => { setBusy(program.id); try { await api.updateOrganizationProgram(program.id, { isPublished: !program.isPublished }); await load(); } catch (e) { setError(apiError(e)); } finally { setBusy(null); } };
  const remove = async (program: OrganizationProgram) => { if (!confirm(`Delete “${program.title}” and its photos? This cannot be undone.`)) return; setBusy(program.id); try { await api.deleteOrganizationProgram(program.id); if (editing?.id === program.id) setEditing(null); await load(); } catch (e) { setError(apiError(e)); } finally { setBusy(null); } };
  return <section className="organization-page"><div className="topline"><div><p className="eyebrow">ORGANIZATION STUDIO</p><h1>Programs that travellers can use.</h1><p className="muted">Publish full programs that travellers join and pay for, or single activities they add to their own trips.</p></div>{editing && <button className="primary compact" onClick={() => setEditing(null)}><Plus size={16}/> New program</button>}</div>
    {analytics && <div className="org-stats"><Metric label="Full programs" value={analytics.tripPrograms}/><Metric label="Activities" value={analytics.activityPrograms}/><Metric label="Published" value={analytics.publishedPrograms}/><Metric label="Participants" value={analytics.totalParticipants}/></div>}
    {error && <p className="error">{error}</p>}
    <div className="org-layout"><ProgramEditor program={editing} onSaved={saved} onCancel={editing ? () => setEditing(null) : undefined}/>
      <section className="program-list">{programs === null ? <><div className="section-head"><div><p className="eyebrow">YOUR LIBRARY</p><h2>Programs</h2></div></div><CardSkeletons count={3} label="Loading your programs"/></> : !programs.length ? <div className="empty"><div className="empty-icon"><Sparkles/></div><h2>Your library is empty.</h2><p>Create the first full program or activity for travellers.</p></div> : ([['trip', 'Full programs', 'Joined and paid as a whole'], ['activity', 'Single activities', 'Added to travellers’ trips']] as const).map(([kind, title, hint]) => { const list = programs.filter((p) => (kind === 'activity') === isActivity(p)); return <div className="program-list-group" key={kind}><div className="section-head"><div><p className="eyebrow">{hint.toUpperCase()}</p><h2>{title}</h2></div><span>{list.length}</span></div>{list.length ? list.map((program) => <article className={`program-card studio-card ${editing?.id === program.id ? 'is-editing' : ''}`} key={program.id}>
          <div className="studio-thumb">{cover(program) ? <img src={assetUrl(cover(program)!.url)} alt=""/> : <ImageIcon size={22}/>}{(program.images?.length ?? 0) > 1 && <small>{program.images!.length} photos</small>}</div>
          <div className="studio-body"><div className="studio-meta"><span className={program.isPublished ? 'program-status live' : 'program-status'}>{program.isPublished ? 'Published' : 'Draft'}</span><span className="program-kind">{programKindLabel(program)}</span>{program.category && <span className="program-kind soft">{program.category}</span>}</div>
            <h3>{program.title}</h3><p>{program.description || 'No description yet.'}</p>
            {isActivity(program) ? <footer><span>{[activityCity(program), program.meetingPoint, activityDuration(program), programPrice(program)].filter(Boolean).join(' · ')}</span><b><CalendarPlus size={14}/>in {plural(program.useCount ?? 0, 'trip')}</b></footer>
              : <footer><span>{program.destination || 'Flexible destination'} · {program.durationDays} day{program.durationDays === 1 ? '' : 's'}{programPrice(program) ? ` · ${programPrice(program)}` : ''}</span><b><Users size={14}/>{program.participantCount ?? 0} joined</b></footer>}
            <div className="studio-actions"><Link to={`/programs/${program.id}`}><Eye size={15}/> View</Link>{!isActivity(program) && <><Link to={`/programs/${program.id}?tab=chat`}><MessageCircle size={15}/> Chat</Link><button onClick={() => setBookingsOf(program)}><ReceiptText size={15}/> Bookings</button></>}<button onClick={() => { setEditing(program); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Pencil size={15}/> Edit</button><button onClick={() => togglePublish(program)} disabled={busy === program.id}>{program.isPublished ? <><EyeOff size={15}/> Unpublish</> : <><Check size={15}/> Publish</>}</button><button className="danger" onClick={() => remove(program)} disabled={busy === program.id}><Trash2 size={15}/> Delete</button></div>
            {!isActivity(program) && <><Participants program={program}/><StudioDocuments program={program}/></>}
          </div></article>) : <p className="muted program-list-empty">{kind === 'activity' ? 'No single activities yet. Choose “Single activity” in the editor to create one.' : 'No full programs yet.'}</p>}</div>; })}
      </section></div>
    {bookingsOf && <BookingsOverview program={bookingsOf} onClose={() => setBookingsOf(null)}/>}
  </section>;
}
const Metric = ({ label, value }: { label: string; value: number }) => <article><BarChart3 size={18}/><div><small>{label}</small><strong>{value}</strong></div></article>;

/** One published program as a card; the photo, the title and "View details" all open the detail page. */
export function ProgramCard({ program, footer }: { program: OrganizationProgram; footer?: ReactNode }) {
  const first = programStops(program)[0] ?? {}; const price = programPrice(program); const activity = isActivity(program);
  return <article className="program-card public program-apply-card">
    <Link to={`/programs/${program.id}`} className="program-cover">{cover(program) ? <img src={assetUrl(cover(program)!.url)} alt={program.title}/> : <div className="program-cover-placeholder"><Sparkles size={28}/></div>}<span className={`program-kind${activity ? ' is-activity' : ''}`}>{programKindLabel(program)}</span>{price && <b className="program-price">{activity ? price : `from ${price}`}</b>}</Link>
    <div className="program-card-top"><span className="partner-mark">{organizationName(program).slice(0, 2).toUpperCase()}</span><div><p className="eyebrow">{organizationName(program).toUpperCase()}</p><small>{program.category || 'Curated experience'}</small></div></div>
    <Link to={`/programs/${program.id}`}><h3>{program.title}</h3></Link><p className="clamp-3">{program.description || 'A local recommendation tailored for your itinerary.'}</p>
    <div className="program-facts">{activity ? <><span><MapPin size={14}/>{activityCity(program) || program.meetingPoint || first.placeName || 'Flexible location'}</span>{activityDuration(program) && <span><Clock3 size={14}/>{activityDuration(program)}</span>}</> : <><span><MapPin size={14}/>{program.destination || first.placeName || 'Flexible location'}</span><span><CalendarDays size={14}/>{program.durationDays} day{program.durationDays === 1 ? '' : 's'}</span>{programDates(program) && <span><CalendarDays size={14}/>{programDates(program)}</span>}</>}</div>
    <Link className="view-details" to={`/programs/${program.id}`}>View details <ArrowRight size={15}/></Link>
    {footer}
  </article>;
}

export function ProgramsPage() {
  const [programs, setPrograms] = useState<OrganizationProgram[] | null>(null); const [message, setMessage] = useState(''); const [query, setQuery] = useState(''); const [category, setCategory] = useState(''); const [kind, setKind] = useState('');
  useEffect(() => { api.publishedPrograms().then(setPrograms).catch(() => { setPrograms([]); setMessage('Programs are not available right now.'); }); }, []);
  const categories = useMemo(() => [...new Set((programs ?? []).map((p) => p.category).filter(Boolean) as string[])].sort(), [programs]);
  const shown = (programs ?? []).filter((p) => (!category || p.category === category) && (!kind || p.programType === kind) && (!query.trim() || `${p.title} ${p.description ?? ''} ${p.destination ?? ''} ${organizationName(p)}`.toLowerCase().includes(query.trim().toLowerCase())));
  return <section className="organization-page"><div className="topline"><div><p className="eyebrow">ORGANIZATION PROGRAMS</p><h1>Make a trip feel local.</h1><p className="muted">Join a full program run by a local partner, or add a single activity to one of your trips. Programs you join are waiting under <Link to="/my-programs">My programs</Link>.</p></div></div>
    <div className="program-filters"><label className="program-search"><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, city or partner"/></label><select value={kind} onChange={(e) => setKind(e.target.value)}><option value="">All types</option><option value="trip">Full programs</option><option value="activity">Activities</option></select>{categories.length > 0 && <select value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}</select>}</div>
    {message && <p className="org-message"><Check size={16}/>{message}</p>}
    {programs === null ? <CardSkeletons count={6} label="Loading programs"/> : shown.length ? ([['trip', 'Full programs', 'JOIN THE GROUP'], ['activity', 'Activities', 'ADD TO YOUR TRIP']] as const).map(([type, title, eyebrow]) => { const list = shown.filter((p) => (type === 'activity') === isActivity(p)); return list.length ? <section className="program-type-section" key={type}><div className="section-head"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div><span>{list.length}</span></div><div className="public-program-grid">{list.map((program) => <ProgramCard key={program.id} program={program} footer={type === 'activity' ? <AddToTripButton program={program}/> : <JoinButton program={program}/>}/>)}</div></section> : null; }) : <div className="empty"><div className="empty-icon"><Sparkles/></div><h2>{programs.length ? 'No programs match these filters.' : 'No programs published yet.'}</h2></div>}
  </section>;
}

