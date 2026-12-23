// The engine: detect -> cloak -> restore. No dependencies, no network, no Node
// APIs, so the same file runs in the CLI, the tray app and the web page.

import { secretRules, personalRules } from './detectors.js';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Turn user settings ({ words, patterns }) into rules. */
export function customRules({ words = [], patterns = [] } = {}) {
  const rules = words.filter((w) => typeof w === 'string' && w.trim()).map((w) => ({
    type: 'PRIVATE',
    re: new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRe(w.trim())}(?![\\p{L}\\p{N}_])`, 'giu'),
    priority: 110,
  }));
  for (const p of patterns) {
    if (!/^[A-Z][A-Z_]{0,30}$/.test(p.type || '')) {
      throw new Error(`Pattern type must be CAPITALS_LIKE_THIS, got: ${p.type}`);
    }
    const flags = new Set([...(p.flags || ''), 'g']);
    rules.push({ type: p.type, re: new RegExp(p.regex, [...flags].join('')), priority: 105 });
  }
  return rules;
}

/** Find sensitive values. Returns non-overlapping { type, value, start, end }. */
export function detect(text, { words, patterns, allow = [], only } = {}) {
  let rules = [...customRules({ words, patterns }), ...secretRules, ...personalRules];
  if (only === 'secrets') rules = [...customRules({ words, patterns }), ...secretRules];
  const allowed = new Set(allow);
  const found = [];
  for (const rule of rules) {
    rule.re.lastIndex = 0;
    for (const m of text.matchAll(rule.re)) {
      const group = [].concat(rule.group ?? 0).find((g) => m[g] !== undefined);
      const value = m[group];
      if (!value || allowed.has(value)) continue;
      // The sensitive group always sits at the end of the match, before at
      // most a closing quote or "@", so search from the right.
      const start = m.index + (group === 0 ? 0 : m[0].lastIndexOf(value));
      if (rule.validate && !rule.validate(value, m, text)) continue;
      found.push({
        type: rule.label ? rule.label(m) : rule.type,
        value,
        start,
        end: start + value.length,
        priority: rule.priority ?? 50,
      });
    }
  }
  found.sort((a, b) => b.priority - a.priority || (b.end - b.start) - (a.end - a.start) || a.start - b.start);
  // A word inside a bigger find ("bob" in bob@x.io) waits: hiding the whole
  // address hides the word too. It still gets its turn if the address loses.
  const inside = (a) => a.type === 'PRIVATE'
    && found.some((b) => b.type !== 'PRIVATE' && b.start <= a.start && b.end >= a.end);
  const ordered = words?.length ? [...found.filter((f) => !inside(f)), ...found.filter(inside)] : found;
  const kept = [];
  const taken = new Uint8Array(text.length);
  for (const f of ordered) {
    if (taken[f.start] || taken[f.end - 1] || taken.subarray(f.start, f.end).includes(1)) continue;
    taken.fill(1, f.start, f.end);
    kept.push({ type: f.type, value: f.value, start: f.start, end: f.end });
  }
  return kept.sort((a, b) => a.start - b.start);
}

/** Remembers which placeholder stands for which value. */
export class Vault {
  constructor(entries = []) {
    this.byToken = new Map();
    this.byValue = new Map();
    this.counters = new Map();
    for (const [token, value] of entries) this.#add(token, value);
  }

  #add(token, value) {
    const [, type, n] = token.match(/^([A-Z][A-Z_]*)_(\d+)$/);
    this.byToken.set(token, value);
    this.byValue.set(`${type}\0${value}`, token);
    this.counters.set(type, Math.max(this.counters.get(type) || 0, +n));
  }

  /** Same value -> same placeholder, so the AI can still follow who is who. */
  tokenFor(type, value, text = '') {
    const known = this.byValue.get(`${type}\0${value}`);
    if (known) return known;
    let n = (this.counters.get(type) || 0) + 1;
    // Never reuse a name the user's own text already contains.
    while (text.includes(`${type}_${n}`)) n++;
    const token = `${type}_${n}`;
    this.#add(token, value);
    return token;
  }

  get size() { return this.byToken.size; }
  toJSON() { return [...this.byToken]; }
}

/** Replace sensitive values with placeholders. */
export function cloak(text, vault = new Vault(), options = {}) {
  const findings = detect(text, options);
  let out = '';
  let at = 0;
  for (const f of findings) {
    f.token = vault.tokenFor(f.type, f.value, text);
    out += `${text.slice(at, f.start)}[${f.token}]`;
    at = f.end;
  }
  return { text: out + text.slice(at), findings, vault };
}

/**
 * Put real values back. Tolerates what chat models do to placeholders:
 * [email_1], EMAIL_1, \[EMAIL\_1\], <EMAIL_1>, **[EMAIL_1]**.
 */
export function restore(text, vault) {
  const spans = []; // where the real values ended up, for highlighting
  let grown = 0;
  const lookup = (raw) => vault.byToken.get(raw.replace(/\\/g, '').toUpperCase());
  const out = text.replace(
    /\\\[([A-Za-z][A-Za-z_\\]{0,40}_\d{1,6})\\\]|\[([A-Za-z][A-Za-z_\\]{0,40}_\d{1,6})\]|<([A-Z][A-Z_]{0,40}_\d{1,6})>|(?<![A-Za-z0-9_$[])([A-Z][A-Z_]{0,40}_\d{1,6})(?![A-Za-z0-9_\]])/g,
    (whole, a, b, c, d, at) => {
      const value = lookup(a || b || c || d);
      if (value === undefined) return whole;
      spans.push({ start: at + grown, end: at + grown + value.length });
      grown += value.length - whole.length;
      return value;
    },
  );
  return { text: out, count: spans.length, spans };
}

const LABELS = {
  IP: ['IP address', 'IP addresses'], MAC: ['MAC address', 'MAC addresses'], IBAN: ['IBAN', 'IBANs'],
  CARD: ['card number', 'card numbers'], SSN: ['SSN', 'SSNs'], JWT: ['JWT', 'JWTs'],
  NATIONAL_ID: ['national ID', 'national IDs'], PRIVATE: ['word from your list', 'words from your list'],
};
function labelFor(type, n) {
  if (LABELS[type]) return LABELS[type][n === 1 ? 0 : 1];
  const word = type.toLowerCase().replaceAll('_', ' ');
  return n === 1 ? word : `${word}s`;
}

/** "2 emails, 1 API key" style summary, never containing the values. */
export function summarize(findings) {
  const counts = new Map();
  for (const f of findings) counts.set(f.type, (counts.get(f.type) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])
    .map(([t, n]) => `${n} ${labelFor(t, n)}`).join(', ');
}

/**
 * Decide which words of a recognised screenshot to cover.
 * lines: [{ words: [{ text, x, y, w, h, unread }] }] -> the words to paint over.
 * unread marks text that could not be read; it is always covered.
 *
 * Text recognition misreads characters and splits long keys, so this is
 * deliberately greedier than detect(): an extra black bar costs nothing.
 */
export function wordsToCover(lines, options = {}) {
  const hits = [];
  for (const { words } of lines) {
    const starts = [];
    let text = '';
    for (const w of words) {
      if (text) text += ' ';
      starts.push(text.length);
      text += w.text;
    }
    const cover = new Map();
    const mark = (start, end, type) => words.forEach((w, i) => {
      if (starts[i] < end && starts[i] + w.text.length > start && !cover.has(i)) cover.set(i, type);
    });
    for (const f of detect(text, options)) mark(f.start, f.end, f.type);
    const loose = [
      // Known key prefixes, up to the end of the line: OCR splits long keys.
      [/(?:\bsk[-_ ]{1,2}(?:ant|proj|or|live|test|svcacct|admin)\b|\bgh[pousr] ?_|\bgithub_pat|\bAKIA|\bASIA|\bAIza|\bxox[abprs]\b|\bglpat|\bhf_|\bnpm_|\beyJ|\bBearer |-----BEGIN).*/g, 'SECRET'],
      // The value after password/token/key labels.
      [/(?:pass ?word|passwd|passphrase|passwort|mot de passe|contrase.a|senha|pwd|secret|token|api[ _-]?key|access[ _-]?key|e-?mail)["' ]{0,3}[:=] ?(\S.*)/gi, 'SECRET', 1],
      [/(?:pass ?word|passwd|passwort|mot de passe|contrase.a|senha|pwd)\W{1,4}((?=.{0,40}\d).*)/gi, 'SECRET', 1],
      // Everything between :// and @ in a URL.
      [/:\/\/.*@ ?\S*/g, 'PASSWORD'],
      // Digit groups: cards, phones, account numbers.
      [/(?:\b[A-Z]{2}\d{2} ?)?\+?\(?\d(?:[ ().-]{0,2}[\dOolI]){8,}[A-Z0-9 ]*(?:[\wØ]{1,2}(?!\S))?/g, 'NUMBER'],
      [/\b[A-Z]{2} ?\d{2}(?: ?[A-Z0-9]{2,4}){3,}/g, 'IBAN'],
      // IPv6, MAC and IP addresses with misread characters.
      [/[0-9A-FOolI]{1,4}(?: ?[:.] ?:? ?[0-9A-FOolI]{1,4}){3,}/gi, 'IP'],
      [/(?:Users|home) ?[\\/] ?(\S+)/g, 'USERNAME', 1],
      // OCR drops dots and adds spaces around @.
      [/\S+ ?@ ?(?!\d+(?:\.\d+)+\b|\dx\b)\S+(?: ?\. ?[A-Za-z]{2,10}\b)?/g, 'EMAIL'],
      // Long random-looking strings.
      [/(?=[^\s]*\d)(?=[^\s]*[A-Za-z])[A-Za-z0-9_+/=-]{16,}/g, 'SECRET'],
    ];
    for (const [re, type, group = 0] of loose) {
      for (const m of text.matchAll(re)) {
        const start = m.index + (group ? m[0].lastIndexOf(m[group]) : 0);
        mark(start, m.index + m[0].length, type);
      }
    }
    // Recognition also splits words where there is no space. Cover the rest of
    // the word too: a real space is wider than about half a character.
    const legible = words.filter((w) => !w.unread);
    const chars = legible.reduce((n, w) => n + w.text.length, 0);
    const space = chars ? 0.6 * (legible.reduce((n, w) => n + w.w, 0) / chars) : 0;
    words.forEach((w, i) => { if (w.unread) cover.set(i, 'UNREAD'); });
    const glued = (a, b) => b.x - (a.x + a.w) < space;
    for (let i = 1; i < words.length; i++) {
      if (cover.has(i - 1) && !cover.has(i) && glued(words[i - 1], words[i])) cover.set(i, cover.get(i - 1));
    }
    for (let i = words.length - 2; i >= 0; i--) {
      if (cover.has(i + 1) && !cover.has(i) && glued(words[i], words[i + 1])) cover.set(i, cover.get(i + 1));
    }
    for (const [i, type] of [...cover].sort((a, b) => a[0] - b[0])) hits.push({ ...words[i], type });
  }
  return hits;
}

/** Put words back on the lines they are drawn on; recognition often splits one. */
export function toRows(lines) {
  const rows = [];
  for (const words of lines.map((l) => l.words).filter((w) => w.length)) {
    const top = Math.min(...words.map((w) => w.y));
    const bottom = Math.max(...words.map((w) => w.y + w.h));
    const row = rows.find((r) => Math.min(r.bottom, bottom) - Math.max(r.top, top) > 0.5 * Math.min(r.bottom - r.top, bottom - top));
    if (row) {
      row.words.push(...words);
      row.top = Math.min(row.top, top);
      row.bottom = Math.max(row.bottom, bottom);
    } else rows.push({ words: [...words], top, bottom });
  }
  for (const r of rows) r.words.sort((a, b) => a.x - b.x);
  return rows;
}

/** Merge overlapping and neighbouring bars, so gaps do not reveal the format. */
export function toBars(boxes) {
  const bars = [];
  for (const box of [...boxes].sort((p, q) => p.x - q.x)) {
    let bar = { x: box.x, y: box.y, w: box.w, h: box.h };
    for (let i = 0; i < bars.length; i++) {
      const o = bars[i];
      const shared = Math.min(o.y + o.h, bar.y + bar.h) - Math.max(o.y, bar.y);
      const gap = Math.max(o.x, bar.x) - Math.min(o.x + o.w, bar.x + bar.w);
      if (shared < 0.5 * Math.min(o.h, bar.h) || gap > 1.2 * Math.max(o.h, bar.h)) continue;
      const x = Math.min(o.x, bar.x);
      const y = Math.min(o.y, bar.y);
      bar = { x, y, w: Math.max(o.x + o.w, bar.x + bar.w) - x, h: Math.max(o.y + o.h, bar.y + bar.h) - y };
      bars.splice(i, 1);
      i = -1; // the bigger bar may now reach others
    }
    bars.push(bar);
  }
  return bars;
}
