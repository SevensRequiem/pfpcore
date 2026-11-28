'use strict';

Object.assign(GEN, {
  fill: {
    name: 'solid fill',
    p: [C('color', '#12061f'), N('alpha', 0, 1, 1)],
    src: 'vec4 gen(vec2 uv){return vec4(u_color,u_alpha);}',
  },
  gradient: {
    name: 'gradient',
    p: [C('a', '#2a0f4d'), C('b', '#ff6b9d'), N('angle', 0, 360, 90, 1), O('type', ['linear', 'radial', 'conic'])],
    src: `vec4 gen(vec2 uv){
  vec2 p=uv-.5;float r=radians(u_angle);
  float t=u_type<.5?dot(p,vec2(cos(r),sin(r)))+.5:u_type<1.5?length(p)*1.414:fract(atan(p.y,p.x)/TAU+u_angle/360.);
  return vec4(mix(u_a,u_b,clamp(t,0.,1.)),1.);
}`,
  },
  checker: {
    name: 'checker',
    p: [C('a', '#ffffff'), C('b', '#ff6b9d'), N('count', 1, 64, 8, 1)],
    src: 'vec4 gen(vec2 uv){vec2 c=floor(uv*u_count);return vec4(mod(c.x+c.y,2.)<.5?u_a:u_b,1.);}',
  },
  stripes: {
    name: 'stripes',
    p: [C('a', '#b48cff'), C('b', '#12061f'), N('count', 1, 64, 12, 1), N('angle', 0, 360, 45, 1), N('ratio', 0, 1, 0.5), N('scroll', 0, 4, 0)],
    src: `vec4 gen(vec2 uv){
  float r=radians(u_angle);
  return vec4(fract(dot(uv-.5,vec2(cos(r),sin(r)))*u_count+u_time*u_scroll)<u_ratio?u_a:u_b,1.);
}`,
  },
  noise: {
    name: 'tv static',
    p: [N('size', 1, 32, 2, 1), B('color'), N('alpha', 0, 1, 1)],
    src: `vec4 gen(vec2 uv){
  vec2 p=floor(uv*u_res/(u_size*S))+h11(floor(u_time*24.))*500.;
  return vec4(u_color>.5?vec3(h21(p),h21(p+7.7),h21(p+13.1)):vec3(h21(p)),u_alpha);
}`,
  },
  plasma: {
    name: 'plasma',
    p: [C('a', '#1a0033'), C('b', '#ff3df2'), C('c', '#57cbde'), N('scale', 1, 30, 8), N('speed', 0, 5, 1)],
    src: `vec4 gen(vec2 uv){
  vec2 p=uv*u_scale;float t=u_time*u_speed*TAU/2.;
  float v=sin(p.x+t)+sin(p.y*1.3-t)+sin((p.x+p.y)*.7+t)+sin(length(p-u_scale*.5)*1.5-t);v=v*.125+.5;
  return vec4(v<.5?mix(u_a,u_b,v*2.):mix(u_b,u_c,v*2.-1.),1.);
}`,
  },
  sparkles: {
    name: 'sparkles',
    p: [C('color', '#ffffff'), N('count', 2, 40, 9, 1), N('size', 0, 1, 0.5), N('density', 0, 1, 0.5), N('twinkle', 0, 4, 1, 0.5), N('seed', 0, 100, 0, 1)],
    src: `vec4 gen(vec2 uv){
  float a=0.;vec2 g=uv*u_count,id=floor(g);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 c=id+vec2(x,y)+u_seed*1.7;float r=h21(c);if(r>u_density)continue;
    vec2 d=g-(id+vec2(x,y)+.2+.6*vec2(h21(c+1.3),h21(c+7.9)));
    float sz=u_size*(.3+.7*h21(c+4.4))*(.6+.4*sin(u_time*u_twinkle*TAU/2.+r*40.));
    a=max(a,smoothstep(0.,.35,1.-(sqrt(abs(d.x))+sqrt(abs(d.y)))/sqrt(sz+1e-4)));
  }
  return vec4(u_color,a);
}`,
  },
  grid: {
    name: 'grid',
    p: [C('color', '#57cbde'), N('count', 1, 40, 10, 1), N('thick', 0.5, 12, 2), B('floor'), N('scroll', 0, 4, 0, 0.5)],
    src: `vec4 gen(vec2 uv){
  vec2 p=uv;float fade=1.;
  if(u_floor>.5){float y=uv.y-.5;if(y<.004)return vec4(0.);p=vec2((uv.x-.5)/y,1./y+u_time*u_scroll*2.)*.25;fade=smoothstep(0.,.12,y);}
  vec2 q=p*u_count,f=fract(q),w=max(fwidth(q),1e-5);
  vec2 d=min(f,1.-f)/w;
  return vec4(u_color,(1.-smoothstep(u_thick*S*.5,u_thick*S*.5+1.,min(d.x,d.y)))*fade);
}`,
  },
  bars: {
    name: 'test bars',
    p: [N('alpha', 0, 1, 1)],
    src: `vec4 gen(vec2 uv){
  vec3 k[7]=vec3[7](vec3(.75),vec3(.75,.75,0.),vec3(0.,.75,.75),vec3(0.,.75,0.),vec3(.75,0.,.75),vec3(.75,0.,0.),vec3(0.,0.,.75));
  int i=min(int(uv.x*7.),6);
  vec3 c=uv.y<.7?k[i]:uv.y<.78?k[6-i]*step(.5,mod(float(i)+1.,2.)):vec3(step(uv.x,.5)*h21(floor(uv*vec2(60.,1.))));
  return vec4(c,u_alpha);
}`,
  },
});

const PRESETS = {
  breakcore: [['color', { contrast: 1.6, saturation: 1.5 }], ['sharpen', { amount: 2 }], ['slices', { amount: 90, prob: 0.35 }], ['rgbsplit', { amount: 10 }], ['halftone', { size: 5, mode: 1 }, 0.35], ['grain', { amount: 0.3 }]],
  glitchcore: [['blocks', {}], ['pixelsort', {}], ['rgbsplit', { amount: 18, angle: 20 }], ['bitrot', { value: 40 }, 0.25], ['interlace', { offset: 6 }]],
  webcore: [['bloom', { threshold: 0.5, radius: 40, strength: 0.7 }], ['gradmap', {}, 0.35], ['dither', { levels: 6 }], ['crt', { curve: 0, mask: 0.15, scan: 0.25, vignette: 0.2 }]],
  'deep fried': [['sharpen', { amount: 4, radius: 2 }], ['color', { saturation: 2.6, contrast: 1.7 }], ['jpeg', { rot: 0.9 }], ['grain', { amount: 0.35, color: 1 }]],
  'vhs rip': [['vhs', {}], ['bloom', { threshold: 0.5, radius: 20, strength: 0.6 }], ['crt', {}]],
  dreamcore: [['bloom', { threshold: 0.3, radius: 60, strength: 1.6 }], ['color', { brightness: 0.08, saturation: 0.8, contrast: 0.9 }], ['ghost', { copies: 3, dx: 14, decay: 0.5, hue: 0.08 }], ['grain', { amount: 0.2 }]],
  '1-bit': [['color', { contrast: 1.4 }], ['dither', { mono: 1, scale: 3 }], ['gradmap', { a: '#0b0014', b: '#b48cff', c: '#f4eaff' }]],
  'neon wire': [['edges', { strength: 3 }], ['ghost', { dx: 8, dy: 8, hue: 0.2 }], ['rgbsplit', { amount: 6 }], ['bloom', { threshold: 0.2, radius: 30, strength: 1.5 }]],
  databend: [['displace', { amount: 120 }], ['bitrot', { op: 4, value: 3 }, 0.5], ['slices', { amount: 200, density: 14, prob: 0.5 }], ['jpeg', { rot: 0.6, block: 16 }]],
};

const CHAOS = ['blocks', 'slices', 'rgbsplit', 'pixelsort', 'bitrot', 'displace', 'interlace', 'melt', 'jpeg', 'dither', 'vhs', 'grain', 'color', 'gradmap', 'posterize', 'solarize', 'bloom', 'sharpen', 'ghost', 'halftone', 'wave', 'kaleido', 'mirror', 'swirl'];
const MIX = N('mix', 0, 1, 1);
