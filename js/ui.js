'use strict';

function ctl(d, get, set) {
  const label = h('span', { textContent: d.l || d.k.replace(/_/g, ' ') });
  if (d.t === 'n') {
    const out = h('output', { textContent: fmt(get()) });
    const put = (e, v) => {
      set(v);
      e.target.value = v;
      out.textContent = fmt(v);
      dirty = true;
    };
    return h('label', { class: 'row' }, label, h('input', {
      type: 'range', min: d.min, max: d.max, step: d.step, value: get(), title: 'double-click to reset',
      oninput: (e) => put(e, +e.target.value),
      onchange: commit,
      ondblclick: (e) => { put(e, d.v); commit(); },
    }), out);
  }
  if (d.t === 'c') {
    return h('label', { class: 'row' }, label, h('input', { type: 'color', value: get(), oninput: (e) => { set(e.target.value); dirty = true; }, onchange: commit }));
  }
  if (d.t === 'o') {
    return h('label', { class: 'row' }, label, h('select', { onchange: (e) => { set(+e.target.value); dirty = true; commit(); } },
      ...d.opts.map((o, i) => h('option', { value: i, textContent: o, selected: i === get() }))));
  }
  return h('label', { class: 'row' }, label, h('input', { type: 'checkbox', checked: !!get(), onchange: (e) => { set(e.target.checked ? 1 : 0); dirty = true; commit(); } }));
}

const prop = (obj, d) => ctl(d, () => obj[d.k], (v) => { obj[d.k] = v; });

function uiLayers() {
  const ol = $('#layers');
  ol.replaceChildren();
  for (let i = state.layers.length - 1; i >= 0; i--) {
    const L = state.layers[i];
    ol.append(h('li', { class: `layer${L.id === state.sel ? ' sel' : ''}${L.visible ? '' : ' off'}`, onclick: () => { state.sel = L.id; ui(); } },
      h('button', { class: 'eye', title: 'show / hide', textContent: L.visible ? '◉' : '○', onclick: (e) => { e.stopPropagation(); L.visible = !L.visible; commit(); ui(); } }),
      h('span', { class: 'glyph', textContent: GLYPH[L.type] }),
      h('span', { class: 'name', textContent: L.name }),
      h('span', { class: 'count', textContent: L.fx.length ? `fx${L.fx.length}` : '' })));
  }
  if (!state.layers.length) ol.append(h('li', { class: 'empty', textContent: 'no layers — drop an image' }));
}

function uiProps() {
  const box = $('#props');
  box.replaceChildren();
  const L = cur();
  if (!L) return box.append(h('div', { class: 'empty', textContent: 'nothing selected' }));
  box.append(
    h('label', { class: 'row' }, h('span', { textContent: 'name' }), h('input', { type: 'text', value: L.name, maxLength: 40, oninput: (e) => { L.name = e.target.value; }, onchange: () => { commit(); uiLayers(); uiFx(); } })),
    prop(L, O('blend', BLENDS)),
    prop(L, N('opacity', 0, 1, 1)));
  if (movable(L)) box.append(prop(L, N('x', -1, 1, 0)), prop(L, N('y', -1, 1, 0)), prop(L, N('rot', -180, 180, 0, 1)));
  if (L.type === 'image' || L.type === 'text') box.append(prop(L, N('scale', 0.02, 4, 1, 0.01)), ctl(B('flip'), () => L.flip, (v) => { L.flip = !!v; }));
  if (L.type === 'shape') {
    box.append(prop(L, O('kind', SHAPES)), prop(L, N('w', 0.01, 2, 0.5)), prop(L, N('h', 0.01, 2, 0.5)), prop(L, B('filled')),
      prop(L, { ...C('fc'), l: 'fill' }), prop(L, { ...C('sc'), l: 'stroke' }), prop(L, { ...N('sw', 0, 80, 0, 0.5), l: 'stroke w' }),
      prop(L, { ...N('rad', 0, 1, 0), l: 'round' }), prop(L, N('sides', 3, 12, 3, 1)));
  }
  if (L.type === 'text') {
    const t = L.text;
    box.append(
      h('label', { class: 'row' }, h('span', { textContent: 'text' }), h('textarea', { value: t.str, maxLength: 500, rows: 2, oninput: (e) => { t.str = e.target.value; dirty = true; }, onchange: commit })),
      ctl(O('font', FONTS), () => FONTS.indexOf(t.font), (v) => { t.font = FONTS[v]; }),
      prop(t, C('color')), prop(t, C('stroke')), prop(t, { ...N('sw', 0, 20, 0, 0.5), l: 'stroke w' }),
      ctl(B('bold'), () => t.bold, (v) => { t.bold = !!v; }),
      ctl(B('italic'), () => t.italic, (v) => { t.italic = !!v; }));
  }
  if (L.type === 'gen') box.append(...GEN[L.gen.id].p.map((d) => prop(L.gen.p, d)));
  const z = L.zone;
  box.append(h('h3', { textContent: L.type === 'adjust' ? 'effect zone' : 'clip zone' }),
    ctl(O('shape', ZONES), () => z.shape, (v) => {
      z.shape = v;
      if (v === 7 && !assets.has(L.mask)) L.mask = blankAsset();
      uiProps();
    }));
  if (z.shape >= 1 && z.shape <= 6) box.append(prop(z, N('x', -1, 1, 0)), prop(z, N('y', -1, 1, 0)), prop(z, N('w', 0.01, 2, 0.5)), prop(z, N('h', 0.01, 2, 0.5)), prop(z, N('rot', -180, 180, 0, 1)), prop(z, N('feather', 0, 1, 0)));
  if (z.shape) box.append(prop(z, B('invert')));
  if (z.shape === 7) box.append(h('button', { textContent: 'clear painted zone', onclick: () => { L.mask = blankAsset(); commit(); dirty = true; } }));
}

function setTool(t) {
  tool = t;
  for (const b of $('#tools').children) b.classList.toggle('on', b.dataset.tool === t);
  canvas.classList.toggle('paint', t !== 'move' && t !== 'zone');
  for (const el of $('#brush').querySelectorAll('[data-tools]')) el.hidden = !el.dataset.tools.split(' ').includes(t);
  $('#brush').hidden = !$('#brush').querySelector('[data-tools]:not([hidden])');
  gdirty = true;
}


function uiFx() {
  const box = $('#fx');
  box.replaceChildren();
  const L = cur();
  $('#fx-target').textContent = L ? `→ ${L.name}` : '';
  if (!L) return;
  const act = (text, title, fn) => h('button', { textContent: text, title, onclick: () => { fn(); commit(); ui(); } });
  L.fx.forEach((f, i) => {
    const def = FX[f.id];
    box.append(h('div', { class: `card${f.on ? '' : ' off'}` },
      h('div', { class: 'card-head' },
        h('input', { type: 'checkbox', checked: f.on, title: 'enable', onchange: (e) => { f.on = e.target.checked; commit(); ui(); } }),
        h('button', { class: 'card-name', textContent: `${f.open ? '▾' : '▸'} ${def.name}`, onclick: () => { f.open = !f.open; uiFx(); } }),
        act('⚄', 'randomize', () => { f.p = randParams(def.p); }),
        act('▲', 'apply earlier', () => { if (i > 0) L.fx.splice(i - 1, 0, L.fx.splice(i, 1)[0]); }),
        act('▼', 'apply later', () => { if (i < L.fx.length - 1) L.fx.splice(i + 1, 0, L.fx.splice(i, 1)[0]); }),
        act('✕', 'remove', () => { L.fx.splice(i, 1); })),
      f.open ? h('div', { class: 'card-body' }, ...def.p.map((d) => prop(f.p, d)), prop(f, MIX)) : null));
  });
  if (!L.fx.length) box.append(h('div', { class: 'empty', textContent: L.type === 'adjust' ? 'add effects — they hit everything below this layer' : 'add effects — they hit only this layer' }));
}

function ui() {
  uiLayers();
  uiProps();
  uiFx();
  $('#size').value = state.size;
  dirty = true;
}

function setPlaying(on) {
  state.playing = on;
  $('#play').textContent = on ? '■' : '▶';
  $('#play').classList.toggle('on', on);
}

function moveLayer(d) {
  const i = state.layers.findIndex((l) => l.id === state.sel);
  const j = i + d;
  if (i < 0 || j < 0 || j >= state.layers.length) return;
  [state.layers[i], state.layers[j]] = [state.layers[j], state.layers[i]];
  commit();
  ui();
}

function removeLayer() {
  const i = state.layers.findIndex((l) => l.id === state.sel);
  if (i < 0) return;
  state.layers.splice(i, 1);
  state.sel = state.layers[Math.min(i, state.layers.length - 1)]?.id ?? null;
  commit();
  ui();
}


for (const n of SIZES) $('#size').append(h('option', { value: n, textContent: `${n}px` }));
for (const id in GEN) $('#add-gen').append(h('option', { value: id, textContent: GEN[id].name }));
for (const g of ['glitch', 'retro', 'grunge', 'y2k', 'color', 'stylize', 'distort', 'alpha']) {
  $('#fx-add').append(h('optgroup', { label: g }, ...Object.keys(FX).filter((id) => FX[id].g === g).map((id) => h('option', { value: id, textContent: FX[id].name }))));
}
for (const name in PRESETS) $('#preset').append(h('option', { value: name, textContent: name }));

$('#size').onchange = (e) => { state.size = +e.target.value; commit(); dirty = true; };
$('#ring-toggle').onclick = (e) => { $('#ring').hidden = !$('#ring').hidden; e.target.classList.toggle('on', !$('#ring').hidden); };
$('#play').onclick = () => setPlaying(!state.playing);
$('#time').oninput = (e) => { state.time = +e.target.value; dirty = true; };
$('#undo').onclick = () => travel(-1);
$('#redo').onclick = () => travel(1);
$('#save').onclick = () => saveProject().catch(() => say('save failed'));
$('#load').onclick = () => $('#file-proj').click();
$('#png').onclick = exportPng;
$('#apng').onclick = () => exportApng().catch((e) => say(`apng failed: ${e.message}`));
$('#webm').onclick = exportWebm;
$('#add-img').onclick = () => $('#file-img').click();
$('#add-text').onclick = () => add(textLayer('text'));
$('#add-adjust').onclick = () => add(layer('adjust', 'adjust'));
$('#add-gen').onchange = (e) => { if (e.target.value) add(genLayer(e.target.value)); e.target.value = ''; };
$('#up').onclick = () => moveLayer(1);
$('#down').onclick = () => moveLayer(-1);
$('#del').onclick = removeLayer;
$('#dup').onclick = () => {
  const L = cur();
  if (L) add({ ...JSON.parse(JSON.stringify(L)), id: uid(), name: `${L.name} copy`.slice(0, 40) });
};
$('#fx-add').onchange = (e) => {
  const id = e.target.value;
  e.target.value = '';
  if (!id) return;
  const L = cur();
  if (!L) return addFxLayer(FX[id].name, [mkFx(id)]);
  L.fx.push(mkFx(id));
  commit();
  ui();
};
$('#preset').onchange = (e) => {
  const name = e.target.value;
  e.target.value = '';
  if (name) addFxLayer(name, PRESETS[name].map(([id, p, mix]) => mkFx(id, p, mix)));
};
$('#chaos').onclick = () => {
  const pool = [...CHAOS];
  const list = [];
  for (let i = 3 + Math.floor(Math.random() * 3); i > 0; i--) {
    const id = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    list.push(mkFx(id, randParams(FX[id].p), 0.4 + Math.random() * 0.6));
  }
  addFxLayer('chaos', list);
};
$('#file-img').onchange = (e) => { importImages([...e.target.files]); e.target.value = ''; };
$('#file-proj').onchange = (e) => { if (e.target.files[0]) loadProject(e.target.files[0]); e.target.value = ''; };

TIPS.forEach((s, i) => $('#brush-tip').append(h('option', { value: i, textContent: s })));
for (const k of ['color', 'size', 'hard', 'flow', 'smooth', 'tol', 'strength', 'soft', 'feather', 'match', 'sample', 'tip']) {
  const el = $(`#brush-${k}`);
  el.value = brush[k];
  el.oninput = () => {
    brush[k] = k === 'color' ? el.value : +el.value;
    gdirty = true;
  };
}
for (const id in FX) $('#fx-brush').append(h('option', { value: id, textContent: FX[id].name }));
SHAPES.forEach((s, i) => $('#add-shape').append(h('option', { value: i, textContent: s })));
$('#fx-brush').onchange = (e) => { if (e.target.value) fxBrush(e.target.value); e.target.value = ''; };
$('#add-shape').onchange = (e) => { if (e.target.value) add(shapeLayer(+e.target.value)); e.target.value = ''; };
$('#help-open').onclick = () => $('#help').showModal();
$('#help-close').onclick = () => $('#help').close();

