'use strict';

Object.assign(FX, {
  jpeg: {
    name: 'jpeg rot', g: 'retro',
    p: [N('rot', 0, 1, 0.7), N('block', 4, 64, 8, 1)],
    src: `vec4 fx(vec2 uv){
  vec2 bs=u_block*S*PX;vec2 b=floor(uv/bs),f=fract(uv/bs);vec4 c=tx(uv);
  vec3 av=tx((b+.5)*bs).rgb;vec3 ch=tx((floor(uv/(bs*2.))+.5)*bs*2.).rgb;
  float q=mix(48.,3.,u_rot);
  float l=mix(luma(c.rgb),luma(av),u_rot*.6);l=floor(l*q+.5)/q;
  float n=h21(b);
  l+=cos(3.14159*f.x*floor(n*4.))*cos(3.14159*f.y*floor(fract(n*7.3)*4.))*u_rot*.07*step(.4,h21(b+3.1));
  return vec4(l+(ch-luma(ch))*(1.+u_rot),c.a);
}`,
  },
  pixelate: {
    name: 'pixelate', g: 'retro',
    p: [N('size', 1, 128, 8, 1)],
    src: 'vec4 fx(vec2 uv){vec2 bs=u_size*S*PX;return tx((floor(uv/bs)+.5)*bs);}',
  },
  dither: {
    name: 'dither', g: 'retro',
    p: [N('levels', 2, 16, 2, 1), N('scale', 1, 8, 2, 1), B('mono'), B('noise')],
    src: `float bayer(vec2 p){ivec2 i=ivec2(mod(p,4.));int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5);return (float(m[i.y*4+i.x])+.5)/16.;}
vec4 fx(vec2 uv){
  float sc=max(1.,floor(u_scale*S+.5));vec2 p=floor(uv*u_res/sc);
  vec4 c=tx((p+.5)*sc/u_res);
  float th=u_noise>.5?h21(p):bayer(p);
  vec3 v=u_mono>.5?vec3(luma(c.rgb)):c.rgb;float n=u_levels-1.;
  return vec4(floor(v*n+th)/n,c.a);
}`,
  },
  crt: {
    name: 'crt', g: 'retro',
    p: [N('scan', 0, 1, 0.5), N('lines', 50, 600, 240, 1), N('curve', 0, 1, 0.2), N('mask', 0, 1, 0.3), N('vignette', 0, 1, 0.4)],
    src: `vec4 fx(vec2 uv){
  vec2 p=uv*2.-1.;p*=1.+u_curve*.18*dot(p,p);p/=1.+u_curve*.18;vec2 q=p*.5+.5;
  if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)return vec4(0.);
  vec4 c=tx(q);
  c.rgb*=1.-u_scan*(.5+.5*cos(q.y*u_lines*TAU));
  float m=mod(floor(gl_FragCoord.x/max(1.,floor(S+.5))),3.);
  c.rgb*=mix(vec3(1.),vec3(m==0.?1.6:.7,m==1.?1.6:.7,m==2.?1.6:.7),u_mask);
  c.rgb*=(1.+u_scan*.5)*(1.-u_vignette*dot(p,p)*.45);
  return c;
}`,
  },
  degauss: {
    name: 'crt degauss', g: 'retro',
    p: [N('strength', 0, 1, 0.5), N('radius', 0.05, 1, 0.4), N('color', 0, 1, 0.7), N('wobble', 0, 1, 0), N('speed', 0, 8, 2, 1)],
    src: `vec4 fx(vec2 uv){
  vec2 d=vec2(0.);float m=0.;
  for(int i=0;i<4;i++){
    if(i>=max(u_nmag,1))break;
    vec2 v=uv-(u_nmag>0?u_mag[i]:vec2(.5));float r=length(v)/u_radius,f=exp(-r*r*2.);
    d+=rot(f*u_strength*2.5)*v-v-v*f*u_strength*.5;m+=f;
  }
  float ph=u_time*u_speed*TAU/2.;
  d+=vec2(sin(uv.y*38.+ph),cos(uv.x*31.+ph))*u_wobble*.02;
  m=min(m+u_wobble*.3,1.);
  vec4 g=tx(uv+d);
  vec3 c=vec3(tx(uv+d*(1.+u_color*.35)).r,g.g,tx(uv+d*(1.-u_color*.35)).b);
  return vec4(hue(c,m*u_color*.6+sin(m*12.)*u_color*.12*m),g.a);
}`,
  },
  vhs: {
    name: 'vhs', g: 'retro',
    p: [N('bleed', 0, 1, 0.5), N('jitter', 0, 1, 0.3), N('noise', 0, 1, 0.3), N('tracking', 0, 1, 0.4), N('seed', 0, 100, 0, 1)],
    src: `vec4 fx(vec2 uv){
  float t=u_time+u_seed*3.3,y=uv.y;
  float j=(vn(vec2(y*140.,t*17.))-.5)*u_jitter*.02;
  float tr=(1.-smoothstep(0.,.09,abs(y-fract(t*.21+u_seed*.37))))*u_tracking;
  j+=tr*(vn(vec2(y*300.,t*40.))-.3)*.12;
  vec2 p=vec2(fract(uv.x+j),y);vec4 c=tx(p);
  vec3 s=vec3(0.);for(int i=0;i<8;i++)s+=tx(p-vec2(float(i)*u_bleed*4./1024.,0.)).rgb;s/=8.;
  vec3 r=s-luma(s)+luma(c.rgb);
  r+=(h21(uv*u_res+fract(t)*311.)-.5)*u_noise*.3;
  r+=tr*step(.6,h21(vec2(floor(y*u_res.y/S),floor(t*30.))))*.4;
  return vec4(r,c.a);
}`,
  },
  grain: {
    name: 'grain', g: 'retro',
    p: [N('amount', 0, 1, 0.25), N('size', 1, 8, 1, 1), B('color'), N('seed', 0, 100, 0, 1)],
    src: `vec4 fx(vec2 uv){
  vec4 c=tx(uv);vec2 p=floor(uv*u_res/(u_size*S))+h11(floor(u_time*24.)+u_seed)*500.;
  vec3 n=u_color>.5?vec3(h21(p),h21(p+7.7),h21(p+13.1)):vec3(h21(p));
  return vec4(c.rgb+(n-.5)*u_amount,c.a);
}`,
  },
});
