'use strict';

Object.assign(FX, {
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
});
