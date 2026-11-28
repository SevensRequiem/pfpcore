'use strict';

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function chunk(type, data) {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  let c = ~0;
  for (let i = 4; i < 8 + data.length; i++) c = CRC[(c ^ out[i]) & 255] ^ (c >>> 8);
  dv.setUint32(8 + data.length, ~c >>> 0);
  return out;
}

const u32 = (...v) => {
  const out = new Uint8Array(v.length * 4);
  v.forEach((x, i) => new DataView(out.buffer).setUint32(i * 4, x));
  return out;
};

async function encodeApng(frames, n, fps) {
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', new Uint8Array([...u32(n, n), 8, 6, 0, 0, 0])), chunk('acTL', u32(frames.length, 0))];
  let seq = 0;
  for (let i = 0; i < frames.length; i++) {
    const raw = new Uint8Array(n * (n * 4 + 1));
    for (let y = 0; y < n; y++) raw.set(frames[i].subarray(y * n * 4, (y + 1) * n * 4), y * (n * 4 + 1) + 1);
    const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
    const fc = new Uint8Array(26);
    const dv = new DataView(fc.buffer);
    dv.setUint32(0, seq++);
    dv.setUint32(4, n);
    dv.setUint32(8, n);
    dv.setUint16(20, 1);
    dv.setUint16(22, fps);
    parts.push(chunk('fcTL', fc));
    if (i === 0) parts.push(chunk('IDAT', z));
    else {
      const fd = new Uint8Array(4 + z.length);
      fd.set(u32(seq++));
      fd.set(z, 4);
      parts.push(chunk('fdAT', fd));
    }
  }
  parts.push(chunk('IEND', new Uint8Array(0)));
  return new Blob(parts, { type: 'image/apng' });
}

async function exportApng() {
  const keep = { size: state.size, time: state.time, playing: state.playing };
  const n = Math.min(state.size, 512);
  const fps = 12;
  const frames = [];
  state.playing = false;
  state.size = n;
  try {
    for (let i = 0; i < LOOP * fps; i++) {
      state.time = i / fps;
      render();
      const px = new Uint8Array(n * n * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, lastAcc.fbo);
      gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, px);
      frames.push(px);
    }
  } finally {
    Object.assign(state, keep);
    dirty = true;
  }
  say('encoding apng…');
  download(await encodeApng(frames, n, fps), 'pfp-anim.png');
  say(`exported ${frames.length} frames at ${n}px`);
}

function exportPng() {
  render();
  canvas.toBlob((b) => {
    download(b, 'pfp.png');
    say(`exported ${state.size}px png`);
  }, 'image/png');
}

function exportWebm() {
  const type = ['video/webm;codecs=vp9', 'video/webm'].find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
  if (!type) return say('this browser cannot record webm');
  const rec = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 8e6 });
  const chunks = [];
  const was = state.playing;
  rec.ondataavailable = (e) => chunks.push(e.data);
  rec.onstop = () => {
    setPlaying(was);
    download(new Blob(chunks, { type: 'video/webm' }), 'pfp.webm');
    say('exported webm');
  };
  setPlaying(true);
  rec.start();
  say('recording 4s…');
  setTimeout(() => rec.stop(), 4000);
}


