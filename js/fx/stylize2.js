'use strict';

Object.assign(FX, {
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
});
