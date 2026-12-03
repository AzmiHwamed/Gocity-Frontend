import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, MapPin, Plus, Users } from 'lucide-react';
import { api, apiError } from './api';
import type { SharedTrip } from './types';
import './shared-trips.css';

const range = (start: string | null, end: string | null) => {
  if (!start) return 'No dates yet';
  const fmt = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  return end && end !== start ? `${fmt(start)} – ${fmt(end)}` : fmt(start);
};

/**
 * "From SmartTravel": the traveler's SmartTravel trips (shared through TravelerCore) that are not in
 * GoCity yet. Adding one creates a GoCity trip linked to it; later edits of the common details
 * (name, destination, dates, travellers, budget) sync both ways.
 */
export function SharedTripsFromSmartTravel() {
  const navigate = useNavigate();
  const [trips, setTrips] = useState<SharedTrip[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => { api.sharedTrips().then(setTrips).catch(() => setTrips([])); }, []);
  if (!trips.length) return null;

  const add = async (trip: SharedTrip) => {
    setBusy(trip.id); setError('');
    try {
      const created = await api.importSharedTrip(trip.id);
      navigate(`/trips/${created.id}`);
    } catch (reason) {
      setError(apiError(reason, 'We could not add this trip.'));
      setBusy(null);
    }
  };

  return <section className="shared-trips">
    <div className="shared-trips-head"><div><p className="eyebrow">FROM SMARTTRAVEL</p><h2>Your SmartTravel trips</h2><p>Add one to plan its days in GoCity. Name, destination, dates, travellers and budget stay in sync between both apps.</p></div></div>
    {error && <p className="error">{error}</p>}
    <div className="shared-trips-grid">{trips.map((trip) => <article key={trip.id} className="shared-trip">
      {trip.coverUrl ? <div className="shared-trip-cover" style={{ backgroundImage: `url('${trip.coverUrl}')` }}/> : <div className="shared-trip-cover empty"><MapPin size={22}/></div>}
      <div className="shared-trip-body">
        <span className="shared-trip-badge">SmartTravel</span>
        <h3>{trip.title}</h3>
        <small><MapPin size={13}/> {[trip.destination, trip.country].filter(Boolean).join(', ') || 'Destination not set'}</small>
        <small><CalendarDays size={13}/> {range(trip.startDate, trip.endDate)}</small>
        <small><Users size={13}/> {trip.travelers} traveller{trip.travelers === 1 ? '' : 's'}</small>
        <button type="button" className="primary compact" disabled={busy !== null} onClick={() => add(trip)}>{busy === trip.id ? 'Adding…' : <><Plus size={15}/> Add to GoCity</>}</button>
      </div>
    </article>)}</div>
  </section>;
}
