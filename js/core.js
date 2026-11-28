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

const FX = {};
const GEN = {};
