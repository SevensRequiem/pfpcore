'use strict';

Object.assign(FX, {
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
});
