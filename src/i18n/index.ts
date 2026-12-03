/**
 * App-wide translation.
 *
 * The app is written in English. When another language is picked, this module translates what is
 * on screen, in place, without changing any component:
 *  - Static UI strings listed in translate.json (npm run i18n:extract) are translated in one batch
 *    when the language is picked, and cached in localStorage under a version derived from the
 *    file's content, so a new build with new strings fetches again and an unchanged one never does.
 *  - Any other text that appears (trip names, activity and program descriptions, messages from
 *    the API) is batched, translated once and cached in localStorage too (capped, oldest dropped).
 * Translation goes through the backend (POST /translation/texts), which calls the AI service.
 *
 * Text inside inputs, textareas, value-less <option>s, code, and any element with translate="no" or the
 * `notranslate` class is never touched, so forms keep the original values and save them back
 * unchanged. English is the default and the fallback: anything not yet translated shows in English.
 */
import keys from './translate.json';
import { api } from '../api';
import { isProtected, learnNames } from './protected';

export interface LanguageOption { code: string; name: string }

export const DEFAULT_LANGUAGE = 'en';
const LANGUAGE_KEY = 'gocity_language';
const STATIC_PREFIX = 'gocity_i18n_static:';
const DYNAMIC_PREFIX = 'gocity_i18n_dynamic:';
const LANGUAGES_KEY = 'gocity_i18n_languages';
/** Bump to drop every cached dynamic translation (e.g. after a translation-quality fix). */
const DYNAMIC_SCHEMA = 1;
const DYNAMIC_LIMIT = 4000;
const LANGUAGES_TTL_MS = 24 * 60 * 60 * 1000;
const STATIC_BATCH = 400;
const DYNAMIC_BATCH = 150;
const MAX_TEXT = 4000;
const RTL = new Set(['ar', 'he', 'fa', 'ur']);
const ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'alt'];
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'CODE', 'PRE', 'svg']);
const LETTER = /\p{L}/u;
const NOT_PROSE = /^(?:\S+@\S+\.\S+|https?:\/\/\S+|www\.\S+)$/i;

/** Changes whenever translate.json changes, so cached static translations are refetched. */
const STATIC_VERSION = (() => {
  let hash = 5381;
  const source = (keys as string[]).join('\u0001');
  for (let i = 0; i < source.length; i++) hash = ((hash << 5) + hash + source.charCodeAt(i)) | 0;
  return `${(keys as string[]).length}-${(hash >>> 0).toString(36)}`;
})();
const STATIC_KEYS = new Set(keys as string[]);

const FALLBACK_LANGUAGES: LanguageOption[] = [
  { code: 'en', name: 'English' }, { code: 'fr', name: 'French' }, { code: 'ar', name: 'Arabic' },
  { code: 'ja', name: 'Japanese' }, { code: 'de', name: 'German' }, { code: 'es', name: 'Spanish' }, { code: 'zh-CN', name: 'Chinese' },
];

const read = <T>(key: string): T | null => { try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) as T : null; } catch { return null; } };
const write = (key: string, value: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch {
    // Storage full: drop cached dynamic translations of other languages and try once more.
    try {
      Object.keys(localStorage).filter((k) => k.startsWith(DYNAMIC_PREFIX) && !k.endsWith(`:${language}`)).forEach((k) => localStorage.removeItem(k));
      localStorage.setItem(key, JSON.stringify(value));
    } catch { /* keep working from memory */ }
  }
};
const hasSession = () => !!localStorage.getItem('gocity_access_token');

// ── State ──────────────────────────────────────────────────
let language = DEFAULT_LANGUAGE;
let dictionary = new Map<string, string>();
let dynamic = new Map<string, string>();
let observer: MutationObserver | null = null;
let staticLoading = false;
const pending = new Set<string>();
const inFlight = new Set<string>();
const failed = new Set<string>();
let flushTimer: number | undefined;
let saveTimer: number | undefined;
const listeners = new Set<(code: string) => void>();
/** What each node showed before we translated it, and what we put there. */
const textRecords = new WeakMap<Text, { source: string; shown: string }>();
const attrRecords = new WeakMap<Element, Map<string, { source: string; shown: string }>>();

export const currentLanguage = () => language;
/** "العربية · Arabic": the language's own name, then the English one. */
export const languageLabel = (option: LanguageOption) => {
  try {
    const native = new Intl.DisplayNames([option.code], { type: 'language' }).of(option.code);
    return native && native.toLowerCase() !== option.name.toLowerCase() ? `${native} · ${option.name}` : option.name;
  } catch { return option.name; }
};
export const isRtl = (code = language) => RTL.has(code.split('-')[0].toLowerCase());
export const onLanguageChange = (listener: (code: string) => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** Languages the AI service supports, cached for a day. */
export async function loadLanguages(): Promise<LanguageOption[]> {
  const cached = read<{ at: number; list: LanguageOption[] }>(LANGUAGES_KEY);
  if (cached && Date.now() - cached.at < LANGUAGES_TTL_MS && cached.list?.length) return cached.list;
  try {
    const list = await api.translationLanguages();
    if (list?.length) { write(LANGUAGES_KEY, { at: Date.now(), list }); return list; }
  } catch { /* fall through */ }
  return cached?.list?.length ? cached.list : FALLBACK_LANGUAGES;
}

/** Applies the language saved on this device (call once, before the first render). */
export function initI18n() {
  try { learnNames(JSON.parse(localStorage.getItem('gocity_user') || 'null')); } catch { /* no saved user */ }
  let saved = localStorage.getItem(LANGUAGE_KEY);
  if (!saved) { try { saved = JSON.parse(localStorage.getItem('gocity_user') || 'null')?.preferredLanguage ?? null; } catch { saved = null; } }
  void setLanguage(saved || DEFAULT_LANGUAGE);
}

/** Switches the whole app to `code` (English restores the original text). */
export async function setLanguage(code: string | null | undefined) {
  const next = code || DEFAULT_LANGUAGE;
  localStorage.setItem(LANGUAGE_KEY, next);
  if (next === language && (next === DEFAULT_LANGUAGE || observer)) {
    // Same language, but signed in since: fetch the UI strings that could not load before.
    if (next !== DEFAULT_LANGUAGE && !staticLoading && read<{ v: string }>(STATIC_PREFIX + next)?.v !== STATIC_VERSION && hasSession()) {
      staticLoading = true; await loadStatic(next);
    }
    return;
  }
  language = next;
  document.documentElement.lang = next;
  document.documentElement.dir = isRtl(next) ? 'rtl' : 'ltr';
  pending.clear(); failed.clear(); staticLoading = false;
  listeners.forEach((listener) => listener(next));

  if (next === DEFAULT_LANGUAGE) {
    observer?.disconnect(); observer = null;
    dictionary = new Map(); dynamic = new Map();
    restoreAll();
    return;
  }
  restoreAll(); // show English, not the previous language, until this one is ready
  const staticCache = read<{ v: string; t: Record<string, string> }>(STATIC_PREFIX + next);
  dictionary = new Map(staticCache?.v === STATIC_VERSION ? Object.entries(staticCache.t) : []);
  const dynamicCache = read<{ v: number; t: Record<string, string> }>(DYNAMIC_PREFIX + next);
  dynamic = new Map(dynamicCache?.v === DYNAMIC_SCHEMA ? Object.entries(dynamicCache.t) : []);
  // While the UI strings load in one batch, don't also request them one by one.
  staticLoading = staticCache?.v !== STATIC_VERSION && hasSession();
  startObserver();
  translateTree(document.body);
  if (staticLoading) await loadStatic(next);
}

/** Translates translate.json for `code` in a few large batches and caches the result. */
async function loadStatic(code: string) {
  const all = keys as string[];
  const table: Record<string, string> = {};
  staticLoading = true;
  try {
    for (let i = 0; i < all.length; i += STATIC_BATCH) {
      const chunk = all.slice(i, i + STATIC_BATCH);
      const { translations } = await api.translateTexts(chunk, code, 'en');
      chunk.forEach((key, index) => { table[key] = translations[index] ?? key; });
      if (language !== code) return;
      chunk.forEach((key) => dictionary.set(key, table[key]));
      translateTree(document.body);
    }
    write(STATIC_PREFIX + code, { v: STATIC_VERSION, t: table });
    // Old versions of this language's table are replaced by the write above; drop other stale ones.
    Object.keys(localStorage).filter((k) => k.startsWith(STATIC_PREFIX) && k !== STATIC_PREFIX + code)
      .forEach((k) => { if (read<{ v: string }>(k)?.v !== STATIC_VERSION) localStorage.removeItem(k); });
  } catch { /* English stays on screen; the next load tries again */ }
  finally { if (language === code) { staticLoading = false; translateTree(document.body); } }
}

// ── DOM translation ───────────────────────────────────────
const skipped = (element: Element | null): boolean => {
  for (let el = element; el; el = el.parentElement) {
    // An <option> without a value attribute submits its text, so its text must stay as it is.
    if (SKIP_TAGS.has(el.tagName) || (el.tagName === 'OPTION' && !el.hasAttribute('value')) || el.getAttribute('translate') === 'no' || el.classList.contains('notranslate') || (el as HTMLElement).isContentEditable) return true;
  }
  return false;
};

/** The translation of `source` if known; otherwise queues it and returns null. */
function lookup(source: string): string | null {
  const key = source.replace(/\s+/g, ' ').trim();
  if (!key || key.length > MAX_TEXT || !LETTER.test(key) || NOT_PROSE.test(key) || isProtected(key)) return null;
  const hit = dictionary.get(key) ?? dynamic.get(key);
  if (hit != null) {
    const lead = source.match(/^\s*/)![0]; const trail = source.match(/\s*$/)![0];
    return lead + hit + trail;
  }
  if (!failed.has(key) && !inFlight.has(key) && !(staticLoading && STATIC_KEYS.has(key))) queue(key);
  return null;
}

function translateText(node: Text) {
  const record = textRecords.get(node);
  const value = node.nodeValue ?? '';
  // If React replaced our text, the new value is the source; otherwise keep the original source.
  const source = record && value === record.shown ? record.source : value;
  const shown = lookup(source);
  if (shown == null || shown === value) return;
  textRecords.set(node, { source, shown });
  node.nodeValue = shown;
}

function translateAttributes(element: Element) {
  for (const name of ATTRIBUTES) {
    const value = element.getAttribute(name);
    if (value == null) continue;
    const records = attrRecords.get(element) ?? new Map();
    const record = records.get(name);
    const source = record && value === record.shown ? record.source : value;
    const shown = lookup(source);
    if (shown == null || shown === value) continue;
    records.set(name, { source, shown });
    attrRecords.set(element, records);
    element.setAttribute(name, shown);
  }
}

function translateTree(root: Node | null) {
  if (!root || language === DEFAULT_LANGUAGE) return;
  if (root.nodeType === Node.TEXT_NODE) { if (!skipped(root.parentElement)) translateText(root as Text); return; }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const element = root as Element;
  if (skipped(element)) {
    // Placeholders on inputs/textareas are still UI text.
    if (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA') translateAttributes(element);
    return;
  }
  translateAttributes(element);
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const el = node as Element;
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') { translateAttributes(el); return NodeFilter.FILTER_REJECT; }
        return skipped(el) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) translateText(node as Text); else translateAttributes(node as Element);
  }
}

function restoreAll() {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      const record = textRecords.get(node as Text);
      if (record && node.nodeValue === record.shown) node.nodeValue = record.source;
      textRecords.delete(node as Text);
    } else {
      const records = attrRecords.get(node as Element);
      records?.forEach((record, name) => { if ((node as Element).getAttribute(name) === record.shown) (node as Element).setAttribute(name, record.source); });
      attrRecords.delete(node as Element);
    }
  }
}

function startObserver() {
  if (observer) return;
  observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === 'characterData') { const node = mutation.target as Text; if (!skipped(node.parentElement)) translateText(node); }
      else if (mutation.type === 'attributes') { const el = mutation.target as Element; if (!skipped(el) || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') translateAttributes(el); }
      else mutation.addedNodes.forEach((node) => translateTree(node));
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
}

// ── Dynamic text: batched requests, cached ─────────────────
function queue(key: string) {
  if (!hasSession()) return;
  pending.add(key);
  window.clearTimeout(flushTimer);
  flushTimer = window.setTimeout(flush, pending.size >= DYNAMIC_BATCH ? 0 : 250);
}

async function flush() {
  const code = language;
  if (code === DEFAULT_LANGUAGE || !pending.size) return;
  const batch = [...pending].slice(0, DYNAMIC_BATCH);
  batch.forEach((key) => { pending.delete(key); inFlight.add(key); });
  if (pending.size) flushTimer = window.setTimeout(flush, 0);
  try {
    const { translations } = await api.translateTexts(batch, code);
    if (language !== code) return;
    batch.forEach((key, index) => { const value = translations[index]; if (typeof value === 'string') dynamic.set(key, value); else failed.add(key); });
    scheduleSave(code);
    translateTree(document.body);
  } catch {
    batch.forEach((key) => failed.add(key)); // English stays; retried after a reload
  } finally {
    batch.forEach((key) => inFlight.delete(key));
  }
}

function scheduleSave(code: string) {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    let entries = [...dynamic.entries()];
    if (entries.length > DYNAMIC_LIMIT) { entries = entries.slice(entries.length - DYNAMIC_LIMIT); dynamic = new Map(entries); }
    write(DYNAMIC_PREFIX + code, { v: DYNAMIC_SCHEMA, t: Object.fromEntries(entries) });
  }, 1000);
}

/** For code that builds strings outside the DOM (alerts, confirm dialogs): the cached translation or the English text. */
export const t = (text: string) => (language === DEFAULT_LANGUAGE ? text : dictionary.get(text) ?? dynamic.get(text) ?? text);
