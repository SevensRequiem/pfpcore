'use strict';

const N = (k, min, max, v, step) => ({ k, t: 'n', min, max, v, step: step || (max - min) / 200 });
const C = (k, v) => ({ k, t: 'c', v });
const O = (k, opts, v = 0) => ({ k, t: 'o', opts, v });
const B = (k, v = 0) => ({ k, t: 'b', v });

const VERT = `#version 300 es
in vec2 a;out vec2 v_uv;
void main(){v_uv=a*.5+.5;gl_Position=vec4(a,0.,1.);}`;

const VERT_SCREEN = `#version 300 es
in vec2 a;out vec2 v_uv;
void main(){v_uv=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}`;

const PRELUDE = `#version 300 es
precision highp float;
precision highp int;
in vec2 v_uv;out vec4 o;
uniform sampler2D u_tex;uniform vec2 u_res;uniform float u_time,u_mix;
#define S (u_res.x/1024.)
#define PX (1./u_res)
#define TAU 6.2831853
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 hsv(vec3 c){vec4 K=vec4(0.,-1./3.,2./3.,-1.);vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g));vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r));float d=q.x-min(q.w,q.y);return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-10)),d/(q.x+1e-10),q.x);}
vec3 rgb(vec3 c){vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.);return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y);}
vec3 hue(vec3 c,float a){vec3 k=hsv(c);k.x=fract(k.x+a);return rgb(k);}
vec4 tx(vec2 p){return texture(u_tex,p);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
uniform vec2 u_mag[4];uniform int u_nmag;
float shp(int k,vec2 p,vec2 hs,float rad,float n){
  vec2 q=p/hs;float m=min(hs.x,hs.y);
  if(k==0){rad=min(rad,m);vec2 e=abs(p)-hs+rad;return length(max(e,0.))+min(max(e.x,e.y),0.)-rad;}
  if(k==1)return (length(q)-1.)*m;
  if(k==2){float a=atan(q.x,-q.y),sg=TAU/n;return (cos(floor(.5+a/sg)*sg-a)*length(q)-cos(3.14159/n))*m;}
  if(k==3){float a=atan(q.x,-q.y);return (length(q)-mix(.42,1.,abs(fract(a*5./TAU)-.5)*2.))*m*.6;}
  if(k==4){vec2 t=vec2(abs(q.x),-q.y)*1.15;t.y-=sqrt(t.x)*.75-.25;return (length(t)-1.)*m*.7;}
  return min(max(abs(q.x)-.33,abs(q.y)-1.),max(abs(q.x)-1.,abs(q.y)-.33))*m;
}
`;

const CORE = {
  copy: 'void main(){o=texture(u_tex,v_uv);}',
  screen: 'void main(){o=texture(u_tex,v_uv);o.rgb*=o.a;}',
  src: `uniform vec2 u_pos,u_size;uniform float u_rot,u_flipx;
void main(){
  vec2 p=v_uv-.5-u_pos;
  float c=cos(u_rot),s=sin(u_rot);
  p=vec2(c*p.x+s*p.y,-s*p.x+c*p.y);
  vec2 t=p/u_size+.5;
  vec2 e=min(t,1.-t)/max(fwidth(t),1e-6);
  if(u_flipx>.5)t.x=1.-t.x;
  vec4 k=texture(u_tex,t);
  k.rgb/=max(k.a,1e-4);
  o=vec4(k.rgb,k.a*clamp(min(e.x,e.y)+.5,0.,1.));
}`,
  shape: `uniform vec2 u_pos,u_hs;uniform float u_rot,u_rad,u_sides,u_sw,u_fill;uniform int u_kind;uniform vec3 u_fc,u_sc;
void main(){
  vec2 p=v_uv-.5-u_pos;float c=cos(u_rot),s=sin(u_rot);p=vec2(c*p.x+s*p.y,-s*p.x+c*p.y);
  float d=shp(u_kind,p,u_hs,u_rad,u_sides),aa=1./u_res.x;
  float f=(1.-smoothstep(-aa,aa,d))*u_fill;
  float k=u_sw>0.?1.-smoothstep(-aa,aa,abs(d+u_sw*.5)-u_sw*.5):0.;
  o=vec4(mix(u_fc,u_sc,k),max(f,k));
}`,
  comp: `uniform sampler2D u_dst,u_mask;uniform float u_op,u_replace,u_zrot,u_zfeather,u_zinv;uniform int u_mode,u_zone;uniform vec2 u_zpos,u_zhs;
float zone(){
  if(u_zone==0)return 1.;
  float m;
  if(u_zone==7)m=texture(u_mask,v_uv).a;
  else{vec2 p=v_uv-.5-u_zpos;float c=cos(u_zrot),s=sin(u_zrot);p=vec2(c*p.x+s*p.y,-s*p.x+c*p.y);
    float f=max(u_zfeather,1./u_res.x);m=1.-smoothstep(-f,f,shp(u_zone-1,p,u_zhs,0.,3.));}
  return u_zinv>.5?1.-m:m;
}
vec3 blend(vec3 s,vec3 d){
  if(u_mode==1)return s*d;
  if(u_mode==2)return 1.-(1.-s)*(1.-d);
  if(u_mode==3)return mix(2.*s*d,1.-2.*(1.-s)*(1.-d),step(.5,d));
  if(u_mode==4)return min(s+d,1.);
  if(u_mode==5)return max(d-s,0.);
  if(u_mode==6)return abs(d-s);
  if(u_mode==7)return s+d-2.*s*d;
  if(u_mode==8)return max(s,d);
  if(u_mode==9)return min(s,d);
  if(u_mode==10)return min(d/max(1.-s,1e-3),1.);
  if(u_mode==11)return 1.-min((1.-d)/max(s,1e-3),1.);
  if(u_mode==12)return mix(2.*s*d,1.-2.*(1.-s)*(1.-d),step(.5,s));
  if(u_mode==13)return vec3(ivec3(s*255.+.5)^ivec3(d*255.+.5))/255.;
  if(u_mode==14){vec3 a=hsv(s),b=hsv(d);return rgb(vec3(a.x,b.yz));}
  if(u_mode==15)return clamp(d+luma(s)-luma(d),0.,1.);
  return s;
}
void main(){
  vec4 s=texture(u_tex,v_uv),d=texture(u_dst,v_uv);
  vec3 b=mix(s.rgb,blend(s.rgb,d.rgb),d.a);
  float z=zone();
  if(u_replace>.5){o=mix(d,vec4(b,s.a),u_op*z);return;}
  float a=s.a*u_op*z,oa=a+d.a*(1.-a);
  o=vec4((b*a+d.rgb*d.a*(1.-a))/max(oa,1e-4),oa);
}`,
};

const BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'add', 'subtract', 'difference', 'exclusion', 'lighten', 'darken', 'dodge', 'burn', 'hard light', 'xor', 'hue', 'luminosity'];
const FONTS = ['Impact', 'Comic Sans MS', 'Times New Roman', 'Courier New', 'Arial Black', 'Georgia', 'Departure Mono', 'MS Gothic', 'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy'];
const SIZES = [256, 512, 1024, 2048];
const GLYPH = { image: '▣', text: 'T', shape: '◆', gen: '░', adjust: '◈' };
const SHAPES = ['rect', 'ellipse', 'polygon', 'star', 'heart', 'cross'];
const ZONES = ['off', 'rect', 'ellipse', 'triangle', 'star', 'heart', 'cross', 'painted'];
const TOOLS = [['move', 'v', '✥ move'], ['zone', 'z', '▭ zone'], ['brush', 'b', '✎ brush'], ['erase', 'e', '◌ erase'], ['mask', 'm', '◐ fx mask'], ['wand', 'q', '✧ wand'], ['pick', 'i', '⌖ pick'], ['magnet', 'g', '✦ magnet']];
const TIPS = ['round', 'blocks', 'scan', 'noise'];
const PAINT = ['brush', 'erase', 'mask'];
const HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
const LOOP = 2;

const FX = {
  blocks: {
    name: 'glitch blocks', g: 'glitch',
    p: [N('amount', 0, 1, 0.35), N('density', 1, 40, 12), N('shift', 0, 300, 80), N('rgb', 0, 1, 0.5), N('seed', 0, 100, 0, 1), N('rate', 0, 30, 8, 1)],
    src: `vec4 fx(vec2 uv){
  float t=floor(u_time*u_rate)+u_seed*7.31;vec2 d=vec2(0.);float cs=0.;
  for(int k=0;k<3;k++){float f=float(k);
    vec2 g=vec2(1.+h11(t+f*3.1)*3.,3.+h11(t+f*5.7)*u_density*2.)*(1.+f);
    vec2 c=floor(uv*g)+fract(t*.137)*91.+f*17.;
    if(h21(c)<u_amount*.5){d.x+=(h21(c+5.1)-.5)*u_shift/512.;d.y+=(h21(c+9.2)-.5)*u_shift/4096.;cs+=h21(c+2.3);}
  }
  vec2 p=fract(uv+d);vec2 e=vec2(cs*u_rgb*.02,0.);vec4 m=tx(p);
  return vec4(tx(fract(p+e)).r,m.g,tx(fract(p-e)).b,m.a);
}`,
  },
  slices: {
    name: 'slice tear', g: 'glitch',
    p: [N('amount', 0, 300, 60), N('density', 1, 200, 40), N('prob', 0, 1, 0.3), N('seed', 0, 100, 0, 1), N('rate', 0, 30, 8, 1)],
    src: `vec4 fx(vec2 uv){
  float t=floor(u_time*u_rate)+u_seed*3.7;float d=0.;
  float r1=floor(uv.y*u_density+h11(t)*50.),r2=floor(uv.y*u_density*.17+h11(t+4.)*50.);
  if(h21(vec2(r1,t*1.3))<u_prob)d+=(h21(vec2(r1+.5,t))-.5)*u_amount/512.;
  if(h21(vec2(r2,t*2.1+9.))<u_prob*.6)d+=(h21(vec2(r2+.5,t+3.))-.5)*u_amount/256.;
  return tx(vec2(fract(uv.x+d),uv.y));
}`,
  },
  rgbsplit: {
    name: 'rgb split', g: 'glitch',
    p: [N('amount', 0, 100, 12), N('angle', 0, 360, 0, 1), B('radial')],
    src: `vec4 fx(vec2 uv){
  vec2 d=u_radial>.5?(uv-.5)*u_amount*.004:vec2(cos(radians(u_angle)),sin(radians(u_angle)))*u_amount/1024.;
  vec4 a=tx(uv-d),b=tx(uv),c=tx(uv+d);
  return vec4(a.r,b.g,c.b,max(b.a,max(a.a,c.a)));
}`,
  },
  pixelsort: {
    name: 'pixel sort', g: 'glitch',
    p: [N('lo', 0, 1, 0.25), N('hi', 0, 1, 0.8), N('length', 8, 400, 140), B('vertical', 1), B('reverse')],
    src: `bool ok(vec2 p){float l=luma(tx(p).rgb);return l>=u_lo&&l<=u_hi&&p.x>=0.&&p.x<=1.&&p.y>=0.&&p.y<=1.;}
vec4 fx(vec2 uv){
  if(!ok(uv))return tx(uv);
  vec2 dir=(u_vertical>.5?vec2(0,1):vec2(1,0))*PX*S*u_length/48.;
  float a=0.,b=0.;
  for(int i=1;i<=48;i++){if(!ok(uv-dir*float(i)))break;a+=1.;}
  for(int i=1;i<=48;i++){if(!ok(uv+dir*float(i)))break;b+=1.;}
  float L=a+b+1.;vec2 st=uv-dir*a;
  float want=min(floor(a/L*16.),15.);
  if(u_reverse>.5)want=15.-want;
  float ls[16];vec4 cs[16];
  for(int i=0;i<16;i++){cs[i]=tx(st+dir*(float(i)+.5)/16.*L);ls[i]=luma(cs[i].rgb);}
  vec4 r=cs[0];
  for(int i=0;i<16;i++){float rank=0.;for(int j=0;j<16;j++){if(ls[j]<ls[i]||(ls[j]==ls[i]&&j<i))rank+=1.;}if(rank==want)r=cs[i];}
  return r;
}`,
  },
  bitrot: {
    name: 'bit rot', g: 'glitch',
    p: [O('op', ['xor', 'and', 'or', 'shift', 'multiply', 'add']), N('value', 0, 255, 85, 1), O('swap', ['rgb', 'gbr', 'brg', 'bgr', 'grb', 'rbg'])],
    src: `vec4 fx(vec2 uv){
  vec4 c=tx(uv);ivec3 v=ivec3(c.rgb*255.+.5);int k=int(u_value),m=int(u_op);
  if(m==0)v=v^ivec3(k);else if(m==1)v=v&ivec3(k);else if(m==2)v=v|ivec3(k);
  else if(m==3)v=(v<<(k&7))&ivec3(255);else if(m==4)v=(v*k)&ivec3(255);else v=(v+ivec3(k))&ivec3(255);
  vec3 r=vec3(v)/255.;int s=int(u_swap);
  if(s==1)r=r.gbr;else if(s==2)r=r.brg;else if(s==3)r=r.bgr;else if(s==4)r=r.grb;else if(s==5)r=r.rbg;
  return vec4(r,c.a);
}`,
  },
  displace: {
    name: 'self displace', g: 'glitch',
    p: [N('amount', 0, 300, 40), N('angle', 0, 360, 0, 1), O('map', ['luma', 'red/green'])],
    src: `vec4 fx(vec2 uv){
  vec4 c=tx(uv);vec2 d=u_map<.5?rot(radians(u_angle))*vec2(luma(c.rgb)-.5,0.):c.rg-.5;
  return tx(fract(uv+d*u_amount/512.));
}`,
  },
  interlace: {
    name: 'interlace', g: 'glitch',
    p: [N('offset', 0, 100, 10), N('size', 1, 16, 2, 1), N('dark', 0, 1, 0.3)],
    src: `vec4 fx(vec2 uv){
  float row=mod(floor(uv.y*u_res.y/(u_size*S)),2.);
  vec4 c=tx(vec2(fract(uv.x+(row-.5)*2.*u_offset/1024.),uv.y));c.rgb*=1.-row*u_dark;return c;
}`,
  },
  melt: {
    name: 'melt', g: 'glitch',
    p: [N('amount', 0, 1, 0.4), N('freq', 1, 200, 60), N('seed', 0, 100, 0, 1)],
    src: `vec4 fx(vec2 uv){
  float n=pow(vn(vec2(uv.x*u_freq,u_seed*13.)),3.);
  return tx(vec2(uv.x,uv.y-n*u_amount*uv.y));
}`,
  },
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
  bloom: {
    name: 'bloom', g: 'stylize',
    p: [N('threshold', 0, 1, 0.6), N('radius', 0, 100, 24), N('strength', 0, 3, 1)],
    src: `vec4 fx(vec2 uv){
  vec4 c=tx(uv);vec3 g=vec3(0.);
  for(int i=0;i<40;i++){float f=float(i);vec4 k=tx(uv+vec2(cos(f*2.39996),sin(f*2.39996))*sqrt((f+.5)/40.)*u_radius*S*PX);g+=max(k.rgb-u_threshold,0.)*k.a;}
  g*=u_strength/(40.*(1.001-u_threshold))*1.5;
  float a=clamp(c.a+luma(g),0.,1.);
  return vec4((c.rgb*c.a+g)/max(a,1e-4),a);
}`,
  },
  blur: {
    name: 'blur', g: 'stylize',
    p: [N('radius', 0, 100, 10), O('type', ['disc', 'zoom', 'motion']), N('angle', 0, 360, 0, 1)],
    src: `vec4 fx(vec2 uv){
  vec4 s=vec4(0.);
  for(int i=0;i<48;i++){float f=(float(i)+.5)/48.;vec2 d;
    if(u_type<.5)d=vec2(cos(float(i)*2.39996),sin(float(i)*2.39996))*sqrt(f)*u_radius*S*PX;
    else if(u_type<1.5)d=(.5-uv)*f*u_radius/100.;
    else d=vec2(cos(radians(u_angle)),sin(radians(u_angle)))*(f-.5)*2.*u_radius/1024.;
    vec4 c=tx(uv+d);s+=vec4(c.rgb*c.a,c.a);}
  return vec4(s.rgb/max(s.a,1e-4),s.a/48.);
}`,
  },
  sharpen: {
    name: 'sharpen', g: 'stylize',
    p: [N('amount', 0, 6, 1.5), N('radius', 0.5, 8, 1)],
    src: `vec4 fx(vec2 uv){
  vec4 c=tx(uv);vec2 d=u_radius*S*PX;
  vec3 b=(tx(uv+vec2(d.x,0.)).rgb+tx(uv-vec2(d.x,0.)).rgb+tx(uv+vec2(0.,d.y)).rgb+tx(uv-vec2(0.,d.y)).rgb)*.25;
  return vec4(c.rgb+(c.rgb-b)*u_amount,c.a);
}`,
  },
  ghost: {
    name: 'ghost echo', g: 'stylize',
    p: [N('copies', 1, 8, 4, 1), N('dx', -200, 200, 30), N('dy', -200, 200, 0), N('decay', 0, 1, 0.6), N('hue', 0, 1, 0.15)],
    src: `vec4 fx(vec2 uv){
  vec4 r=tx(uv);vec3 pm=r.rgb*r.a;float a=r.a;
  for(int i=1;i<=8;i++){float f=float(i);if(f>u_copies)break;
    vec4 c=tx(uv-vec2(u_dx,u_dy)*f/1024.);float k=pow(u_decay,f)*c.a;
    pm=max(pm,hue(c.rgb,u_hue*f)*k);a=max(a,k);}
  return vec4(pm/max(a,1e-4),a);
}`,
  },
  smear: {
    name: 'light smear', g: 'grunge',
    p: [N('strength', 0, 4, 1.2), N('length', 0, 600, 180), N('angle', 0, 360, 0, 1), N('threshold', 0, 1, 0.55), N('wobble', 0, 1, 0.3), N('grit', 0, 1, 0.5), O('ways', ['one way', 'both ways']), C('tint', '#ffffff'), N('seed', 0, 100, 0, 1)],
    src: `vec4 fx(vec2 uv){
  vec4 c=tx(uv);vec3 g=vec3(0.);
  vec2 dir=vec2(cos(radians(u_angle)),sin(radians(u_angle))),nrm=vec2(-dir.y,dir.x);
  float len=u_length/1024.,across=dot(uv,nrm)*1024.,along=dot(uv,dir)*1024.;
  for(int i=0;i<40;i++){float t=(float(i)+.5)/40.;
    float sg=u_ways>.5&&i%2==1?-1.:1.;
    float w=(vn(vec2(along*.004+t*2.,across*.01)+u_seed*13.)-.5)*2.*u_wobble*t*t*len;
    vec4 k=tx(uv-dir*sg*t*len+nrm*w);
    float b=max(luma(k.rgb)-u_threshold,0.)/(1.001-u_threshold)*k.a;
    g+=k.rgb*b*pow(1.-t,1.5);}
  float st=mix(1.,vn(vec2(across*.35,u_seed*7.))*vn(vec2(across*.06,along*.008+u_seed))*3.,u_grit);
  g*=u_tint*st*u_strength*3./40.;
  float a=clamp(c.a+max(g.r,max(g.g,g.b)),0.,1.);
  return vec4((c.rgb*c.a+g)/max(a,1e-4),a);
}`,
  },
  grime: {
    name: 'dust & scratches', g: 'grunge',
    p: [N('scratches', 0, 1, 0.4), N('dust', 0, 1, 0.4), N('stains', 0, 1, 0.3), C('color', '#1a1208'), N('seed', 0, 100, 0, 1), N('rate', 0, 30, 0, 1)],
    src: `vec4 fx(vec2 uv){
  vec4 c=tx(uv);float t=floor(u_time*u_rate)+u_seed*5.3;vec2 p=uv*1024.;
  float col=floor(p.x/1.5);
  float sc=step(1.-u_scratches*.04,h21(vec2(col,t)))*smoothstep(.3,.7,vn(vec2(col,p.y*.01+t*9.)));
  vec2 q=rot(.5+h11(t)*.6)*p;float qc=floor(q.x/1.2);
  sc+=step(1.-u_scratches*.015,h21(vec2(qc,t+3.)))*step(.62,vn(vec2(qc,q.y*.015)));
  vec2 cell=floor(p/8.),f=fract(p/8.)-.5,off=(vec2(h21(cell+t+1.),h21(cell+t+2.))-.5)*.4;
  float rad=.06+h21(cell+t+3.)*.18;
  float du=step(1.-u_dust*.07,h21(cell+t*1.7))*(1.-smoothstep(rad-.05,rad,length(f-off)));
  float n=vn(p*.004+u_seed*3.)+vn(p*.02)*.25;
  float st=((1.-smoothstep(0.,.025,abs(n-.75)))*.8+step(.75,n)*.25)*u_stains;
  vec3 r=mix(c.rgb,u_color,clamp(du+st,0.,1.));
  return vec4(mix(r,vec3(1.),clamp(sc,0.,1.)*.85),c.a);
}`,
  },
  xerox: {
    name: 'photocopy', g: 'grunge',
    p: [N('contrast', 0, 1, 0.6), N('toner', 0, 1, 0.5), N('streaks', 0, 1, 0.3), C('ink', '#111111'), C('paper', '#f2efe6'), N('seed', 0, 100, 0, 1), N('rate', 0, 30, 0, 1)],
    src: `vec4 fx(vec2 uv){
  vec4 c=tx(uv);float t=floor(u_time*u_rate)+u_seed*3.1;vec2 p=uv*1024.;
  float l=luma(c.rgb);
  l+=((h21(floor(p/(1.+u_toner*2.))+t)-.5)*.3+(vn(p*.04+t*7.)-.5)*.35)*u_toner;
  float cx=floor(p.x/2.);
  l-=step(.985,h21(vec2(cx,u_seed)))*u_streaks*(.6+.6*vn(vec2(cx,p.y*.01)));
  l-=smoothstep(.82,.95,vn(vec2(p.x*.02,t+u_seed)))*u_streaks*.6;
  l-=smoothstep(.35,.5,length(uv-.5))*u_streaks*.5;
  float w=mix(.5,.01,u_contrast);
  return vec4(mix(u_ink,u_paper,smoothstep(.5-w,.5+w,l)),c.a);
}`,
  },
  chrome: {
    name: 'liquid chrome', g: 'y2k',
    p: [N('bands', 0.5, 8, 2.5), N('depth', 0, 1, 0.5), N('bevel', 1, 24, 8), C('sky', '#bfe3ff'), C('ground', '#24183a'), C('shine', '#ffffff'), N('iris', 0, 1, 0.25)],
    src: `float hl(vec2 p){
  float s=0.;vec2 r=u_bevel*S*PX;
  for(int i=0;i<12;i++){float f=float(i);vec4 k=tx(p+vec2(cos(f*2.39996),sin(f*2.39996))*sqrt((f+.5)/12.)*r);s+=luma(k.rgb)*k.a;}
  return s/12.;
}
vec4 fx(vec2 uv){
  vec4 c=tx(uv);vec2 d=u_bevel*S*PX;
  vec2 gr=vec2(hl(uv+vec2(d.x,0.))-hl(uv-vec2(d.x,0.)),hl(uv+vec2(0.,d.y))-hl(uv-vec2(0.,d.y)));
  vec3 n=normalize(vec3(-gr*u_depth*30.,1.));
  float e=(1.-hl(uv))*u_bands+n.y*1.5+n.x*.5+.3,f=fract(e);
  vec3 r=f<.5?mix(u_sky*.7,u_shine,pow(f*2.,3.)):mix(u_ground,u_sky*.6,(f-.5)*2.);
  r=mix(r,r*rgb(vec3(fract(e*.5+n.x),.6,1.3)),u_iris);
  r+=pow(max(dot(n,normalize(vec3(-.4,-.5,1.))),0.),40.)*u_depth*u_shine;
  return vec4(clamp(r,0.,1.),c.a);
}`,
  },
  sparkle: {
    name: 'sparkle', g: 'y2k',
    p: [N('threshold', 0, 1, 0.7), N('size', 4, 200, 60), N('density', 0, 1, 0.5), O('rays', ['4', '8']), C('tint', '#ffffff'), N('twinkle', 0, 8, 0, 1), N('seed', 0, 100, 0, 1)],
    src: `float ray(vec2 v){return pow(max(1.-abs(v.x),0.),3.)*exp(-abs(v.y)*30.);}
vec4 fx(vec2 uv){
  vec4 c=tx(uv);float g=0.;vec2 p=uv*1024./u_size,id=floor(p);
  for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){
    vec2 cl=id+vec2(i,j)+u_seed*11.;
    if(h21(cl)>u_density)continue;
    vec2 at=id+vec2(i,j)+vec2(h21(cl+1.),h21(cl+2.));
    vec4 k=tx(at*u_size/1024.);
    float b=smoothstep(u_threshold,u_threshold+.1,luma(k.rgb)*k.a);
    if(b<=0.)continue;
    vec2 v=(p-at)/(.6+.9*h21(cl+3.));
    float s=ray(v)+ray(v.yx)+exp(-length(v)*14.);
    if(u_rays>.5){vec2 w=rot(.785398)*v*1.8;s+=(ray(w)+ray(w.yx))*.5;}
    g+=s*b*(u_twinkle>0.?.5+.5*sin(TAU*(u_time*.5*u_twinkle+h21(cl+4.))):1.);
  }
  vec3 add=u_tint*g;
  float a=clamp(c.a+min(g,1.),0.,1.);
  return vec4((c.rgb*c.a+add)/max(a,1e-4),a);
}`,
  },
  rainbow: {
    name: 'rainbow aura', g: 'stylize',
    p: [N('strength', 0, 4, 1.5), N('length', 0, 500, 160), N('threshold', 0, 1, 0.12), O('toward', ['angle', 'magnets', 'away from magnets', 'outward']), N('angle', 0, 360, 90, 1), O('ways', ['one way', 'both ways', 'four ways']), N('cycles', 0, 4, 1), N('hue', 0, 1, 0), N('speed', 0, 4, 0, 1), B('only')],
    src: `float edge(vec2 p){
  vec2 d=1.5*S*PX;vec4 a=tx(p+vec2(d.x,0.)),b=tx(p-vec2(d.x,0.)),c=tx(p+vec2(0.,d.y)),e=tx(p-vec2(0.,d.y));
  return length(vec2(luma(a.rgb)*a.a-luma(b.rgb)*b.a,luma(c.rgb)*c.a-luma(e.rgb)*e.a));
}
vec2 field(vec2 p){
  if(u_toward<.5)return vec2(cos(radians(u_angle)),sin(radians(u_angle)));
  vec2 f=.5-p;
  if(u_toward<2.5&&u_nmag>0){f=vec2(0.);for(int i=0;i<4;i++){if(i>=u_nmag)break;vec2 v=u_mag[i]-p;f+=v/max(dot(v,v),1e-4);}}
  f/=max(length(f),1e-5);
  return u_toward>1.5?-f:f;
}
vec4 fx(vec2 uv){
  vec4 c=tx(uv);vec3 g=vec3(0.);float ways=u_ways<.5?1.:u_ways<1.5?2.:4.;
  for(int w=0;w<4;w++){if(float(w)>=ways)break;
    vec2 q=uv;mat2 r=rot(float(w)*TAU/ways);
    for(int i=1;i<=16;i++){float t=float(i)/16.;
      q-=r*field(q)*u_length/16384.;
      g+=rgb(vec3(fract(t*u_cycles+u_hue+u_time*u_speed*.5),1.,1.))*smoothstep(u_threshold,u_threshold+.3,edge(q))*(1.-t);}
  }
  g*=u_strength/5.;
  vec3 pm=(u_only>.5?vec3(0.):c.rgb*c.a)+g;
  float a=clamp((u_only>.5?0.:c.a)+max(g.r,max(g.g,g.b)),0.,1.);
  return vec4(pm/max(a,1e-4),a);
}`,
  },
  halftone: {
    name: 'halftone', g: 'stylize',
    p: [N('size', 2, 64, 10), N('angle', 0, 90, 45, 1), O('mode', ['ink', 'rgb']), C('ink', '#12061f'), C('paper', '#ffe9f4')],
    src: `float hd(vec2 uv,float a,float v){vec2 p=rot(radians(a))*(uv*u_res)/(u_size*S);float r=sqrt(clamp(v,0.,1.))*.72;return 1.-smoothstep(r-.06,r+.06,length(fract(p)-.5));}
vec4 fx(vec2 uv){
  vec4 c=tx(uv);
  if(u_mode<.5)return vec4(mix(u_paper,u_ink,hd(uv,u_angle,1.-luma(c.rgb))),c.a);
  return vec4(hd(uv,u_angle,c.r),hd(uv,u_angle+30.,c.g),hd(uv,u_angle+60.,c.b),c.a);
}`,
  },
  edges: {
    name: 'edges', g: 'stylize',
    p: [N('strength', 0, 6, 1.5), N('width', 0.5, 6, 1), C('color', '#57cbde'), O('mode', ['neon', 'overlay', 'lines only'])],
    src: `vec4 fx(vec2 uv){
  vec2 d=u_width*S*PX;float l[9];int n=0;vec4 c=tx(uv);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec4 k=tx(uv+vec2(x,y)*d);l[n++]=luma(k.rgb)*k.a;}
  float gx=l[2]+2.*l[5]+l[8]-l[0]-2.*l[3]-l[6],gy=l[6]+2.*l[7]+l[8]-l[0]-2.*l[1]-l[2];
  float g=clamp(length(vec2(gx,gy))*u_strength,0.,1.);
  if(u_mode<.5)return vec4(u_color*g,c.a);
  if(u_mode<1.5)return vec4(c.rgb+u_color*g,c.a);
  return vec4(u_color,g);
}`,
  },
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
  outline: {
    name: 'sticker outline', g: 'alpha',
    p: [N('width', 0, 40, 8), C('color', '#ffffff')],
    src: `vec4 fx(vec2 uv){
  vec4 c=tx(uv);float m=c.a;
  for(int i=0;i<24;i++){vec2 d=vec2(cos(float(i)*.2618),sin(float(i)*.2618))*u_width*S*PX;m=max(m,max(tx(uv+d).a,tx(uv+d*.5).a));}
  return vec4(mix(u_color,c.rgb,c.a),m);
}`,
  },
  shadow: {
    name: 'drop shadow', g: 'alpha',
    p: [N('dx', -100, 100, 10), N('dy', -100, 100, 10), N('blur', 0, 60, 12), C('color', '#000000'), N('opacity', 0, 1, 0.7)],
    src: `vec4 fx(vec2 uv){
  vec4 c=tx(uv);float m=0.;vec2 p=uv-vec2(u_dx,u_dy)/1024.;
  for(int i=0;i<24;i++){float f=float(i);m+=tx(p+vec2(cos(f*2.39996),sin(f*2.39996))*sqrt((f+.5)/24.)*u_blur*S*PX).a;}
  m=m/24.*u_opacity;float a=c.a+m*(1.-c.a);
  return vec4((c.rgb*c.a+u_color*m*(1.-c.a))/max(a,1e-4),a);
}`,
  },
  chromakey: {
    name: 'color key', g: 'alpha',
    p: [C('color', '#00ff00'), N('tolerance', 0, 1, 0.3), N('soft', 0, 1, 0.1)],
    src: 'vec4 fx(vec2 uv){vec4 c=tx(uv);c.a*=smoothstep(u_tolerance,u_tolerance+u_soft+.001,distance(c.rgb,u_color));return c;}',
  },
  lumakey: {
    name: 'luma key', g: 'alpha',
    p: [N('level', 0, 1, 0.3), N('soft', 0, 1, 0.1), B('invert')],
    src: 'vec4 fx(vec2 uv){vec4 c=tx(uv);float l=luma(c.rgb);c.a*=smoothstep(u_level,u_level+u_soft+.001,u_invert>.5?1.-l:l);return c;}',
  },
  alphafade: {
    name: 'alpha fade', g: 'alpha',
    p: [O('type', ['linear', 'radial']), N('angle', 0, 360, 90, 1), N('start', 0, 1, 0.5), N('end', 0, 1, 1)],
    src: `vec4 fx(vec2 uv){
  vec4 c=tx(uv);float r=radians(u_angle);
  float t=u_type<.5?dot(uv-.5,vec2(cos(r),sin(r)))+.5:length(uv-.5)*2.;
  c.a*=1.-smoothstep(min(u_start,u_end),max(u_start,u_end)+.001,t);return c;
}`,
  },
  alphaedge: {
    name: 'edge feather', g: 'alpha',
    p: [N('shift', -40, 40, 0), N('feather', 0, 60, 8)],
    src: `vec4 fx(vec2 uv){
  vec4 c=tx(uv);float ab=c.a,rad=abs(u_shift)+u_feather+1.;vec3 fc=c.rgb*c.a;
  for(int i=0;i<24;i++){float f=float(i);vec4 k=tx(uv+vec2(cos(f*2.39996),sin(f*2.39996))*sqrt((f+.5)/24.)*rad*S*PX);ab+=k.a;fc+=k.rgb*k.a;}
  fc/=max(ab,1e-4);ab/=25.;
  float th=.5-u_shift/(2.*rad),s=max(u_feather/rad,.04)*.5;
  return vec4(mix(fc,c.rgb,c.a),smoothstep(th-s,th+s,ab));
}`,
  },
  edgeglitch: {
    name: 'edge glitch', g: 'alpha',
    p: [O('mode', ['tear', 'blocks', 'dissolve', 'comb', 'drift', 'fringe']), N('width', 1, 200, 40), N('amount', 0, 1, 0.7), N('size', 1, 64, 6, 1), N('angle', 0, 360, 90, 1), N('seed', 0, 100, 0, 1), N('rate', 0, 30, 0, 1)],
    src: `vec4 fx(vec2 uv){
  vec4 c=tx(uv);float t=floor(u_time*u_rate)+u_seed*5.3,ab=c.a;vec3 fc=c.rgb*c.a;
  for(int i=0;i<20;i++){float f=float(i);vec4 k=tx(uv+vec2(cos(f*2.39996),sin(f*2.39996))*sqrt((f+.5)/20.)*u_width*S*PX);ab+=k.a;fc+=k.rgb*k.a;}
  fc/=max(ab,1e-4);ab/=21.;
  float band=clamp(4.*ab*(1.-ab),0.,1.);
  if(band<.01)return c;
  vec2 dir=vec2(cos(radians(u_angle)),sin(radians(u_angle))),cell=floor(uv*u_res/(u_size*S));float w=u_width/1024.;
  if(u_mode<.5){
    float off=(h21(vec2(cell.y+.5,t))-.5)*2.*w*u_amount*step(h21(vec2(cell.y,t)),.7);
    return tx(uv+vec2(off,0.));
  }
  if(u_mode<1.5){
    if(h21(cell+fract(t*.37)*77.)>band*u_amount)return c;
    if(h21(cell+3.3+t)<.4)return vec4(c.rgb,0.);
    return tx((cell+.5)*u_size*S/u_res+(vec2(h21(cell+1.1+t),h21(cell+2.2+t))-.5)*2.*w);
  }
  if(u_mode<3.5){
    float n=u_mode<2.5?h21(cell+fract(t*.37)*77.):h21(vec2(cell.y,t));
    return vec4(mix(fc,c.rgb,c.a),mix(c.a,step(n*.98+.01,ab),u_amount));
  }
  if(u_mode<4.5){
    if(c.a>.5)return c;
    float len=h21(vec2(floor(dot(uv,vec2(-dir.y,dir.x))*u_res.x/(u_size*S)),t))*w*2.*u_amount;
    for(int i=1;i<=16;i++){float f=float(i)/16.;vec4 k=tx(uv-dir*len*f);if(k.a>.5)return vec4(k.rgb,k.a*(1.-f));}
    return c;
  }
  vec2 d=dir*w*.5*u_amount*band;vec4 a=tx(uv+d),b=tx(uv-d);
  float al=max(c.a,max(a.a,b.a));
  return vec4(vec3(a.r*a.a,c.g*c.a,b.b*b.a)/max(al,1e-4),al);
}`,
  },
  mask: {
    name: 'shape mask', g: 'alpha',
    p: [O('shape', ['circle', 'rounded', 'heart', 'star']), N('size', 0.05, 1.5, 1), N('feather', 0, 1, 0), B('invert')],
    src: `vec4 fx(vec2 uv){
  vec4 c=tx(uv);vec2 p=(uv-.5)*2./u_size;float d;
  if(u_shape<.5)d=length(p)-1.;
  else if(u_shape<1.5)d=length(max(abs(p)-.7,0.))-.3;
  else if(u_shape<2.5){vec2 q=vec2(abs(p.x),-p.y)*1.15;q.y-=sqrt(q.x)*.75-.25;d=length(q)-1.;}
  else{float a=atan(p.x,-p.y);d=length(p)-mix(.42,1.,abs(fract(a*5./TAU)-.5)*2.);}
  float f=max(u_feather,.004),m=1.-smoothstep(-f,f,d);
  c.a*=u_invert>.5?1.-m:m;return c;
}`,
  },
};

const GEN = {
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
};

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

const $ = (s) => document.querySelector(s);
const h = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const k in props) {
    if (k === 'class') e.className = props[k];
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), props[k]);
    else e[k] = props[k];
  }
  e.append(...kids.filter((x) => x != null));
  return e;
};
const uid = () => Math.random().toString(36).slice(2, 10);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d);
const hex = (v, d) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
const fmt = (v) => String(+(+v).toFixed(2));
const say = (msg) => { $('#status').textContent = msg; };
const defaults = (defs) => Object.fromEntries(defs.map((d) => [d.k, d.v]));
const mkFx = (id, p = {}, mix = 1) => ({ id, on: true, open: true, mix, p: { ...defaults(FX[id].p), ...p } });

function randParams(defs) {
  return Object.fromEntries(defs.map((d) => {
    if (d.t === 'n') return [d.k, clamp(Math.round((d.v + (Math.random() - 0.5) * (d.max - d.min) * 0.8) / d.step) * d.step, d.min, d.max)];
    if (d.t === 'o') return [d.k, Math.floor(Math.random() * d.opts.length)];
    if (d.t === 'b') return [d.k, +(Math.random() < 0.5)];
    return [d.k, '#' + Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, '0')];
  }));
}

function cleanParams(defs, raw) {
  const out = {};
  const src = raw && typeof raw === 'object' ? raw : {};
  for (const d of defs) {
    const v = Object.hasOwn(src, d.k) ? src[d.k] : d.v;
    if (d.t === 'c') out[d.k] = hex(v, d.v);
    else if (d.t === 'n') out[d.k] = num(v, d.min, d.max, d.v);
    else if (d.t === 'o') out[d.k] = Math.round(num(v, 0, d.opts.length - 1, d.v));
    else out[d.k] = v ? 1 : 0;
  }
  return out;
}

const state = { size: 1024, time: 0, playing: false, sel: null, layers: [], magnets: [] };
const brush = { color: '#ff6b9d', size: 60, hard: 0.5, flow: 1, tol: 0.2, tip: 0 };
const paint = { cv: document.createElement('canvas'), id: null, dirty: false };
paint.ctx = paint.cv.getContext('2d');
const giz = $('#giz');
const gctx = giz.getContext('2d');
let tool = 'move';
let stroke = null;
let drag = null;
let ptr = null;
let gdirty = true;
let busy = 0;
const assets = new Map();
const textCache = new Map();
const progs = new Map();
const hist = [];
let hi = -1;
let dirty = true;
let tsize = 0;
let lastAcc = null;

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

const cur = () => state.layers.find((l) => l.id === state.sel);
const movable = (L) => L && (L.type === 'image' || L.type === 'text' || L.type === 'shape');
const layer = (type, name, extra) => ({ id: uid(), name, type, visible: true, opacity: 1, blend: 0, x: 0, y: 0, scale: 1, rot: 0, flip: false, fx: [], zone: { shape: 0, x: 0, y: 0, w: 0.5, h: 0.5, rot: 0, feather: 0, invert: 0 }, ...extra });
const shapeLayer = (kind) => layer('shape', SHAPES[kind], { kind, w: 0.5, h: 0.5, filled: 1, fc: '#ff6b9d', sc: '#ffffff', sw: 0, rad: 0, sides: 3 });
const rotv = (x, y, deg) => {
  const c = Math.cos(deg * Math.PI / 180);
  const s = Math.sin(deg * Math.PI / 180);
  return [c * x - s * y, s * x + c * y];
};
const textLayer = (str, extra) => layer('text', str.split('\n')[0].slice(0, 40) || 'text', { text: { str, font: 'Impact', color: '#ffffff', stroke: '#12061f', sw: 0, bold: false, italic: false }, ...extra });
const genLayer = (id, p = {}) => layer('gen', GEN[id].name, { gen: { id, p: { ...defaults(GEN[id].p), ...p } } });

function commit() {
  const s = JSON.stringify({ layers: state.layers, sel: state.sel, size: state.size, magnets: state.magnets });
  if (hist[hi] === s) return;
  hist.length = hi + 1;
  hist.push(s);
  if (hist.length > 80) hist.shift();
  hi = hist.length - 1;
  if (busy) return;
  for (const [id, a] of assets) {
    if (id === paint.id || hist.some((x) => x.includes(`"${id}"`))) continue;
    gl.deleteTexture(a.tex);
    assets.delete(id);
  }
}

function travel(d) {
  const s = hist[hi + d];
  if (!s) return;
  hi += d;
  Object.assign(state, JSON.parse(s));
  ui();
}

function add(L, top) {
  const i = top ? -1 : state.layers.findIndex((l) => l.id === state.sel);
  state.layers.splice(i < 0 ? state.layers.length : i + 1, 0, L);
  state.sel = L.id;
  commit();
  ui();
}

function addFxLayer(name, list) {
  add(layer('adjust', name, { fx: list }), true);
}

async function addAsset(blob) {
  let bmp = await createImageBitmap(blob, { premultiplyAlpha: 'premultiply' });
  const m = Math.max(bmp.width, bmp.height);
  if (m > MAXTEX) {
    const k = MAXTEX / m;
    const small = await createImageBitmap(bmp, { resizeWidth: Math.round(bmp.width * k), resizeHeight: Math.round(bmp.height * k), resizeQuality: 'high', premultiplyAlpha: 'premultiply' });
    bmp.close();
    bmp = small;
  }
  const tex = texture(true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
  gl.generateMipmap(gl.TEXTURE_2D);
  const id = uid();
  assets.set(id, { tex, w: bmp.width, h: bmp.height, blob });
  bmp.close();
  return id;
}

function uploadPaint() {
  paint.dirty = false;
  const a = assets.get(paint.id);
  if (!a) return;
  gl.bindTexture(gl.TEXTURE_2D, a.tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paint.cv);
  gl.generateMipmap(gl.TEXTURE_2D);
}

function paintAsset() {
  const a = { tex: texture(true), w: paint.cv.width, h: paint.cv.height, blob: null };
  paint.id = uid();
  assets.set(paint.id, a);
  return a;
}

function snapshot(a) {
  uploadPaint();
  a.ready = new Promise((res) => paint.cv.toBlob(res)).then((b) => { a.blob = b; });
}

function blankAsset() {
  paint.cv.width = paint.cv.height = 1024;
  snapshot(paintAsset());
  return paint.id;
}

function paintTarget() {
  let L = cur();
  if (tool === 'brush') {
    if (!L || L.type !== 'image') add(L = layer('image', 'paint', { asset: blankAsset() }));
    return { L, key: 'asset' };
  }
  if (tool === 'erase') {
    if (L?.type === 'image') return { L, key: 'asset' };
    if (L?.zone.shape === 7) return { L, key: 'mask' };
    say('the eraser needs an image, a paint layer or a painted zone');
    return null;
  }
  if (!L) {
    say('select a layer to paint its zone');
    return null;
  }
  if (L.zone.shape !== 7 || !assets.has(L.mask)) {
    L.zone.shape = 7;
    if (!assets.has(L.mask)) L.mask = blankAsset();
    uiProps();
  }
  return { L, key: 'mask' };
}

function toLocal(L, key, a, [u, v]) {
  if (key === 'mask') return { x: u * a.w, y: v * a.h, r: brush.size / 2048 * a.w };
  const r = a.w / a.h;
  const sx = (r >= 1 ? r : 1) * L.scale;
  const sy = (r >= 1 ? 1 : 1 / r) * L.scale;
  const [lx, ly] = rotv(u - 0.5 - L.x, v - 0.5 - L.y, -L.rot);
  const tx = lx / sx + 0.5;
  return { x: (L.flip ? 1 - tx : tx) * a.w, y: (ly / sy + 0.5) * a.h, r: brush.size / 2048 / sy * a.h };
}

function drain(st) {
  if (!st.ready) return;
  const a = assets.get(st.L[st.key]);
  const ctx = paint.ctx;
  const col = st.key === 'mask' ? '#ffffff' : brush.color;
  ctx.globalCompositeOperation = st.erase ? 'destination-out' : 'source-over';
  ctx.globalAlpha = brush.flow;
  for (const uv of st.pts) {
    const p = toLocal(st.L, st.key, a, uv);
    const from = st.last || p;
    const n = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / Math.max(1, p.r * 0.2)));
    for (let i = 1; i <= n; i++) {
      const x = from.x + (p.x - from.x) * i / n;
      const y = from.y + (p.y - from.y) * i / n;
      if (!brush.tip) {
        const g = ctx.createRadialGradient(x, y, p.r * brush.hard * 0.98, x, y, p.r);
        g.addColorStop(0, col);
        g.addColorStop(1, col + '00');
        ctx.fillStyle = g;
        ctx.fillRect(x - p.r, y - p.r, p.r * 2, p.r * 2);
        continue;
      }
      ctx.fillStyle = col;
      const cell = Math.max(1, Math.round(p.r / (brush.tip === 3 ? 12 : 4)));
      for (let k = brush.tip === 3 ? 14 : 3; k > 0; k--) {
        const ang = Math.random() * 7;
        const q = Math.sqrt(Math.random()) * p.r;
        const bx = Math.round((x + Math.cos(ang) * q) / cell) * cell;
        const by = Math.round((y + Math.sin(ang) * q) / cell) * cell;
        if (brush.tip === 2) ctx.fillRect(bx - Math.random() * p.r, by, Math.random() * p.r * 2, Math.max(1, cell / 2));
        else ctx.fillRect(bx, by, cell, cell);
      }
    }
    st.last = p;
  }
  st.pts.length = 0;
  paint.dirty = true;
  dirty = true;
  if (!st.done) return;
  snapshot(a);
  if (stroke === st) stroke = null;
  commit();
}

async function loadPaint(id) {
  if (paint.id === id) return;
  const a = assets.get(id);
  await a.ready;
  const bmp = await createImageBitmap(a.blob);
  paint.cv.width = a.w;
  paint.cv.height = a.h;
  paint.ctx.drawImage(bmp, 0, 0);
  bmp.close();
}

async function wand(uv, everywhere) {
  const L = cur();
  const old = L?.type === 'image' && assets.get(L.asset);
  if (!old) return say('the wand needs an image or paint layer');
  await loadPaint(L.asset);
  const { w, h: rows } = old;
  const p = toLocal(L, 'asset', old, uv);
  const x0 = Math.floor(p.x);
  const y0 = Math.floor(p.y);
  if (x0 < 0 || y0 < 0 || x0 >= w || y0 >= rows) return;
  const img = paint.ctx.getImageData(0, 0, w, rows);
  const d = img.data;
  const ref = d.slice((y0 * w + x0) * 4, (y0 * w + x0) * 4 + 4);
  if (!ref[3]) return say('already transparent there');
  const t1 = brush.tol * 255;
  const t2 = t1 * 1.4 + 1;
  const cut = (i) => {
    const k = Math.max(Math.abs(d[i] - ref[0]), Math.abs(d[i + 1] - ref[1]), Math.abs(d[i + 2] - ref[2]), Math.abs(d[i + 3] - ref[3]));
    if (k > t1) {
      if (k < t2) d[i + 3] *= (k - t1) / (t2 - t1);
      return false;
    }
    d[i + 3] = 0;
    return true;
  };
  if (everywhere) for (let i = 0; i < d.length; i += 4) cut(i);
  else {
    const seen = new Uint8Array(w * rows);
    const stack = new Int32Array(w * rows);
    let n = 0;
    const push = (q) => {
      if (seen[q]) return;
      seen[q] = 1;
      stack[n++] = q;
    };
    push(y0 * w + x0);
    while (n) {
      const q = stack[--n];
      if (!cut(q * 4)) continue;
      const x = q % w;
      if (x > 0) push(q - 1);
      if (x < w - 1) push(q + 1);
      if (q >= w) push(q - w);
      if (q < w * (rows - 1)) push(q + w);
    }
  }
  paint.ctx.putImageData(img, 0, 0);
  snapshot(paintAsset());
  L.asset = paint.id;
  commit();
  dirty = true;
  say('cut to transparent — ctrl+z to undo');
}

async function beginStroke(uv) {
  const t = paintTarget();
  if (!t) return;
  const { L, key } = t;
  const old = assets.get(L[key]);
  if (!old) return;
  const st = stroke = { L, key, erase: tool === 'erase', pts: [uv], ready: false, done: false, last: null };
  await loadPaint(L[key]);
  paintAsset();
  L[key] = paint.id;
  st.ready = true;
  drain(st);
}

function fxBrush(id) {
  const L = layer('adjust', `${FX[id].name} brush`, { fx: [mkFx(id, id === 'blur' ? { radius: 28 } : {})], mask: blankAsset() });
  L.zone.shape = 7;
  add(L, true);
  setTool('mask');
  say(`paint where ${FX[id].name} should apply`);
}

async function importImages(files) {
  for (const f of files) {
    if (!f.type.startsWith('image/')) continue;
    if (f.size > 64e6) {
      say(`${f.name} is too large`);
      continue;
    }
    try {
      add(layer('image', (f.name || 'image').slice(0, 40), { asset: await addAsset(f) }));
      say(`added ${f.name || 'image'}`);
    } catch {
      say(`could not decode ${f.name || 'image'}`);
    }
  }
}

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

async function saveProject() {
  const out = {};
  for (const id of new Set(state.layers.flatMap((l) => [l.asset, l.zone.shape === 7 && l.mask]).filter((x) => assets.has(x)))) {
    const a = assets.get(id);
    await a.ready;
    out[id] = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = rej;
      r.readAsDataURL(a.blob);
    });
  }
  download(new Blob([JSON.stringify({ app: 'pfpcore', v: 2, size: state.size, magnets: state.magnets, layers: state.layers, assets: out })], { type: 'application/json' }), 'pfp.pfpcore.json');
  say('project saved');
}

function dataUrlBlob(s) {
  const m = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(s);
  if (!m) return null;
  const bin = atob(m[2]);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: m[1] });
}

function cleanLayer(r, ids) {
  if (!r || typeof r !== 'object' || !Object.hasOwn(GLYPH, r.type)) return null;
  const L = layer(r.type, String(r.name ?? r.type).slice(0, 40), {
    visible: r.visible !== false,
    opacity: num(r.opacity, 0, 1, 1),
    blend: Math.round(num(r.blend, 0, BLENDS.length - 1, 0)),
    x: num(r.x, -2, 2, 0),
    y: num(r.y, -2, 2, 0),
    scale: num(r.scale, 0.02, 8, 1),
    rot: num(r.rot, -180, 180, 0),
    flip: !!r.flip,
  });
  if (L.type === 'image') {
    L.asset = ids.get(String(r.asset));
    if (!L.asset) return null;
  }
  const z = r.zone && typeof r.zone === 'object' ? r.zone : {};
  L.zone = { shape: Math.round(num(z.shape, 0, 7, 0)), x: num(z.x, -2, 2, 0), y: num(z.y, -2, 2, 0), w: num(z.w, 0.01, 4, 0.5), h: num(z.h, 0.01, 4, 0.5), rot: num(z.rot, -180, 180, 0), feather: num(z.feather, 0, 1, 0), invert: z.invert ? 1 : 0 };
  if (L.zone.shape === 7) {
    L.mask = ids.get(String(r.mask));
    if (!L.mask) L.zone.shape = 0;
  }
  if (L.type === 'shape') {
    Object.assign(L, { kind: Math.round(num(r.kind, 0, SHAPES.length - 1, 0)), w: num(r.w, 0.01, 4, 0.5), h: num(r.h, 0.01, 4, 0.5), filled: r.filled ? 1 : 0, fc: hex(r.fc, '#ff6b9d'), sc: hex(r.sc, '#ffffff'), sw: num(r.sw, 0, 80, 0), rad: num(r.rad, 0, 1, 0), sides: Math.round(num(r.sides, 3, 12, 3)) });
  }
  if (L.type === 'text') {
    const t = r.text && typeof r.text === 'object' ? r.text : {};
    L.text = { str: String(t.str ?? 'text').slice(0, 500), font: FONTS.includes(t.font) ? t.font : FONTS[0], color: hex(t.color, '#ffffff'), stroke: hex(t.stroke, '#000000'), sw: num(t.sw, 0, 20, 0), bold: !!t.bold, italic: !!t.italic };
  }
  if (L.type === 'gen') {
    const id = r.gen && typeof r.gen === 'object' && typeof r.gen.id === 'string' && Object.hasOwn(GEN, r.gen.id) ? r.gen.id : null;
    if (!id) return null;
    L.gen = { id, p: cleanParams(GEN[id].p, r.gen.p) };
  }
  if (Array.isArray(r.fx)) {
    for (const f of r.fx.slice(0, 64)) {
      if (!f || typeof f !== 'object' || typeof f.id !== 'string' || !Object.hasOwn(FX, f.id)) continue;
      L.fx.push({ id: f.id, on: f.on !== false, open: !!f.open, mix: num(f.mix, 0, 1, 1), p: cleanParams(FX[f.id].p, f.p) });
    }
  }
  return L;
}

async function loadProject(file) {
  if (file.size > 256e6) return say('project file is too large');
  let raw;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    return say('not a project file');
  }
  if (!raw || raw.app !== 'pfpcore' || !Array.isArray(raw.layers)) return say('not a pfpcore project');
  const ids = new Map();
  busy++;
  if (raw.assets && typeof raw.assets === 'object') {
    for (const [k, v] of Object.entries(raw.assets).slice(0, 128)) {
      const blob = typeof v === 'string' ? dataUrlBlob(v) : null;
      if (!blob) continue;
      try {
        ids.set(k, await addAsset(blob));
      } catch {
        say('skipped an image that would not decode');
      }
    }
  }
  busy--;
  state.layers = raw.layers.slice(0, 64).map((r) => cleanLayer(r, ids)).filter(Boolean);
  state.magnets = Array.isArray(raw.magnets) ? raw.magnets.slice(0, 4).filter(Array.isArray).map((m) => [num(m[0], 0, 1, 0.5), num(m[1], 0, 1, 0.5)]) : [];
  state.size = SIZES.includes(raw.size) ? raw.size : 1024;
  state.sel = state.layers.at(-1)?.id ?? null;
  commit();
  ui();
  say(`loaded ${state.layers.length} layers`);
}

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
  gdirty = true;
}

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
  const px = new Uint8Array(4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, lastAcc.fbo);
  gl.readPixels(clamp(Math.floor(u * tsize), 0, tsize - 1), clamp(Math.floor(v * tsize), 0, tsize - 1), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  brush.color = '#' + [...px.subarray(0, 3)].map((x) => x.toString(16).padStart(2, '0')).join('');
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
    g.strokeStyle = b.zone ? '#57cbde' : '#ff6b9d';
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
    g.strokeStyle = '#07060b';
    g.font = `${18 * dpr}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const [u, v] of state.magnets) {
      g.strokeText('✦', u * W, v * W);
      g.fillText('✦', u * W, v * W);
    }
  }
  if (ptr && PAINT.includes(tool)) {
    g.strokeStyle = '#07060b';
    g.beginPath();
    g.arc(ptr[0] * W, ptr[1] * W, brush.size / 2048 * W + dpr, 0, 7);
    g.stroke();
    g.strokeStyle = '#ffffff';
    g.beginPath();
    g.arc(ptr[0] * W, ptr[1] * W, brush.size / 2048 * W, 0, 7);
    g.stroke();
  }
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

canvas.addEventListener('pointerdown', (e) => {
  if (e.button || stroke || drag) return;
  canvas.setPointerCapture(e.pointerId);
  if (tool === 'pick') pick(uvOf(e));
  else if (tool === 'wand') wand(uvOf(e), e.shiftKey).catch(() => say('the wand could not read this layer'));
  else if (PAINT.includes(tool)) {
    beginStroke(uvOf(e)).catch(() => {
      stroke = null;
      say('could not paint on this layer');
    });
  } else beginDrag(e);
});
canvas.addEventListener('pointermove', (e) => {
  ptr = uvOf(e);
  gdirty = true;
  if (stroke) {
    stroke.pts.push(ptr);
    drain(stroke);
  } else if (drag) moveDrag(e);
});
function endPointer() {
  if (stroke) {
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
$('#keys').append(h('dt', { textContent: 'shift' }), h('dd', { textContent: 'while resizing keeps proportions, while rotating snaps to 15°, on a magnet removes it, with the wand cuts that colour everywhere' }));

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

TIPS.forEach((s, i) => $('#brush-tip').append(h('option', { value: i, textContent: s })));
for (const k of ['color', 'size', 'hard', 'flow', 'tol', 'tip']) {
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
  genLayer('gradient', { type: 1 }),
  genLayer('sparkles'),
  textLayer('drop\nan img', { scale: 1.2, rot: -6, fx: [mkFx('outline', { color: '#ff6b9d', width: 6 }), mkFx('shadow', { dx: 8, dy: 8, blur: 0, color: '#57cbde', opacity: 1 })] }),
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
