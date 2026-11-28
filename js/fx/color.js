'use strict';

Object.assign(FX, {
  color: {
    name: 'color adjust', g: 'color',
    p: [N('brightness', -1, 1, 0), N('contrast', 0, 3, 1), N('saturation', 0, 3, 1), N('hue', 0, 360, 0, 1), N('gamma', 0.2, 3, 1), N('cycle', 0, 4, 0)],
    src: `vec4 fx(vec2 uv){
  vec4 c=tx(uv);vec3 k=hsv(c.rgb);k.x=fract(k.x+u_hue/360.+u_time*u_cycle);k.y=clamp(k.y*u_saturation,0.,1.);
  vec3 r=(rgb(k)-.5)*u_contrast+.5+u_brightness;
  return vec4(pow(max(r,0.),vec3(1./u_gamma)),c.a);
}`,
  },
  gradmap: {
    name: 'gradient map', g: 'color',
    p: [C('a', '#1a0033'), C('b', '#ff3df2'), C('c', '#c8fffa')],
    src: `vec4 fx(vec2 uv){
  vec4 k=tx(uv);float l=luma(k.rgb);
  return vec4(l<.5?mix(u_a,u_b,l*2.):mix(u_b,u_c,l*2.-1.),k.a);
}`,
  },
  threshold: {
    name: 'threshold', g: 'color',
    p: [N('level', 0, 1, 0.5), N('soft', 0, 0.5, 0.02), C('dark', '#000000'), C('light', '#ffffff')],
    src: `vec4 fx(vec2 uv){
  vec4 c=tx(uv);
  return vec4(mix(u_dark,u_light,smoothstep(u_level-u_soft,u_level+u_soft+1e-4,luma(c.rgb))),c.a);
}`,
  },
  posterize: {
    name: 'posterize', g: 'color',
    p: [N('levels', 2, 32, 5, 1)],
    src: 'vec4 fx(vec2 uv){vec4 c=tx(uv);return vec4(min(floor(c.rgb*u_levels),u_levels-1.)/(u_levels-1.),c.a);}',
  },
  invert: {
    name: 'invert', g: 'color',
    p: [B('r', 1), B('g', 1), B('b', 1)],
    src: 'vec4 fx(vec2 uv){vec4 c=tx(uv);return vec4(mix(c.rgb,1.-c.rgb,vec3(u_r,u_g,u_b)),c.a);}',
  },
  solarize: {
    name: 'solarize', g: 'color',
    p: [N('level', 0, 1, 0.5)],
    src: 'vec4 fx(vec2 uv){vec4 c=tx(uv);return vec4(mix(c.rgb,1.-c.rgb,step(u_level,c.rgb)),c.a);}',
  },
});
