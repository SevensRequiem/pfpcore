'use strict';

Object.assign(FX, {
  wave: {
    name: 'wave', g: 'distort',
    p: [N('amp', 0, 100, 12), N('freq', 0, 40, 6), N('speed', 0, 10, 1), O('axis', ['x', 'y', 'both'])],
    src: `vec4 fx(vec2 uv){
  vec2 d=vec2(sin(uv.y*u_freq*TAU+u_time*u_speed*TAU/2.),sin(uv.x*u_freq*TAU+u_time*u_speed*TAU/2.))*u_amp/1024.;
  if(u_axis<.5)d.y=0.;else if(u_axis<1.5)d.x=0.;
  return tx(fract(uv+d));
}`,
  },
  kaleido: {
    name: 'kaleidoscope', g: 'distort',
    p: [N('segments', 1, 16, 6, 1), N('rotation', 0, 360, 0, 1), N('zoom', 0.2, 3, 1)],
    src: `vec4 fx(vec2 uv){
  vec2 p=uv-.5;float a=atan(p.y,p.x)+radians(u_rotation),r=length(p),sg=TAU/u_segments;
  a=abs(mod(a,sg)-sg*.5);p=r*vec2(cos(a),sin(a))/u_zoom;
  return tx(abs(fract((p+.5)*.5)*2.-1.));
}`,
  },
  mirror: {
    name: 'mirror', g: 'distort',
    p: [O('mode', ['left', 'right', 'top', 'bottom', 'quad'])],
    src: `vec4 fx(vec2 uv){
  if(u_mode<.5||u_mode>3.5)uv.x=uv.x>.5?1.-uv.x:uv.x;
  else if(u_mode<1.5)uv.x=uv.x<.5?1.-uv.x:uv.x;
  if(u_mode>3.5||(u_mode>1.5&&u_mode<2.5))uv.y=uv.y>.5?1.-uv.y:uv.y;
  else if(u_mode>2.5)uv.y=uv.y<.5?1.-uv.y:uv.y;
  return tx(uv);
}`,
  },
  tile: {
    name: 'tile', g: 'distort',
    p: [N('count', 1, 12, 3, 1), N('offset', 0, 1, 0), B('flip')],
    src: `vec4 fx(vec2 uv){
  vec2 p=uv*u_count;p.x+=floor(p.y)*u_offset;vec2 f=fract(p);
  if(u_flip>.5)f=mix(f,1.-f,mod(floor(p),2.));
  return tx(f);
}`,
  },
  bulge: {
    name: 'bulge', g: 'distort',
    p: [N('strength', -1, 1, 0.5), N('radius', 0.05, 1, 0.5), N('cx', 0, 1, 0.5), N('cy', 0, 1, 0.5)],
    src: `vec4 fx(vec2 uv){
  vec2 ctr=vec2(u_cx,u_cy),p=uv-ctr;float r=min(length(p)/u_radius,1.);
  return tx(ctr+p*(1.-u_strength*(1.-r)*(1.-r)));
}`,
  },
  swirl: {
    name: 'swirl', g: 'distort',
    p: [N('angle', -720, 720, 180, 1), N('radius', 0.05, 1, 0.5), N('cx', 0, 1, 0.5), N('cy', 0, 1, 0.5)],
    src: `vec4 fx(vec2 uv){
  vec2 ctr=vec2(u_cx,u_cy),p=uv-ctr;float k=max(0.,1.-length(p)/u_radius);
  return tx(ctr+rot(radians(u_angle)*k*k)*p);
}`,
  },
});
