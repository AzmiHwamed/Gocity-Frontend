import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ImagePlus, Loader2, Plus, Star, Trash2, X } from 'lucide-react';
import { api, apiError, assetUrl } from './api';
import type { GalleryItem, OrganizationProgram, OrganizationProgramType, ProgramMapStop, ProgramStop } from './types';

/** An accommodation group and its options being edited; `id` is set for ones already saved. */
type RoomDraft = { key: string; id?: number; name: string; fee: string; description: string; capacity: string };
type GroupDraft = { key: string; id?: number; name: string; required: boolean; options: RoomDraft[] };
let draftKey = 0;
const nextKey = () => `new-${++draftKey}`;
const emptyRoom = (): RoomDraft => ({ key: nextKey(), name: '', fee: '', description: '', capacity: '' });
const emptyGroup = (): GroupDraft => ({ key: nextKey(), name: '', required: true, options: [emptyRoom()] });
const groupsOf = (program?: OrganizationProgram | null): GroupDraft[] => (program?.accommodationGroups ?? []).map((g) => ({ key: `g-${g.id}`, id: g.id, name: g.name, required: g.required, options: g.options.map((a) => ({ key: `o-${a.id}`, id: a.id, name: a.name, fee: String(a.fee ?? 0), description: a.description ?? '', capacity: a.capacity == null ? '' : String(a.capacity) })) }));
import { ProgramMapPicker, meetingPinOf, type MeetingPin } from './ProgramMap';
import { CityPicker } from './CityPicker';
import './program-editor.css';

const CATEGORIES = ['Food & drink', 'Culture & history', 'Nature & outdoors', 'Adventure', 'Art & crafts', 'Nightlife', 'Wellness', 'Family', 'Day trip', 'Multi-day tour'];
const CURRENCIES = ['EUR', 'USD', 'TND', 'GBP', 'MAD', 'TRY'];
const MAX_IMAGES = 10;
const lines = (text: string) => text.split('\n').map((x) => x.trim()).filter(Boolean);
const joinLines = (items?: string[] | null) => (items ?? []).join('\n');
const emptyStop = (dayNumber = 1): ProgramStop => ({ name: '', dayNumber, startTime: '10:00', endTime: '12:00', placeName: '', description: '', expense: 0 });
const toMinutes = (time?: string) => (time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) : 0);
/** Duration shown in the editor: the saved one, else the length of an older activity's times, else 2 hours. */
const initialMinutes = (program?: OrganizationProgram | null) => { if (program?.durationMinutes) return program.durationMinutes; const first = (Array.isArray(program?.content) ? program?.content[0] : program?.content) as ProgramStop | undefined; const saved = toMinutes(first?.endTime) - toMinutes(first?.startTime); return program?.programType === 'activity' && saved > 0 ? saved : 120; };
const stopsOf = (program?: OrganizationProgram | null): ProgramStop[] => { if (!program) return [emptyStop()]; const raw = (Array.isArray(program.content) ? program.content : [program.content]) as ProgramStop[]; return raw.length ? raw.map((s) => ({ ...emptyStop(s.dayNumber ?? 1), ...s, startTime: s.startTime?.slice(0, 5), endTime: s.endTime?.slice(0, 5) })) : [emptyStop()]; };

/** Create or edit an organization program, including its photos. Saves the program first, then uploads new photos to it. */
export function ProgramEditor({ program, onSaved, onCancel }: { program?: OrganizationProgram | null; onSaved: (program: OrganizationProgram) => void; onCancel?: () => void }) {
  const editing = Boolean(program);
  const [type, setType] = useState<OrganizationProgramType>(program?.programType ?? 'activity');
  const [stops, setStops] = useState<ProgramStop[]>(() => stopsOf(program));
  const depositModeOf = (p?: OrganizationProgram | null): 'none' | 'amount' | 'percent' => (p?.depositPercentage != null ? 'percent' : p?.depositAmount != null ? 'amount' : 'none');
  const [depositMode, setDepositMode] = useState(() => depositModeOf(program));
  const [images, setImages] = useState<GalleryItem[]>(program?.images ?? []);
  const [coverId, setCoverId] = useState<number | null>(program?.coverImageId ?? program?.images?.[0]?.id ?? null);
  const [files, setFiles] = useState<File[]>([]);
  const [meetingPin, setMeetingPin] = useState<MeetingPin | null>(() => meetingPinOf(program));
  const [routeStops, setRouteStops] = useState<ProgramMapStop[]>(program?.itineraryStops ?? []);
  const [meetingLabel, setMeetingLabel] = useState(program?.meetingPoint ?? '');
  const [groups, setGroups] = useState<GroupDraft[]>(() => groupsOf(program));
  const setGroup = (key: string, patch: Partial<GroupDraft>) => setGroups((list) => list.map((g) => (g.key === key ? { ...g, ...patch } : g)));
  const setRoom = (groupKey: string, key: string, patch: Partial<RoomDraft>) => setGroups((list) => list.map((g) => (g.key === groupKey ? { ...g, options: g.options.map((r) => (r.key === key ? { ...r, ...patch } : r)) } : g)));
  const [busy, setBusy] = useState(false), [imageBusy, setImageBusy] = useState<number | null>(null), [error, setError] = useState('');
  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);
  useEffect(() => { setType(program?.programType ?? 'activity'); setDepositMode(depositModeOf(program)); setStops(stopsOf(program)); setImages(program?.images ?? []); setCoverId(program?.coverImageId ?? program?.images?.[0]?.id ?? null); setFiles([]); setError(''); setMeetingPin(meetingPinOf(program)); setRouteStops(program?.itineraryStops ?? []); setMeetingLabel(program?.meetingPoint ?? ''); setGroups(groupsOf(program)); }, [program?.id]);

  const setStop = (index: number, patch: Partial<ProgramStop>) => setStops((list) => list.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  const addFiles = (list: FileList | null) => { if (!list) return; const room = MAX_IMAGES - images.length - files.length; const picked = Array.from(list).filter((f) => f.type.startsWith('image/')).slice(0, Math.max(0, room)); if (list.length > picked.length) setError(`A program can have up to ${MAX_IMAGES} photos.`); setFiles((current) => [...current, ...picked]); };
  const removeExisting = async (image: GalleryItem) => { if (!program || !confirm('Remove this photo from the program?')) return; setImageBusy(image.id); try { await api.removeProgramImage(program.id, image.id); setImages((list) => list.filter((x) => x.id !== image.id)); if (coverId === image.id) setCoverId(null); } catch (e) { setError(apiError(e)); } finally { setImageBusy(null); } };
  const makeCover = async (image: GalleryItem) => { if (!program) return; setImageBusy(image.id); try { await api.setProgramCover(program.id, image.id); setCoverId(image.id); } catch (e) { setError(apiError(e)); } finally { setImageBusy(null); } };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const formEl = event.currentTarget; const form = new FormData(formEl); const text = (name: string) => String(form.get(name) ?? '').trim(); const num = (name: string) => (text(name) === '' ? null : Number(text(name)));
    const isActivity = type === 'activity';
    // A single activity has a duration, not a date or a start time: the traveller picks those.
    const durationMinutes = isActivity ? (Number(form.get('durationHours')) || 0) * 60 + (Number(form.get('durationMins')) || 0) : null;
    if (isActivity && !text('city')) return setError('Pick the city where the activity takes place.');
    if (isActivity && (durationMinutes! < 15 || durationMinutes! > 1440)) return setError('Set how long the activity takes: between 15 minutes and 24 hours.');
    const activityEnd = durationMinutes != null ? (durationMinutes >= 1440 ? '23:59' : `${String(Math.floor(durationMinutes / 60)).padStart(2, '0')}:${String(durationMinutes % 60).padStart(2, '0')}`) : '';
    const cleanStops = stops.map((s, i) => ({ name: (isActivity ? text('title') : s.name ?? '').trim(), description: s.description?.trim() || null, dayNumber: type === 'trip' ? Number(s.dayNumber) || 1 : 1, startTime: isActivity ? '00:00' : s.startTime || '10:00', endTime: isActivity ? activityEnd : s.endTime || '12:00', placeName: s.placeName?.trim() || null, expense: isActivity ? 0 : Number(s.expense) || 0, _i: i }));
    const invalid = cleanStops.find((s) => !s.name || s.endTime <= s.startTime);
    if (invalid) return setError(isActivity ? (!invalid.name ? 'Give the activity a title.' : 'The activity must end after it starts.') : !invalid.name ? `Give stop ${invalid._i + 1} a name.` : `Stop ${invalid._i + 1} must end after it starts.`);
    const mapStops = isActivity ? [] : routeStops;
    const badRoute = mapStops.findIndex((s) => !s.name.trim());
    if (badRoute >= 0) return setError(`Give route stop ${badRoute + 1} on the map a name.`);
    const price = Number(form.get('price')) || 0; const depositValue = Number(form.get('depositValue')) || 0;
    const deposit = isActivity ? 'none' : depositMode; const groupList = isActivity ? [] : groups;
    if (deposit !== 'none' && !(price > 0)) return setError('Set a price before allowing partial payment.');
    if (deposit === 'percent' && (depositValue < 1 || depositValue > 99)) return setError('The partial payment percentage must be between 1 and 99.');
    if (deposit === 'amount' && depositValue >= price) return setError('The partial payment must be less than the full price.');
    for (const [gi, g] of groupList.entries()) {
      const label = g.name.trim() || `group ${gi + 1}`;
      if (!g.name.trim()) return setError(`Give accommodation group ${gi + 1} a name, for example Hotel stays or Food.`);
      if (!g.options.length) return setError(`Add at least one option to “${label}”, or remove the group.`);
      const bad = g.options.findIndex((r) => !r.name.trim() || r.fee === '' || Number(r.fee) < 0 || (r.capacity !== '' && !(Number(r.capacity) >= 1)));
      if (bad >= 0) { const r = g.options[bad]; return setError(!r.name.trim() ? `Give option ${bad + 1} in “${label}” a name.` : r.fee === '' || Number(r.fee) < 0 ? `Set a fee for “${r.name.trim()}” (0 if it costs nothing extra).` : `Places for “${r.name.trim()}” must be 1 or more, or left empty.`); }
    }
    const durationDays = isActivity ? 1 : Math.max(Number(form.get('durationDays')) || 1, ...cleanStops.map((s) => s.dayNumber));
    const content = cleanStops.map(({ _i, ...s }) => s);
    const input = {
      programType: type, title: text('title'), description: text('description') || null, destination: isActivity ? text('city') || null : text('destination') || null, durationDays, durationMinutes, ...(isActivity ? { city: text('city') || null, cityPlaceId: text('cityPlaceId') || null } : {}),
      category: text('category') || null, price: num('price'), currency: text('currency') || null, difficulty: text('difficulty') || null, maxGroupSize: num('maxGroupSize'),
      languages: text('languages') ? text('languages').split(',').map((x) => x.trim()).filter(Boolean) : null,
      highlights: lines(text('highlights')), included: lines(text('included')), excluded: lines(text('excluded')), whatToBring: lines(text('whatToBring')),
      meetingPoint: text('meetingPoint') || null, meetingLatitude: meetingPin?.latitude ?? null, meetingLongitude: meetingPin?.longitude ?? null,
      itineraryStops: mapStops.map((s) => ({ latitude: s.latitude, longitude: s.longitude, name: s.name.trim(), description: s.description?.trim() || null, time: s.time?.trim() || null })), cancellationPolicy: text('cancellationPolicy') || null, refundPolicy: isActivity ? null : text('refundPolicy') || null, bookingUrl: text('bookingUrl') || null,
      departureStartDate: isActivity ? null : text('departureStartDate') || null, departureEndDate: isActivity ? null : text('departureEndDate') || null,
      depositAmount: deposit === 'amount' ? num('depositValue') : null, depositPercentage: deposit === 'percent' ? num('depositValue') : null, meetingInstructions: type === 'trip' ? text('meetingInstructions') || null : null,
      documents: type === 'trip' ? lines(text('documents')).map((line) => { const [title, url] = line.split('|').map((x) => x.trim()); return { title: title || url, url }; }).filter((doc) => doc.url) : null,
      isPublished: form.get('isPublished') === 'on',
      accommodationGroups: groupList.map((g) => ({ ...(g.id ? { id: g.id } : {}), name: g.name.trim(), required: g.required, options: g.options.map((r) => ({ ...(r.id ? { id: r.id } : {}), name: r.name.trim(), fee: Number(r.fee), description: r.description.trim() || null, capacity: r.capacity === '' ? null : Number(r.capacity) })) })),
      ...(type === 'activity' ? { activity: content[0] } : { itinerary: content }),
    };
    setBusy(true); setError('');
    try {
      const saved = editing && program ? await api.updateOrganizationProgram(program.id, input) : await api.createOrganizationProgram(input);
      let uploaded: GalleryItem[] = [];
      if (files.length) uploaded = await api.addProgramImages(saved.id, files);
      const allImages = [...images, ...uploaded];
      // The first photo becomes the cover when none has been chosen yet.
      if (!coverId && allImages[0]) await api.setProgramCover(saved.id, allImages[0].id).catch(() => undefined);
      setFiles([]); if (!editing) formEl.reset();
      onSaved({ ...saved, images: allImages, coverImageId: coverId ?? allImages[0]?.id ?? null });
      if (!editing) setGroups([]); else if (saved.accommodationGroups) setGroups(groupsOf(saved));
      if (!editing) { setStops([emptyStop()]); setImages([]); setCoverId(null); setMeetingPin(null); setRouteStops([]); setMeetingLabel(''); }
    } catch (e) { setError(apiError(e)); } finally { setBusy(false); }
  };

  const p = program;
  return <form className="org-form program-editor" onSubmit={submit} key={p?.id ?? 'new'}>
    <div className="editor-head"><div><p className="eyebrow">{editing ? (type === 'activity' ? 'EDIT ACTIVITY' : 'EDIT PROGRAM') : 'NEW'}</p><h2>{editing ? p?.title : type === 'activity' ? 'Create an activity' : 'Create a full program'}</h2></div>{onCancel && <button type="button" className="icon-button" onClick={onCancel} aria-label="Close editor"><X size={18}/></button>}</div>
    <div className="segmented" role="radiogroup" aria-label="Program type"><button type="button" role="radio" aria-checked={type === 'trip'} className={type === 'trip' ? 'active' : ''} onClick={() => setType('trip')}>Full program</button><button type="button" role="radio" aria-checked={type === 'activity'} className={type === 'activity' ? 'active' : ''} onClick={() => { setType('activity'); setStops((s) => s.slice(0, 1)); }}>Single activity</button></div>
    <p className="muted type-hint">{type === 'trip' ? 'A dated program travellers join and pay for as a whole, with accommodation, a group chat, documents and a participant list.' : 'A one-off experience such as a guided tour, a cooking class or a hike. Travellers add it to one of their trips as a stop; there is no joining, payment or group chat.'}</p>

    <fieldset><legend>Basics</legend>
      <label>Title<input name="title" required maxLength={200} defaultValue={p?.title} placeholder="Sunset food walk in the Medina"/></label>
      <label>Description<textarea name="description" rows={4} maxLength={5000} defaultValue={p?.description ?? ''} placeholder="What makes this experience special?"/></label>
      <div className="two">{type === 'activity' ? <CityPicker key={`city-${p?.id ?? 'new'}`} label="City" required initial={{ city: p?.city ?? p?.destination, cityPlaceId: p?.cityPlaceId }}/> : <label>Destination<input name="destination" maxLength={150} defaultValue={p?.destination ?? ''} placeholder="Tunis"/></label>}<label>Category<input name="category" list="program-categories" maxLength={80} defaultValue={p?.category ?? ''} placeholder="Food & drink"/><datalist id="program-categories">{CATEGORIES.map((c) => <option key={c} value={c}/>)}</datalist></label></div>
      <div className={type === 'trip' ? 'three' : 'two'}>{type === 'trip' && <label>Duration (days)<input name="durationDays" type="number" min={1} defaultValue={p?.durationDays ?? 1}/></label>}<label>Price per person{type === 'activity' && <small>optional, paid to you directly</small>}<input name="price" type="number" min={0} step="0.01" defaultValue={p?.price ?? ''} placeholder="45"/></label><label>Currency<select name="currency" defaultValue={p?.currency ?? 'EUR'}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label></div>
      {type === 'trip' && <div className="two"><label>Partial payment <small>lets travellers reserve their place by paying part of the price</small><select value={depositMode} onChange={(e) => setDepositMode(e.target.value as typeof depositMode)}><option value="none">Not allowed: pay in full</option><option value="percent">Percentage of the price</option><option value="amount">Fixed amount</option></select></label>{depositMode !== 'none' && <label key={depositMode}>{depositMode === 'percent' ? 'Percentage to pay now (%)' : 'Amount to pay now'}<input name="depositValue" type="number" required min={depositMode === 'percent' ? 1 : 0.01} max={depositMode === 'percent' ? 99 : undefined} step="0.01" defaultValue={(depositMode === 'percent' ? p?.depositPercentage : p?.depositAmount) ?? ''} placeholder={depositMode === 'percent' ? '30' : '120'}/></label>}</div>}
      <div className="three"><label>Difficulty<select name="difficulty" defaultValue={p?.difficulty ?? ''}><option value="">Not specified</option><option value="easy">Easy</option><option value="moderate">Moderate</option><option value="challenging">Challenging</option></select></label><label>Max group size<input name="maxGroupSize" type="number" min={1} defaultValue={p?.maxGroupSize ?? ''} placeholder="12"/></label><label>Languages<input name="languages" defaultValue={(p?.languages ?? []).join(', ')} placeholder="English, French"/></label></div>
      {type === 'activity' && <div className="two"><label>Duration: hours<input name="durationHours" type="number" min={0} max={24} required defaultValue={Math.floor(initialMinutes(p) / 60)}/></label><label>and minutes<select name="durationMins" defaultValue={String(initialMinutes(p) % 60 - (initialMinutes(p) % 60) % 15)}>{[0, 15, 30, 45].map((m) => <option key={m} value={m}>{m} min</option>)}</select></label></div>}
      {type === 'activity' && <small className="muted">No date or start time: travellers pick the day of their trip and the time when they add it.</small>}
      {type === 'trip' && <><div className="two"><label>Departure start<input name="departureStartDate" type="date" required defaultValue={p?.departureStartDate ?? ''}/></label><label>Departure end<input name="departureEndDate" type="date" required defaultValue={p?.departureEndDate ?? ''}/></label></div></>}
    </fieldset>

    {type === 'trip' && <fieldset><legend>Accommodation <small>optional · travellers pick one option per group when they join</small></legend>
      {groups.length === 0 && <p className="muted room-empty">No accommodation choices. Add a group such as “Hotel stays” with single and double rooms, or “Food” with all meals and breakfast only. The fees of the options a traveller picks are added to the price per person.</p>}
      {groups.map((group, gi) => <div className="stop-card group-card" key={group.key}>
        <div className="stop-head"><b>Group {gi + 1}</b><button type="button" className="icon-button" onClick={() => { if (group.id && !confirm(`Remove “${group.name || 'this group'}” and its options? People who already booked keep what they chose.`)) return; setGroups((list) => list.filter((g) => g.key !== group.key)); }} aria-label={`Remove accommodation group ${gi + 1}`}><Trash2 size={15}/></button></div>
        <div className="two group-head"><label>Group name<input required maxLength={120} value={group.name} onChange={(e) => setGroup(group.key, { name: e.target.value })} placeholder={gi === 0 ? 'Hotel stays' : 'Food'}/></label><label className="org-check group-required"><input type="checkbox" checked={group.required} onChange={(e) => setGroup(group.key, { required: e.target.checked })}/> Required: travellers must pick one</label></div>
        <div className="group-options">
          {group.options.map((room, i) => <div className="room-row" key={room.key}>
            <div className="three"><label>Option<input required maxLength={120} value={room.name} onChange={(e) => setRoom(group.key, room.key, { name: e.target.value })} placeholder={gi === 0 ? (i === 0 ? 'Single room' : 'Double room') : i === 0 ? 'All meals' : 'Breakfast only'}/></label><label>Extra fee per person<input type="number" required min={0} step="0.01" value={room.fee} onChange={(e) => setRoom(group.key, room.key, { fee: e.target.value })} placeholder="200"/></label><label>Places <small>empty = no limit</small><input type="number" min={1} value={room.capacity} onChange={(e) => setRoom(group.key, room.key, { capacity: e.target.value })} placeholder="6"/></label></div>
            <div className="room-row-foot"><label>Description<input maxLength={500} value={room.description} onChange={(e) => setRoom(group.key, room.key, { description: e.target.value })} placeholder="Optional details"/></label>{group.options.length > 1 && <button type="button" className="icon-button" onClick={() => setGroup(group.key, { options: group.options.filter((r) => r.key !== room.key) })} aria-label={`Remove option ${i + 1}`}><X size={15}/></button>}</div>
          </div>)}
          <button type="button" className="secondary compact add-stop" onClick={() => setGroup(group.key, { options: [...group.options, emptyRoom()] })}><Plus size={15}/> Add an option</button>
        </div>
      </div>)}
      <button type="button" className="secondary compact add-stop" onClick={() => setGroups((list) => [...list, emptyGroup()])}><Plus size={15}/> Add an accommodation group</button>
    </fieldset>}

    <fieldset><legend>Photos <small>{images.length + files.length}/{MAX_IMAGES}</small></legend>
      <div className="photo-grid">
        {images.map((image) => <figure key={image.id} className={coverId === image.id ? 'is-cover' : ''}><img src={assetUrl(image.url)} alt=""/>{coverId === image.id && <span className="cover-badge">Cover</span>}<figcaption>{coverId !== image.id && <button type="button" onClick={() => makeCover(image)} disabled={imageBusy === image.id} title="Use as cover"><Star size={14}/></button>}<button type="button" onClick={() => removeExisting(image)} disabled={imageBusy === image.id} title="Remove photo">{imageBusy === image.id ? <Loader2 className="spin" size={14}/> : <Trash2 size={14}/>}</button></figcaption></figure>)}
        {previews.map((url, i) => <figure key={url} className="pending"><img src={url} alt=""/><span className="cover-badge muted-badge">New</span><figcaption><button type="button" onClick={() => setFiles((list) => list.filter((_, j) => j !== i))} title="Don't upload"><X size={14}/></button></figcaption></figure>)}
        {images.length + files.length < MAX_IMAGES && <label className="photo-add"><ImagePlus size={22}/><span>Add photos</span><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }}/></label>}
      </div>
      <small className="muted">The cover photo is shown first on cards and the program page. New photos upload when you save.</small>
    </fieldset>

    <fieldset><legend>{type === 'activity' ? 'Venue and what happens' : 'Itinerary stops'}</legend>
      {stops.map((stop, i) => <div className="stop-card" key={i}>
        {type === 'trip' && <div className="stop-head"><b>Stop {i + 1}</b>{stops.length > 1 && <button type="button" className="icon-button" onClick={() => setStops((list) => list.filter((_, j) => j !== i))} aria-label={`Remove stop ${i + 1}`}><Trash2 size={15}/></button>}</div>}
        {type === 'trip' && <label>Name<input required maxLength={200} value={stop.name ?? ''} onChange={(e) => setStop(i, { name: e.target.value })} placeholder="Walk through the Medina"/></label>}
        {type === 'trip' && <div className="four"><label>Day<input type="number" min={1} value={stop.dayNumber ?? 1} onChange={(e) => setStop(i, { dayNumber: Number(e.target.value) })}/></label><label>Start<input type="time" required value={stop.startTime ?? ''} onChange={(e) => setStop(i, { startTime: e.target.value })}/></label><label>End<input type="time" required value={stop.endTime ?? ''} onChange={(e) => setStop(i, { endTime: e.target.value })}/></label><label>Cost<input type="number" min={0} step="0.01" value={stop.expense ?? 0} onChange={(e) => setStop(i, { expense: Number(e.target.value) })}/></label></div>}
        <label>Place<input maxLength={200} value={stop.placeName ?? ''} onChange={(e) => setStop(i, { placeName: e.target.value })} placeholder="Meeting place or venue"/></label>
        <label>What happens here<textarea rows={2} maxLength={2000} value={stop.description ?? ''} onChange={(e) => setStop(i, { description: e.target.value })}/></label>
      </div>)}
      {type === 'trip' && <button type="button" className="secondary compact add-stop" onClick={() => setStops((list) => [...list, emptyStop(list[list.length - 1]?.dayNumber ?? 1)])}><Plus size={15}/> Add a stop</button>}
    </fieldset>

    <fieldset><legend>{type === 'activity' ? <>Location <small>address and map pin</small></> : <>Map <small>meeting point and route</small></>}</legend>
      <label>{type === 'activity' ? 'Address' : 'Meeting point label'}<input name="meetingPoint" maxLength={255} value={meetingLabel} onChange={(e) => setMeetingLabel(e.target.value)} placeholder="Bab El Bhar gate, Tunis"/></label>
      <ProgramMapPicker meeting={meetingPin} meetingLabel={meetingLabel} stops={type === 'activity' ? [] : routeStops} onMeetingChange={setMeetingPin} onStopsChange={setRouteStops} pinOnly={type === 'activity'}/>
    </fieldset>

    <fieldset><legend>Details travellers see</legend>
      <label>Highlights <small>one per line</small><textarea name="highlights" rows={3} defaultValue={joinLines(p?.highlights)} placeholder={'Taste 8 local dishes\nHidden rooftop at sunset'}/></label>
      <div className="two"><label>Included <small>one per line</small><textarea name="included" rows={3} defaultValue={joinLines(p?.included)} placeholder={'Local guide\nAll tastings'}/></label><label>Not included <small>one per line</small><textarea name="excluded" rows={3} defaultValue={joinLines(p?.excluded)} placeholder="Hotel pickup"/></label></div>
      <label>What to bring <small>one per line</small><textarea name="whatToBring" rows={2} defaultValue={joinLines(p?.whatToBring)} placeholder="Comfortable shoes"/></label>
      {type === 'trip' && <><label>Meeting instructions<textarea name="meetingInstructions" rows={3} required defaultValue={p?.meetingInstructions ?? ''} placeholder="Meet your guide 15 minutes early. Bring your passport and your booking receipt."/></label><label>Participant documents <small>one per line: title | https://document-url</small><textarea name="documents" rows={3} defaultValue={(p?.documents ?? []).map((doc) => `${doc.title} | ${doc.url}`).join('\n')} placeholder={'Packing list | https://example.com/packing-list.pdf\nTravel terms | https://example.com/terms.pdf'}/></label></>}
      <label>Cancellation policy<textarea name="cancellationPolicy" rows={2} maxLength={2000} defaultValue={p?.cancellationPolicy ?? ''} placeholder="Free cancellation up to 24 hours before."/></label>
      {type === 'trip' && <label>Refund policy <small>shown to participants before they leave the program</small><textarea name="refundPolicy" rows={3} maxLength={3000} defaultValue={p?.refundPolicy ?? ''} placeholder={'No refunds within 7 days of departure.\n50% refund before that.'}/></label>}
      <label>Booking or contact link<input name="bookingUrl" type="url" maxLength={500} defaultValue={p?.bookingUrl ?? ''} placeholder="https://"/></label>
    </fieldset>

    <label className="org-check"><input name="isPublished" type="checkbox" defaultChecked={p?.isPublished ?? false}/> Publish so travellers can discover it</label>
    {error && <p className="error">{error}</p>}
    <div className="editor-actions"><button className="primary" disabled={busy}>{busy ? <Loader2 className="spin" size={17}/> : <Plus size={17}/>}{busy ? 'Saving…' : editing ? 'Save changes' : type === 'activity' ? 'Create activity' : 'Create program'}</button>{onCancel && <button type="button" className="secondary compact" onClick={onCancel}>Cancel</button>}</div>
  </form>;
}
