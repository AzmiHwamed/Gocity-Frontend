import { useEffect, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import { api } from './api';
import { cachedPhoto, loads, placePhoto } from './cityPhoto';
import type { Activity } from './types';

const STORAGE_KEY = 'gocity_activity_photos';

/**
 * A photo of the activity's place: the picked Google place's own photo, or, when the stop has no
 * place id, the first place found for its place name (or activity name) near the trip's city.
 */
export function activityPhotoUrl(activity: Pick<Activity, 'placeId' | 'placeName' | 'name'>, nearPlaceId?: string | null): Promise<string | null> {
  if (activity.placeId) return cachedPhoto(STORAGE_KEY, `id:${activity.placeId}`, () => placePhoto(activity.placeId!));
  const query = (activity.placeName || activity.name || '').trim();
  if (!query) return Promise.resolve(null);
  return cachedPhoto(STORAGE_KEY, `q:${query.toLowerCase()}|${nearPlaceId || ''}`, async () => {
    const placeId = (await api.quietSearchPlaces({ q: query, near: nearPlaceId || undefined, limit: 1 }))[0]?.placeId;
    return placeId ? placePhoto(placeId) : null;
  });
}

/**
 * Small thumbnail beside an itinerary stop. The lookup waits until the thumbnail is on screen,
 * so stops inside collapsed days don't call Places until the day is opened.
 */
export function ActivityPhoto({ activity, nearPlaceId }: { activity: Pick<Activity, 'placeId' | 'placeName' | 'name'>; nearPlaceId?: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [url, setUrl] = useState<string | null | undefined>(undefined); // undefined = still loading

  useEffect(() => {
    const node = ref.current;
    if (!node || visible) return;
    if (typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    const observer = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setVisible(true); observer.disconnect(); } }, { rootMargin: '200px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let alive = true; setUrl(undefined);
    activityPhotoUrl(activity, nearPlaceId)
      .then(async (found) => (found && (await loads(found)) ? found : null))
      .then((found) => { if (alive) setUrl(found); });
    return () => { alive = false; };
  }, [visible, activity.placeId, activity.placeName, activity.name, nearPlaceId]);

  const label = activity.placeName || activity.name;
  return (
    <div ref={ref} className={`activity-thumb${url === undefined ? ' is-loading' : ''}`}>
      {url ? <img src={url} alt={label ? `Photo of ${label}` : ''} loading="lazy" /> : url === null ? <MapPin size={18} aria-hidden="true" /> : null}
    </div>
  );
}
