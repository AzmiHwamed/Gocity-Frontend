import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { api } from './api';
import type { FlightCalendar } from './types';

const pad = (n: number) => String(n).padStart(2, '0');
const thisMonth = () => new Date().toISOString().slice(0, 7);
const today = () => new Date().toISOString().slice(0, 10);
const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
};
/** First day of the week for the viewer's locale (1 = Monday … 7 = Sunday); Monday if unknown. */
const firstWeekday = (): number => {
  try {
    const locale = new Intl.Locale(navigator.language) as Intl.Locale & { weekInfo?: { firstDay: number }; getWeekInfo?: () => { firstDay: number } };
    return locale.getWeekInfo?.().firstDay ?? locale.weekInfo?.firstDay ?? 1;
  } catch { return 1; }
};

/**
 * Month calendar with the cheapest one-way fare found recently for each departure day.
 * Picking a day sets the dates (keeping the trip length) and runs the search.
 */
export function PriceCalendar({ origin, destination, startMonth, tripDays, tripId, adults, selected, onPick }: {
  origin: string; destination: string; startMonth?: string; tripDays: number | null; tripId?: number; adults?: number; selected?: string;
  onPick: (departDate: string, returnDate: string | null) => void;
}) {
  const [month, setMonth] = useState(() => (startMonth && startMonth > thisMonth() ? startMonth : thisMonth()));
  const [data, setData] = useState<FlightCalendar | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // A new departure month from outside (date field changed) moves the calendar there.
  useEffect(() => { if (startMonth && startMonth >= thisMonth()) setMonth(startMonth); }, [startMonth]);
  useEffect(() => {
    let live = true; setLoading(true); setError('');
    api.flightCalendar({ origin, destination, month, tripDays: tripDays ?? undefined, tripId, adults })
      .then((r) => { if (live) setData(r); })
      .catch(() => { if (live) { setData(null); setError('Prices for this month are unavailable right now.'); } })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [origin, destination, month, tripDays, tripId, adults]);

  const cells = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const weekday = (day: number) => { const w = new Date(Date.UTC(y, m - 1, day)).getUTCDay(); return w === 0 ? 7 : w; };
    const lead = (weekday(1) - firstWeekday() + 7) % 7;
    return [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${pad(i + 1)}`)] as (string | null)[];
  }, [month]);
  const weekdays = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(undefined, { weekday: 'narrow', timeZone: 'UTC' });
    // 2024-01-01 was a Monday.
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(Date.UTC(2024, 0, ((firstWeekday() - 1 + i) % 7) + 1))));
  }, []);
  const byDate = useMemo(() => new Map((data?.days ?? []).map((d) => [d.date, d])), [data]);
  const price = (amount: number, currency: string) => new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
  const first = today();

  return <div className="price-calendar">
    <div className="cal-head">
      <button type="button" className="cal-nav" aria-label="Previous month" disabled={month <= thisMonth()} onClick={() => setMonth((v) => shiftMonth(v, -1))}><ChevronLeft size={16}/></button>
      <strong><CalendarDays size={15}/> {monthLabel}{loading && <Loader2 size={13} className="spin"/>}</strong>
      <button type="button" className="cal-nav" aria-label="Next month" onClick={() => setMonth((v) => shiftMonth(v, 1))}><ChevronRight size={16}/></button>
    </div>
    <div className="cal-grid" role="grid" aria-label={`Prices in ${monthLabel}`}>
      {weekdays.map((w, i) => <span key={`w${i}`} className="cal-weekday" role="columnheader">{w}</span>)}
      {cells.map((date, i) => {
        if (!date) return <span key={`b${i}`} className="cal-blank"/>;
        const day = byDate.get(date); const past = date < first;
        return <button type="button" key={date} role="gridcell" disabled={past}
          className={`cal-day${day ? '' : ' empty'}${day?.cheapest ? ' cheapest' : ''}${selected === date ? ' selected' : ''}`}
          title={day ? `${day.airline?.name ?? ''}${day.transfers ? ` · ${day.transfers} stop${day.transfers === 1 ? '' : 's'}` : day.transfers === 0 ? ' · direct' : ''}`.replace(/^ · /, '') : undefined}
          onClick={() => onPick(date, day?.returnDate ?? (tripDays ? new Date(Date.parse(`${date}T00:00:00Z`) + tripDays * 86400000).toISOString().slice(0, 10) : null))}>
          <span className="cal-date">{Number(date.slice(8))}</span>
          <span className="cal-price">{day ? price(day.price, day.currency) : past ? '' : '–'}</span>
        </button>;
      })}
    </div>
    {error ? <small className="cal-note error">{error}</small>
      : <small className="cal-note">{data && !data.pricesAvailable ? data.message : data && !data.days.length ? 'No recent prices for this month yet.' : <>One-way fares found recently, approximate. <span className="cal-key">Cheapest</span> Pick a day to search{tripDays ? `, keeping your ${tripDays}-day trip` : ''}.</>}</small>}
  </div>;
}
