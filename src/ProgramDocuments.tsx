import { DragEvent, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Eye, File as FileIcon, FileImage, FileSpreadsheet, FileText, Globe2, GripVertical, Lock, Presentation, Trash2, UploadCloud, Users } from 'lucide-react';
import { api, apiError } from './api';
import type { OrganizationProgram, ProgramDocument, ProgramDocumentVisibility } from './types';
import './program-documents.css';

const MAX_MB = 20;
// Same list as the API (document-file-type.ts); the server also checks each file's content.
const ALLOWED = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'txt', 'zip', 'jpg', 'jpeg', 'png', 'webp'];
const ALLOWED_LABEL = 'PDF, Word, Excel, CSV, PowerPoint, OpenDocument, RTF, TXT, ZIP or images (JPG, PNG, WebP)';
const INLINE = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'txt', 'csv'];

export const documentSize = (bytes: number) => bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
const documentDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
function DocIcon({ ext }: { ext: string }) {
  const kind = ['xls', 'xlsx', 'csv', 'ods'].includes(ext) ? 'sheet' : ['ppt', 'pptx', 'odp'].includes(ext) ? 'slides' : ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? 'image' : ['pdf', 'doc', 'docx', 'odt', 'rtf', 'txt'].includes(ext) ? 'text' : 'other';
  const Icon = { sheet: FileSpreadsheet, slides: Presentation, image: FileImage, text: FileText, other: FileIcon }[kind];
  return <span className={`doc-icon ${kind}`} aria-hidden="true"><Icon size={18}/><small>{ext.toUpperCase()}</small></span>;
}

/** Opens (PDF, images, text) or downloads (Office) a document. The file is fetched with the user's token. */
async function openDocument(doc: ProgramDocument, download: boolean) {
  // Open the tab before the request so the browser doesn't treat it as a pop-up.
  const tab = !download && INLINE.includes(doc.extension) ? window.open('', '_blank') : null;
  try {
    const blob = await api.programDocumentFile(doc.programId, doc.id);
    const url = URL.createObjectURL(blob);
    if (tab) tab.location.href = url;
    else { const a = document.createElement('a'); a.href = url; a.download = `${doc.title}.${doc.extension}`; document.body.appendChild(a); a.click(); a.remove(); }
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    tab?.close();
    throw error;
  }
}

/** The documents section of a program page. Participants-only documents are locked for non-participants. */
export function ProgramDocumentsList({ program, isMember }: { program: OrganizationProgram; isMember: boolean }) {
  const [docs, setDocs] = useState<ProgramDocument[] | null>(null); const [error, setError] = useState(''); const [busy, setBusy] = useState<number | null>(null);
  useEffect(() => { setDocs(null); api.programDocuments(program.id).then(setDocs).catch((e) => { setError(apiError(e, 'Documents could not be loaded.')); setDocs([]); }); }, [program.id, isMember]);
  const open = async (doc: ProgramDocument, download: boolean) => { setBusy(doc.id); setError(''); try { await openDocument(doc, download); } catch (e) { setError(apiError(e, 'This document could not be opened.')); } finally { setBusy(null); } };
  const locked = docs?.filter((d) => d.locked).length ?? 0;
  return <section className="program-documents" aria-label="Documents">
    <header><div><p className="eyebrow">DOCUMENTS</p><h2>Everything you need for the day</h2></div></header>
    {error && <p className="error">{error}</p>}
    {docs === null ? <p className="muted">Loading documents…</p> : docs.length ? <ul className="doc-list">{docs.map((doc) => <li key={doc.id} className={doc.locked ? 'locked' : ''}>
      <DocIcon ext={doc.extension}/>
      <div className="doc-main"><b>{doc.title}</b>{doc.description && <p>{doc.description}</p>}<small>{doc.category && <span className="doc-chip">{doc.category}</span>}{documentSize(doc.size)} · {documentDate(doc.createdAt)}{doc.visibility === 'public' && <span className="doc-chip public"><Globe2 size={11}/> Public</span>}</small></div>
      {doc.locked ? <span className="doc-locked"><Lock size={14}/> Join to see</span> : <div className="doc-actions">{INLINE.includes(doc.extension) && <button type="button" className="secondary compact" disabled={busy === doc.id} onClick={() => open(doc, false)}><Eye size={15}/> Open</button>}<button type="button" className="secondary compact" disabled={busy === doc.id} onClick={() => open(doc, true)}><Download size={15}/> Download</button></div>}
    </li>)}</ul> : <p className="muted doc-empty">The organizer hasn’t added any documents yet.</p>}
    {!isMember && locked > 0 && <p className="doc-hint"><Lock size={14}/> {locked} document{locked === 1 ? ' is' : 's are'} only for participants. Join the program to open {locked === 1 ? 'it' : 'them'}.</p>}
  </section>;
}

type Upload = { key: string; name: string; progress: number; error?: string };

/** Organizer tool: drag-and-drop upload with progress, rename, category, visibility, reorder and delete. */
export function ProgramDocumentsManager({ program, onCountChange }: { program: OrganizationProgram; onCountChange?: (count: number) => void }) {
  const [docs, setDocs] = useState<ProgramDocument[] | null>(null); const [error, setError] = useState(''); const [uploads, setUploads] = useState<Upload[]>([]); const [visibility, setVisibility] = useState<ProgramDocumentVisibility>('participants'); const [category, setCategory] = useState(''); const [dragOver, setDragOver] = useState(false); const [dragging, setDragging] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // Kept in a ref too, so sequential uploads append to the latest list without updating the parent mid-render.
  const docsRef = useRef<ProgramDocument[]>([]);
  const show = (list: ProgramDocument[]) => { docsRef.current = list; setDocs(list); onCountChange?.(list.length); };
  useEffect(() => { api.programDocuments(program.id).then(show).catch((e) => { setError(apiError(e, 'Documents could not be loaded.')); setDocs([]); }); }, [program.id]);

  const addFiles = async (files: File[]) => {
    setError('');
    const queue = files.map((file, i) => { const ext = file.name.split('.').pop()?.toLowerCase() ?? ''; const problem = !ALLOWED.includes(ext) ? `Not supported. Use ${ALLOWED_LABEL}` : file.size > MAX_MB * 1024 * 1024 ? `Larger than ${MAX_MB} MB` : undefined; return { key: `${Date.now()}-${i}-${file.name}`, name: file.name, progress: 0, error: problem, file }; });
    setUploads((current) => [...current, ...queue.map(({ file: _f, ...u }) => u)]);
    for (const item of queue.filter((q) => !q.error)) {
      try {
        const [doc] = await api.uploadProgramDocument(program.id, item.file, { visibility, category: category.trim() || undefined }, (progress) => setUploads((current) => current.map((u) => u.key === item.key ? { ...u, progress } : u)));
        docsRef.current = [...docsRef.current, doc]; show(docsRef.current);
        setUploads((current) => current.filter((u) => u.key !== item.key));
      } catch (e) { setUploads((current) => current.map((u) => u.key === item.key ? { ...u, error: apiError(e, 'Upload failed') } : u)); }
    }
  };
  const onDrop = (e: DragEvent) => { e.preventDefault(); setDragOver(false); if (e.dataTransfer.files.length) addFiles([...e.dataTransfer.files]); };

  const save = async (doc: ProgramDocument, input: Partial<Pick<ProgramDocument, 'title' | 'category' | 'visibility'>>) => {
    if (input.title !== undefined && !input.title.trim()) return; setError('');
    try { const updated = await api.updateProgramDocument(program.id, doc.id, input); show(docsRef.current.map((d) => d.id === doc.id ? updated : d)); } catch (e) { setError(apiError(e)); }
  };
  const reorder = async (from: number, to: number) => {
    if (!docs || from === to || to < 0 || to >= docs.length) return;
    const next = [...docs]; const [moved] = next.splice(from, 1); next.splice(to, 0, moved); docsRef.current = next; setDocs(next);
    try { show(await api.reorderProgramDocuments(program.id, next.map((d) => d.id))); } catch (e) { setError(apiError(e)); show(docs); }
  };
  const remove = async (doc: ProgramDocument) => { if (!confirm(`Delete “${doc.title}”? Participants will no longer see it.`)) return; try { await api.deleteProgramDocument(program.id, doc.id); show((docs ?? []).filter((d) => d.id !== doc.id)); } catch (e) { setError(apiError(e)); } };
  const open = async (doc: ProgramDocument) => { try { await openDocument(doc, !INLINE.includes(doc.extension)); } catch (e) { setError(apiError(e)); } };

  return <section className="doc-manager" aria-label="Manage documents">
    <div className="doc-upload-options"><label>New uploads are visible to<select value={visibility} onChange={(e) => setVisibility(e.target.value as ProgramDocumentVisibility)}><option value="participants">Participants only</option><option value="public">Everyone (public)</option></select></label><label>Category <small>optional</small><input value={category} onChange={(e) => setCategory(e.target.value.slice(0, 60))} placeholder="e.g. Packing list"/></label></div>
    <div className={`doc-dropzone${dragOver ? ' over' : ''}`} role="button" tabIndex={0} onClick={() => input.current?.click()} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.current?.click(); } }} onDragOver={(e) => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)} onDrop={onDrop}>
      <UploadCloud size={24}/><b>Drop files here or click to choose</b><small>{ALLOWED_LABEL} · up to {MAX_MB} MB each</small>
      <input ref={input} type="file" multiple hidden accept={ALLOWED.map((e) => `.${e}`).join(',')} onChange={(e) => { if (e.target.files?.length) addFiles([...e.target.files]); e.target.value = ''; }}/>
    </div>
    {uploads.length > 0 && <ul className="doc-uploads">{uploads.map((u) => <li key={u.key} className={u.error ? 'failed' : ''}><span>{u.name}</span>{u.error ? <><small>{u.error}</small><button type="button" onClick={() => setUploads((c) => c.filter((x) => x.key !== u.key))}>Dismiss</button></> : <progress max={100} value={u.progress} aria-label={`Uploading ${u.name}`}/>}</li>)}</ul>}
    {error && <p className="error">{error}</p>}
    {docs === null ? <p className="muted">Loading documents…</p> : docs.length ? <ul className="doc-list editable">{docs.map((doc, index) => <li key={doc.id} draggable onDragStart={() => setDragging(index)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); if (dragging !== null) reorder(dragging, index); setDragging(null); }} className={dragging === index ? 'dragging' : ''}>
      <span className="doc-grip" title="Drag to reorder"><GripVertical size={16}/></span>
      <DocIcon ext={doc.extension}/>
      <div className="doc-main">
        <input className="doc-title-input" defaultValue={doc.title} aria-label="Title" maxLength={200} onBlur={(e) => e.target.value.trim() !== doc.title && save(doc, { title: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}/>
        <small><input className="doc-category-input" defaultValue={doc.category ?? ''} placeholder="Add a category" aria-label="Category" maxLength={60} onBlur={(e) => (e.target.value.trim() || null) !== doc.category && save(doc, { category: e.target.value.trim() || null })}/>{documentSize(doc.size)} · {documentDate(doc.createdAt)}</small>
      </div>
      <div className="doc-actions">
        <button type="button" className={`doc-visibility ${doc.visibility}`} onClick={() => save(doc, { visibility: doc.visibility === 'public' ? 'participants' : 'public' })} title="Change who can see it">{doc.visibility === 'public' ? <><Globe2 size={14}/> Public</> : <><Users size={14}/> Participants</>}</button>
        <button type="button" onClick={() => reorder(index, index - 1)} disabled={index === 0} aria-label="Move up"><ArrowUp size={14}/></button>
        <button type="button" onClick={() => reorder(index, index + 1)} disabled={index === docs.length - 1} aria-label="Move down"><ArrowDown size={14}/></button>
        <button type="button" onClick={() => open(doc)} aria-label="Open"><Eye size={14}/></button>
        <button type="button" className="danger" onClick={() => remove(doc)} aria-label="Delete"><Trash2 size={14}/></button>
      </div>
    </li>)}</ul> : <p className="muted doc-empty">No documents yet. Add itineraries, packing lists, waivers or tickets.</p>}
  </section>;
}
