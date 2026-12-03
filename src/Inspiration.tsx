import { useEffect, useState } from 'react';
import { ChevronDown, Compass, ExternalLink, Loader2, MapPin, PlaneTakeoff, Tag } from 'lucide-react';
import { api, assetUrl } from './api';
import { AirportPicker } from './TripBooking';
import type { FlightPlace, InspireItem, Inspiration as InspirationData, User } from './types';

const ORIGIN_KEY = 'gocity_inspire_origin';
const BUDGETS = [50, 100, 200];
type Tab = 'cheapest' | 'budget' | 'deals';

const savedOrigin = (): FlightPlace | null => { try { return JSON.parse(localStorage.getItem(ORIGIN_KEY) || 'null'); } catch { return null; } };
const saveOrigin = (p: FlightPlace) => { try { localStorage.setItem(ORIGIN_KEY, JSON.stringify(p)); } catch { /* private mode: just not remembered */ } };
const userCurrency = () => { try { return (JSON.parse(localStorage.getItem('gocity_user') || 'null') as User | null)?.preferredCurrency || 'EUR'; } catch { return 'EUR'; } };
const placeName = (p: FlightPlace | null, code: string) => (p ? p.cityName || p.name : code);

/**
 * "Where can I go?": cheapest places, flights under a budget and airline deals from the
 * traveller's city. Picking a card fills the flight search instead of leaving GoCity.
 */
export function Inspiration({ onPick }: { onPick: (origin: FlightPlace, destination: FlightPlace, departDate: string | null, returnDate: string | null) => void }) {
  const [origin, setOrigin] = useState<FlightPlace | null>(savedOrigin);
  const [editing, setEditing] = useState(false);
  const [data, setData] = useState<InspirationData | null>(null);
  const [tab, setTab] = useState<Tab>('cheapest');
  const [budget, setBudget] = useState(100); const [custom, setCustom] = useState('');
  const [budgetItems, setBudgetItems] = useState<InspireItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const currency = userCurrency();

  // Origin: the remembered one, else the API picks (home airport, then the city of your IP).
  useEffect(() => {
    let live = true; setLoading(true);
    api.inspiration({ origin: origin?.code, currency })
      .then((r) => { if (!live) return; setData(r); if (!origin && r.origin) setOrigin(r.origin); if (!r.origin) setEditing(true); })
      .catch(() => { if (live) setData(null); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [origin?.code, currency]);

  useEffect(() => {
    if (tab !== 'budget' || !origin) return;
    let live = true; setBudgetItems(null);
    api.inspirationBudget({ origin: origin.code, max: budget, currency }).then((r) => { if (live) setBudgetItems(r.items); }).catch(() => { if (live) setBudgetItems([]); });
    return () => { live = false; };
  }, [tab, budget, origin?.code, currency]);

  const pickOrigin = (p: FlightPlace | null) => { if (!p) return; saveOrigin(p); setOrigin(p); setEditing(false); };
  const money = (amount: number, cur: string) => new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(amount);
  const items = tab === 'cheapest' ? data?.cheapest : tab === 'deals' ? data?.deals : budgetItems;
  const tabs: { id: Tab; label: string }[] = [
    { id: 'cheapest', label: 'Cheapest places' },
    { id: 'budget', label: `Under ${money(budget, currency)}` },
    ...(data?.deals.length ? [{ id: 'deals' as Tab, label: 'Deals' }] : []),
  ];

  return <section className="booking-panel inspiration">
    <div className="inspire-head">
      <h2><Compass size={20}/> Where can I go?</h2>
      <button type="button" className="origin-chip" onClick={() => setEditing((v) => !v)} aria-expanded={editing}><PlaneTakeoff size={14}/> From {origin ? placeName(origin, origin.code) : '…'} <ChevronDown size={14}/></button>
    </div>
    {editing && <div className="inspire-origin"><AirportPicker label="Fly from" icon={<MapPin size={15}/>} value={null} onChange={pickOrigin} placeholder="Your city or airport"/></div>}
    {origin && <>
      <div className="inspire-tabs" role="tablist">{tabs.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>{t.label}</button>)}</div>
      {tab === 'budget' && <div className="budget-chips">
        {BUDGETS.map((b) => <button key={b} type="button" className={budget === b ? 'active' : ''} onClick={() => { setBudget(b); setCustom(''); }}>{money(b, currency)}</button>)}
        <form onSubmit={(e) => { e.preventDefault(); const n = Math.round(Number(custom)); if (n >= 10 && n <= 5000) setBudget(n); }}><input type="number" min={10} max={5000} inputMode="numeric" placeholder="Other" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Other budget"/></form>
      </div>}
      {(loading || (tab === 'budget' && !budgetItems)) ? <p className="muted"><Loader2 size={14} className="spin"/> Finding ideas…</p>
        : items && items.length ? <div className="inspire-cards">{items.map((i, n) => <InspireCard key={`${i.destinationCode}-${i.departDate}-${n}`} item={i} money={money} onPick={() => i.destination && onPick(origin, i.destination, i.departDate, i.returnDate)}/>)}</div>
        : <p className="muted">{tab === 'budget' ? 'Nothing under this budget right now. Try a higher one.' : data?.message || 'No ideas from here right now.'}</p>}
      <small className="booking-note">Fares found recently by travellers, approximate. Pick a place to see its flights.</small>
    </>}
  </section>;
}

function InspireCard({ item: i, money, onPick }: { item: InspireItem; money: (a: number, c: string) => string; onPick: () => void }) {
  const date = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const city = i.destination?.cityName || i.destination?.name || i.destinationCode;
  return <article className={`inspire-card${i.deal ? ' deal' : ''}`}>
    <button type="button" className="inspire-pick" onClick={onPick} disabled={!i.destination} aria-label={`Flights to ${city}`}>
      <span className="inspire-photo">{i.photo ? <img src={assetUrl(i.photo.url)} alt="" loading="lazy"/> : <MapPin size={22}/>}{i.deal && <span className="badge deal"><Tag size={11}/> Deal</span>}</span>
      <span className="inspire-body">
        <strong>{city}</strong>
        {i.destination?.countryName && <small>{i.destination.countryName}</small>}
        <b>from {money(i.price, i.currency)}</b>
        {i.departDate && <small>{date(i.departDate)}{i.returnDate ? ` – ${date(i.returnDate)}` : ' · one way'}</small>}
        <small className="inspire-meta">{i.airline && <img src={i.airline.logoUrl} alt="" width={16} height={16} loading="lazy"/>}{[i.airline?.name, i.transfers == null ? null : i.transfers === 0 ? 'Direct' : `${i.transfers} stop${i.transfers === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}</small>
        {i.title && <small className="inspire-title">{i.title}</small>}
      </span>
    </button>
    <a className="text-link inspire-out" href={i.bookingUrl} target="_blank" rel="noreferrer sponsored">View on Aviasales <ExternalLink size={11}/></a>
  </article>;
}
