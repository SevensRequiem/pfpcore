'use strict';

Object.assign(FX, {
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
});
