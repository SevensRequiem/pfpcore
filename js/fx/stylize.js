'use strict';

Object.assign(FX, {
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
});
