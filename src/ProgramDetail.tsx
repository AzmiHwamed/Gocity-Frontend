import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Ban, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, ExternalLink, FileText, Gauge, Info, Languages, MapPin, MessageCircle, Package, Pencil, ShieldCheck, Sparkles, Tag, Users, X } from 'lucide-react';
import { api, apiError, assetUrl } from './api';
import { FavoriteButton, useFavoriteIds } from './Favorites';
import { AddToTripButton, JoinButton, ProgramCard, activityDuration, isActivity, organizationName, programDates, programPrice, programStops } from './OrganizationPortal';
import type { OrganizationProgram, User } from './types';
import './program-detail.css';
import './program-chat.css';
import { ProgramChat } from './ProgramChat';
import { viewerMoney } from './ProgramPayment';
import { ProgramDocumentsList, ProgramDocumentsManager } from './ProgramDocuments';
import './program-cards.css';
import { ProgramRouteMap, meetingPinOf } from './ProgramMap';

const currentUser = (): User | null => { try { return JSON.parse(localStorage.getItem('gocity_user') || 'null'); } catch { return null; } };
const label = (value?: string | null) => (value ? value[0].toUpperCase() + value.slice(1) : '');

/** Big photo with thumbnails; Escape closes the full-screen view and the arrow keys move through photos. */
function Gallery({ program }: { program: OrganizationProgram }) {
  const images = program.images ?? []; const [index, setIndex] = useState(0); const [open, setOpen] = useState(false);
  const go = (step: number) => setIndex((i) => (i + step + images.length) % images.length);
  useEffect(() => { if (!open) return; const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }; window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, [open, images.length]);
  if (!images.length) return <div className="program-hero-placeholder"><Sparkles size={40}/></div>;
  const current = images[Math.min(index, images.length - 1)];
  return <div className="program-gallery-main">
    <button type="button" className="gallery-stage" onClick={() => setOpen(true)} aria-label="Open photo full screen"><img src={assetUrl(current.url)} alt={`${program.title}, photo ${index + 1} of ${images.length}`}/></button>
    {images.length > 1 && <><button type="button" className="carousel-nav prev" onClick={() => go(-1)} aria-label="Previous photo"><ChevronLeft size={20}/></button><button type="button" className="carousel-nav next" onClick={() => go(1)} aria-label="Next photo"><ChevronRight size={20}/></button><span className="photo-count">{index + 1} / {images.length}</span></>}
    {images.length > 1 && <div className="gallery-thumbs">{images.map((image, i) => <button type="button" key={image.id} className={i === index ? 'active' : ''} onClick={() => setIndex(i)} aria-label={`Show photo ${i + 1}`}><img src={assetUrl(image.url)} alt=""/></button>)}</div>}
    {open && <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setOpen(false)}><button type="button" className="lightbox-close" aria-label="Close"><X size={22}/></button><img src={assetUrl(current.url)} alt="" onClick={(e) => e.stopPropagation()}/>{images.length > 1 && <><button type="button" className="carousel-nav prev" onClick={(e) => { e.stopPropagation(); go(-1); }} aria-label="Previous photo"><ChevronLeft size={24}/></button><button type="button" className="carousel-nav next" onClick={(e) => { e.stopPropagation(); go(1); }} aria-label="Next photo"><ChevronRight size={24}/></button></>}</div>}
  </div>;
}

const List = ({ title, items, icon }: { title: string; items?: string[] | null; icon: React.ReactNode }) => items?.length ? <div className="detail-list"><h3>{title}</h3><ul>{items.map((item) => <li key={item}>{icon}<span>{item}</span></li>)}</ul></div> : null;

export function ProgramDetail() {
  // App mounts this page outside <Routes>, so useParams() is empty there; read the id from the URL as well.
  const params = useParams(); const { pathname, search } = useLocation(); const navigate = useNavigate();
  const requested = new URLSearchParams(search).get('tab'); const requestedTab = requested === 'chat' || requested === 'documents' ? requested : 'overview'; const [unread, setUnread] = useState(0); const [syncKey, setSyncKey] = useState(0);
  const setTab = (next: 'overview' | 'chat' | 'documents') => navigate({ pathname, search: next === 'overview' ? '' : `?tab=${next}` }, { replace: true }); const id = params.id ?? pathname.match(/\/programs\/(\d+)/)?.[1] ?? ''; const [program, setProgram] = useState<OrganizationProgram | null>(null); const [error, setError] = useState('');
  const saved = useFavoriteIds('program', [id]); const me = useMemo(currentUser, []);
  useEffect(() => { setProgram(null); setError(''); window.scrollTo({ top: 0 }); api.program(id).then(setProgram).catch((e) => setError(apiError(e, 'This program is no longer available.'))); }, [id]);
  if (error) return <section className="program-detail empty"><h2>Program unavailable</h2><p>{error}</p><Link className="primary compact" to="/programs">Back to programs</Link></section>;
  if (!program) return <section className="program-detail"><div className="detail-skeleton"/><div className="detail-skeleton short"/></section>;
  const entries = programStops(program); const org = organizationName(program); const price = programPrice(program); const isOwner = me?.id === program.organizationId;
  // A single activity has no group chat or documents: travellers add it to a trip instead of joining.
  const activity = isActivity(program); const tab = activity ? 'overview' : requestedTab;
  const days = entries.reduce<Record<number, typeof entries>>((groups, entry, i) => { const d = entry.dayNumber ?? i + 1; (groups[d] ??= []).push(entry); return groups; }, {});
  const facts = activity ? [
    price && { icon: <Tag size={16}/>, label: 'Price', value: `${price} per person` },
    activityDuration(program) && { icon: <Clock3 size={16}/>, label: 'Duration', value: activityDuration(program)! },
    { icon: <CalendarDays size={16}/>, label: 'When', value: 'Any day of your trip' },
    (program.city || program.destination) && { icon: <MapPin size={16}/>, label: 'City', value: (program.city || program.destination)! },
    program.meetingPoint && { icon: <MapPin size={16}/>, label: 'Address', value: program.meetingPoint },
    program.maxGroupSize && { icon: <Users size={16}/>, label: 'Group size', value: `Up to ${program.maxGroupSize}` },
    program.languages?.length && { icon: <Languages size={16}/>, label: 'Languages', value: program.languages.join(', ') },
    program.difficulty && { icon: <Gauge size={16}/>, label: 'Difficulty', value: label(program.difficulty) },
  ].filter(Boolean) as { icon: React.ReactNode; label: string; value: string }[] : [
    price && { icon: <Tag size={16}/>, label: 'Price', value: `${price} per person` },
    { icon: <CalendarDays size={16}/>, label: 'Duration', value: `${program.durationDays} day${program.durationDays === 1 ? '' : 's'}` },
    programDates(program) && { icon: <CalendarDays size={16}/>, label: 'Dates', value: programDates(program)! },
    program.maxGroupSize && { icon: <Users size={16}/>, label: 'Group size', value: `Up to ${program.maxGroupSize}` },
    program.languages?.length && { icon: <Languages size={16}/>, label: 'Languages', value: program.languages.join(', ') },
    program.difficulty && { icon: <Gauge size={16}/>, label: 'Difficulty', value: label(program.difficulty) },
    { icon: <MapPin size={16}/>, label: 'Destination', value: program.destination || 'Flexible' },
  ].filter(Boolean) as { icon: React.ReactNode; label: string; value: string }[];
  const back = isOwner ? '/organization' : '/programs'; const isMember = !activity && (isOwner || !!program.isParticipating);
  // Joining or leaving updates the program, so the count, the chat and the other Join button agree.
  const participationChanged = (joined: boolean, fromChatPrompt = false) => { setProgram((p) => p && { ...p, isParticipating: joined, participantCount: Math.max(0, (p.participantCount ?? 0) + (joined ? 1 : -1)) }); if (fromChatPrompt) setSyncKey((k) => k + 1); if (!joined) setUnread(0); };
  return <section className="program-detail"><Link className="back-link" to={back}><ArrowLeft size={16}/> {isOwner ? 'Program studio' : 'All programs'}</Link>
    {isOwner && <div className="owner-banner"><span>{program.isPublished ? `This is how travellers see your ${activity ? 'activity' : 'program'}.` : `Draft: only you can see this ${activity ? 'activity' : 'program'} until you publish it.`}</span><Link className="secondary compact" to="/organization"><Pencil size={15}/> Edit in studio</Link></div>}
    <div className="program-hero"><Gallery program={program}/><div className="program-hero-copy"><p className="eyebrow">BY {org.toUpperCase()}{program.category ? ` · ${program.category.toUpperCase()}` : ''}</p><h1>{program.title}</h1><div className="program-facts">{activity ? <><span><MapPin size={15}/>{program.meetingPoint || entries[0]?.placeName || program.destination || 'Flexible location'}</span>{activityDuration(program) && <span><Clock3 size={15}/>{activityDuration(program)}</span>}<span><Sparkles size={15}/>Single activity</span></> : <><span><MapPin size={15}/>{program.destination || 'Flexible location'}</span><span><CalendarDays size={15}/>{program.durationDays} day{program.durationDays === 1 ? '' : 's'}</span><span><Sparkles size={15}/>Full program · {entries.length} stop{entries.length === 1 ? '' : 's'}</span><span><Users size={15}/>{program.participantCount ?? 0} participant{program.participantCount === 1 ? '' : 's'}</span></>}</div>{price && <p className="hero-price">{activity ? '' : 'from '}<b>{price}</b> per person</p>}<FavoriteButton type="program" targetId={program.id} title={program.title} initial={saved.has(String(program.id))} label/></div></div>
    {!activity && <div className="program-tabs" role="tablist"><button type="button" role="tab" aria-selected={tab === 'overview'} className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}><Info size={15}/> Overview</button><button type="button" role="tab" aria-selected={tab === 'chat'} className={tab === 'chat' ? 'active' : ''} onClick={() => setTab('chat')}><MessageCircle size={15}/> Group chat{isMember && unread > 0 && <span className="unread-badge" aria-label={`${unread} unread`}>{unread > 99 ? '99+' : unread}</span>}</button><button type="button" role="tab" aria-selected={tab === 'documents'} className={tab === 'documents' ? 'active' : ''} onClick={() => setTab('documents')}><FileText size={15}/> Documents{(program.documentCount ?? 0) > 0 && <span className="tab-count">{program.documentCount}</span>}</button></div>}
    {tab === 'documents' && (isOwner ? <section className="program-documents"><header><div><p className="eyebrow">DOCUMENTS</p><h2>Files for your participants</h2></div></header><ProgramDocumentsManager program={program} onCountChange={(documentCount) => setProgram((p) => p && { ...p, documentCount })}/></section> : <ProgramDocumentsList program={program} isMember={isMember}/>)}
    {isMember ? <ProgramChat key={`chat-${program.id}`} program={program} me={me} active={tab === 'chat'} onUnreadChange={setUnread} onRemoved={() => participationChanged(false)}/> : tab === 'chat' && <div className="chat-join-prompt"><MessageCircle size={28}/><h3>Join to chat with the group</h3><p>The group chat is for the organizer and everyone taking part in “{program.title}”.</p><JoinButton key={`prompt-${program.participantCount}`} program={program} onChange={(joined) => participationChanged(joined, true)}/></div>}
    {tab === 'overview' && <><div className="program-detail-grid"><article>
      {program.description && <section className="detail-section"><p className="eyebrow">ABOUT</p><p className="detail-description">{program.description}</p></section>}
      {program.highlights?.length ? <section className="detail-section"><p className="eyebrow">HIGHLIGHTS</p><ul className="highlights">{program.highlights.map((h) => <li key={h}><Sparkles size={15}/>{h}</li>)}</ul></section> : null}
      <section className="detail-section"><p className="eyebrow">{activity ? 'THE PLAN' : 'DAY BY DAY'}</p><h2>{activity ? 'What you’ll do' : 'Your program'}</h2><div className="program-timeline">{Object.entries(days).map(([day, stops]) => <div key={day}>{program.programType === 'trip' && <h4 className="day-label">Day {day}</h4>}{stops.map((entry, index) => <div className="program-entry" key={`${entry.name}-${index}`}><b>{activity ? activityDuration(program) ?? '' : entry.startTime ? entry.startTime.slice(0, 5) : `STOP ${index + 1}`}</b><div><h3>{entry.name || 'Planned activity'}</h3>{entry.description && <p>{entry.description}</p>}<small>{entry.placeName && <><MapPin size={14}/>{entry.placeName}</>}{!activity && entry.startTime && <><Clock3 size={14}/>{entry.startTime.slice(0, 5)}{entry.endTime ? `–${entry.endTime.slice(0, 5)}` : ''}</>}{entry.expense ? <><Tag size={14}/>{new Intl.NumberFormat('en', { style: 'currency', currency: program.currency || 'EUR' }).format(entry.expense)}</> : null}</small></div></div>)}</div>)}</div></section>
      {(meetingPinOf(program) || program.itineraryStops?.length) ? <section className="detail-section"><p className="eyebrow">ON THE MAP</p><h2>{activity ? 'Location' : program.itineraryStops?.length ? 'Meeting point and route' : 'Meeting point'}</h2><ProgramRouteMap program={program}/></section> : null}
      {program.accommodationGroups?.length ? <section className="detail-section"><p className="eyebrow">ACCOMMODATION</p><h2>Choose your options when you join</h2>{program.accommodationGroups.map((g) => <div key={g.id} className="room-group"><h3>{g.name} <small>{g.required ? 'choose one' : 'optional'}</small></h3><ul className="room-list">{g.options.map((a) => <li key={a.id}><div><b>{a.name}</b>{a.description && <small>{a.description}</small>}</div><span>{a.fee > 0 ? `+ ${viewerMoney(a.fee, program)}` : 'Included'}{a.spotsLeft === 0 ? <em>Fully booked</em> : a.spotsLeft != null ? <em>{a.spotsLeft} left</em> : null}</span></li>)}</ul></div>)}</section> : null}
      {(program.included?.length || program.excluded?.length) ? <section className="detail-section two-lists"><List title="What’s included" items={program.included} icon={<Check size={15} className="ok"/>}/><List title="Not included" items={program.excluded} icon={<Ban size={15} className="no"/>}/></section> : null}
      {program.whatToBring?.length ? <section className="detail-section"><List title="What to bring" items={program.whatToBring} icon={<Package size={15}/>}/></section> : null}
      {(program.meetingPoint || program.cancellationPolicy || program.refundPolicy) && <section className="detail-section practical">{program.meetingPoint && <div><h3>{activity ? 'Location' : 'Meeting point'}</h3><p><MapPin size={15}/>{program.meetingPoint}</p><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(meetingPinOf(program) ? `${program.meetingLatitude},${program.meetingLongitude}` : program.meetingPoint)}`} target="_blank" rel="noreferrer">Open in Google Maps <ExternalLink size={13}/></a></div>}{program.cancellationPolicy && <div><h3>Cancellation</h3><p><ShieldCheck size={15}/>{program.cancellationPolicy}</p></div>}{program.refundPolicy && <div><h3>Refund policy</h3><p className="refund-text"><ShieldCheck size={15}/>{program.refundPolicy}</p></div>}</section>}
    </article>
    <aside><div className="facts-card">{facts.map((f) => <div key={f.label}>{f.icon}<span><small>{f.label}</small><b>{f.value}</b></span></div>)}</div>
      {!isOwner && (activity ? <div className="add-to-plan"><p className="eyebrow">ADD TO YOUR TRIP</p><p className="muted add-to-plan-hint">Pick one of your trips{program.city || program.destination ? ` to ${program.city || program.destination}` : ''}, the day and the start time: it becomes a stop in that trip.</p><AddToTripButton program={program}/></div> : <div className="add-to-plan"><p className="eyebrow">PARTICIPATE</p><JoinButton key={`${program.id}-${syncKey}`} program={program} onChange={(joined) => participationChanged(joined)}/></div>)}
      {program.bookingUrl && <a className="secondary compact booking-link" href={program.bookingUrl} target="_blank" rel="noreferrer">Book or contact the partner <ExternalLink size={14}/></a>}
      <div className="partner-card"><p className="eyebrow">LOCAL PARTNER</p><div className="partner-head">{program.organization?.avatar?.url ? <img src={assetUrl(program.organization.avatar.url)} alt=""/> : <span className="partner-mark">{org.slice(0, 2).toUpperCase()}</span>}<div><h2>{org}</h2>{program.organization?.organizationLocationName && <small><MapPin size={13}/>{program.organization.organizationLocationName}</small>}</div></div><p>{program.organization?.organizationDescription || 'A trusted local organization sharing experiences for better trips.'}</p></div>
    </aside></div>
    {program.moreFromOrganization?.length ? <section className="more-programs"><p className="eyebrow">MORE FROM {org.toUpperCase()}</p><div className="public-program-grid">{program.moreFromOrganization.map((p) => <ProgramCard key={p.id} program={{ ...p, organization: program.organization }}/>)}</div></section> : null}</>}
  </section>;
}
