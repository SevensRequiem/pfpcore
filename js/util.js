'use strict';

const $ = (s) => document.querySelector(s);
const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const k in props) {
    if (k === 'class') e.className = props[k];
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), props[k]);
    else e[k] = props[k];
  }
  e.append(...kids.filter((x) => x != null));
  return e;
};
const uid = () => Math.random().toString(36).slice(2, 10);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d);
const hex = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
const fmt = (v) => String(+(+v).toFixed(2));
const say = (msg) => { $('#status').textContent = msg; };
const defaults = (defs) => Object.fromEntries(defs.map((d) => [d.k, d.v]));
const mkFx = (id, p = {}, mix = 1) => ({ id, on: true, open: true, mix, p: { ...defaults(FX[id].p), ...p } });

function randParams(defs) {
  return Object.fromEntries(defs.map((d) => {
    if (d.t === 'n') return [d.k, clamp(Math.round((d.v + (Math.random() - 0.5) * (d.max - d.min) * 0.8) / d.step) * d.step, d.min, d.max)];
    if (d.t === 'o') return [d.k, Math.floor(Math.random() * d.opts.length)];
    if (d.t === 'b') return [d.k, +(Math.random() < 0.5)];
    return [d.k, '#' + Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, '0')];
  }));
}

function cleanParams(defs, raw) {
  const out = {};
  const src = raw && typeof raw === 'object' ? raw : {};
  for (const d of defs) {
    const v = Object.hasOwn(src, d.k) ? src[d.k] : d.v;
    if (d.t === 'c') out[d.k] = hex(v, d.v);
    else if (d.t === 'n') out[d.k] = num(v, d.min, d.max, d.v);
    else if (d.t === 'o') out[d.k] = Math.round(num(v, 0, d.opts.length - 1, d.v));
    else out[d.k] = v ? 1 : 0;
  }
  return out;
}

