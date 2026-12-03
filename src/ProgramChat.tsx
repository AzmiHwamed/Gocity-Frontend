import { FormEvent, KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ImagePlus, MessageCircle, Send, ShieldCheck, Trash2, WifiOff, X } from 'lucide-react';
import { api, apiError, assetUrl } from './api';
import { subscribeToProgramChats } from './realtime';
import type { OrganizationProgram, ProgramChatMessage, User } from './types';
import './program-chat.css';

const MAX_LENGTH = 2000;
const dayKey = (iso: string) => new Date(iso).toDateString();
const dayLabel = (iso: string) => {
  const d = new Date(iso); const today = new Date(); const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) });
};
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const displayName = (m: ProgramChatMessage) => m.isOrganizer ? m.author?.organizationName || `${m.author?.firstName ?? ''} ${m.author?.lastName ?? ''}`.trim() || 'Organizer' : `${m.author?.firstName ?? ''} ${m.author?.lastName ?? ''}`.trim() || 'Participant';
const initials = (m: ProgramChatMessage) => displayName(m).split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

/**
 * Group chat for one program. It stays mounted while the program page shows another tab
 * (`active` false) so the unread badge keeps counting live.
 */
export function ProgramChat({ program, me, active, onUnreadChange, onRemoved }: { program: OrganizationProgram; me: User | null; active: boolean; onUnreadChange?: (count: number) => void; onRemoved?: () => void }) {
  const [messages, setMessages] = useState<ProgramChatMessage[] | null>(null); const [hasMore, setHasMore] = useState(false); const [loadingOlder, setLoadingOlder] = useState(false);
  const [text, setText] = useState(''); const [photo, setPhoto] = useState<File | null>(null); const [sending, setSending] = useState(false); const [error, setError] = useState(''); const [connected, setConnected] = useState(true); const [unread, setUnread] = useState(0);
  const list = useRef<HTMLDivElement>(null); const fileInput = useRef<HTMLInputElement>(null); const restore = useRef<{ height: number; top: number } | null>(null); const stick = useRef(true); const activeRef = useRef(active); const unreadRef = useRef(0);
  const isOrganizer = me?.id === program.organizationId;
  activeRef.current = active;

  const report = (count: number) => { unreadRef.current = count; setUnread(count); onUnreadChange?.(count); };
  const markRead = (messageId?: number) => api.markProgramChatRead(program.id, messageId).then((r) => report(r.unreadCount)).catch(() => {});
  const add = (message: ProgramChatMessage) => setMessages((current) => current?.some((m) => m.id === message.id) ? current : [...(current ?? []), message]);

  useEffect(() => {
    setMessages(null); setError('');
    api.programChat(program.id).then((page) => { setMessages(page.items); setHasMore(page.hasMore); }).catch((e) => { setError(apiError(e, 'The chat could not be loaded.')); setMessages([]); });
    api.programChatUnread(program.id).then((r) => report(r.unreadCount)).catch(() => {});
    return subscribeToProgramChats([program.id], {
      onMessage: (message) => {
        if (message.programId !== program.id) return;
        add(message);
        if (message.authorId === me?.id) return;
        if (activeRef.current && document.visibilityState === 'visible') markRead(message.id);
        else report(unreadRef.current + 1);
      },
      onDeleted: ({ id }) => setMessages((current) => current?.filter((m) => m.id !== id) ?? null),
      onRemoved: () => onRemoved?.(),
      onStatus: setConnected,
    });
  }, [program.id, me?.id]);

  // Opening the tab (or coming back to the browser tab) reads everything.
  useEffect(() => { if (active && messages?.length && unread) markRead(messages[messages.length - 1].id); }, [active, messages?.length, unread]);
  useEffect(() => { const onVisible = () => { if (document.visibilityState === 'visible' && activeRef.current) markRead(); }; document.addEventListener('visibilitychange', onVisible); return () => document.removeEventListener('visibilitychange', onVisible); }, [program.id]);

  // Keep the view pinned to the newest message, unless the reader scrolled up; after loading older messages keep their place.
  useLayoutEffect(() => {
    const el = list.current; if (!el) return;
    if (restore.current) { el.scrollTop = el.scrollHeight - restore.current.height + restore.current.top; restore.current = null; return; }
    if (stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, active]);

  const loadOlder = async () => {
    const el = list.current; if (!el || !messages?.length || !hasMore || loadingOlder) return;
    setLoadingOlder(true);
    try { const page = await api.programChat(program.id, messages[0].id); restore.current = { height: el.scrollHeight, top: el.scrollTop }; setMessages((current) => [...page.items, ...(current ?? [])]); setHasMore(page.hasMore); }
    catch (e) { setError(apiError(e, 'Older messages could not be loaded.')); } finally { setLoadingOlder(false); }
  };
  const onScroll = () => { const el = list.current; if (!el) return; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; if (el.scrollTop < 60) loadOlder(); };

  const send = async (event?: FormEvent) => {
    event?.preventDefault(); const content = text.trim(); if ((!content && !photo) || sending) return;
    setSending(true); setError('');
    try { const message = await api.sendProgramChat(program.id, content, photo ?? undefined); stick.current = true; add(message); setText(''); setPhoto(null); report(0); }
    catch (e) { setError(apiError(e, 'Your message could not be sent.')); } finally { setSending(false); }
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
  const remove = async (message: ProgramChatMessage) => { if (!confirm('Delete this message for everyone?')) return; try { await api.deleteProgramChat(program.id, message.id); setMessages((current) => current?.filter((m) => m.id !== message.id) ?? null); } catch (e) { setError(apiError(e)); } };

  return <section className="program-chat" hidden={!active} aria-label="Group chat">
    <header className="program-chat-head"><div><p className="eyebrow">GROUP CHAT</p><h2>{program.title}</h2><small>The organizer and everyone taking part</small></div>{!connected && <span className="chat-offline"><WifiOff size={14}/> Reconnecting…</span>}</header>
    <div className="program-chat-list" ref={list} onScroll={onScroll}>
      {loadingOlder && <p className="chat-note">Loading older messages…</p>}
      {messages && !hasMore && messages.length > 0 && <p className="chat-note">This is the start of the conversation.</p>}
      {messages === null ? <p className="chat-note">Loading messages…</p> : messages.length ? messages.map((message, index) => {
        const mine = message.authorId === me?.id; const newDay = index === 0 || dayKey(messages[index - 1].createdAt) !== dayKey(message.createdAt);
        const grouped = !newDay && messages[index - 1].authorId === message.authorId;
        return <div key={message.id}>
          {newDay && <div className="chat-day"><span>{dayLabel(message.createdAt)}</span></div>}
          <article className={`chat-message${mine ? ' mine' : ''}${grouped ? ' grouped' : ''}${message.isOrganizer ? ' organizer' : ''}`}>
            {!mine && <span className="chat-avatar" aria-hidden="true">{grouped ? null : message.author?.avatarUrl ? <img src={assetUrl(message.author.avatarUrl)} alt=""/> : initials(message)}</span>}
            <div className="chat-bubble">
              {!grouped && <p className="chat-author">{mine ? 'You' : displayName(message)}{message.isOrganizer && <b className="organizer-badge"><ShieldCheck size={11}/> Organizer</b>}</p>}
              {message.image && <a href={assetUrl(message.image.url)} target="_blank" rel="noreferrer"><img className="chat-photo" src={assetUrl(message.image.url)} alt="Shared photo"/></a>}
              {message.content && <p className="chat-text">{message.content}</p>}
              <time dateTime={message.createdAt}>{time(message.createdAt)}</time>
            </div>
            {(mine || isOrganizer) && <button type="button" className="chat-delete" onClick={() => remove(message)} aria-label="Delete message" title="Delete message"><Trash2 size={13}/></button>}
          </article>
        </div>;
      }) : <div className="chat-empty"><MessageCircle size={26}/><b>No messages yet.</b><p>Say hello to the group{isOrganizer ? ' and share the practical details.' : '.'}</p></div>}
    </div>
    {error && <p className="error chat-error">{error}</p>}
    <form className="program-chat-composer" onSubmit={send}>
      {photo && <span className="chat-attachment"><ImagePlus size={13}/>{photo.name}<button type="button" onClick={() => setPhoto(null)} aria-label="Remove photo"><X size={13}/></button></span>}
      <div className="composer-row">
        <button type="button" className="chat-icon" onClick={() => fileInput.current?.click()} aria-label="Add a photo" title="Add a photo"><ImagePlus size={18}/></button>
        <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => { setPhoto(e.target.files?.[0] ?? null); e.target.value = ''; }}/>
        <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, MAX_LENGTH))} onKeyDown={onKey} placeholder="Write to the group…" rows={1} aria-label="Message"/>
        <button type="submit" className="primary chat-send" disabled={sending || (!text.trim() && !photo)} aria-label="Send"><Send size={16}/></button>
      </div>
      {text.length > MAX_LENGTH - 200 && <small className="chat-count">{text.length} / {MAX_LENGTH}</small>}
    </form>
  </section>;
}
