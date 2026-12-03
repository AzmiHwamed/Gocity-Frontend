import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L, { type LatLngExpression } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ArrowDown, ArrowUp, Flag, MapPin, Trash2, X } from 'lucide-react';
import type { OrganizationProgram, ProgramMapStop } from './types';
import './program-map.css';

/** Used when a program has no pins yet. */
const DEFAULT_CENTER: [number, number] = [36.8065, 10.1815];
const TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export interface MeetingPin { latitude: number; longitude: number }

// Divs instead of Leaflet's image icons: the default PNG markers break under Vite.
const meetingIcon = L.divIcon({ className: 'pm-pin pm-meeting', html: '<span><i>★</i></span>', iconSize: [30, 30], iconAnchor: [15, 30], tooltipAnchor: [0, -30] });
const stopIcon = (n: number) => L.divIcon({ className: 'pm-pin pm-stop', html: `<span><i>${n}</i></span>`, iconSize: [28, 28], iconAnchor: [14, 28], tooltipAnchor: [0, -28] });

const hasPin = (lat?: number | null, lng?: number | null) => lat != null && lng != null && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
export const meetingPinOf = (p?: OrganizationProgram | null): MeetingPin | null => (p && hasPin(p.meetingLatitude, p.meetingLongitude) ? { latitude: Number(p.meetingLatitude), longitude: Number(p.meetingLongitude) } : null);

/** Fits the view to the pins whenever the set of pins changes. */
function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap(); const key = points.map((p) => p.join(',')).join(';');
  useEffect(() => {
    if (!points.length) return;
    const fit = () => {
      map.invalidateSize();
      if (points.length === 1) map.setView(points[0], Math.max(map.getZoom(), 15));
      else map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 16 });
    };
    // The container can still be laying out on first render, which makes Leaflet fit to a 0px box.
    fit(); const timer = window.setTimeout(fit, 150);
    return () => window.clearTimeout(timer);
  }, [key]);
  return null;
}

function ClickToPlace({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onClick(round(e.latlng.lat), round(e.latlng.lng)) });
  return null;
}
const round = (n: number) => Math.round(n * 1e7) / 1e7;

function Layers({ meeting, meetingLabel, stops, draggable, onMoveMeeting, onMoveStop }: { meeting: MeetingPin | null; meetingLabel?: string | null; stops: ProgramMapStop[]; draggable?: boolean; onMoveMeeting?: (pin: MeetingPin) => void; onMoveStop?: (index: number, pin: MeetingPin) => void }) {
  const path: LatLngExpression[] = stops.map((s) => [s.latitude, s.longitude]);
  return <>
    <TileLayer url={TILES} attribution={ATTRIBUTION}/>
    {path.length > 1 && <Polyline positions={path} pathOptions={{ color: '#0b8f97', weight: 4, opacity: 0.8, dashArray: '8 6' }}/>}
    {stops.map((s, i) => <Marker key={i} position={[s.latitude, s.longitude]} icon={stopIcon(i + 1)} draggable={draggable}
      eventHandlers={draggable ? { dragend: (e) => { const ll = (e.target as L.Marker).getLatLng(); onMoveStop?.(i, { latitude: round(ll.lat), longitude: round(ll.lng) }); } } : undefined}>
      <Tooltip direction="top" permanent className="pm-label">{s.name || `Stop ${i + 1}`}{s.time ? ` · ${s.time}` : ''}</Tooltip>
    </Marker>)}
    {meeting && <Marker position={[meeting.latitude, meeting.longitude]} icon={meetingIcon} draggable={draggable} zIndexOffset={1000}
      eventHandlers={draggable ? { dragend: (e) => { const ll = (e.target as L.Marker).getLatLng(); onMoveMeeting?.({ latitude: round(ll.lat), longitude: round(ll.lng) }); } } : undefined}>
      <Tooltip direction="top" permanent className="pm-label pm-label-meeting">Meet here{meetingLabel ? `: ${meetingLabel}` : ''}</Tooltip>
    </Marker>}
  </>;
}

/** Read-only map for the program page: the meeting point and the stops joined in order. */
export function ProgramRouteMap({ program }: { program: OrganizationProgram }) {
  const meeting = meetingPinOf(program); const stops = program.itineraryStops ?? [];
  const points = useMemo(() => [...(meeting ? [[meeting.latitude, meeting.longitude] as [number, number]] : []), ...stops.map((s) => [s.latitude, s.longitude] as [number, number])], [program]);
  if (!points.length) return null;
  return <div className="pm-display">
    <MapContainer center={points[0]} zoom={13} scrollWheelZoom={false} className="pm-map">
      <Layers meeting={meeting} meetingLabel={program.meetingPoint} stops={stops}/>
      <FitBounds points={points}/>
    </MapContainer>
    {stops.length > 0 && <ol className="pm-stop-list">{stops.map((s, i) => <li key={i}><span className="pm-num">{i + 1}</span><div><b>{s.name}</b>{s.time && <small>{s.time}</small>}{s.description && <p>{s.description}</p>}</div></li>)}</ol>}
  </div>;
}

/** Organizer tool: click the map to drop the meeting pin or add stops; drag pins to adjust them. */
/** `pinOnly` (single activities): one location pin, no route stops. */
export function ProgramMapPicker({ meeting, meetingLabel, stops, onMeetingChange, onStopsChange, pinOnly = false }: { meeting: MeetingPin | null; meetingLabel?: string; stops: ProgramMapStop[]; onMeetingChange: (pin: MeetingPin | null) => void; onStopsChange: (stops: ProgramMapStop[]) => void; pinOnly?: boolean }) {
  const [routeMode, setMode] = useState<'meeting' | 'stop'>(meeting ? 'stop' : 'meeting');
  const mode = pinOnly ? 'meeting' : routeMode;
  // Once a meeting pin exists (placed, or loaded with the program), clicks add stops by default.
  const hasMeeting = !!meeting;
  useEffect(() => setMode(hasMeeting ? 'stop' : 'meeting'), [hasMeeting]);
  // Only fit on first render and when pins are added or removed, not while dragging.
  const initial = useMemo(() => [...(meeting ? [[meeting.latitude, meeting.longitude] as [number, number]] : []), ...stops.map((s) => [s.latitude, s.longitude] as [number, number])], [stops.length, !!meeting]);
  const setStop = (i: number, patch: Partial<ProgramMapStop>) => onStopsChange(stops.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const move = (i: number, by: number) => { const next = [...stops]; const [s] = next.splice(i, 1); next.splice(i + by, 0, s); onStopsChange(next); };
  const place = (latitude: number, longitude: number) => {
    if (mode === 'meeting') { onMeetingChange({ latitude, longitude }); setMode('stop'); }
    else onStopsChange([...stops, { latitude, longitude, name: '', description: '', time: '' }]);
  };
  return <div className="pm-picker">
    <div className="pm-toolbar" role="radiogroup" aria-label="What a map click places">
      <button type="button" className={mode === 'meeting' ? 'active' : ''} onClick={() => setMode('meeting')}><Flag size={14}/> {pinOnly ? (meeting ? 'Move location' : 'Set location') : meeting ? 'Move meeting point' : 'Set meeting point'}</button>
      {!pinOnly && <button type="button" className={mode === 'stop' ? 'active' : ''} onClick={() => setMode('stop')}><MapPin size={14}/> Add route stops</button>}
      {meeting && <button type="button" className="pm-clear" onClick={() => onMeetingChange(null)}><X size={14}/> {pinOnly ? 'Remove location pin' : 'Remove meeting pin'}</button>}
    </div>
    <small className="muted">{pinOnly ? 'Click the map where the activity takes place. Drag the pin to adjust it.' : mode === 'meeting' ? 'Click the map where participants meet.' : 'Click the map to add the next stop. Drag any pin to adjust it.'}</small>
    <MapContainer center={initial[0] ?? DEFAULT_CENTER} zoom={13} className={`pm-map pm-map-edit mode-${mode}`}>
      <Layers meeting={meeting} meetingLabel={meetingLabel} stops={stops} draggable onMoveMeeting={onMeetingChange} onMoveStop={(i, pin) => setStop(i, pin)}/>
      <ClickToPlace onClick={place}/>
      <FitBounds points={initial}/>
    </MapContainer>
    {!pinOnly && stops.length > 0 && <ol className="pm-edit-list">{stops.map((s, i) => <li key={i} className="stop-card">
      <div className="stop-head"><b><span className="pm-num">{i + 1}</span> Route stop</b><span className="pm-row-actions">
        <button type="button" className="icon-button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move stop ${i + 1} up`}><ArrowUp size={15}/></button>
        <button type="button" className="icon-button" disabled={i === stops.length - 1} onClick={() => move(i, 1)} aria-label={`Move stop ${i + 1} down`}><ArrowDown size={15}/></button>
        <button type="button" className="icon-button" onClick={() => onStopsChange(stops.filter((_, j) => j !== i))} aria-label={`Remove route stop ${i + 1}`}><Trash2 size={15}/></button>
      </span></div>
      <div className="two"><label>Name<input maxLength={150} value={s.name} onChange={(e) => setStop(i, { name: e.target.value })} placeholder="Zitouna Mosque"/></label><label>Time <small>optional</small><input maxLength={40} value={s.time ?? ''} onChange={(e) => setStop(i, { time: e.target.value })} placeholder="10:30"/></label></div>
      <label>Description <small>optional</small><input maxLength={1000} value={s.description ?? ''} onChange={(e) => setStop(i, { description: e.target.value })} placeholder="Short visit and photo stop"/></label>
    </li>)}</ol>}
  </div>;
}
