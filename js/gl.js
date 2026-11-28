'use strict';

const canvas = $('#gl');
const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
if (!gl) {
  say('webgl2 is not available in this browser');
  throw new Error('webgl2 unavailable');
}
const MAXTEX = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE));
const textCanvas = document.createElement('canvas');
const ctx2 = textCanvas.getContext('2d');

gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
gl.bindVertexArray(gl.createVertexArray());
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

function texture(mips) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

const targets = [0, 1, 2, 3].map(() => {
  const tex = texture(false);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fbo };
});

function prog(key, frag, vert = VERT) {
  let p = progs.get(key);
  if (p) return p;
  const pr = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, PRELUDE + frag]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`shader ${key}: ${gl.getShaderInfoLog(s)}`);
    gl.attachShader(pr, s);
  }
  gl.bindAttribLocation(pr, 0, 'a');
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(`link ${key}: ${gl.getProgramInfoLog(pr)}`);
  p = { pr, u: {} };
  progs.set(key, p);
  return p;
}

const U = (p, name) => (name in p.u ? p.u[name] : (p.u[name] = gl.getUniformLocation(p.pr, name)));
const decl = (defs) => defs.map((d) => `uniform ${d.t === 'c' ? 'vec3' : 'float'} u_${d.k};`).join('') + '\n';
const core = (name) => prog(name, CORE[name], name === 'screen' ? VERT_SCREEN : VERT);
const fxProg = (id) => prog('fx:' + id, decl(FX[id].p) + FX[id].src + '\nvoid main(){o=mix(texture(u_tex,v_uv),fx(v_uv),u_mix);}');
const genProg = (id) => prog('gen:' + id, decl(GEN[id].p) + GEN[id].src + '\nvoid main(){o=gen(v_uv);}');

function color3(p, name, v) {
  const n = parseInt(v.slice(1), 16);
  gl.uniform3f(U(p, name), (n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function setParams(p, defs, vals) {
  for (const d of defs) {
    if (d.t === 'c') color3(p, 'u_' + d.k, vals[d.k]);
    else gl.uniform1f(U(p, 'u_' + d.k), vals[d.k]);
  }
}

function pass(p, dst, tex, set) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fbo : null);
  gl.useProgram(p.pr);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform1i(U(p, 'u_tex'), 0);
  gl.uniform2f(U(p, 'u_res'), tsize, tsize);
  gl.uniform1f(U(p, 'u_time'), state.time);
  gl.uniform1i(U(p, 'u_nmag'), state.magnets.length);
  if (state.magnets.length) gl.uniform2fv(U(p, 'u_mag'), state.magnets.flat());
  if (set) set(p);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function textTex(L) {
  const t = L.text;
  const key = JSON.stringify(t);
  let c = textCache.get(L.id);
  if (c && c.key === key) return c;
  if (!c) textCache.set(L.id, c = { tex: texture(true) });
  c.key = key;
  c.w = 0;
  const lines = t.str.split('\n');
  const fam = /^(serif|sans-serif|monospace|cursive|fantasy)$/.test(t.font) ? t.font : `"${t.font}"`;
  let px = 220;
  const font = () => `${t.italic ? 'italic ' : ''}${t.bold ? 'bold ' : ''}${px}px ${fam}`;
  ctx2.font = font();
  let w = Math.max(...lines.map((s) => ctx2.measureText(s).width));
  if (!(w > 0)) return c;
  if (w > MAXTEX * 0.8) {
    px = Math.floor(px * MAXTEX * 0.8 / w);
    ctx2.font = font();
    w = Math.max(...lines.map((s) => ctx2.measureText(s).width));
  }
  const lh = px * 1.15;
  const sw = t.sw * px / 50;
  const pad = px * 0.3 + sw;
  textCanvas.width = Math.ceil(w + pad * 2);
  textCanvas.height = Math.ceil(lines.length * lh + pad * 2);
  ctx2.font = font();
  ctx2.textAlign = 'center';
  ctx2.textBaseline = 'middle';
  ctx2.lineJoin = 'round';
  ctx2.lineWidth = sw;
  ctx2.strokeStyle = t.stroke;
  ctx2.fillStyle = t.color;
  lines.forEach((s, i) => {
    const y = pad + lh * (i + 0.5);
    if (sw > 0) ctx2.strokeText(s, textCanvas.width / 2, y);
    ctx2.fillText(s, textCanvas.width / 2, y);
  });
  gl.bindTexture(gl.TEXTURE_2D, c.tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textCanvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  c.w = textCanvas.width;
  c.h = textCanvas.height;
  c.unit = textCanvas.height / px * 0.16;
  return c;
}

function sourceOf(L) {
  if (L.type === 'image') {
    const a = assets.get(L.asset);
    if (!a) return null;
    const r = a.w / a.h;
    return { tex: a.tex, sx: r >= 1 ? r : 1, sy: r >= 1 ? 1 : 1 / r };
  }
  const c = textTex(L);
  return c.w ? { tex: c.tex, sx: c.unit * c.w / c.h, sy: c.unit } : null;
}

function render() {
  const n = state.size;
  if (tsize !== n) {
    tsize = n;
    canvas.width = canvas.height = n;
    for (const t of targets) {
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
  }
  gl.viewport(0, 0, n, n);
  let [acc, spare, a, b] = targets;
  gl.bindFramebuffer(gl.FRAMEBUFFER, acc.fbo);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  for (const L of state.layers) {
    if (!L.visible || L.opacity <= 0) continue;
    if (L.type === 'adjust') pass(core('copy'), a, acc.tex);
    else if (L.type === 'gen') pass(genProg(L.gen.id), a, acc.tex, (p) => setParams(p, GEN[L.gen.id].p, L.gen.p));
    else if (L.type === 'shape') {
      pass(core('shape'), a, acc.tex, (p) => {
        gl.uniform2f(U(p, 'u_pos'), L.x, L.y);
        gl.uniform2f(U(p, 'u_hs'), L.w / 2, L.h / 2);
        gl.uniform1f(U(p, 'u_rot'), L.rot * Math.PI / 180);
        gl.uniform1f(U(p, 'u_rad'), L.rad * Math.min(L.w, L.h) / 2);
        gl.uniform1f(U(p, 'u_sides'), L.sides);
        gl.uniform1f(U(p, 'u_sw'), L.sw / 1024);
        gl.uniform1f(U(p, 'u_fill'), L.filled ? 1 : 0);
        gl.uniform1i(U(p, 'u_kind'), L.kind);
        color3(p, 'u_fc', L.fc);
        color3(p, 'u_sc', L.sc);
      });
    } else {
      const s = sourceOf(L);
      if (!s) continue;
      pass(core('src'), a, s.tex, (p) => {
        gl.uniform2f(U(p, 'u_pos'), L.x, L.y);
        gl.uniform2f(U(p, 'u_size'), s.sx * L.scale, s.sy * L.scale);
        gl.uniform1f(U(p, 'u_rot'), L.rot * Math.PI / 180);
        gl.uniform1f(U(p, 'u_flipx'), L.flip ? 1 : 0);
      });
    }
    for (const f of L.fx) {
      if (!f.on) continue;
      pass(fxProg(f.id), b, a.tex, (p) => {
        gl.uniform1f(U(p, 'u_mix'), f.mix);
        setParams(p, FX[f.id].p, f.p);
      });
      [a, b] = [b, a];
    }
    pass(core('comp'), spare, a.tex, (p) => {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, acc.tex);
      gl.uniform1i(U(p, 'u_dst'), 1);
      gl.uniform1f(U(p, 'u_op'), L.opacity);
      gl.uniform1i(U(p, 'u_mode'), L.blend);
      gl.uniform1f(U(p, 'u_replace'), L.type === 'adjust' ? 1 : 0);
      const z = L.zone;
      const mask = z.shape === 7 ? assets.get(L.mask) : null;
      gl.uniform1i(U(p, 'u_zone'), z.shape === 7 && !mask ? 0 : z.shape);
      gl.uniform1i(U(p, 'u_mask'), 2);
      if (mask) {
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, mask.tex);
      }
      gl.uniform2f(U(p, 'u_zpos'), z.x, z.y);
      gl.uniform2f(U(p, 'u_zhs'), z.w / 2, z.h / 2);
      gl.uniform1f(U(p, 'u_zrot'), z.rot * Math.PI / 180);
      gl.uniform1f(U(p, 'u_zfeather'), z.feather * 0.25);
      gl.uniform1f(U(p, 'u_zinv'), z.invert);
    });
    [acc, spare] = [spare, acc];
  }
  lastAcc = acc;
  pass(core('screen'), null, acc.tex);
}

