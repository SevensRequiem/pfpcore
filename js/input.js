'use strict';

canvas.addEventListener('pointerdown', (e) => {
  if (e.button || stroke || drag) return;
  canvas.setPointerCapture(e.pointerId);
  if (tool === 'pick') pick(uvOf(e));
  else if (tool === 'wand') wand(uvOf(e), e.shiftKey).catch(() => say('the wand could not read this layer'));
  else if (PAINT.includes(tool)) {
    beginStroke(uvOf(e), e.timeStamp).catch(() => {
      stroke = null;
      say('could not paint on this layer');
    });
  } else beginDrag(e);
});
canvas.addEventListener('pointermove', (e) => {
  ptr = uvOf(e);
  gdirty = true;
  if (stroke) {
    stroke.raw = ptr;
    stroke.pts.push([ptr[0], ptr[1], e.timeStamp]);
    drain(stroke);
  } else if (drag) moveDrag(e);
});
function endPointer() {
  if (stroke) {
    if (brush.smooth && stroke.raw) stroke.pts.push(stroke.raw);
    stroke.done = true;
    drain(stroke);
  }
  if (!drag) return;
  drag = null;
  commit();
  uiProps();
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', () => { ptr = null; gdirty = true; });

let settleTimer = 0;
function settle() {
  dirty = true;
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => { commit(); uiProps(); }, 300);
}

function scaleBox(b, k) {
  if (b.free) {
    b.o.w = clamp(b.w * k, 0.01, 4);
    b.o.h = clamp(b.h * k, 0.01, 4);
  } else b.o.scale = clamp(b.scale * k, 0.02, 8);
  settle();
}

function setBrush(k, v) {
  brush[k] = v;
  $(`#brush-${k}`).value = v;
  gdirty = true;
}

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const d = e.deltaY || e.deltaX;
  if (PAINT.includes(tool)) return setBrush('size', clamp(brush.size * Math.exp(-d * 0.0015), 2, 400));
  const b = target(cur());
  if (!b) return;
  if (e.shiftKey) {
    b.o.rot = ((b.rot + Math.sign(d) * 5 + 540) % 360) - 180;
    settle();
  } else scaleBox(b, Math.exp(-d * 0.0015));
}, { passive: false });

addEventListener('resize', () => { gdirty = true; });
addEventListener('dragover', (e) => { e.preventDefault(); $('#frame').classList.add('drag'); });
addEventListener('dragleave', () => $('#frame').classList.remove('drag'));
addEventListener('drop', (e) => {
  e.preventDefault();
  $('#frame').classList.remove('drag');
  const files = [...e.dataTransfer.files];
  const proj = files.find((f) => f.name.endsWith('.json'));
  if (proj) loadProject(proj);
  else importImages(files);
});
addEventListener('paste', (e) => {
  const files = [...e.clipboardData.files];
  if (files.length) importImages(files);
});

const binds = new Map();
function bind(keys, label, fn) {
  $('#keys').append(h('dt', { textContent: keys }), h('dd', { textContent: label }));
  for (const k of keys.split(' / ')) binds.set(k, fn);
}
const nudge = (dx, dy) => (e) => {
  const b = target(cur());
  if (!b) return;
  const s = (e.shiftKey ? 10 : 1) / 1024;
  b.o.x = clamp(b.x + dx * s, -2, 2);
  b.o.y = clamp(b.y + dy * s, -2, 2);
  settle();
};
const grow = (k) => () => {
  const b = target(cur());
  if (b) scaleBox(b, k);
};
const selectStep = (d) => () => {
  const L = state.layers[state.layers.findIndex((l) => l.id === state.sel) + d];
  if (!L) return;
  state.sel = L.id;
  ui();
};

for (const [id, key, label] of TOOLS) {
  const b = h('button', { title: `${id} tool`, onclick: () => setTool(id) }, label, h('kbd', { textContent: key }));
  b.dataset.tool = id;
  $('#tools').append(b);
  bind(key, `${id} tool`, () => setTool(id));
}
bind('u', 'blur brush: paint blur on by hand', () => fxBrush('blur'));
bind('w', 'rainbow brush: paint rainbow aura on by hand', () => fxBrush('rainbow'));
bind('[ / ]', 'brush smaller / bigger', null);
binds.set('[', () => setBrush('size', clamp(brush.size / 1.2, 2, 400)));
binds.set(']', () => setBrush('size', clamp(brush.size * 1.2, 2, 400)));
bind('{ / }', 'brush softer / harder', null);
binds.set('{', () => setBrush('hard', clamp(brush.hard - 0.1, 0, 1)));
binds.set('}', () => setBrush('hard', clamp(brush.hard + 0.1, 0, 1)));
bind('arrows', 'nudge the layer or zone, shift for ×10', null);
for (const [k, dx, dy] of [['arrowleft', -1, 0], ['arrowright', 1, 0], ['arrowup', 0, -1], ['arrowdown', 0, 1]]) {
  binds.set(k, nudge(dx, dy));
  binds.set(`shift+${k}`, nudge(dx, dy));
}
bind('- / =', 'shrink / grow the layer or zone', null);
binds.set('-', grow(1 / 1.05));
binds.set('=', grow(1.05));
bind('t', 'add text', () => add(textLayer('text')));
bind('r', 'add rectangle', () => add(shapeLayer(0)));
bind('o', 'add ellipse', () => add(shapeLayer(1)));
bind('a', 'add adjust layer', () => add(layer('adjust', 'adjust')));
bind('h', 'hide / show layer', () => {
  const L = cur();
  if (!L) return;
  L.visible = !L.visible;
  commit();
  ui();
});
bind(', / .', 'select the layer below / above', null);
binds.set(',', selectStep(-1));
binds.set('.', selectStep(1));
bind('pagedown / pageup', 'lower / raise layer', null);
binds.set('pagedown', () => moveLayer(-1));
binds.set('pageup', () => moveLayer(1));
bind('ctrl+d', 'duplicate layer', () => $('#dup').click());
bind('delete / backspace', 'delete layer', removeLayer);
bind('1 … 0', 'layer opacity 10% … 100%', null);
for (let i = 0; i < 10; i++) {
  binds.set(String(i), () => {
    const L = cur();
    if (!L) return;
    L.opacity = (i || 10) / 10;
    commit();
    ui();
  });
}
bind('x', 'chaos: random effect stack', () => $('#chaos').click());
bind('c', 'circle crop preview', () => $('#ring-toggle').click());
bind('space', 'play / stop', () => setPlaying(!state.playing));
bind('ctrl+z', 'undo', () => travel(-1));
bind('ctrl+shift+z / ctrl+y', 'redo', () => travel(1));
bind('ctrl+s', 'save project', () => $('#save').click());
bind('ctrl+e', 'export png', exportPng);
bind('escape', 'back to the move tool', () => setTool('move'));
bind('?', 'this list', () => $('#help').showModal());
$('#keys').append(h('dt', { textContent: 'shift' }), h('dd', { textContent: 'while resizing keeps proportions, while rotating snaps to 15°, on a magnet removes it, with the wand flips connected / everywhere' }));

addEventListener('keydown', (e) => {
  const k = e.key === ' ' ? 'space' : e.key.toLowerCase();
  if ($('#help').open || e.target.matches('input[type="text"], textarea, select')) return;
  if (k.startsWith('arrow') && e.target.matches('input[type="range"]')) return;
  const mod = e.ctrlKey || e.metaKey;
  const fn = binds.get((mod ? 'ctrl+' : '') + (e.shiftKey && (mod || k.length > 1) ? 'shift+' : '') + k);
  if (!fn) return;
  e.preventDefault();
  fn(e);
});

