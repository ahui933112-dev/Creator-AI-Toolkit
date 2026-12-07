// Output sanitisation for AI text and user supplied content.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‍⁠﻿]/g;
const TAGS = /<\/?[a-zA-Z!][^>]*>/g;

export function cleanText(value, max = 1000) {
  if (value == null) return '';
  let s = typeof value === 'string' ? value : String(value);
  s = s.replace(CONTROL, '').replace(/\r\n?/g, '\n');
  // strip tags repeatedly so "<scr<b>ipt>" cannot reassemble
  let prev;
  do {
    prev = s;
    s = s.replace(TAGS, '');
  } while (s !== prev);
  s = s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return s.length > max ? s.slice(0, max).trimEnd() : s;
}

export function sanitizeDeep(value, { maxString = 5000, depth = 0 } = {}) {
  if (depth > 8) return null;
  if (typeof value === 'string') return cleanText(value, maxString);
  if (Array.isArray(value)) return value.slice(0, 500).map((v) => sanitizeDeep(v, { maxString, depth: depth + 1 }));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[cleanText(k, 80)] = sanitizeDeep(v, { maxString, depth: depth + 1 });
    }
    return out;
  }
  if (typeof value === 'number' || typeof value === 'boolean' || value === null) return value;
  return null;
}

// Escape % and _ for use inside ilike patterns, and characters that are special in PostgREST filter strings.
export function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, (c) => `\\${c}`).replace(/[,()*]/g, ' ');
}
