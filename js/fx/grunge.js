'use strict';

Object.assign(FX, {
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
});
