'use strict';

function uploadPaint() {
  paint.dirty = false;
  const a = assets.get(paint.id);
  if (!a) return;
  gl.bindTexture(gl.TEXTURE_2D, a.tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paint.cv);
  gl.generateMipmap(gl.TEXTURE_2D);
}

function paintAsset() {
  const a = { tex: texture(true), w: paint.cv.width, h: paint.cv.height, blob: null };
  paint.id = uid();
  assets.set(paint.id, a);
  return a;
}


function blankAsset() {
  paint.cv.width = paint.cv.height = 1024;
  snapshot(paintAsset());
  return paint.id;
}

function paintTarget() {
  let L = cur();
  if (tool === 'brush') {
    if (!L || L.type !== 'image') add(L = layer('image', 'paint', { asset: blankAsset() }));
    return { L, key: 'asset' };
  }
  if (tool === 'erase') {
    if (L?.type === 'image') return { L, key: 'asset' };
    if (L?.zone.shape === 7) return { L, key: 'mask' };
    say('the eraser needs an image, a paint layer or a painted zone');
    return null;
  }
  if (!L) {
    say('select a layer to paint its zone');
    return null;
  }
  if (L.zone.shape !== 7 || !assets.has(L.mask)) {
    L.zone.shape = 7;
    if (!assets.has(L.mask)) L.mask = blankAsset();
    uiProps();
  }
  return { L, key: 'mask' };
}

function toLocal(L, key, a, [u, v]) {
  if (key === 'mask') return { x: u * a.w, y: v * a.h, r: brush.size / 2048 * a.w };
  const r = a.w / a.h;
  const sx = (r >= 1 ? r : 1) * L.scale;
  const sy = (r >= 1 ? 1 : 1 / r) * L.scale;
  const [lx, ly] = rotv(u - 0.5 - L.x, v - 0.5 - L.y, -L.rot);
  const tx = lx / sx + 0.5;
  return { x: (L.flip ? 1 - tx : tx) * a.w, y: (ly / sy + 0.5) * a.h, r: brush.size / 2048 / sy * a.h };
}

function drain(st) {
  if (!st.ready) return;
  const a = assets.get(st.L[st.key]);
  const ctx = paint.ctx;
  const col = st.key === 'mask' ? '#ffffff' : brush.color;
  ctx.globalCompositeOperation = st.erase ? 'destination-out' : 'source-over';
  ctx.globalAlpha = brush.flow;
  for (const pt of st.pts) {
    let uv = pt;
    if (brush.smooth) {
      if (st.sm && pt[2] != null) {
        const k = 1 - Math.exp(-Math.max(pt[2] - st.t, 0) / (brush.smooth * 200));
        st.sm = [st.sm[0] + (pt[0] - st.sm[0]) * k, st.sm[1] + (pt[1] - st.sm[1]) * k];
      } else st.sm = [pt[0], pt[1]];
      st.t = pt[2] ?? st.t;
      uv = st.sm;
    }
    const p = toLocal(st.L, st.key, a, uv);
    const from = st.last || p;
    const n = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / Math.max(1, p.r * 0.2)));
    for (let i = 1; i <= n; i++) {
      const x = from.x + (p.x - from.x) * i / n;
      const y = from.y + (p.y - from.y) * i / n;
      if (!brush.tip) {
        const g = ctx.createRadialGradient(x, y, p.r * brush.hard * 0.98, x, y, p.r);
        g.addColorStop(0, col);
        g.addColorStop(1, col + '00');
        ctx.fillStyle = g;
        ctx.fillRect(x - p.r, y - p.r, p.r * 2, p.r * 2);
        continue;
      }
      ctx.fillStyle = col;
      const cell = Math.max(1, Math.round(p.r / (brush.tip === 3 ? 12 : 4)));
      for (let k = brush.tip === 3 ? 14 : 3; k > 0; k--) {
        const ang = Math.random() * 7;
        const q = Math.sqrt(Math.random()) * p.r;
        const bx = Math.round((x + Math.cos(ang) * q) / cell) * cell;
        const by = Math.round((y + Math.sin(ang) * q) / cell) * cell;
        if (brush.tip === 2) ctx.fillRect(bx - Math.random() * p.r, by, Math.random() * p.r * 2, Math.max(1, cell / 2));
        else ctx.fillRect(bx, by, cell, cell);
      }
    }
    st.last = p;
  }
  st.pts.length = 0;
  paint.dirty = true;
  dirty = true;
  if (!st.done) return;
  snapshot(a);
  if (stroke === st) stroke = null;
  commit();
}

async function loadPaint(id) {
  if (paint.id === id) return;
  const a = assets.get(id);
  await a.ready;
  const bmp = await createImageBitmap(a.blob);
  paint.cv.width = a.w;
  paint.cv.height = a.h;
  paint.ctx.drawImage(bmp, 0, 0);
  bmp.close();
}

async function wand(uv, invert) {
  const L = cur();
  const old = L?.type === 'image' && assets.get(L.asset);
  if (!old) return say('the wand needs an image or paint layer');
  await loadPaint(L.asset);
  const { w, h: rows } = old;
  const p = toLocal(L, 'asset', old, uv);
  const x0 = Math.floor(p.x);
  const y0 = Math.floor(p.y);
  if (x0 < 0 || y0 < 0 || x0 >= w || y0 >= rows) return;
  const img = paint.ctx.getImageData(0, 0, w, rows);
  const d = img.data;
  const ref = d.slice((y0 * w + x0) * 4, (y0 * w + x0) * 4 + 4);
  if (!ref[3]) return say('already transparent there');
  const t1 = brush.tol * 255;
  const t2 = t1 * (1 + brush.soft) + 1;
  const keep = 1 - brush.strength;
  const r = Math.round(brush.feather / 1024 * Math.min(w, rows) / L.scale);
  const orig = r && Uint8Array.from({ length: w * rows }, (_, i) => d[i * 4 + 3]);
  const cut = (i) => {
    const k = Math.max(Math.abs(d[i] - ref[0]), Math.abs(d[i + 1] - ref[1]), Math.abs(d[i + 2] - ref[2]), Math.abs(d[i + 3] - ref[3]));
    if (k > t1) {
      if (k < t2) d[i + 3] *= 1 - brush.strength * (1 - (k - t1) / (t2 - t1));
      return false;
    }
    d[i + 3] *= keep;
    return true;
  };
  if ((brush.match === 1) !== invert) for (let i = 0; i < d.length; i += 4) cut(i);
  else {
    const seen = new Uint8Array(w * rows);
    const stack = new Int32Array(w * rows);
    let n = 0;
    const push = (q) => {
      if (seen[q]) return;
      seen[q] = 1;
      stack[n++] = q;
    };
    push(y0 * w + x0);
    while (n) {
      const q = stack[--n];
      if (!cut(q * 4)) continue;
      const x = q % w;
      if (x > 0) push(q - 1);
      if (x < w - 1) push(q + 1);
      if (q >= w) push(q - w);
      if (q < w * (rows - 1)) push(q + w);
    }
  }
  if (r) {
    const delta = new Float32Array(w * rows);
    for (let i = 0; i < delta.length; i++) delta[i] = orig[i] - d[i * 4 + 3];
    const tmp = new Float32Array(delta.length);
    const run = (src, dst, n, step, lines, lineStep) => {
      for (let l = 0; l < lines; l++) {
        const o = l * lineStep;
        let s = 0;
        for (let i = 0; i < r && i < n; i++) s += src[o + i * step];
        for (let i = 0; i < n; i++) {
          if (i + r < n) s += src[o + (i + r) * step];
          if (i > r) s -= src[o + (i - r - 1) * step];
          dst[o + i * step] = s / (Math.min(i + r, n - 1) - Math.max(i - r, 0) + 1);
        }
      }
    };
    run(delta, tmp, w, 1, rows, w);
    run(tmp, delta, rows, w, w, 1);
    for (let i = 0; i < delta.length; i++) d[i * 4 + 3] = Math.max(0, orig[i] - delta[i]);
  }
  paint.ctx.putImageData(img, 0, 0);
  snapshot(paintAsset());
  L.asset = paint.id;
  commit();
  dirty = true;
  say('cut to transparent — ctrl+z to undo');
}

async function beginStroke(uv, time) {
  const t = paintTarget();
  if (!t) return;
  const { L, key } = t;
  const old = assets.get(L[key]);
  if (!old) return;
  const st = stroke = { L, key, erase: tool === 'erase', pts: [[uv[0], uv[1], time]], ready: false, done: false, last: null };
  await loadPaint(L[key]);
  paintAsset();
  L[key] = paint.id;
  st.ready = true;
  drain(st);
}

function fxBrush(id) {
  const L = layer('adjust', `${FX[id].name} brush`, { fx: [mkFx(id, id === 'blur' ? { radius: 28 } : {})], mask: blankAsset() });
  L.zone.shape = 7;
  add(L, true);
  setTool('mask');
  say(`paint where ${FX[id].name} should apply`);
}


