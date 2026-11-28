'use strict';

const cur = () => state.layers.find((l) => l.id === state.sel);
const movable = (L) => L && (L.type === 'image' || L.type === 'text' || L.type === 'shape');
const layer = (type, name, extra) => ({ id: uid(), name, type, visible: true, opacity: 1, blend: 0, x: 0, y: 0, scale: 1, rot: 0, flip: false, fx: [], zone: { shape: 0, x: 0, y: 0, w: 0.5, h: 0.5, rot: 0, feather: 0, invert: 0 }, ...extra });
const shapeLayer = (kind) => layer('shape', SHAPES[kind], { kind, w: 0.5, h: 0.5, filled: 1, fc: '#ff6b9d', sc: '#ffffff', sw: 0, rad: 0, sides: 3 });
const rotv = (x, y, deg) => {
  const c = Math.cos(deg * Math.PI / 180);
  const s = Math.sin(deg * Math.PI / 180);
  return [c * x - s * y, s * x + c * y];
};
const textLayer = (str, extra) => layer('text', str.split('\n')[0].slice(0, 40) || 'text', { text: { str, font: 'Impact', color: '#ffffff', stroke: '#12061f', sw: 0, bold: false, italic: false }, ...extra });
const genLayer = (id, p = {}) => layer('gen', GEN[id].name, { gen: { id, p: { ...defaults(GEN[id].p), ...p } } });

function commit() {
  const s = JSON.stringify({ layers: state.layers, sel: state.sel, size: state.size, magnets: state.magnets });
  if (hist[hi] === s) return;
  hist.length = hi + 1;
  hist.push(s);
  if (hist.length > 80) hist.shift();
  hi = hist.length - 1;
  if (busy) return;
  for (const [id, a] of assets) {
    if (id === paint.id || hist.some((x) => x.includes(`"${id}"`))) continue;
    gl.deleteTexture(a.tex);
    assets.delete(id);
  }
}

function travel(d) {
  const s = hist[hi + d];
  if (!s) return;
  hi += d;
  Object.assign(state, JSON.parse(s));
  ui();
}

function add(L, top) {
  const i = top ? -1 : state.layers.findIndex((l) => l.id === state.sel);
  state.layers.splice(i < 0 ? state.layers.length : i + 1, 0, L);
  state.sel = L.id;
  commit();
  ui();
}

function addFxLayer(name, list) {
  add(layer('adjust', name, { fx: list }), true);
}

async function addAsset(blob) {
  let bmp = await createImageBitmap(blob, { premultiplyAlpha: 'premultiply' });
  const m = Math.max(bmp.width, bmp.height);
  if (m > MAXTEX) {
    const k = MAXTEX / m;
    const small = await createImageBitmap(bmp, { resizeWidth: Math.round(bmp.width * k), resizeHeight: Math.round(bmp.height * k), resizeQuality: 'high', premultiplyAlpha: 'premultiply' });
    bmp.close();
    bmp = small;
  }
  const tex = texture(true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
  gl.generateMipmap(gl.TEXTURE_2D);
  const id = uid();
  assets.set(id, { tex, w: bmp.width, h: bmp.height, blob });
  bmp.close();
  return id;
}

function snapshot(a) {
  uploadPaint();
  a.ready = new Promise((res) => paint.cv.toBlob(res)).then((b) => { a.blob = b; });
}


async function importImages(files) {
  for (const f of files) {
    if (!f.type.startsWith('image/')) continue;
    if (f.size > 64e6) {
      say(`${f.name} is too large`);
      continue;
    }
    try {
      add(layer('image', (f.name || 'image').slice(0, 40), { asset: await addAsset(f) }));
      say(`added ${f.name || 'image'}`);
    } catch {
      say(`could not decode ${f.name || 'image'}`);
    }
  }
}


