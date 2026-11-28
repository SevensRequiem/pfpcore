'use strict';

if (gl) {
  let last = 0;
  function frame(ts) {
    const dt = Math.min((ts - last) / 1000, 0.1);
    last = ts;
    if (state.playing) {
      state.time = (state.time + dt) % LOOP;
      $('#time').value = state.time;
      dirty = true;
    }
    try {
      if (paint.dirty) uploadPaint();
      if (dirty) {
        dirty = false;
        gdirty = true;
        render();
      }
      if (gdirty) {
        gdirty = false;
        drawGizmo();
      }
    } catch (err) {
      say(err.message);
    }
    requestAnimationFrame(frame);
  }

  state.layers = [
    genLayer('gradient', { type: 1, a: '#0a1626', b: '#57cbde' }),
    genLayer('sparkles'),
    textLayer('drop\nan img', { scale: 1.2, rot: -6, fx: [mkFx('outline', { color: '#9a8ed6', width: 6 }), mkFx('shadow', { dx: 8, dy: 8, blur: 0, color: '#57cbde', opacity: 1 })] }),
    layer('adjust', 'webcore', { fx: PRESETS.webcore.map(([id, p, mix]) => mkFx(id, p, mix)) }),
  ];
  state.sel = state.layers[2].id;
  setTool('move');
  commit();
  ui();
  document.fonts.ready.then(() => {
    for (const c of textCache.values()) c.key = '';
    dirty = true;
  });
  requestAnimationFrame(frame);
}
