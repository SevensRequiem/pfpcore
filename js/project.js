'use strict';

async function saveProject() {
  const out = {};
  for (const id of new Set(state.layers.flatMap((l) => [l.asset, l.zone.shape === 7 && l.mask]).filter((x) => assets.has(x)))) {
    const a = assets.get(id);
    await a.ready;
    out[id] = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = rej;
      r.readAsDataURL(a.blob);
    });
  }
  download(new Blob([JSON.stringify({ app: 'pfpcore', v: 2, size: state.size, magnets: state.magnets, layers: state.layers, assets: out })], { type: 'application/json' }), 'pfp.pfpcore.json');
  say('project saved');
}

function dataUrlBlob(s) {
  const m = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(s);
  if (!m) return null;
  const bin = atob(m[2]);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: m[1] });
}

function cleanLayer(r, ids) {
  if (!r || typeof r !== 'object' || !Object.hasOwn(GLYPH, r.type)) return null;
  const L = layer(r.type, String(r.name ?? r.type).slice(0, 40), {
    visible: r.visible !== false,
    opacity: num(r.opacity, 0, 1, 1),
    blend: Math.round(num(r.blend, 0, BLENDS.length - 1, 0)),
    x: num(r.x, -2, 2, 0),
    y: num(r.y, -2, 2, 0),
    scale: num(r.scale, 0.02, 8, 1),
    rot: num(r.rot, -180, 180, 0),
    flip: !!r.flip,
  });
  if (L.type === 'image') {
    L.asset = ids.get(String(r.asset));
    if (!L.asset) return null;
  }
  const z = r.zone && typeof r.zone === 'object' ? r.zone : {};
  L.zone = { shape: Math.round(num(z.shape, 0, 7, 0)), x: num(z.x, -2, 2, 0), y: num(z.y, -2, 2, 0), w: num(z.w, 0.01, 4, 0.5), h: num(z.h, 0.01, 4, 0.5), rot: num(z.rot, -180, 180, 0), feather: num(z.feather, 0, 1, 0), invert: z.invert ? 1 : 0 };
  if (L.zone.shape === 7) {
    L.mask = ids.get(String(r.mask));
    if (!L.mask) L.zone.shape = 0;
  }
  if (L.type === 'shape') {
    Object.assign(L, { kind: Math.round(num(r.kind, 0, SHAPES.length - 1, 0)), w: num(r.w, 0.01, 4, 0.5), h: num(r.h, 0.01, 4, 0.5), filled: r.filled ? 1 : 0, fc: hex(r.fc, '#ff6b9d'), sc: hex(r.sc, '#ffffff'), sw: num(r.sw, 0, 80, 0), rad: num(r.rad, 0, 1, 0), sides: Math.round(num(r.sides, 3, 12, 3)) });
  }
  if (L.type === 'text') {
    const t = r.text && typeof r.text === 'object' ? r.text : {};
    L.text = { str: String(t.str ?? 'text').slice(0, 500), font: FONTS.includes(t.font) ? t.font : FONTS[0], color: hex(t.color, '#ffffff'), stroke: hex(t.stroke, '#000000'), sw: num(t.sw, 0, 20, 0), bold: !!t.bold, italic: !!t.italic };
  }
  if (L.type === 'gen') {
    const id = r.gen && typeof r.gen === 'object' && typeof r.gen.id === 'string' && Object.hasOwn(GEN, r.gen.id) ? r.gen.id : null;
    if (!id) return null;
    L.gen = { id, p: cleanParams(GEN[id].p, r.gen.p) };
  }
  if (Array.isArray(r.fx)) {
    for (const f of r.fx.slice(0, 64)) {
      if (!f || typeof f !== 'object' || typeof f.id !== 'string' || !Object.hasOwn(FX, f.id)) continue;
      L.fx.push({ id: f.id, on: f.on !== false, open: !!f.open, mix: num(f.mix, 0, 1, 1), p: cleanParams(FX[f.id].p, f.p) });
    }
  }
  return L;
}

async function loadProject(file) {
  if (file.size > 256e6) return say('project file is too large');
  let raw;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    return say('not a project file');
  }
  if (!raw || raw.app !== 'pfpcore' || !Array.isArray(raw.layers)) return say('not a pfpcore project');
  const ids = new Map();
  busy++;
  if (raw.assets && typeof raw.assets === 'object') {
    for (const [k, v] of Object.entries(raw.assets).slice(0, 128)) {
      const blob = typeof v === 'string' ? dataUrlBlob(v) : null;
      if (!blob) continue;
      try {
        ids.set(k, await addAsset(blob));
      } catch {
        say('skipped an image that would not decode');
      }
    }
  }
  busy--;
  state.layers = raw.layers.slice(0, 64).map((r) => cleanLayer(r, ids)).filter(Boolean);
  state.magnets = Array.isArray(raw.magnets) ? raw.magnets.slice(0, 4).filter(Array.isArray).map((m) => [num(m[0], 0, 1, 0.5), num(m[1], 0, 1, 0.5)]) : [];
  state.size = SIZES.includes(raw.size) ? raw.size : 1024;
  state.sel = state.layers.at(-1)?.id ?? null;
  commit();
  ui();
  say(`loaded ${state.layers.length} layers`);
}


