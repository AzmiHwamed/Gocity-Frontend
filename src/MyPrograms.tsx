import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, FileText, History, MessageCircle, Receipt, Sparkles } from 'lucide-react';
import { api, apiError } from './api';
import { JoinButton, ProgramCard } from './OrganizationPortal';
import { viewerMoney } from './ProgramPayment';
import { CardSkeletons } from './Loading';
import { subscribeToProgramChats } from './realtime';
import type { OrganizationProgram } from './types';
import './organization.css';
import './program-cards.css';
import './favorites.css';
import './program-chat.css';

const me = (): { id?: number } | null => { try { return JSON.parse(localStorage.getItem('gocity_user') || 'null'); } catch { return null; } };

type When = 'upcoming' | 'past';
const TABS: { key: When; label: string; icon: typeof CalendarClock }[] = [
  { key: 'upcoming', label: 'Upcoming', icon: CalendarClock },
  { key: 'past', label: 'Past', icon: History },
];
const money = (amount: number, program: OrganizationProgram) => viewerMoney(amount, program);

/** GET /users/me/programs — the programs the traveller joined, upcoming or past. */
export function MyProgramsPage() {
  const [tab, setTab] = useState<When>('upcoming'); const [items, setItems] = useState<OrganizationProgram[] | null>(null); const [page, setPage] = useState(1); const [total, setTotal] = useState(0); const [error, setError] = useState(''); const [loadingMore, setLoadingMore] = useState(false);
  const load = (when: When, nextPage: number) => api.myPrograms(when, nextPage).then((r) => { setItems((current) => nextPage === 1 ? r.items : [...(current ?? []), ...r.items]); setTotal(r.meta.total); setPage(nextPage); }).catch((e) => { setError(apiError(e, 'Your programs could not be loaded.')); setItems((current) => current ?? []); });
  useEffect(() => { setItems(null); setError(''); load(tab, 1); }, [tab]);
  const more = async () => { setLoadingMore(true); await load(tab, page + 1); setLoadingMore(false); };
  // Leaving removes the program from this list straight away.
  // Unread badges stay live: one socket joins the chats of the programs on screen.
  const ids = (items ?? []).map((p) => p.id).join(',');
  useEffect(() => {
    if (!ids) return; const myId = me()?.id;
    return subscribeToProgramChats(ids.split(',').map(Number), { onMessage: (message) => { if (message.authorId === myId) return; setItems((current) => current?.map((p) => p.id === message.programId ? { ...p, unreadCount: (p.unreadCount ?? 0) + 1 } : p) ?? null); } });
  }, [ids]);
  const left = (id: number) => { setItems((current) => current?.filter((p) => p.id !== id) ?? null); setTotal((t) => Math.max(0, t - 1)); };
  return <section className="organization-page my-programs"><div className="topline"><div><p className="eyebrow">MY PROGRAMS</p><h1>Programs you’re part of.</h1><p className="muted">Local programs you joined. Browse more under <Link to="/programs">Local programs</Link>.</p></div></div>
    <div className="fav-tabs" role="tablist">{TABS.map(({ key, label, icon: Icon }) => <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}><Icon size={15}/> {label}{tab === key && items !== null && <b>{total}</b>}</button>)}</div>
    {error && <p className="error">{error}</p>}
    {items === null ? <CardSkeletons count={3} label="Loading your programs"/> : items.length ? <>
      <div className="public-program-grid">{items.map((program) => <ProgramCard key={program.id} program={program} footer={<>
        <div className="my-program-meta">{program.booking && <span><Receipt size={13}/>{program.booking.amountPaid > 0 ? `${money(program.booking.amountPaid, program)} paid${program.booking.amountDue > 0 ? ` · ${money(program.booking.amountDue, program)} due` : ''}` : 'Free'}{program.booking.joinedAt && ` · joined ${new Date(program.booking.joinedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`}</span>}</div>
        <Link className="chat-link" to={`/programs/${program.id}?tab=chat`}><MessageCircle size={15}/> Group chat{(program.unreadCount ?? 0) > 0 && <span className="unread-badge" aria-label={`${program.unreadCount} unread`}>{program.unreadCount! > 99 ? '99+' : program.unreadCount}</span>}</Link>
        {(program.documentCount ?? 0) > 0 && <Link className="chat-link" to={`/programs/${program.id}?tab=documents`}><FileText size={15}/> {program.documentCount} document{program.documentCount === 1 ? '' : 's'}</Link>}
        {tab === 'upcoming' && <JoinButton program={program} onChange={(joined) => { if (!joined) left(program.id); }}/>}
      </>}/>)}</div>
      {items.length < total && <button type="button" className="secondary compact load-more" onClick={more} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Show more'}</button>}
    </> : <div className="empty"><div className="empty-icon"><Sparkles/></div><h2>{tab === 'upcoming' ? 'No upcoming programs yet.' : 'No past programs yet.'}</h2>{tab === 'upcoming' && <><p>Join a local program and it will show up here.</p><Link className="primary compact" to="/programs">Browse local programs</Link></>}</div>}
  </section>;
}
