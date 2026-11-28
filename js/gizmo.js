'use strict';

function boxOf(L, zone) {
  if (zone) {
    const z = L.zone;
    return z.shape >= 1 && z.shape <= 6 ? { o: z, x: z.x, y: z.y, w: z.w, h: z.h, rot: z.rot, free: true, zone } : null;
  }
  if (L.type === 'shape') return { o: L, x: L.x, y: L.y, w: L.w, h: L.h, rot: L.rot, free: true };
  if (!movable(L)) return null;
  const s = sourceOf(L);
  return s && { o: L, x: L.x, y: L.y, w: s.sx * L.scale, h: s.sy * L.scale, rot: L.rot, free: false, scale: L.scale };
}

const target = (L) => (L && (tool === 'move' || tool === 'zone') ? boxOf(L, tool === 'zone' || L.type === 'adjust') : null);
const uvOf = (e) => {
  const r = canvas.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
};

function hitBox(b, [u, v], W) {
  const [lx, ly] = rotv(u - 0.5 - b.x, v - 0.5 - b.y, -b.rot).map((x) => x * W);
  const hw = b.w / 2 * W;
  const hh = b.h / 2 * W;
  if (Math.hypot(lx, ly + hh + 26) < 11) return { kind: 'rot' };
  for (const [hx, hy] of HANDLES) if (Math.hypot(lx - hx * hw, ly - hy * hh) < 11) return { kind: 'size', hx, hy };
  return Math.abs(lx) <= hw && Math.abs(ly) <= hh ? { kind: 'move' } : null;
}

function beginDrag(e) {
  const uv = uvOf(e);
  const W = canvas.getBoundingClientRect().width;
  if (tool === 'magnet') {
    let i = state.magnets.findIndex((m) => Math.hypot(m[0] - uv[0], m[1] - uv[1]) * W < 14);
    if (i >= 0 && e.shiftKey) {
      state.magnets.splice(i, 1);
      commit();
      dirty = true;
      return;
    }
    if (i < 0) {
      if (state.magnets.length >= 4) return say('four magnets at most — shift+click one to remove it');
      i = state.magnets.push(uv) - 1;
      dirty = true;
    }
    drag = { kind: 'mag', i };
    return;
  }
  let L = cur();
  let b = target(L);
  let hit = b && hitBox(b, uv, W);
  if (!hit && tool === 'move') {
    for (let i = state.layers.length - 1; i >= 0 && !hit; i--) {
      const l = state.layers[i];
      const bb = l.visible && target(l);
      if (!bb || hitBox(bb, uv, W)?.kind !== 'move') continue;
      state.sel = l.id;
      ui();
      b = bb;
      hit = { kind: 'move' };
    }
  }
  if (!hit && tool === 'zone' && L) {
    if (L.zone.shape < 1 || L.zone.shape > 6) L.zone.shape = 1;
    L.zone.rot = 0;
    hit = { kind: 'draw' };
    b = { o: L.zone };
  }
  if (hit) drag = { ...hit, b, start: uv };
}

function moveDrag(e) {
  const [u, v] = uvOf(e);
  const d = drag;
  if (d.kind === 'mag') {
    state.magnets[d.i] = [clamp(u, 0, 1), clamp(v, 0, 1)];
    dirty = true;
    return;
  }
  const b = d.b;
  const o = b.o;
  if (d.kind === 'move') {
    o.x = clamp(b.x + u - d.start[0], -2, 2);
    o.y = clamp(b.y + v - d.start[1], -2, 2);
  } else if (d.kind === 'rot') {
    const a = Math.atan2(v - 0.5 - b.y, u - 0.5 - b.x) * 180 / Math.PI + 90;
    o.rot = (((e.shiftKey ? Math.round(a / 15) * 15 : a) + 540) % 360) - 180;
  } else if (d.kind === 'draw') {
    o.x = (u + d.start[0]) / 2 - 0.5;
    o.y = (v + d.start[1]) / 2 - 0.5;
    o.w = Math.max(0.01, Math.abs(u - d.start[0]));
    o.h = Math.max(0.01, Math.abs(v - d.start[1]));
  } else {
    const [ax, ay] = rotv(-d.hx * b.w / 2, -d.hy * b.h / 2, b.rot);
    const [lx, ly] = rotv(u - 0.5 - b.x - ax, v - 0.5 - b.y - ay, -b.rot);
    let w = d.hx ? Math.max(0.01, lx * d.hx) : b.w;
    let h2 = d.hy ? Math.max(0.01, ly * d.hy) : b.h;
    if (!b.free || e.shiftKey) {
      const k = d.hx && d.hy ? Math.max(w / b.w, h2 / b.h) : d.hx ? w / b.w : h2 / b.h;
      w = b.w * k;
      h2 = b.h * k;
    }
    const [cx, cy] = rotv(d.hx * w / 2, d.hy * h2 / 2, b.rot);
    o.x = b.x + ax + cx;
    o.y = b.y + ay + cy;
    if (b.free) {
      o.w = Math.min(w, 4);
      o.h = Math.min(h2, 4);
    } else o.scale = clamp(b.scale * w / b.w, 0.02, 8);
  }
  dirty = true;
}

function pick([u, v]) {
  const r = brush.sample;
  const n = 2 * r + 1;
  const px = new Uint8Array(n * n * 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, lastAcc.fbo);
  gl.readPixels(clamp(Math.floor(u * tsize) - r, 0, tsize - n), clamp(Math.floor(v * tsize) - r, 0, tsize - n), n, n, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let wsum = 0;
  for (let i = 3; i < px.length; i += 4) wsum += px[i];
  const avg = [0, 1, 2].map((c) => {
    let s = 0;
    for (let i = c; i < px.length; i += 4) s += wsum ? px[i] * px[i + 3 - c] : px[i];
    return Math.round(wsum ? s / wsum : s / (n * n));
  });
  brush.color = '#' + avg.map((x) => x.toString(16).padStart(2, '0')).join('');
  $('#brush-color').value = brush.color;
  say(`picked ${brush.color}`);
}

function drawGizmo() {
  const dpr = devicePixelRatio || 1;
  const W = Math.round(canvas.getBoundingClientRect().width * dpr);
  if (giz.width !== W) giz.width = giz.height = W;
  const g = gctx;
  g.clearRect(0, 0, W, W);
  g.lineWidth = dpr;
  const b = target(cur());
  if (b) {
    const hw = b.w / 2 * W;
    const hh = b.h / 2 * W;
    const k = 4 * dpr;
    g.save();
    g.translate((0.5 + b.x) * W, (0.5 + b.y) * W);
    g.rotate(b.rot * Math.PI / 180);
    g.strokeStyle = b.zone ? '#57cbde' : '#b9c8d6';
    g.fillStyle = '#ffffff';
    g.setLineDash([6 * dpr, 4 * dpr]);
    g.strokeRect(-hw, -hh, hw * 2, hh * 2);
    g.setLineDash([]);
    g.beginPath();
    g.moveTo(0, -hh);
    g.lineTo(0, -hh - 26 * dpr);
    g.stroke();
    for (const [x, y] of [...HANDLES.map(([hx, hy]) => [hx * hw, hy * hh]), [0, -hh - 26 * dpr]]) {
      g.fillRect(x - k, y - k, k * 2, k * 2);
      g.strokeRect(x - k, y - k, k * 2, k * 2);
    }
    g.restore();
  }
  if (tool === 'magnet' || state.layers.some((l) => l.visible && l.fx.some((f) => f.on && f.id === 'rainbow' && (f.p.toward === 1 || f.p.toward === 2)))) {
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#05080c';
    g.font = `${18 * dpr}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const [u, v] of state.magnets) {
      g.strokeText('✦', u * W, v * W);
      g.fillText('✦', u * W, v * W);
    }
  }
  if (ptr && PAINT.includes(tool)) {
    g.strokeStyle = '#05080c';
    g.beginPath();
    g.arc(ptr[0] * W, ptr[1] * W, brush.size / 2048 * W + dpr, 0, 7);
    g.stroke();
    g.strokeStyle = '#ffffff';
    g.beginPath();
    g.arc(ptr[0] * W, ptr[1] * W, brush.size / 2048 * W, 0, 7);
    g.stroke();
  }
}


