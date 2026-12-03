import { useEffect, useState, type FormEvent } from 'react';
import { BedDouble, Check, Hotel as HotelIcon, MapPin, Pencil, Search, Trash2, X } from 'lucide-react';
import { api, assetUrl } from './api';
import { CityPicker } from './CityPicker';
import { PlaceDetailsToggle } from './PlaceDetails';
import { PhotoCarousel } from './PhotoCarousel';
import { InlineLoader } from './Loading';
import { FavoriteButton, useFavoriteIds } from './Favorites';
import { canEdit, type Hotel, type PlaceDetails, type Trip } from './types';
import './hotel-picker.css';

const errorText = (e: any, fallback: string) => e?.response?.data?.response_error || fallback;

/**
 * The trip's destination city and hotel. "Change hotel" opens a picker: type a hotel
 * name to search near the trip city (or browse suggestions), then "Choose" — or cancel.
 */
export function TripHotelEditor({ trip, onChanged }: { trip: Trip; onChanged: () => void }) {
  const tripId = String(trip.id); const editable = canEdit(trip); const hasCity = Boolean(trip.city || trip.cityPlaceId);
  const [editingCity, setEditingCity] = useState(false); const [picking, setPicking] = useState(false); const [query, setQuery] = useState(''); const [searched, setSearched] = useState('');
  const [hotels, setHotels] = useState<Hotel[]>([]); const [nextPage, setNextPage] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState(''); const [error, setError] = useState('');
  const [preview, setPreview] = useState<Hotel | null>(null);
  const placeFavs = useFavoriteIds('place', [trip.cityPlaceId]);

  /** Empty query = suggestions around the city; otherwise a name search near the city. */
  const load = async (q: string, more = false) => {
    setBusy(true); setError('');
    try {
      const pageToken = more ? nextPage || undefined : undefined;
      const page = q
        ? await api.hotelSearch({ q, placeId: trip.cityPlaceId || undefined, city: trip.cityPlaceId ? undefined : trip.city || undefined, limit: 10, pageToken })
        : await api.hotelSuggestions(tripId, { limit: 10, pageToken });
      setHotels(more ? [...hotels, ...page.hotels] : page.hotels); setNextPage(page.nextPageToken); setSearched(q);
    } catch (e) { setError(errorText(e, 'Hotel search is unavailable right now.')); } finally { setBusy(false); }
  };
  const openPicker = () => { setPicking(true); setNotice(''); setQuery(''); setHotels([]); setNextPage(null); void load(''); };
  const cancelPicker = () => { setPreview(null); setPicking(false); setQuery(''); setSearched(''); setHotels([]); setNextPage(null); setError(''); };
  const search = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const q = query.trim(); if (q.length === 1) return setError('Type at least 2 letters.'); void load(q); };
  const saveCity = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); const cityPlaceId = String(form.get('cityPlaceId') || ''); if (!cityPlaceId) return setError('Pick the city from the list.'); setBusy(true); setError(''); try { await api.updateTrip(tripId, { cityPlaceId }); setEditingCity(false); cancelPicker(); onChanged(); } catch (e) { setError(errorText(e, 'Unable to save the city.')); } finally { setBusy(false); } };
  const choose = async (hotel: Hotel) => { setBusy(true); setError(''); try { await api.setHotel(tripId, { placeId: hotel.placeId }); cancelPicker(); setNotice(`${hotel.name} is now your hotel.`); onChanged(); } catch (e) { setError(errorText(e, 'Unable to save this hotel.')); } finally { setBusy(false); } };
  const remove = async () => { if (!window.confirm('Remove the hotel and its cost from this trip?')) return; setBusy(true); try { await api.removeHotel(tripId); setNotice('Hotel removed.'); onChanged(); } catch (e) { setError(errorText(e, 'Unable to remove the hotel.')); } finally { setBusy(false); } };

  return <section className="stay-panel">
    <div className="section-head"><div><p className="eyebrow">WHERE YOU'LL STAY</p><h2>{trip.city ? `Your base in ${trip.city}` : 'Pick a destination'}</h2></div></div>
    <div className="stay-row">
      <div className="stay-card"><MapPin size={18}/><div><small>Destination</small><strong>{trip.city ? `${trip.city}${trip.country ? `, ${trip.country}` : ''}` : 'No city yet'}</strong></div>{trip.cityPlaceId && <FavoriteButton className="fav-inline" type="place" targetId={trip.cityPlaceId} title={trip.city || 'City'} initial={placeFavs.has(trip.cityPlaceId)}/>}{editable && !editingCity && <button className="icon-button" onClick={() => setEditingCity(true)} aria-label="Change city"><Pencil size={15}/></button>}</div>
      <div className="stay-card"><HotelIcon size={18}/><div><small>Hotel</small><strong>{trip.hotelName || 'Not chosen yet'}</strong>{trip.hotelAddress && <small>{trip.hotelAddress}</small>}{trip.hotelPlaceId && <PlaceDetailsToggle placeId={trip.hotelPlaceId} date={trip.startDate} label="Hotel details" compact/>}</div>{editable && hasCity && !picking && <button className="icon-button" onClick={openPicker} aria-label={trip.hotelName ? 'Change hotel' : 'Choose hotel'} title={trip.hotelName ? 'Change hotel' : 'Choose hotel'}><Pencil size={15}/></button>}{editable && trip.hotelName && <button className="icon-button" onClick={remove} disabled={busy} aria-label="Remove hotel"><Trash2 size={15}/></button>}</div>
    </div>
    {editingCity && <form className="city-form" onSubmit={saveCity}><CityPicker required initial={{ city: trip.city, cityPlaceId: trip.cityPlaceId }}/><button className="primary compact" disabled={busy}><Check size={16}/> Save city</button><button type="button" className="text-button" onClick={() => setEditingCity(false)}>Cancel</button></form>}
    {editable && hasCity && !picking && !trip.hotelName && <button className="primary compact hotel-open" onClick={openPicker}><Search size={16}/> Choose a hotel in {trip.city || 'the city'}</button>}
    {notice && <p className="workspace-notice">{notice}</p>}{error && <p className="error">{error}</p>}
    {picking && <div className="hotel-chooser">
      <form className="hotel-chooser-search" onSubmit={search}>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search a hotel by name in ${trip.city || 'the city'}`} aria-label="Hotel name" autoFocus/>
        <button className="primary compact" disabled={busy}><Search size={16}/> Search</button>
        <button type="button" className="text-button" onClick={cancelPicker}><X size={15}/> Cancel</button>
      </form>
      <p className="muted hotel-chooser-label">{searched ? `Results for “${searched}”` : `Suggested hotels in ${trip.city || 'the city'}`}</p>
      {hotels.length > 0 && <ul className="hotel-chooser-list">{hotels.map((hotel) => <li key={hotel.placeId}>
        <button type="button" className="hotel-chooser-open" onClick={() => setPreview(hotel)} title="See photos and description">
          <span className="hotel-chooser-thumb" style={{ backgroundImage: hotel.photoUrl ? `url(${assetUrl(hotel.photoUrl)})` : undefined }}>{!hotel.photoUrl && <BedDouble size={20}/>}</span>
          <strong>{hotel.name}</strong>
        </button>
        {hotel.placeId === trip.hotelPlaceId ? <span className="hotel-current"><Check size={14}/> Current</span> : <button className="hotel-choose" onClick={() => choose(hotel)} disabled={busy}>Choose</button>}
      </li>)}</ul>}
      {!hotels.length && <p className="muted">{busy ? 'Searching…' : `No hotels found${searched ? ' for that name' : ''}.`}</p>}
      {nextPage && hotels.length > 0 && <button className="add-empty load-more" onClick={() => load(searched, true)} disabled={busy}>Show more</button>}
    </div>}
    {preview && <HotelPreview hotel={preview} current={preview.placeId === trip.hotelPlaceId} busy={busy} onChoose={() => choose(preview)} onClose={() => setPreview(null)}/>}
  </section>;
}

/** Popup for one hotel: its photo gallery and description (when Places has them), then Choose. */
function HotelPreview({ hotel, current, busy, onChoose, onClose }: { hotel: Hotel; current: boolean; busy: boolean; onChoose: () => void; onClose: () => void }) {
  const [details, setDetails] = useState<PlaceDetails | null>(null); const [loading, setLoading] = useState(true);
  useEffect(() => { let live = true; setLoading(true); setDetails(null); api.quietPlaceDetails(hotel.placeId).then((d) => { if (live) setDetails(d); }).catch(() => undefined).finally(() => { if (live) setLoading(false); }); return () => { live = false; }; }, [hotel.placeId]);
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [onClose]);
  const photos = details?.photos ?? [];
  return <div className="hotel-preview-backdrop" onClick={onClose}>
    <div className="hotel-preview" role="dialog" aria-modal="true" aria-label={hotel.name} onClick={(e) => e.stopPropagation()}>
      <button type="button" className="icon-button hotel-preview-close" onClick={onClose} aria-label="Close"><X size={16}/></button>
      {photos.length > 1 ? <PhotoCarousel photos={photos} title={hotel.name}/> : <div className="hotel-preview-photo" style={{ backgroundImage: (photos[0]?.url || hotel.photoUrl) ? `url(${assetUrl(photos[0]?.url || hotel.photoUrl!)})` : undefined }}>{!photos[0]?.url && !hotel.photoUrl && <BedDouble size={34}/>}</div>}
      <div className="hotel-preview-body">
        <h3>{hotel.name}</h3>
        {loading ? <InlineLoader label="Loading…"/> : details?.summary && <p>{details.summary}</p>}
        <div className="hotel-preview-actions">
          <button type="button" className="text-button" onClick={onClose}>Back</button>
          {current ? <span className="hotel-current"><Check size={14}/> Your current hotel</span> : <button className="primary compact" onClick={onChoose} disabled={busy}><Check size={15}/> Choose</button>}
        </div>
      </div>
    </div>
  </div>;
}
