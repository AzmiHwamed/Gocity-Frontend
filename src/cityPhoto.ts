import { useEffect, useState } from 'react';
import { api, assetUrl } from './api';
import type { Trip } from './types';

/** Shown when Google has no photo for the city (or the lookup fails). */
export const GENERIC_TRAVEL_IMAGE = 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80';

// The backend's photo proxy only serves photo names it handed out in the last day,
// so a stored URL must be dropped well before that.
const TTL_MS = 12 * 60 * 60 * 1000;
type Stored = Record<string, { url: string | null; at: number }>;

const memory = new Map<string, Promise<string | null>>();

const readStore = (storageKey: string): Stored => { try { return JSON.parse(localStorage.getItem(storageKey) || '{}') as Stored; } catch { return {}; } };
const writeStore = (storageKey: string, key: string, url: string | null) => {
  try {
    const now = Date.now(); const store = readStore(storageKey);
    for (const k of Object.keys(store)) if (now - store[k].at > TTL_MS) delete store[k];
    store[key] = { url, at: now };
    localStorage.setItem(storageKey, JSON.stringify(store));
  } catch { /* storage full or blocked: the in-memory cache still works */ }
};

/**
 * Runs a photo lookup once per key: the result (a photo or "none") is kept in localStorage for
 * TTL_MS and concurrent callers share one request. A failed lookup is retried next time.
 */
export function cachedPhoto(storageKey: string, key: string, lookup: () => Promise<string | null>): Promise<string | null> {
  const stored = readStore(storageKey)[key];
  if (stored && Date.now() - stored.at < TTL_MS) return Promise.resolve(stored.url);
  const memoKey = `${storageKey}|${key}`;
  let pending = memory.get(memoKey);
  if (!pending) {
    pending = lookup().then(
      (url) => { writeStore(storageKey, key, url); return url; },
      () => { memory.delete(memoKey); return null; },
    );
    memory.set(memoKey, pending);
  }
  return pending;
}

/** The first photo of a Google place (through the backend proxy), or null. */
export async function placePhoto(placeId: string): Promise<string | null> {
  const photo = (await api.quietPlaceDetails(placeId)).photos?.[0]?.url;
  return photo ? assetUrl(photo) : null;
}

const cacheKey = (trip: Pick<Trip, 'city' | 'cityPlaceId'>) => trip.cityPlaceId ? `id:${trip.cityPlaceId}` : trip.city?.trim() ? `city:${trip.city.trim().toLowerCase()}` : null;

/** The first Google Places photo of the trip's city (through the backend proxy), or null when there is none. */
export function cityPhotoUrl(trip: Pick<Trip, 'city' | 'cityPlaceId' | 'country'>): Promise<string | null> {
  const key = cacheKey(trip);
  if (!key) return Promise.resolve(null);
  return cachedPhoto('gocity_city_photos', key, async () => {
    // Demo seed trips have made-up place ids (demo-lisbon…): look the city up by name instead.
    let placeId = trip.cityPlaceId && !trip.cityPlaceId.startsWith('demo-') ? trip.cityPlaceId : null;
    if (!placeId) {
      const query = [trip.city, trip.country].filter(Boolean).join(', ');
      placeId = (await api.quietCitySearch(query))[0]?.placeId ?? null;
    }
    return placeId ? placePhoto(placeId) : null;
  });
}

/** Loads the image first so a stale or broken URL can fall back instead of leaving an empty card. */
export const loads = (url: string) => new Promise<boolean>((resolve) => { const img = new Image(); img.onload = () => resolve(true); img.onerror = () => resolve(false); img.src = url; });

/**
 * The image a trip card shows: a verified trip cover, else a photo of its city, else a generic
 * travel image. Returns '' while the next candidate is still loading.
 */
export function useTripCardImage(trip: Pick<Trip, 'coverUrl' | 'city' | 'cityPlaceId' | 'country'>): string {
  const own = assetUrl(trip.coverUrl);
  const [image, setImage] = useState('');
  useEffect(() => {
    let alive = true;
    setImage('');
    (async () => {
      if (own && await loads(own)) {
        if (alive) setImage(own);
        return;
      }
      const city = await cityPhotoUrl(trip);
      const fallback = city && await loads(city) ? city : GENERIC_TRAVEL_IMAGE;
      if (alive) setImage(fallback);
    })();
    return () => { alive = false; };
  }, [own, trip.cityPlaceId, trip.city, trip.country]);
  return image;
}
