/* Saltwind engine: a small WebGL 2 renderer written for this one game.
   How it stays fast:
   - Ground: the costly blend of five scanned surfaces is painted once into cached tiles round the car, then simply looked up.
   - Shadows: scenery shadows are cached and redrawn only when the car has moved or the sun has shifted; cars have their own small map.
   - Sky, reflections: drawn a slice at a time into textures that everything else reads.
   - Grass: placed on the graphics chip from its own instance number, with no work for the processor.
   - Trees: full, light and picture versions, cross-faded with a dither.
   - Everything shares one 24-byte vertex format, one block of frame settings and very few draw calls.
   - Resolution follows the measured frame time, and a sharpening pass scales the picture up. */

/* ---------- small maths ---------- */
export const M4={
 id:()=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]),
 mul(o,a,b){for(let c=0;c<4;c++){const x=b[c*4],y=b[c*4+1],z=b[c*4+2],w=b[c*4+3];for(let r=0;r<4;r++)T16[c*4+r]=a[r]*x+a[4+r]*y+a[8+r]*z+a[12+r]*w}o.set(T16);return o},
 persp(o,fov,asp,n,f){const t=1/Math.tan(fov/2);o.fill(0);o[0]=t/asp;o[5]=t;o[10]=(f+n)/(n-f);o[11]=-1;o[14]=2*f*n/(n-f);return o},
 ortho(o,r,n,f){o.fill(0);o[0]=o[5]=1/r;o[10]=2/(n-f);o[14]=(f+n)/(n-f);o[15]=1;return o},
 look(o,e,t,u){let zx=e[0]-t[0],zy=e[1]-t[1],zz=e[2]-t[2],l=Math.hypot(zx,zy,zz)||1;zx/=l;zy/=l;zz/=l;let xx=u[1]*zz-u[2]*zy,xy=u[2]*zx-u[0]*zz,xz=u[0]*zy-u[1]*zx;l=Math.hypot(xx,xy,xz)||1;xx/=l;xy/=l;xz/=l;const yx=zy*xz-zz*xy,yy=zz*xx-zx*xz,yz=zx*xy-zy*xx;
  o.set([xx,yx,zx,0,xy,yy,zy,0,xz,yz,zz,0,-(xx*e[0]+xy*e[1]+xz*e[2]),-(yx*e[0]+yy*e[1]+yz*e[2]),-(zx*e[0]+zy*e[1]+zz*e[2]),1]);return o},
 trs(o,x,y,z,rx,ry,rz,s=1){const a=Math.cos(rx),b=Math.sin(rx),c=Math.cos(ry),d=Math.sin(ry),e=Math.cos(rz),f=Math.sin(rz); // same order as Ry * Rx * Rz
  o.set([(c*e+d*b*f)*s,a*f*s,(-d*e+c*b*f)*s,0,(-c*f+d*b*e)*s,a*e*s,(d*f+c*b*e)*s,0,d*a*s,-b*s,c*a*s,0,x,y,z,1]);return o},
 // turn by ang about axis x,y,z through point p
 about(o,p,x,y,z,ang){const c=Math.cos(ang),s=Math.sin(ang),t=1-c;o.set([t*x*x+c,t*x*y+s*z,t*x*z-s*y,0,t*x*y-s*z,t*y*y+c,t*y*z+s*x,0,t*x*z+s*y,t*y*z-s*x,t*z*z+c,0,p[0],p[1],p[2],1]);return o},
 inv(o,m){const[a,b,c,d,e,f,g,h,i,j,k,l,n,p,q,r]=m,A=a*f-b*e,B=a*g-c*e,C=a*h-d*e,D=b*g-c*f,E=b*h-d*f,F=c*h-d*g,G=i*p-j*n,H=i*q-k*n,I=i*r-l*n,J=j*q-k*p,K=j*r-l*p,L=k*r-l*q,t=1/(A*L-B*K+C*J+D*I-E*H+F*G);
  o.set([(f*L-g*K+h*J)*t,(c*K-b*L-d*J)*t,(p*F-q*E+r*D)*t,(k*E-j*F-l*D)*t,(g*I-e*L-h*H)*t,(a*L-c*I+d*H)*t,(q*C-n*F-r*B)*t,(i*F-k*C+l*B)*t,(e*K-f*I+h*G)*t,(b*I-a*K-d*G)*t,(n*E-p*C+r*A)*t,(j*C-i*E-l*A)*t,(f*H-e*J-g*G)*t,(a*J-b*H+c*G)*t,(p*B-n*D-q*A)*t,(i*D-j*B+k*A)*t]);return o}};
const T16=new Float32Array(16);
export const srgb=h=>[h>>16&255,h>>8&255,h&255].map(v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)});

/* ---------- quality levels ---------- */
export const TIERS=[
 {name:'Toaster',msaa:0,dpr:1,minScale:.45,trees:38,treeMax:36,hiTree:0,small:30,grass:46,grassR:26,shadow:1024,pcf:1,cars:14,lodCar:'M',envEvery:4,bloom:8,tex:512,bark:1,chunk:[170,420],imp:1500},
 {name:'Low',msaa:0,dpr:1,minScale:.6,trees:55,treeMax:60,hiTree:14,small:42,grass:66,grassR:34,shadow:1024,pcf:4,cars:20,lodCar:'M',envEvery:3,bloom:4,tex:512,bark:1,chunk:[240,600],imp:2600},
 {name:'Medium',msaa:4,dpr:1.25,minScale:.65,trees:80,treeMax:110,hiTree:24,small:60,grass:92,grassR:44,shadow:2048,pcf:4,cars:28,lodCar:'0',envEvery:2,bloom:4,tex:1024,bark:1,chunk:[360,900],imp:2600,far:2048,rays:1},
 {name:'High',msaa:4,dpr:2,minScale:.7,trees:110,treeMax:170,hiTree:38,small:75,grass:132,grassR:56,shadow:2048,pcf:9,cars:40,lodCar:'0',envEvery:2,bloom:4,tex:1024,bark:1,chunk:[500,1300],imp:2600,far:2048,rays:1,ao:1},
 {name:'Ultra',msaa:4,dpr:2,minScale:.75,trees:160,treeMax:250,hiTree:60,small:105,grass:210,grassR:78,shadow:4096,pcf:16,cars:60,lodCar:'0',envEvery:1,bloom:4,tex:1024,bark:1,chunk:[800,2400],imp:2600,far:4096,rays:1,ao:1}];

/* ---------- shaders ---------- */
const FRAME=`layout(std140) uniform Frame{mat4 VP;vec4 cam;vec4 sunD;vec4 sunC;vec4 skyA;vec4 gndA;vec4 fogC;vec4 topC;mat4 SM;mat4 CM;vec4 misc;vec4 spP;vec4 spD;vec4 clipC;vec4 em;mat4 FM;vec4 ext;};
`; // cam.w time, sunD.w night, sunC.w exposure, fogC.w density, misc: 1/shadow size, car shadows on, output mode, shadow radius; clipC: centres of the two ground caches; em: front, rear, pane, lantern; FM, ext: far shadows, their texel size, cloud shade
const HASH=`float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
`;
const OUT=`uniform samplerCube uEnv;out vec4 o;
vec3 dec(vec3 c){return c*c*6.;}
vec3 env(vec3 d,float r){return dec(textureLod(uEnv,d,r*5.5).rgb);}
vec3 fogOf(vec3 v){float s=max(dot(v,sunD.xyz),0.);return fogC.rgb+sunC.rgb*(s*s*s*s*.16);}
vec3 aces(vec3 x){x*=sunC.w;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
vec4 fin(vec3 c,float a){if(misc.z>.5)return vec4(sqrt(clamp(c/6.,0.,1.)),1.);float b=max(max(c.r,c.g),c.b);return vec4(pow(aces(c),vec3(.4545))*a,a<1.?a:clamp((b-1.6)*.16,0.,1.));}
vec3 fogged(vec3 c,vec3 wp){vec3 v=wp-cam.xyz;float d=length(v);float f=exp(-d*d*fogC.w*fogC.w);return mix(fogOf(v/d),c,f);}
`;
const CLOUD=`
#ifndef RICH
#define cloud(p) 1.
#else
uniform sampler2D uWv;float cloud(vec3 p){return 1.-ext.z*smoothstep(.5,.72,texture(uWv,p.xz*.0009+cam.w*vec2(.0011,.0006)).w);}
#endif
`;
const LIGHT=CLOUD+`uniform highp sampler2DShadow uSh,uCs;
#ifndef RICH
#define farS(a,b) 1.
#else
uniform highp sampler2DShadow uFs;
float farS(vec3 wp,vec3 N){if(ext.x<.5)return 1.;vec3 p=(FM*vec4(wp+N*.9,1.)).xyz;vec2 e=abs(p.xy-.5);float m=max(e.x,e.y);if(m>.5||p.z>1.)return 1.;float t=ext.y*1.2;return mix((texture(uFs,p+vec3(-.6,-.25,0.)*t)+texture(uFs,p+vec3(.25,-.6,0.)*t)+texture(uFs,p+vec3(.6,.25,0.)*t)+texture(uFs,p+vec3(-.25,.6,0.)*t))*.25,1.,smoothstep(.4,.5,m));}
#endif
float shade(vec3 wp,vec3 N){vec3 p=(SM*vec4(wp+N*.12,1.)).xyz;float s=1.;vec2 e=abs(p.xy-.5);float m=max(e.x,e.y);
 if(m<.5&&p.z<1.){float t=misc.x;
#if PCF==1
 s=texture(uSh,p);
#elif PCF==4
 s=(texture(uSh,p+vec3(-.6,-.25,0.)*t)+texture(uSh,p+vec3(.25,-.6,0.)*t)+texture(uSh,p+vec3(.6,.25,0.)*t)+texture(uSh,p+vec3(-.25,.6,0.)*t))*.25;
#elif PCF==9
 s=0.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++)s+=texture(uSh,p+vec3(x,y,0)*t*1.15);s/=9.;
#else
 {float a=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));s=0.;for(int i=0;i<12;i++){float q=sqrt((float(i)+.5)/12.),b=a+float(i)*2.39996;s+=texture(uSh,p+vec3(cos(b),sin(b),0.)*q*t*3.);}s/=12.;}
#endif
 if(m>.42)s=mix(s,farS(wp,N),smoothstep(.42,.5,m));}else s=farS(wp,N);
 if(misc.y>.5&&dot(wp-cam.xyz,wp-cam.xyz)<1200.){vec3 q=(CM*vec4(wp+N*.03,1.)).xyz;if(all(greaterThan(q.xy,vec2(.01)))&&all(lessThan(q.xy,vec2(.99)))&&q.z<1.){
#if PCF==1
 s=min(s,texture(uCs,q));
#else
 float k=1.5/1024.;s=min(s,(texture(uCs,q+vec3(-k,-k*.4,0.))+texture(uCs,q+vec3(k*.4,-k,0.))+texture(uCs,q+vec3(k,k*.4,0.))+texture(uCs,q+vec3(-k*.4,k,0.)))*.25);
#endif
 }}
 return s*cloud(wp);}
vec3 headl(vec3 wp,vec3 N){if(spP.w<.01)return vec3(0.);vec3 l=spP.xyz-wp;float d=length(l);l/=d;float c=smoothstep(spD.w,spD.w+.16,dot(-l,spD.xyz));return vec3(1.,.92,.78)*(spP.w*c*max(dot(N,l),0.)/(1.+d*.22)*smoothstep(120.,60.,d));}
vec3 hemi(vec3 N){return mix(gndA.rgb,skyA.rgb,N.y*.5+.5);}
float ign(){return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));}
`;
const LITV=FRAME+`layout(location=0)in vec4 aP;layout(location=1)in vec4 aN;layout(location=2)in vec2 aT;layout(location=3)in vec4 aC;layout(location=4)in vec4 aM;layout(location=5)in vec4 iA;layout(location=6)in vec4 iB;
uniform mat4 uM;uniform vec3 uO,uS;uniform float uTm;uniform vec4 uHide;uniform vec3 uK; // uK: tint everything, sway, own lamps
out vec3 vP,vN,vC;out vec4 vR;out vec2 vT;flat out float vL;out vec3 vE;out float vF;
void main(){vec3 p=aP.xyz*uS+uO;float c=cos(iB.x),s=sin(iB.x);
 if(uK.y>0.){float a=cam.w*1.7+iA.x*.13+iA.z*.17;p.x+=sin(a+p.y*.5)*uK.y*p.y;p.z+=cos(a*.8+p.x)*uK.y*p.y;}
 vec3 w=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c)*iA.w+iA.xyz;vec4 W=uM*vec4(w,1.);vP=W.xyz;vec3 n=aN.xyz;vN=mat3(uM)*vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c);
 float f=floor(aM.z*255.+.5);vec3 k=aC.rgb*aC.rgb*2.;vC=f==1.?iB.yzw:k*mix(vec3(1.),iB.yzw,uK.x);vR=vec4(max(aM.x,.045),aM.y,aC.a,f==1.?1.:0.);vL=floor(aM.w*255.+.5);vT=aT*uTm;
 vE=f==2.?vec3(1.,.98,.92)*em.x:f==3.?vec3(1.,.02,.008)*uK.z:f==4.?vec3(1.,.25,.02)*.35:f==5.?vec3(1.,.52,.16)*em.z:f==6.?vec3(1.,.36,.09)*em.w:f==7.?k*.12:vec3(0.);
 vF=1.;gl_Position=VP*W;
 if(uHide.w>0.){float d=distance(iA.xz,uHide.xy),q=smoothstep(uHide.z,uHide.z*.86,d);vF=q;if(uHide.w>1.5?q>=1.:q<=0.)gl_Position=vec4(0.,0.,3.,1.);}}`;
const LITF=FRAME+`in vec3 vP,vN,vC;in vec4 vR;in vec2 vT;flat in float vL;in vec3 vE;in float vF;uniform vec4 uHide;uniform float uGlass,uCab;
`+OUT+LIGHT+`
#ifdef TEX
uniform highp sampler2DArray uA,uB;
#endif
#ifdef LEAF
uniform highp sampler2DArray uLf;
#endif
vec2 ab(float r,float nv){vec4 a=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float k=min(a.x*a.x,exp2(-9.28*nv))*a.x+a.y;return vec2(-1.04,1.04)*k+a.zw;}
float ggx(vec3 N,vec3 V,float nl,float nv,float r){vec3 H=normalize(V+sunD.xyz);float a=r*r,nh=max(dot(N,H),0.),d=nh*nh*(a*a-1.)+1.;return min(a*a/(d*d)*.5/mix(2.*nl*nv,nl+nv,a),60.);}
void main(){
#ifdef FADE
 float g=ign();if(uHide.w>1.5?g<vF:g>=vF)discard;
#endif
 vec3 N=normalize(vN),V=normalize(cam.xyz-vP),alb=vC;float ro=vR.x,me=vR.y,ao=mix(.25,1.,vR.z);
#ifdef LEAF
 vec4 t=texture(uLf,vec3(vT,vL));float al=t.a*(1.+max(0.,textureQueryLodX(vT))*.22);if(al<.45)discard;alb*=t.rgb;
 N=normalize(N*(gl_FrontFacing?.55:.4)+vec3(0.,.75,0.));float sh=shade(vP,N);float nl=dot(N,sunD.xyz);
 vec3 c=alb*(sunC.rgb*(max(nl,0.)*.85+pow(max(dot(-V,sunD.xyz),0.),3.)*.45)*sh+hemi(N)*.8+headl(vP,N));
#else
 if(!gl_FrontFacing)N=-N;float coat=vR.w,hm=1.;
#ifdef SPEC
 if(uCab>.5){hm=1.6;if(!gl_FrontFacing||coat>.5&&uGlass<.5&&dot(vP-cam.xyz,vP-cam.xyz)<.7){alb=vec3(.022,.021,.02);ro=.9;me=0.;coat=0.;}}
#endif
#ifdef TEX
 vec4 t=texture(uA,vec3(vT,vL));alb*=t.rgb;
 if(vL>.5){vec3 q=texture(uB,vec3(vT,vL)).xyz*2.-1.;vec3 dx=dFdx(vP),dy=dFdy(vP);vec2 ux=dFdx(vT),uy=dFdy(vT);vec3 a=cross(dy,N),b=cross(N,dx);vec3 T=a*ux.x+b*uy.x,B=a*ux.y+b*uy.y;float m=1./sqrt(max(max(dot(T,T),dot(B,B)),1e-12));N=normalize(T*m*q.x-B*m*q.y+N*max(q.z,.2));}
#endif
 float sh=shade(vP,normalize(vN)),nl=max(dot(N,sunD.xyz),0.),nv=max(dot(N,V),.001);
 vec3 hl=headl(vP,N);vec3 df=alb*(1.-me);vec3 c=df*(sunC.rgb*nl*sh+hemi(N)*ao*hm+hl);
#ifdef SPEC
 vec3 F0=mix(vec3(.04),alb,me),R=reflect(-V,N);vec2 k=ab(ro,nv);vec3 sp=env(R,ro)*(F0*k.x+k.y)*ao+F0*ggx(N,V,nl,nv,ro)*nl*sh*sunC.rgb+F0*hl*me;
 if(coat>.5||uGlass>0.){float f=.04+.96*pow(1.-nv,5.);sp=sp*(1.-f)+env(R,.02)*f*ao*1.15+.04*ggx(N,V,nl,nv,.07)*nl*sh*sunC.rgb;c*=1.-f;}
 if(uGlass>0.){float a=uGlass>1.5?.07:vR.w>.5?.18:.62;vec3 s=sp*(uGlass>1.5?.22:1.);float d=max(max(s.r,s.g),s.b);a=clamp(a+d*.35,0.,1.);o=vec4(pow(aces(c+s),vec3(.4545))*a,a);return;}
 c+=sp;
#else
 c+=env(reflect(-V,N),ro)*(.04+.5*pow(1.-nv,5.))*(1.-ro)*ao;
#endif
 c+=vE;
#endif
 o=fin(fogged(c,vP),1.);}`;
const DEPV=`layout(location=0)in vec4 aP;layout(location=2)in vec2 aT;layout(location=4)in vec4 aM;layout(location=5)in vec4 iA;layout(location=6)in vec4 iB;uniform mat4 uM,uV;uniform vec3 uO,uS;uniform float uTm;out vec2 vT;flat out float vL;
void main(){vec3 p=aP.xyz*uS+uO;float c=cos(iB.x),s=sin(iB.x);vec3 w=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c)*iA.w+iA.xyz;vT=aT*uTm;vL=floor(aM.w*255.+.5);gl_Position=uV*(uM*vec4(w,1.));}`;
const DEPF=`in vec2 vT;flat in float vL;
#ifdef LEAF
uniform highp sampler2DArray uLf;
#endif
void main(){
#ifdef LEAF
 if(texture(uLf,vec3(vT,vL)).a<.45)discard;
#endif
}`;
const HGT=`uniform highp sampler2D uH;float hAt(vec2 p){vec2 u=clamp((p+1200.)/8.,0.,299.999);ivec2 i=ivec2(u);vec2 f=u-vec2(i);return mix(mix(texelFetch(uH,i,0).r,texelFetch(uH,i+ivec2(1,0),0).r,f.x),mix(texelFetch(uH,i+ivec2(0,1),0).r,texelFetch(uH,i+ivec2(1,1),0).r,f.x),f.y);}
`;
const TERV=FRAME+HGT+`uniform vec4 uC;uniform mat4 uV;out vec3 vP;void main(){int m=int(30./uC.z+.5),n=m+3;ivec2 q=ivec2(gl_VertexID%n,gl_VertexID/n)-1,e=clamp(q,ivec2(0),ivec2(m));vec2 g=(uC.xy+vec2(e)*uC.z);float y=texelFetch(uH,ivec2(g+.5),0).r;if(e!=q)y-=2.5*uC.z;vP=vec3(g.x*8.-1200.,y,g.y*8.-1200.);
#ifdef DEPTH
gl_Position=uV*vec4(vP,1.);
#else
gl_Position=VP*vec4(vP,1.);
#endif
}`;
const TERF=FRAME+`in vec3 vP;uniform sampler2D uC0,uN0,uC1,uN1,uC2,uN2,uDt;
`+OUT+LIGHT+`
void main(){vec2 p=vP.xz,u0=p/128.,u1=p/512.,u2=(p+1200.)/2400.;vec2 a=abs(p-clipC.xy)/128.,b=abs(p-clipC.zw)/512.;float w0=misc.z>.5?0.:1.-smoothstep(.36,.42,max(a.x,a.y)),w1=misc.z>.5?0.:1.-smoothstep(.36,.42,max(b.x,b.y));
 vec2 x0=dFdx(u0),y0=dFdy(u0),x1=dFdx(u1),y1=dFdy(u1),x2=dFdx(u2),y2=dFdy(u2);vec4 c=vec4(0.),n=c;
 if(w0<1.){if(w1<1.){c=textureGrad(uC2,u2,x2,y2);n=textureGrad(uN2,u2,x2,y2);}if(w1>0.){c=mix(c,textureGrad(uC1,u1,x1,y1),w1);n=mix(n,textureGrad(uN1,u1,x1,y1),w1);}}
 if(w0>0.){c=mix(c,textureGrad(uC0,u0,x0,y0),w0);n=mix(n,textureGrad(uN0,u0,x0,y0),w0);}
 vec3 N;N.xz=n.xy*2.-1.;N.y=sqrt(max(1.-dot(N.xz,N.xz),.01));vec3 alb=c.rgb*c.rgb;float d=distance(vP,cam.xyz);
 if(d<30.){vec3 t=texture(uDt,p*.41).rgb;alb*=mix(1.,dot(t,vec3(.33))*3.6+.12,1.-smoothstep(8.,30.,d));}
 vec3 l=alb*(sunC.rgb*max(dot(N,sunD.xyz),0.)*shade(vP,vec3(0.,1.,0.))+hemi(N)*c.a+headl(vP,N));o=fin(fogged(l*mix(1.,c.a,.35),vP),1.);}`;
/* paints one tile of the ground cache */
const CLIPF=HASH+`uniform highp sampler2DArray uG,uGn;uniform sampler2D uW,uTi,uGm,uHn;uniform vec4 uR;in vec2 vU;layout(location=0)out vec4 oC;layout(location=1)out vec4 oN;
vec3 two(float l,vec2 p,float k){return mix(texture(uG,vec3(p,l)).rgb,texture(uG,vec3(p*.137+.31,l)).rgb,k);}
vec3 nm(float l,vec2 p){return texture(uGn,vec3(p,l)).xyz*2.-1.;}
void main(){vec2 P=mix(uR.xy,uR.zw,vU);vec2 hu=((P+1200.)/8.+.5)/301.;vec4 hn=texture(uHn,hu);vec3 vN;vN.xz=hn.xy*2.-1.;vN.y=sqrt(max(1.-dot(vN.xz,vN.xz),.02));float y=hn.a*16.-4.;
 vec4 w=texture(uW,hu);vec3 tint=texture(uTi,hu).rgb*1.6;vec3 gm=texture(uGm,(P+1200.)/2400.).rgb;float ash=clamp(1.-w.x-w.y-w.z-w.w,0.,1.);const float fk=.5;vec2 q=P*.21;
 vec3 cg=two(0.,q,fk),cw=two(1.,q*.9,fk),cs=two(2.,q*.8,fk),ca=two(4.,q*.7,fk);
 float st=1.-vN.y;vec3 bn=pow(abs(vN),vec3(4.));bn/=bn.x+bn.y+bn.z;float hh=hn.b*220.;vec2 rx=vec2(P.y,hh)*.09,rz=vec2(P.x,hh)*.09,ry=P*.09;
 vec3 cr=two(3.,rx,.3)*bn.x+two(3.,rz,.3)*bn.z+two(3.,ry,.3)*bn.y;
 float br=ns(P*.9)*.6+ns(P*3.1)*.4;vec4 e=w*(.45+br*vec4(1.1,.9,1.2,1.));e.w=w.w*(.5+dot(cr,vec3(1.1)));float ea=ash*(.5+br);float t=e.x+e.y+e.z+e.w+ea+1e-4;e/=t;ea/=t;
 float mac=.82+.36*ns(P*.021)*ns(P*.006+7.)+.12*ns(P*.11);
 cg*=vec3(.60,.86,.42)*tint;cw*=vec3(.52,.72,.36);cs*=vec3(1.45,1.32,1.1);cr*=vec3(1.05,1.05,1.08);ca*=vec3(.9,.82,.85);
 vec3 c=(cg*e.x+cw*e.y+cs*e.z+cr*e.w+ca*ea)*mac;c*=mix(1.,.55,smoothstep(2.2,.4,y));
 vec2 a=nm(0.,q).xy*(e.x+e.y)*1.1+nm(1.,q*.8).xy*e.z+nm(3.,q*.7).xy*ea*1.3;vec3 r=vec3(0.);if(e.w>.02){vec3 nx=nm(2.,rx),nz=nm(2.,rz),ny=nm(2.,ry);r=(vec3(0.,nx.y,nx.x)*bn.x+vec3(nz.x,nz.y,0.)*bn.z+vec3(ny.x,0.,ny.y)*bn.y)*e.w*1.5;}
 vec3 N=normalize(vN+vec3(a.x,0.,-a.y)+r);oC=vec4(sqrt(clamp(c,0.,1.)),gm.g);oN=vec4(N.xz*.5+.5,0.,1.);}`;
const QUADV=`out vec2 vU;uniform vec4 uQ;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1);vU=p;gl_Position=vec4(mix(uQ.xy,uQ.zw,p),0.,1.);}`;
const ROADV=FRAME+`layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec2 aT;out vec3 vP,vN;out vec2 vT;void main(){vP=aP;vec3 d=cam.xyz-aP;float l=length(d);vN=aN;vT=aT;gl_Position=VP*vec4(aP+d/l*min(l*.004+.01,l*.3),1.);}`;
const ROADT=HASH+`uniform highp sampler2DArray uG;in vec2 vU;out vec4 o;void main(){vec2 r=vec2(vU.x*12.-6.,vU.y*36.);vec2 u=r/3.;vec3 as=mix(texture(uG,vec3(u,5.)).rgb,texture(uG,vec3(u*.25+.4,5.)).rgb,.45);float x=abs(r.x);
 vec2 w=vec2(1.,1.);float yy=r.y;float n1=mix(ns(vec2(r.x*1.3,yy*.35)),ns(vec2(r.x*1.3,(yy-36.)*.35)),smoothstep(30.,36.,yy)),n2=mix(ns(r*9.),ns((r-vec2(0.,36.))*9.),smoothstep(33.,36.,yy)),n3=mix(ns(vec2(r.x*.25,yy*.07)+3.),ns(vec2(r.x*.25,(yy-36.)*.07)+3.),smoothstep(18.,36.,yy));
 as=mix(as,vec3(dot(as,vec3(.33))),.5);as=mix(vec3(.13),as,.62);as*=vec3(.6,.6,.63);as*=1.-.24*smoothstep(.75,0.,abs(x-3.)-.35);as*=.82+.34*n3;
 float aa=.025,f=fract(yy/9.),dash=smoothstep(0.,.02,f)*smoothstep(.35,.33,f);float p=(1.-smoothstep(.06,.06+aa,x))*dash+(1.-smoothstep(.07,.07+aa,abs(x-5.35)));p*=smoothstep(.1,.45,n2*.65+n1*.5)*.9;
 o=vec4(sqrt(mix(as,vec3(.74,.71,.64),clamp(p,0.,1.))),smoothstep(6.,5.72,x+n2*.22+n1*.12));}`;
const ROADF=FRAME+`in vec3 vP,vN;in vec2 vT;uniform sampler2D uRd,uRn;
`+OUT+LIGHT+`
void main(){vec4 t=texture(uRd,vT);if(t.a<.5)discard;vec3 alb=t.rgb*t.rgb;vec3 N=normalize(vN),V=normalize(cam.xyz-vP);float d=distance(cam.xyz,vP);if(d<60.){vec3 q=texture(uRn,vT*vec2(4.,12.)).xyz*2.-1.;N=normalize(N+vec3(q.x,0.,q.y)*(1.-smoothstep(20.,60.,d))*.7);}
 float sh=shade(vP,vN),nl=max(dot(N,sunD.xyz),0.),nv=max(dot(N,V),.01);vec3 c=alb*(sunC.rgb*nl*sh+hemi(N)+headl(vP,N));float f=.03+.5*pow(1.-nv,5.);vec3 H=normalize(V+sunD.xyz);float nh=max(dot(N,H),0.);
 c+=env(reflect(-V,N),.72)*f*.45+sunC.rgb*sh*nl*pow(nh,28.)*.13*(1.+6.*pow(1.-nv,4.));o=fin(fogged(c,vP),1.);}`;
const SKYF=HASH+`uniform vec3 top,hor,sun,sc;uniform float t,night;in vec2 vU;out vec4 o;mat2 rm=mat2(.8,.6,-.6,.8);
float fb(vec2 p){float a=0.,w=.5;for(int i=0;i<6;i++){a+=w*ns(p);p=rm*p*2.07+3.1;w*=.5;}return a;}
float dens(vec2 p){float b=fb(p*.55+t*.003);return smoothstep(.5,.8,b+.22*(fb(p*2.3-t*.004)-.5));}
void main(){vec2 e=vU*2.-1.;vec2 p=vec2(e.x+e.y,e.x-e.y)*.5;vec3 v=normalize(vec3(p.x,1.-abs(p.x)-abs(p.y),p.y));float h=max(v.y,0.);vec3 c=mix(hor,top,pow(h,.42));float s=max(dot(v,sun),0.);
 c+=sc*(pow(s,6.)*.14+pow(s,60.)*.35+pow(s,900.)*1.5);
 vec2 q2=v.xz/(v.y+.25)*1.4;float ci=fb(vec2(q2.x*.6+q2.y*.3,q2.y*2.6)+t*.002);c=mix(c,mix(hor*1.1,vec3(length(sc)*.62),.6),smoothstep(.45,.85,ci)*.2*smoothstep(0.,.25,v.y)*(1.-night*.8));
 vec2 u=v.xz/(v.y+.1)*1.25;float k=dens(u),fd=smoothstep(.015,.14,v.y);
 if(k*fd>.003){vec2 ld=normalize(sun.xz+1e-4)*.13;float sh=dens(u+ld)*.55+dens(u+ld*2.3)*.45;float li=exp(-sh*1.9)*(1.-.35*k)+.16;vec3 cc=mix(mix(hor,top,.35)*.62+.08*sc,sc*1.12,li)+sc*pow(s,5.)*(1.-k)*.9;cc=mix(cc,hor*.7+top*.6,night);c=mix(c,mix(hor,cc,smoothstep(0.,.3,v.y)*.8+.2),k*fd*.94);}
 o=vec4(sqrt(clamp(c/6.,0.,1.)),k*fd);}`;
const HOCT=`uniform sampler2D uSky;vec4 skyT(vec3 d){d.y=max(d.y,0.);vec2 p=d.xz/(abs(d.x)+d.y+abs(d.z));vec4 c=texture(uSky,vec2(p.x+p.y,p.x-p.y)*.5+.5);return vec4(c.rgb*c.rgb*6.,c.a);}
`;
const SKYDV=FRAME+`uniform mat4 uI;out vec3 vD;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;vec4 a=uI*vec4(p,1.,1.);vD=a.xyz/a.w-cam.xyz;gl_Position=vec4(p,1.,1.);}`;
const SKYDF=FRAME+`in vec3 vD;
`+OUT+HASH+HOCT+`void main(){vec3 d=normalize(vD);vec4 k=skyT(d);vec3 c=k.rgb;float s=dot(d,sunD.xyz);c+=sunC.rgb*smoothstep(.99965,.9998,s)*(sunD.w>.5?2.:20.)*(1.-k.a*.9);
 if(sunD.w>.3&&d.y>0.){vec2 sq=d.xz/(d.y+.6)*70.,q=floor(sq),f=vec2(h2(q+7.),h2(q+19.))*.6+.2;c+=smoothstep(.13,.03,length(sq-q-f))*step(.93,h2(q))*h2(q+3.)*sunD.w*(1.-k.a)*smoothstep(.02,.3,d.y);}
 if(d.y<0.)c=fogOf(d);o=fin(c,1.);}`;
const SEAV=FRAME+`out vec3 vP;void main(){vec2 p=(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.)*9000.;vP=vec3(p.x+cam.x,0.,p.y+cam.z);gl_Position=VP*vec4(vP,1.);}`;
const SEAF=FRAME+`in vec3 vP;uniform sampler2D uWv;
`+OUT+HOCT+`void main(){vec3 w=vP,V=cam.xyz-w;float D=length(V);V/=D;float t=cam.w,th=atan(w.z,w.x),r=length(w.xz);float e=r-(900.+90.*sin(2.*th+.6)+60.*sin(3.*th+2.)+30.*sin(5.*th));
 vec4 a=texture(uWv,w.xz*.012+t*vec2(.008,.005)),b=texture(uWv,w.zx*.041+t*vec2(-.013,.011)),c3=texture(uWv,w.xz*.15+t*vec2(.03,-.024));float am=1./(1.+D*.0022);vec3 n=normalize(vec3(((a.xy-.5)*1.1+(b.xy-.5)*.9+(c3.xy-.5)*.55)*am*.9,1.).xzy);
 float h0=a.z*.5+b.z*.35+c3.z*.15,lit=mix(1.,.1,sunD.w),day=lit*(.35+.65*clamp(sunD.y*2.+.3,0.,1.));float F=.025+.9*pow(1.-max(dot(n,V),0.),5.);
 vec3 c=mix(vec3(.07,.40,.36),vec3(.006,.075,.12),smoothstep(-6.,150.,e))*day;c+=vec3(.03,.24,.2)*pow(max(h0-.42,0.),1.4)*day;vec3 R=reflect(-V,n);R.y=abs(R.y)+.02;c=mix(c,skyT(normalize(R)).rgb,F);
 vec3 H=normalize(V+sunD.xyz);float nh=max(dot(n,H),0.);c+=sunC.rgb*(pow(nh,420.)*6.+pow(nh,60.)*.1);
 if(e<40.){float wv=sin(e*.2+t*.8+a.z*6.),fn=b.w*.6+c3.w*.4,fo=smoothstep(.62,1.,wv)*smoothstep(34.,2.,e)*smoothstep(.42,.62,fn)+smoothstep(7.,0.,e+3.*b.z)*smoothstep(.3,.6,fn);c=mix(c,vec3(.92,.94,.9)*day,clamp(fo,0.,.92));}
 c=mix(c,vec3(.9,.93,.9)*day,smoothstep(.66,.8,h0)*smoothstep(.5,.7,c3.w)*.4*am);c=mix(fogOf(-V),c,exp(-D*D*4.2e-7));o=fin(c,1.);}`;
const IMPV=FRAME+`layout(location=5)in vec4 iA;layout(location=6)in vec4 iB;uniform vec4 uHide;uniform float uHalf[5];flat out vec3 vZ;out vec2 vI;out vec3 vC,vP;out float vF;uniform vec3 uTint[5];
void main(){int sp=int(iB.x/8.);float ry=iB.x-float(sp)*8.;vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vec2 dc=cam.xz-iA.xz;float an=atan(dc.x,dc.y),hf=uHalf[sp]*iA.w;float ix=mod(floor((an-ry)/.785398+.5),8.);vZ=vec3(sin(an),0.,cos(an));vec3 rt=vec3(cos(an),0.,-sin(an));vP=iA.xyz+rt*(q.x*2.-1.)*hf+vec3(0.,q.y*2.*hf,0.);vI=vec2((ix+.02+q.x*.96)/8.,(float(sp)+.99-q.y*.98)/5.);vC=iB.yzw*uTint[sp];
 float d=distance(iA.xz,uHide.xy);vF=uHide.w>0.?smoothstep(uHide.z,uHide.z*.86,d):0.;gl_Position=vF>=1.?vec4(0.,0.,3.,1.):VP*vec4(vP,1.);}`;
const IMPF=FRAME+`flat in vec3 vZ;in vec2 vI;in vec3 vC,vP;in float vF;uniform sampler2D uIc,uIn;
`+OUT+CLOUD+`float ign(){return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));}
void main(){vec4 t=texture(uIc,vI);vec2 dx=dFdx(vI)*vec2(3072.,1920.);float lod=max(0.,.5*log2(dot(dx,dx)));if(t.a*(1.+lod*.25)<.42||(vF>0.&&ign()<vF))discard;vec3 k=texture(uIn,vI).xyz*2.-1.;vec3 rt=vec3(vZ.z,0.,-vZ.x);vec3 N=normalize(normalize(rt*k.x+vec3(0.,k.y,0.)+vZ*k.z+1e-4)*.55+vec3(0.,.75,0.));
 float hy=fract(vI.y*5.);vec3 c=t.rgb*vC*mix(1.,.72,hy)*(sunC.rgb*max(dot(N,sunD.xyz),0.)*.66*cloud(vP)+mix(gndA.rgb,skyA.rgb,N.y*.5+.5)*.8);o=fin(fogged(c,vP),1.);}`;
const IMDV=`layout(location=5)in vec4 iA;layout(location=6)in vec4 iB;uniform mat4 uV;uniform float uHalf[5],uAn;out vec2 vI;void main(){int sp=int(iB.x/8.);float ry=iB.x-float(sp)*8.;vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);float hf=uHalf[sp]*iA.w,ix=mod(floor((uAn-ry)/.785398+.5),8.);vec3 rt=vec3(cos(uAn),0.,-sin(uAn));vI=vec2((ix+.02+q.x*.96)/8.,(float(sp)+.99-q.y*.98)/5.);gl_Position=uV*vec4(iA.xyz+rt*(q.x*2.-1.)*hf+vec3(0.,q.y*2.*hf,0.),1.);}`;
const IMDF=`uniform sampler2D uIc;in vec2 vI;void main(){if(texture(uIc,vI).a<.4)discard;}`;
const GRV=FRAME+HGT+HASH+`uniform sampler2D uGm,uC1;uniform vec4 uF;uniform ivec2 uN;out vec2 vT;out vec3 vC,vP;out float vH;
void main(){int id=gl_InstanceID,n=uN.x;float cs=2.*uF.z/float(n);vec2 b=floor(uF.xy/cs-float(n)*.5)+vec2(id%n,id/n);vec2 hb=mod(b,1024.);vec2 h=vec2(h2(hb),h2(hb+77.3));vec2 p=(b+h)*cs;vec3 gm=textureLod(uGm,(p+1200.)/2400.,0.).rgb;float m=gm.b*step(.247,gm.r);float f=smoothstep(uF.z,uF.z*.6,distance(p,uF.xy));
 float h3=h2(hb+31.7);if(m*f<h3*.9+.04||distance(p,cam.xz)<.9){gl_Position=vec4(0.,0.,3.,1.);return;}
 int q=gl_VertexID/4,c=gl_VertexID%4;float a=h.x*6.28+float(q)*1.0472*(uN.y==2?1.5:1.),x=(c==1||c==2)?.62:-.62,y=c>1?.92:0.,s=(.55+.75*h.y)*f;vec3 w=vec3(p.x,hAt(p)-.04,p.y)+vec3(cos(a)*x,y,sin(a)*x)*s;float g=cam.w*2.1+p.x*.25+p.y*.2;w.x+=sin(g)*.09*y*s;w.z+=cos(g*.7)*.07*y*s;
 vT=vec2((floor(h3*3.99)+(x>0.?.99:.01))/4.,y>0.?0.:.98);vec3 gc=textureLod(uC1,p/512.,2.).rgb;gc*=gc;float dr=smoothstep(.45,.75,ns(p*.035));vC=mix(mix(vec3(1.+h.x*.45,1.75+h.y*.5,.8+h3*.3),vec3(2.1,1.75,.8)+h.x*.4,dr*.75),gc*vec3(9.,10.,10.),.35);vP=w;vH=y;gl_Position=VP*vec4(w,1.);}`;
const GRF=FRAME+`in vec2 vT;in vec3 vC,vP;in float vH;uniform sampler2D uGc;
`+OUT+LIGHT+`void main(){vec4 t=texture(uGc,vT);if(t.a<.4)discard;vec3 N=vec3(0.,1.,0.),V=normalize(cam.xyz-vP);float sh=shade(vP,N);vec3 c=t.rgb*vC*mix(.55,1.05,vH)*(sunC.rgb*(max(sunD.y,0.)*.9+.25*pow(max(dot(-V,sunD.xyz),0.),3.))*sh+hemi(N)*.85+headl(vP,normalize(spP.xyz-vP))*.7);o=fin(fogged(c,vP),1.);}`;
/* soft unlit shapes: glows, beams, skid marks, contact shade */
const FXV=FRAME+`layout(location=0)in vec3 aP;layout(location=1)in vec2 aT;uniform mat4 uM;out vec2 vT;out vec3 vP;void main(){vT=aT;vec4 w=uM*vec4(aP,1.);vP=w.xyz;vec3 d=cam.xyz-vP;float l=length(d);gl_Position=VP*vec4(vP+d/l*min(.004*l+.02,l*.3),1.);}`;
const FXF=FRAME+`in vec2 vT;in vec3 vP;uniform vec4 uCol;uniform float uMode;
`+OUT+`void main(){float a=uCol.a;if(uMode==1.)a*=vT.y*vT.y;else if(uMode==2.){vec2 q=abs(vT*2.-1.)-vec2(.62,.8);a*=smoothstep(.34,-.12,length(max(q,0.))+min(max(q.x,q.y),0.));}o=vec4(pow(aces(uCol.rgb),vec3(.4545))*a,a);}`;
const PTV=FRAME+`layout(location=0)in vec4 aP;layout(location=1)in vec4 aC;uniform float uPx;out vec4 vC;out float vS;void main(){vC=aC;vS=fract(float(gl_VertexID)*.37);vec4 c=VP*vec4(aP.xyz,1.);gl_Position=c;gl_PointSize=min(aP.w*uPx/c.w,uPx*.5);}`;
const PTF=FRAME+`in vec4 vC;in float vS;uniform sampler2D uWv;
`+OUT+`void main(){vec2 p=gl_PointCoord-.5;float d=length(p)*2.,n=texture(uWv,p*.22+vS*7.).w;float a=smoothstep(1.,.15,d+(n-.5)*1.1)*vC.a;o=vec4(pow(aces(vC.rgb*(skyA.rgb*.6+sunC.rgb*.32)*(.75+.5*(.5-p.y))),vec3(.4545))*a,a);}`;
const BRF=`uniform sampler2D uT;uniform vec2 uPx;in vec2 vU;out vec4 o;void main(){vec4 a=texture(uT,vU+uPx*vec2(-1,-1)),b=texture(uT,vU+uPx*vec2(1,-1)),c=texture(uT,vU+uPx*vec2(-1,1)),d=texture(uT,vU+uPx*vec2(1,1));o=vec4((a.rgb*a.a+b.rgb*b.a+c.rgb*c.a+d.rgb*d.a)*.25,1.);}`;
const BLF=`uniform sampler2D uT;uniform vec2 uPx;in vec2 vU;out vec4 o;void main(){o=texture(uT,vU)*.227+(texture(uT,vU+uPx*1.385)+texture(uT,vU-uPx*1.385))*.316+(texture(uT,vU+uPx*3.231)+texture(uT,vU-uPx*3.231))*.0703;}`;
/* scale-up: smooth jagged edges, then sharpen against the local contrast */
const UPF=`uniform sampler2D uT,uB;
#ifdef RICH
uniform sampler2D uAo,uRy;uniform vec3 uSn;
#endif
uniform vec2 uPx;uniform vec3 uK;in vec2 vU;out vec4 o;float L(vec3 c){return dot(c,vec3(.3,.59,.11));}
void main(){vec3 m=texture(uT,vU).rgb,n=texture(uT,vU+vec2(0.,uPx.y)).rgb,s=texture(uT,vU-vec2(0.,uPx.y)).rgb,e=texture(uT,vU+vec2(uPx.x,0.)).rgb,w=texture(uT,vU-vec2(uPx.x,0.)).rgb;
 float lm=L(m),ln=L(n),ls=L(s),le=L(e),lw=L(w),lo=min(lm,min(min(ln,ls),min(le,lw))),hi=max(lm,max(max(ln,ls),max(le,lw))),r=hi-lo;vec3 c=m;
 if(uK.x>.5&&r>max(.06,hi*.14)){vec2 g=vec2(ls-ln,le-lw);vec2 d=normalize(vec2(g.x,g.y)+1e-5)*uPx;vec3 a=.5*(texture(uT,vU+d*.35).rgb+texture(uT,vU-d*.35).rgb),b=a*.5+.25*(texture(uT,vU+d*.9).rgb+texture(uT,vU-d*.9).rgb);float lb=L(b);c=lb<lo||lb>hi?a:b;}
 else{vec3 mn=min(m,min(min(n,s),min(e,w))),mx=max(m,max(max(n,s),max(e,w)));vec3 a=sqrt(clamp(min(mn,1.-mx)/max(mx,1e-3),0.,1.));vec3 k=-a*uK.y;c=clamp((m+(n+s+e+w)*k)/(1.+4.*k),mn*.9,mx*1.1);}

#ifdef RICH
 c*=mix(vec3(1.),vec3(texture(uAo,vU).r),1.-.45*smoothstep(.55,1.,lm));c+=uSn*texture(uRy,vU).r*(1.-c);
#endif
c+=texture(uB,vU).rgb*.55*(1.-c*.6);vec2 q=vU-.5;c*=1.-dot(q,q)*.28;o=vec4(c,1.);}`;

const AOF=`uniform highp sampler2D uD;uniform vec4 uPr;uniform vec2 uPx;in vec2 vU;out vec4 o;float Z(vec2 u){float d=texture(uD,u).r;return uPr.z/(uPr.w-d);}vec3 at(vec2 u){vec2 n=vec2(textureSize(uD,0));u=(floor(u*n)+.5)/n;float z=Z(u);return vec3((u*2.-1.)*uPr.xy*z,-z);}
void main(){vec3 P=at(vU);if(-P.z>220.){o=vec4(1.);return;}vec3 a=at(vU+vec2(uPx.x,0.))-P,b=P-at(vU-vec2(uPx.x,0.)),c=at(vU+vec2(0.,uPx.y))-P,d=P-at(vU-vec2(0.,uPx.y));vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
 float r=1.1,sr=min(r/(uPr.y*2.*-P.z),.16),an=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),s=0.;for(int i=0;i<14;i++){float q=(float(i)+.6)/14.,t=an+float(i)*2.39996;vec3 v=at(vU+vec2(cos(t)*uPr.y/uPr.x,sin(t))*q*sr)-P;float l=dot(v,v);s+=max(dot(v,N)-.018-.0016*-P.z,0.)/(l+.06)*smoothstep(r*r,0.,l);}
 float f=1.-clamp(s*2.3/14.*1.25,0.,.8);o=vec4(mix(f,1.,smoothstep(120.,220.,-P.z)));}`;
const AOB=`uniform sampler2D uT;uniform highp sampler2D uD;uniform vec4 uPr;uniform vec2 uPx;in vec2 vU;out vec4 o;float Z(vec2 u){return uPr.z/(uPr.w-texture(uD,u).r);}
void main(){float z=Z(vU),s=0.,w=0.;for(int i=-3;i<4;i++){vec2 u=vU+uPx*float(i);float k=exp(-abs(Z(u)-z)*4./(.3+z*.03));s+=texture(uT,u).r*k;w+=k;}o=vec4(s/w);}`;
const RAYF=`uniform highp sampler2D uD;uniform vec4 uS2;in vec2 vU;out vec4 o;void main(){vec2 d=(uS2.xy-vU)/26.;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),s=0.,w=1.,t=0.;for(int i=0;i<26;i++){vec2 u=vU+d*(float(i)+j);if(u.x>=0.&&u.x<=1.&&u.y>=0.&&u.y<=1.)s+=step(.99999,texture(uD,u).r)*w;t+=w;w*=.95;}vec2 q=(vU-uS2.xy)*vec2(uS2.z,1.);o=vec4(s/t*exp(-dot(q,q)*2.6)*uS2.w);}`;

/* ---------- renderer ---------- */
export function createEngine(canvas){
 const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,depth:false,stencil:false,powerPreference:'high-performance'});if(!gl)return null;
 const aniso=gl.getExtension('EXT_texture_filter_anisotropic'),tq=gl.getExtension('EXT_disjoint_timer_query_webgl2'),maxA=aniso?gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT):1;
 const E={gl,tier:1,scale:1,stats:{draws:0,tris:0,gpu:0},M4};let Q=TIERS[1];
 /* programs */
 const progs={};let curP=null;
 const compile=(name,vs,fs,def='')=>{const mk=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,'#version 300 es\nprecision highp float;precision highp int;precision mediump sampler2DArray;\n'+def+s.replace(/textureQueryLodX\((\w+)\)/g,'(.5*log2(max(dot(dFdx($1),dFdx($1)),1e-9)*262144.))'));gl.compileShader(o);return o};const p=gl.createProgram(),a=mk(35633,vs),b=mk(35632,fs);gl.attachShader(p,a);gl.attachShader(p,b);gl.linkProgram(p);
  const P={p,a,b,name,u:null};progs[name]=P;return P};
 const ready=P=>{if(!gl.getProgramParameter(P.p,35714)){throw new Error(P.name+': '+(gl.getShaderInfoLog(P.a)||'')+(gl.getShaderInfoLog(P.b)||'')+(gl.getProgramInfoLog(P.p)||''))}P.u={};const n=gl.getProgramParameter(P.p,35718);for(let i=0;i<n;i++){const a=gl.getActiveUniform(P.p,i);const k=a.name.replace(/\[0\]$/,''),l=gl.getUniformLocation(P.p,a.name);if(l)P.u[k]=l}const b=gl.getUniformBlockIndex(P.p,'Frame');if(b!==0xffffffff)gl.uniformBlockBinding(P.p,b,0);gl.useProgram(P.p);curP=P;for(const k in UNIT)if(P.u[k])gl.uniform1i(P.u[k],UNIT[k])};
 const UNIT={uEnv:0,uSh:1,uCs:2,uA:3,uB:4,uLf:5,uH:6,uC0:7,uN0:8,uC1:9,uN1:10,uC2:11,uN2:12,uDt:13,uSky:14,uWv:15,uRd:3,uRn:4,uIc:3,uIn:4,uGc:3,uGm:4,uG:3,uGn:4,uW:7,uTi:8,uHn:10,uT:3,uFs:16,uD:17,uAo:18,uRy:19};
 const use=n=>{const P=progs[n];if(!P.u)ready(P);else if(curP!==P){gl.useProgram(P.p);curP=P}return P.u};
 const bind=(u,t,tex)=>{gl.activeTexture(33984+u);gl.bindTexture(t,tex)};
 const T2=3553,TA=35866,TC=34067;
 /* textures */
 const param=(t,o={})=>{gl.texParameteri(t,10241,o.min??9987);gl.texParameteri(t,10240,o.mag??9729);const w=o.clamp?33071:10497;gl.texParameteri(t,10242,w);gl.texParameteri(t,10243,w);if(o.an&&aniso)gl.texParameterf(t,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(o.an,maxA))};
 const tex2=(w,h,ifmt,fmt,type,data,o)=>{const t=gl.createTexture();bind(15,T2,t);gl.pixelStorei(3317,1);if(o?.levels)gl.texStorage2D(T2,o.levels,ifmt,w,h);else gl.texImage2D(T2,0,ifmt,w,h,0,fmt,type,data??null);param(T2,o);return t};
 const img2=(im,srgbF,o)=>{const t=gl.createTexture();bind(15,T2,t);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(T2,0,srgbF?35907:32856,6408,5121,im);gl.generateMipmap(T2);param(T2,o);return t};
 const arr=(ims,S,srgbF,o)=>{const t=gl.createTexture();bind(15,TA,t);gl.texStorage3D(TA,Math.log2(S)+1,srgbF?35907:32856,S,S,ims.length);ims.forEach((im,i)=>{if(im)gl.texSubImage3D(TA,0,0,0,i,S,S,1,6408,5121,im)});gl.generateMipmap(TA);param(TA,o);return t};
 const fbo=(cols,depth)=>{const f=gl.createFramebuffer();gl.bindFramebuffer(36160,f);cols.forEach((c,i)=>gl.framebufferTexture2D(36160,36064+i,T2,c,0));if(cols.length>1)gl.drawBuffers(cols.map((_,i)=>36064+i));if(depth)gl.framebufferTexture2D(36160,36096,T2,depth,0);if(!cols.length){gl.drawBuffers([0]);gl.readBuffer(0)}return f};
 /* meshes: 24 bytes a vertex */
 const ibuf=gl.createBuffer();const attr=()=>{gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,5123,true,24,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,5120,true,24,8);gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,2,5122,true,24,12);gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,4,5121,true,24,16);gl.enableVertexAttribArray(4);gl.vertexAttribPointer(4,4,5121,true,24,20)};
 E.mesh=(V,I,lo,sc,tm)=>{const vb=gl.createBuffer(),ib=gl.createBuffer(),vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.bindBuffer(34962,vb);gl.bufferData(34962,V,35044);attr();const s=V.length/24<65536;gl.bindBuffer(34963,ib);gl.bufferData(34963,s?new Uint16Array(I):I,35044);gl.bindVertexArray(null);return{vb,ib,vao,n:I.length,t:s?5123:5125,b:s?2:4,lo,sc,tm,inst:new Map(),r:Math.hypot(...sc.map((v,k)=>Math.max(Math.abs(lo[k]),Math.abs(lo[k]+v))))}};
 E.inst=(data,dyn)=>{const b=gl.createBuffer();gl.bindBuffer(34962,b);gl.bufferData(34962,data,dyn?35048:35044);return{b,n:dyn?0:data.length/8}};
 E.update=(q,data,n)=>{gl.bindBuffer(34962,q.b);gl.bufferSubData(34962,0,data,0,n*8);q.n=n};
 E.patch=(q,i,data)=>{gl.bindBuffer(34962,q.b);gl.bufferSubData(34962,i*32,data)};
 const instVao=(m,q)=>{let v=m.inst.get(q);if(!v){v=gl.createVertexArray();gl.bindVertexArray(v);gl.bindBuffer(34962,m.vb);attr();gl.bindBuffer(34963,m.ib);gl.enableVertexAttribArray(5);gl.enableVertexAttribArray(6);gl.vertexAttribDivisor(5,1);gl.vertexAttribDivisor(6,1);m.inst.set(q,v)}else gl.bindVertexArray(v);return v};
 const instPtr=(q,first)=>{gl.bindBuffer(34962,q.b);gl.vertexAttribPointer(5,4,5126,false,32,first*32);gl.vertexAttribPointer(6,4,5126,false,32,first*32+16)};
 const quant=(u,m)=>{gl.uniform3fv(u.uO,m.lo);gl.uniform3fv(u.uS,m.sc);if(u.uTm)gl.uniform1f(u.uTm,m.tm)};
 const count=(n,k=1)=>{E.stats.draws++;E.stats.tris+=n/3*k};
 const ID=M4.id();
 const draw=(u,m,mat,off=0,n=m.n)=>{gl.bindVertexArray(m.vao);gl.uniformMatrix4fv(u.uM,false,mat||ID);quant(u,m);gl.drawElements(4,n,m.t,off*m.b);count(n)};
 const drawI=(u,m,q,first,n)=>{if(!n)return;instVao(m,q);instPtr(q,first);gl.uniformMatrix4fv(u.uM,false,ID);quant(u,m);gl.drawElementsInstanced(4,m.n,m.t,0,n);count(m.n,n)};
 const empty=gl.createVertexArray();
 /* frame block */
 const UB=new Float32Array(16*4+4*13),ub=gl.createBuffer();gl.bindBuffer(35345,ub);gl.bufferData(35345,UB.byteLength,35048);gl.bindBufferBase(35345,0,ub);
 const O={VP:0,cam:16,sunD:20,sunC:24,skyA:28,gndA:32,fogC:36,topC:40,SM:44,CM:60,misc:76,spP:80,spD:84,clipC:88,em:92,FM:96,ext:112};
 const flush=()=>{gl.bindBuffer(35345,ub);gl.bufferSubData(35345,0,UB)};
 /* culling */
 const pl=new Float32Array(24);const planes=v=>{for(let i=0;i<6;i++){const s=i&1?-1:1,a=i>>1;let x=v[3]+s*v[a],y=v[7]+s*v[4+a],z=v[11]+s*v[8+a],w=v[15]+s*v[12+a],l=Math.hypot(x,y,z);pl.set([x/l,y/l,z/l,w/l],i*4)}};
 const inBox=(x0,y0,z0,x1,y1,z1)=>{for(let i=0;i<24;i+=4){const a=pl[i],b=pl[i+1],c=pl[i+2];if(a*(a>0?x1:x0)+b*(b>0?y1:y0)+c*(c>0?z1:z0)+pl[i+3]<0)return false}return true};
 const inBall=(x,y,z,r)=>{for(let i=0;i<24;i+=4)if(pl[i]*x+pl[i+1]*y+pl[i+2]*z+pl[i+3]<-r)return false;return true};

 const mkSh=n=>{const t=tex2(n,n,33190,6402,5125,null,{min:9729,clamp:1});gl.texParameteri(T2,34892,34894);gl.texParameteri(T2,34893,515);return{n,t,f:fbo([],t)}};
 const lightProgs=()=>{E.pcf=Q.pcf;const sm='#define PCF '+Q.pcf+(Q.rays?'\n#define RICH':'')+'\n';for(const n of['imp','up','lit','litT','litTF','leaf','ter','road','grass'])if(progs[n])gl.deleteProgram(progs[n].p);curP=null;for(const[n,d]of[['lit','#define SPEC\n'],['litT','#define TEX\n'],['litTF','#define TEX\n#define FADE\n'],['leaf','#define LEAF\n#define FADE\n']])compile(n,LITV,LITF,sm+d);compile('ter',TERV,TERF,sm);compile('road',ROADV,ROADF,sm);compile('grass',GRV,GRF,sm);compile('imp',IMPV,IMPF,sm);compile('up',QUADV,UPF,sm)};
 const farMap=()=>{const n=Q.far||0;if((E.fs?.n||0)===n)return;if(E.fs){gl.deleteFramebuffer(E.fs.f);gl.deleteTexture(E.fs.t)}E.fs=n?{...mkSh(n),x:1e9}:null;UB[O.ext]=0};
 let W=null; // the world, set by init
 /* ---------- world set-up ---------- */
 E.init=(w,ims,tier)=>{W=w;E.tier=tier;Q=E.Q=TIERS[tier];const S=Q.tex;
  lightProgs();
  compile('dep',DEPV,DEPF);compile('depL',DEPV,DEPF,'#define LEAF\n');compile('terD',TERV,'void main(){}','#define DEPTH\n');compile('clip',QUADV,CLIPF);compile('roadT',QUADV,ROADT);compile('skyP',QUADV,SKYF);compile('sky',SKYDV,SKYDF);compile('sea',SEAV,SEAF);compile('impD',IMDV,IMDF);compile('ao',QUADV,AOF);compile('aob',QUADV,AOB);compile('ray',QUADV,RAYF);compile('fx',FXV,FXF);compile('pt',PTV,PTF);compile('br',QUADV,BRF);compile('bl',QUADV,BLF);
  const A={an:Q.tier?8:4};A.an=tier>1?8:tier?4:1;
  E.t={arr:arr(ims.mat,S,true,A),arrN:arr(ims.matN,S,false,A),leaf:arr(ims.leaf,512,true,{an:2}),ground:arr(ims.ground,S,true,{an:4}),groundN:arr(ims.groundN,512,false,{an:4}),det:img2(ims.det,true,{an:4}),roadN:img2(ims.roadN,false,{an:4}),impC:img2(ims.impC,true,{clamp:1}),impN:img2(ims.impN,false,{clamp:1}),grass:img2(ims.grass,true,{clamp:1})};
  E.t.h=tex2(301,301,33326,6403,5126,w.gh,{min:9728,mag:9728,clamp:1});E.t.w=tex2(301,301,32856,6408,5121,w.wt,{min:9729,clamp:1});E.t.ti=tex2(301,301,32849,6407,5121,w.tint,{min:9729,clamp:1});E.t.gm=tex2(1200,1200,32849,6407,5121,w.gm,{min:9729,clamp:1});
  {const n=new Uint8Array(301*301*4),H=w.gh,at=(a,b)=>H[Math.max(0,Math.min(300,b))*301+Math.max(0,Math.min(300,a))];for(let b=0;b<301;b++)for(let a=0;a<301;a++){let x=at(a-1,b)-at(a+1,b),z=at(a,b-1)-at(a,b+1),l=Math.hypot(x,16,z),h=at(a,b);n.set([(x/l*.5+.5)*255,(z/l*.5+.5)*255,Math.max(0,h)/220*255,Math.max(0,Math.min(255,(h+4)/16*255))],(b*301+a)*4)}E.t.hn=tex2(301,301,32856,6408,5121,n,{min:9729,clamp:1})}
  {const N=256,h=new Float32Array(N*N),f=new Float32Array(N*N),r=(x,y,s)=>{const q=Math.sin(x*127.1+y*311.7+s*74.7)*43758.5453;return q-Math.floor(q)},nz=(x,y,p,s)=>{const i=Math.floor(x),j=Math.floor(y);let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);const g=(a,b)=>r(((a%p)+p)%p,((b%p)+p)%p,s);return(g(i,j)*(1-u)+g(i+1,j)*u)*(1-v)+(g(i,j+1)*(1-u)+g(i+1,j+1)*u)*v};
   for(let y=0;y<N;y++)for(let x=0;x<N;x++){const u=x/N,v=y/N;let a=0,k=.5,b=0;for(let o=0;o<5;o++){const p=4<<o,q=nz(u*p,v*p,p,o);a+=k*(1-Math.abs(q*2-1));b+=k*nz(u*p*2,v*p*2,p*2,o+9);k*=.5}h[y*N+x]=a;f[y*N+x]=b}
   const d=new Uint8Array(N*N*4);for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=y*N+x,dx=h[y*N+(x+1)%N]-h[y*N+(x+N-1)%N],dy=h[((y+1)%N)*N+x]-h[((y+N-1)%N)*N+x];d.set([Math.max(0,Math.min(255,127.5-dx*620)),Math.max(0,Math.min(255,127.5-dy*620)),h[i]*255,f[i]*255],i*4)}E.t.wave=tex2(N,N,32856,6408,5121,d,{min:9987,an:4});gl.generateMipmap(T2)}
  /* ground caches: 128 m, 512 m and the whole island */
  const CT=1024,big=tier?2048:1024;const mkClip=([ext,n])=>{const o={ext,n,levels:Math.log2(n)+1,slot:new Int32Array(128).fill(1e9),an:tier>1?8:tier?4:1};o.c=tex2(n,n,32856,0,0,null,{levels:o.levels,an:o.an,clamp:ext>1000});o.nm=tex2(n,n,32856,0,0,null,{levels:o.levels,an:tier?2:1,clamp:ext>1000});o.f=fbo([o.c,o.nm]);return o};E.clip=[[128,CT],[512,CT],[2400,big]].map(mkClip);
  /* road strip: 12 m by 36 m */
  {const w=tier>1?1024:512,h=w*2,t=tex2(w,h,32856,0,0,null,{levels:Math.log2(h)+1,an:tier>1?16:tier?8:2}),f=fbo([t]);gl.viewport(0,0,w,h);const u=use('roadT');bind(3,TA,E.t.ground);gl.uniform4f(u.uQ,-1,-1,1,1);gl.disable(2929);gl.disable(3042);gl.bindVertexArray(empty);gl.drawArrays(5,0,4);bind(15,T2,t);gl.generateMipmap(T2);E.t.road=t;gl.deleteFramebuffer(f)}
  /* sky picture, two copies */
  const sn=tier>1?1024:tier?768:512;E.sky={n:sn,row:0,cur:0,t:[0,1].map(()=>tex2(sn,sn,32856,6408,5121,null,{min:9729,clamp:1}))};E.sky.f=E.sky.t.map(t=>fbo([t]));
  /* reflections */
  const mkCube=n=>{const t=gl.createTexture();bind(15,TC,t);gl.texStorage2D(TC,Math.log2(n)+1,32856,n,n);gl.texParameteri(TC,10241,9987);gl.texParameteri(TC,10240,9729);gl.texParameteri(TC,10242,33071);gl.texParameteri(TC,10243,33071);return t};
  const cn=tier>2?256:tier>1?128:64;const mkRef=()=>{const c={n:cn,t:mkCube(cn),none:E.cube?.none||mkCube(1),face:0},d=gl.createRenderbuffer();gl.bindRenderbuffer(36161,d);gl.renderbufferStorage(36161,33189,cn,cn);c.f=[0,1,2,3,4,5].map(i=>{const f=gl.createFramebuffer();gl.bindFramebuffer(36160,f);gl.framebufferTexture2D(36160,36064,34069+i,c.t,0);gl.framebufferRenderbuffer(36160,36096,36161,d);return f});return c};E.cube=mkRef();
  /* shadow maps */
E.fs=null;farMap();E.white=tex2(1,1,32856,6408,5121,new Uint8Array([255,255,255,255]),{min:9728});E.black=tex2(1,1,32856,6408,5121,new Uint8Array([0,0,0,255]),{min:9728});E.sh=mkSh(Q.shadow);E.sh.x=1e9;E.cs=mkSh(1024);
  /* split screen: each player's view keeps its own caches, and swapping views swaps the lot */
  const PART=['clip','sh','cs','fs','cube','once','vf'];E.vf=0;E.cv=0;E.views=[{ub:UB.slice()},null];
  E.useView=i=>{if(i===E.cv)return;const a=E.views[E.cv];for(const k of PART)a[k]=E[k];a.ub.set(UB);let b=E.views[i];if(!b){b=E.views[i]={ub:UB.slice(),clip:[...[[128,CT],[512,CT]].map(mkClip),E.clip[2]],sh:{...mkSh(Q.shadow),x:1e9},cs:mkSh(1024),fs:Q.far?{...mkSh(Q.far),x:1e9}:null,cube:mkRef(),once:false,vf:0};b.ub[O.ext]=0}for(const k of PART)E[k]=b[k];UB.set(b.ub);E.cv=i};
  E.freeView=()=>{E.useView(0);const b=E.views[1];if(!b)return;for(const o of[...b.clip.slice(0,2)]){gl.deleteTexture(o.c);gl.deleteTexture(o.nm);gl.deleteFramebuffer(o.f)}for(const o of[b.sh,b.cs,b.fs])if(o){gl.deleteTexture(o.t);gl.deleteFramebuffer(o.f)}gl.deleteTexture(b.cube.t);b.cube.f.forEach(f=>gl.deleteFramebuffer(f));E.views[1]=null};
  /* ground mesh index lists, 30x30 cells a chunk at three densities */
  E.grid=[1,3,6].map(s=>{const m=30/s,n=m+3,ix=[];for(let z=0;z<n-1;z++)for(let x=0;x<n-1;x++){const a=z*n+x;ix.push(a,a+n,a+1,a+1,a+n,a+n+1)}const v=gl.createVertexArray(),b=gl.createBuffer();gl.bindVertexArray(v);gl.bindBuffer(34963,b);gl.bufferData(34963,new Uint16Array(ix),35044);return{v,n:ix.length,s}});
  E.chunks=[];for(let b=0;b<10;b++)for(let a=0;a<10;a++){let lo=1e9,hi=-1e9;for(let z=0;z<=30;z++)for(let x=0;x<=30;x++){const h=w.gh[(b*30+z)*301+a*30+x];lo=Math.min(lo,h);hi=Math.max(hi,h)}if(hi>-1)E.chunks.push({a:a*30,b:b*30,x:a*240-1200,z:b*240-1200,lo:lo-8,hi})}
  /* roads */
  {const V=[],I=[];E.rseg=[];w.roads.forEach(r=>{const n=r.n+(r.closed?1:0);let len=0;const base=V.length/8;for(let i=0;i<n;i++){const s=r.closed&&i===n-1?0:i,h=r.dirAt(s),o=r.at(s),a=r.at(s+.5),b=r.at(s-.5),lx=Math.cos(h),lz=-Math.sin(h),y=o.y+.04-r.id*.02,sl=(a.y-b.y)/4,nl=Math.hypot(sl,1);const N=[-Math.sin(h)*sl/nl,1/nl,-Math.cos(h)*sl/nl];V.push(o.x+lx*6,y,o.z+lz*6,...N,0,len/36,o.x-lx*6,y,o.z-lz*6,...N,1,len/36);len+=4}
    for(let i=0;i<n-1;i+=12){const st=I.length,e=Math.min(n-1,i+12);for(let q=i;q<e;q++){const k=base+q*2;I.push(k,k+1,k+2,k+1,k+3,k+2)}const m=r.at(i+6);E.rseg.push([st,I.length-st,m.x,m.y,m.z,30])}});
   const v=E.rv=gl.createVertexArray();gl.bindVertexArray(v);const b=gl.createBuffer();gl.bindBuffer(34962,b);gl.bufferData(34962,new Float32Array(V),35044);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,5126,false,32,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,5126,false,32,12);gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,2,5126,false,32,24);const ib=gl.createBuffer();gl.bindBuffer(34963,ib);gl.bufferData(34963,new Uint16Array(I),35044);gl.bindVertexArray(null)}
  /* grass blades index */
  {const v=E.gv=gl.createVertexArray();gl.bindVertexArray(v);const b=gl.createBuffer(),ix=[];for(let q=0;q<3;q++){const k=q*4;ix.push(k,k+1,k+2,k,k+2,k+3)}gl.bindBuffer(34963,b);gl.bufferData(34963,new Uint16Array(ix),35044);gl.bindVertexArray(null)}
  /* impostor vaos share one instance list */
  E.iv=gl.createVertexArray();gl.bindVertexArray(E.iv);for(const k of[5,6]){gl.enableVertexAttribArray(k);gl.vertexAttribDivisor(k,1)}gl.bindVertexArray(null);
  /* particles, skid marks, soft shapes */
  E.pb=gl.createBuffer();E.pv=gl.createVertexArray();gl.bindVertexArray(E.pv);gl.bindBuffer(34962,E.pb);gl.bufferData(34962,900*32,35048);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,5126,false,32,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,5126,false,32,16);gl.bindVertexArray(null);
  gl.enable(2884);gl.enable(2929);gl.depthFunc(515)};
 E.shape=(P,I)=>{const v=gl.createVertexArray();gl.bindVertexArray(v);const b=gl.createBuffer();gl.bindBuffer(34962,b);gl.bufferData(34962,P instanceof Float32Array?P:new Float32Array(P),35048);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,5126,false,20,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,2,5126,false,20,12);let n=P.length/5,ib=null;if(I){ib=gl.createBuffer();gl.bindBuffer(34963,ib);gl.bufferData(34963,new Uint16Array(I),35044);n=I.length}gl.bindVertexArray(null);return{v,b,ib,n}};
 E.shapeFree=s=>{gl.deleteVertexArray(s.v);gl.deleteBuffer(s.b);if(s.ib)gl.deleteBuffer(s.ib)};
 E.shapeSet=(s,off,data)=>{gl.bindBuffer(34962,s.b);gl.bufferSubData(34962,off,data)};

 /* ---------- render targets ---------- */
 let tw=0,th=0,main=null;const freeT=()=>{if(!main)return;for(const t of main.tex)gl.deleteTexture(t);for(const f of main.fb)gl.deleteFramebuffer(f);for(const r of main.rb)gl.deleteRenderbuffer(r)};
 const targets=(w,h)=>{if(tw===w&&th===h)return;tw=w;th=h;freeT();const c=tex2(w,h,32856,6408,5121,null,{min:9729,clamp:1}),B=Q.bloom,bw=Math.max(8,w/B|0),bh=Math.max(8,h/B|0),b=[0,1].map(()=>tex2(bw,bh,32856,6408,5121,null,{min:9729,clamp:1}));const dt=Q.ao||Q.rays?tex2(w,h,33190,6402,5125,null,{min:9728,mag:9728,clamp:1}):null,hw=w>>1,hh=h>>1,a=Q.ao?[0,1].map(()=>tex2(hw,hh,32856,6408,5121,null,{min:9729,clamp:1})):[],ry=Q.rays?tex2(bw,bh,32856,6408,5121,null,{min:9729,clamp:1}):null;main={dt,a,ry,hw,hh,tex:[c,...b,...a,...(dt?[dt]:[]),...(ry?[ry]:[])],fb:[],rb:[],c,b,bw,bh};
  const d=gl.createRenderbuffer();gl.bindRenderbuffer(36161,d);const s=Q.msaa;if(s)gl.renderbufferStorageMultisample(36161,s,33190,w,h);else gl.renderbufferStorage(36161,33190,w,h);main.rb.push(d);main.f=gl.createFramebuffer();gl.bindFramebuffer(36160,main.f);if(s){const r=gl.createRenderbuffer();gl.bindRenderbuffer(36161,r);gl.renderbufferStorageMultisample(36161,s,32856,w,h);gl.framebufferRenderbuffer(36160,36064,36161,r);main.rb.push(r);gl.framebufferRenderbuffer(36160,36096,36161,d);main.r=fbo([c],dt)}else{gl.framebufferTexture2D(36160,36064,T2,c,0);if(dt)gl.framebufferTexture2D(36160,36096,T2,dt,0);else gl.framebufferRenderbuffer(36160,36096,36161,d);main.r=main.f}
  main.bf=b.map(t=>fbo([t]));main.af=a.map(t=>fbo([t]));main.rf=ry?fbo([ry]):null;main.fb.push(main.f,...main.bf,...main.af);if(ry)main.fb.push(main.rf);if(main.r!==main.f)main.fb.push(main.r)};

 /* ---------- cached passes ---------- */
 const groundTile=(o,x0,z0,x1,z1,q)=>{const u=use('clip');gl.uniform4f(u.uR,x0,z0,x1,z1);gl.uniform4f(u.uQ,...q);gl.drawArrays(5,0,4)};
 const groundBind=()=>{use('clip');bind(3,TA,E.t.ground);bind(4,TA,E.t.groundN);bind(7,T2,E.t.w);bind(8,T2,E.t.ti);bind(10,T2,E.t.hn);gl.uniform1i(progs.clip.u.uGm,9);bind(9,T2,E.t.gm);gl.bindVertexArray(empty);gl.disable(2929);gl.disable(3042);gl.disable(2884)};
 const ground=(cx,cz)=>{E.clip.forEach((o,l)=>{const T=o.ext/8;let any=0;
   if(l===2){if(o.done)return;groundBind();gl.bindFramebuffer(36160,o.f);gl.viewport(0,0,o.n,o.n);groundTile(o,-1200,-1200,1200,1200,[-1,-1,1,1]);o.done=any=1}
   else{const a0=Math.round(cx/T)-4,b0=Math.round(cz/T)-4;if(a0===o.a0&&b0===o.b0)return;o.a0=a0;o.b0=b0;UB[O.clipC+l*2]=(a0+4)*T;UB[O.clipC+l*2+1]=(b0+4)*T;for(let b=b0;b<b0+8;b++)for(let a=a0;a<a0+8;a++){const i=((b%8)+8)%8*8+((a%8)+8)%8;if(o.slot[i*2]===a&&o.slot[i*2+1]===b)continue;o.slot[i*2]=a;o.slot[i*2+1]=b;if(!any++){groundBind();gl.bindFramebuffer(36160,o.f);gl.viewport(0,0,o.n,o.n)}const u=((a%8)+8)%8/4-1,v=((b%8)+8)%8/4-1;groundTile(o,a*T,b*T,(a+1)*T,(b+1)*T,[u,v,u+.25,v+.25])}}
   if(any){bind(15,T2,o.c);gl.generateMipmap(T2);bind(15,T2,o.nm);gl.generateMipmap(T2);gl.enable(2929);gl.enable(2884)}})};
 const sky=(s,full)=>{const k=E.sky,rows=full?k.n:Math.ceil(k.n/(E.tier>1?24:48));const back=1-k.cur;const u=use('skyP');gl.disable(2929);gl.disable(3042);gl.disable(2884);gl.bindFramebuffer(36160,k.f[back]);gl.viewport(0,0,k.n,k.n);gl.enable(3089);gl.scissor(0,k.row,k.n,rows);if(k.row===0||full)k.s={...s,top:[...s.top],hor:[...s.hor],sun:[...s.sun],sc:[...s.sc]};const q=k.s;gl.uniform3fv(u.top,q.top);gl.uniform3fv(u.hor,q.hor);gl.uniform3fv(u.sun,q.sun);gl.uniform3fv(u.sc,q.sc);gl.uniform1f(u.t,q.time);gl.uniform1f(u.night,q.night);gl.uniform4f(u.uQ,-1,-1,1,1);gl.bindVertexArray(empty);gl.drawArrays(5,0,4);gl.disable(3089);gl.enable(2929);gl.enable(2884);k.row+=rows;if(k.row>=k.n){k.row=0;k.cur=back}};
 const bias=new Float32Array([.5,0,0,0,0,.5,0,0,0,0,.5,0,.5,.5,.5,1]),mA=M4.id(),mB=M4.id(),mC=M4.id(),mV=M4.id(),mP=M4.id(),mI=M4.id();
 const sunView=(o,fx,fy,fz,r,n,sun)=>{M4.look(mA,[fx+sun[0]*300,fy+sun[1]*300,fz+sun[2]*300],[fx,fy,fz],[0,1,0]);const t=2*r/n;mA[12]=Math.round(mA[12]/t)*t;mA[13]=Math.round(mA[13]/t)*t;M4.ortho(mB,r,1,700);M4.mul(o,mB,mA)};
 const treeShadow=(s,v)=>{const u=use('dep');gl.uniformMatrix4fv(u.uV,false,v);gl.disable(2884);for(const c of W.cells)if(inBox(...c.slice(4)))draw(u,W.mesh.world,null,c[2],c[3]);for(const k of W.decor||[])if(k.on&&k.shadow)for(const c of k.cells)if(inBall(c.x,c.y,c.z,c.r))drawI(u,k.mesh,k.q,c.o,c.n);for(const k of s.pools)if(k.shadow&&k.q.n&&!k.leaf)drawI(u,k.shadow,k.q,0,k.q.n);const l=use('depL');gl.uniformMatrix4fv(l.uV,false,v);bind(5,TA,E.t.leaf);for(const k of s.pools)if(k.leaf&&k.shadow&&k.q.n)drawI(l,k.shadow,k.q,0,k.q.n);gl.enable(2884)};
 const shadows=s=>{const h=E.sh,R=Math.min(Q.trees,70),d=Math.hypot(s.fx-h.x,s.fz-h.z),sd=h.sun?h.sun[0]*s.sun[0]+h.sun[1]*s.sun[1]+h.sun[2]*s.sun[2]:0;gl.enable(32823);
   if(d>R*.14||sd<.99998||s.poolsNew&&d>2){h.x=s.fx;h.z=s.fz;h.sun=[...s.sun];sunView(mC,s.fx,s.fy,s.fz,R,h.n,s.sun);planes(mC);gl.bindFramebuffer(36160,h.f);gl.viewport(0,0,h.n,h.n);gl.clear(256);gl.polygonOffset(2.2,4);gl.colorMask(false,false,false,false);
    const u=use('terD');gl.uniformMatrix4fv(u.uV,false,mC);bind(6,T2,E.t.h);const g=E.grid[0];gl.bindVertexArray(g.v);for(const c of E.chunks)if(inBox(c.x,c.lo,c.z,c.x+240,c.hi,c.z+240)){gl.uniform4f(u.uC,c.a,c.b,1,0);gl.drawElements(4,g.n,5123,0);count(g.n)}
    treeShadow(s,mC);gl.colorMask(true,true,true,true);M4.mul(mA,bias,mC);UB.set(mA,O.SM);UB[O.misc]=1/h.n;s.shadowDrawn=true}
   const F=E.fs;if(F){const R=430,d=Math.hypot(s.fx-F.x,s.fz-F.z),sd=F.sun?F.sun[0]*s.sun[0]+F.sun[1]*s.sun[1]+F.sun[2]*s.sun[2]:0;if(!s.shadowDrawn&&(d>55||sd<.99985)||d>300||s.jump){F.x=s.fx;F.z=s.fz;F.sun=[...s.sun];M4.look(mA,[s.fx+s.sun[0]*900,s.fy+s.sun[1]*900,s.fz+s.sun[2]*900],[s.fx,s.fy,s.fz],[0,1,0]);M4.ortho(mB,R,1,2200);M4.mul(mC,mB,mA);planes(mC);gl.bindFramebuffer(36160,F.f);gl.viewport(0,0,F.n,F.n);gl.clear(256);gl.polygonOffset(3,8);gl.colorMask(false,false,false,false);
    let u=use('terD');gl.uniformMatrix4fv(u.uV,false,mC);bind(6,T2,E.t.h);const g=E.grid[0];gl.bindVertexArray(g.v);for(const c of E.chunks)if(inBox(c.x,c.lo,c.z,c.x+240,c.hi,c.z+240)){gl.uniform4f(u.uC,c.a,c.b,1,0);gl.drawElements(4,g.n,5123,0);count(g.n)}
    u=use('dep');gl.uniformMatrix4fv(u.uV,false,mC);gl.disable(2884);gl.vertexAttrib4f(5,0,0,0,1);gl.vertexAttrib4f(6,0,1,1,1);for(const c of W.cells)if(inBox(...c.slice(4)))draw(u,W.mesh.world,null,c[2],c[3]);
    u=use('impD');gl.uniformMatrix4fv(u.uV,false,mC);gl.uniform1fv(u.uHalf,W.half);gl.uniform1f(u.uAn,Math.atan2(s.sun[0],s.sun[2]));bind(3,T2,E.t.impC);gl.bindVertexArray(E.iv);for(const c of W.treeCells)if(inBall(c.x,c.y,c.z,c.r)){instPtr(W.treeQ,c.o);gl.drawArraysInstanced(5,0,4,c.n);count(6,c.n)}
    gl.enable(2884);gl.colorMask(true,true,true,true);M4.mul(mA,bias,mC);UB.set(mA,O.FM);UB[O.ext]=1;UB[O.ext+1]=1/F.n}}
   s.shadowDrawn=false;UB[O.ext+2]=.45*(1-s.night);
   {const c=E.cs;sunView(mC,s.px,s.py,s.pz,16,c.n,s.sun);planes(mC);gl.bindFramebuffer(36160,c.f);gl.viewport(0,0,c.n,c.n);gl.clear(256);gl.polygonOffset(1.5,3);gl.colorMask(false,false,false,false);const u=use('dep');gl.uniformMatrix4fv(u.uV,false,mC);gl.disable(2884);for(const k of s.cars){if(!inBall(k.x,k.y,k.z,3))continue;const m=W.car[k.file];draw(u,m.body1,k.bm);for(let i=0;i<4;i++)draw(u,m.wheel1[i],k.wm[i])}gl.enable(2884);gl.colorMask(true,true,true,true);M4.mul(mA,bias,mC);UB.set(mA,O.CM);UB[O.misc+1]=1}
   gl.disable(32823)};

 /* ---------- one view of the scene ---------- */
 const bindScene=en=>{bind(0,TC,en);bind(1,T2,E.sh.t);bind(2,T2,E.cs.t);bind(16,T2,(E.fs||E.sh).t);bind(5,TA,E.t.leaf);bind(6,T2,E.t.h);E.clip.forEach((o,l)=>{bind(7+l*2,T2,o.c);bind(8+l*2,T2,o.nm)});bind(13,T2,E.t.det);bind(14,T2,E.sky.t[E.sky.cur]);bind(15,T2,E.t.wave)};
 const land=(ex,ez,small)=>{const u=use('ter');let last=null;const l=[];for(const c of E.chunks)if(inBox(c.x,c.lo,c.z,c.x+240,c.hi,c.z+240)){const d=Math.hypot(Math.max(c.x-ex,0,ex-c.x-240),Math.max(c.z-ez,0,ez-c.z-240));l.push([d,c])}l.sort((a,b)=>a[0]-b[0]);for(const[d,c]of l){const g=E.grid[small?2:d<Q.chunk[0]?0:d<Q.chunk[1]?1:2];if(last!==g){gl.bindVertexArray(g.v);last=g}gl.uniform4f(u.uC,c.a,c.b,g.s,0);gl.drawElements(4,g.n,5123,0);count(g.n)}};
 const roadsDraw=far=>{const u=use('road');bind(3,T2,E.t.road);bind(4,T2,E.t.roadN);gl.bindVertexArray(E.rv);const ex=UB[O.cam],ez=UB[O.cam+2];let s=-1,n=0;const go=()=>{if(n)gl.drawElements(4,n,5123,s*2),count(n);n=0};for(const r of E.rseg){if(Math.hypot(r[2]-ex,r[4]-ez)<far&&inBall(r[2],r[3],r[4],r[5])){if(n&&s+n===r[0])n+=r[1];else{go();s=r[0];n=r[1]}}}go()};
 const trees=(s,far,hide)=>{const u=use('imp');bind(3,T2,E.t.impC);bind(4,T2,E.t.impN);gl.uniform1fv(u.uHalf,W.half);gl.uniform3fv(u.uTint,W.tintT);gl.uniform4f(u.uHide,s.fx,s.fz,s.treeR,hide?1:0);gl.bindVertexArray(E.iv);const ex=UB[O.cam],ez=UB[O.cam+2];for(const c of W.treeCells){const d=Math.hypot(c.x-ex,c.z-ez);if(d<far&&inBall(c.x,c.y,c.z,c.r)){instPtr(W.treeQ,c.o);gl.drawArraysInstanced(5,0,4,c.n);count(6,c.n)}}};
 const statics=(near)=>{bind(3,TA,E.t.arr);bind(4,TA,E.t.arrN);const u=use('litT');gl.uniform4f(u.uHide,0,0,0,0);gl.uniform3f(u.uK,0,0,0);gl.vertexAttrib4f(5,0,0,0,1);gl.vertexAttrib4f(6,0,1,1,1);const ex=UB[O.cam],ez=UB[O.cam+2];for(const c of W.cells)if(inBox(c[4],c[5],c[6],c[7],c[8],c[9])){const d=Math.hypot(Math.max(c[4]-ex,0,ex-c[7]),Math.max(c[6]-ez,0,ez-c[9]));const hi=near&&d<near;draw(u,W.mesh.world,null,hi?c[0]:c[2],hi?c[1]:c[3])}return u};
 const carDraw=(k,u,lod)=>{const m=W.car[k.file],b=lod===3?m.body2:lod===2?m.body1:(Q.lodCar==='0'||k.me)&&lod===0?m.body0:m.bodyM,w=lod>=2?m.wheel1:Q.lodCar==='0'&&lod===0?m.wheel0:m.wheelM;gl.vertexAttrib4f(6,0,k.paint[0],k.paint[1],k.paint[2]);gl.uniform3f(u.uK,0,0,k.brake);if(k.inside){const q=W.car[k.view];gl.uniform1f(u.uCab,1);draw(u,q.body0,k.vm);if(q.sw)draw(u,q.sw,k.sm);if(W.driver&&k.hands){const d=W.driver;[d.handL,d.handR,d.arm,d.arm].forEach((m,i)=>draw(u,m,k.hands[i]))}gl.uniform1f(u.uCab,0);if(k.view!==k.file)return}else{draw(u,b,k.bm);if(lod===0&&m.sw)draw(u,m.sw,k.sm)}for(let i=0;i<4;i++)draw(u,w[i],k.wm[i])};
 const view=(vp,e)=>{UB.set(vp,O.VP);UB[O.cam]=e[0];UB[O.cam+1]=e[1];UB[O.cam+2]=e[2];flush();planes(vp)};
 const skyDraw=vp=>{const u=use('sky');M4.inv(mI,vp);gl.uniformMatrix4fv(u.uI,false,mI);gl.bindVertexArray(empty);gl.depthFunc(515);gl.depthMask(false);gl.disable(2884);gl.drawArrays(4,0,3);gl.enable(2884);gl.depthMask(true);count(3)};
 const seaDraw=()=>{use('sea');gl.bindVertexArray(empty);gl.disable(2884);gl.drawArrays(4,0,3);gl.enable(2884);count(3)};
 const FACE=[[1,0,0,0,-1,0],[-1,0,0,0,-1,0],[0,1,0,0,0,1],[0,-1,0,0,0,-1],[0,0,1,0,-1,0],[0,0,-1,0,-1,0]];
 const reflect=(s,all)=>{const c=E.cube;for(let k=0;k<(all?6:1);k++){if(c.face===0)c.p=[s.px,s.py+1.1,s.pz];const f=FACE[c.face],e=c.p;M4.look(mV,e,[e[0]+f[0],e[1]+f[1],e[2]+f[2]],[f[3],f[4],f[5]]);M4.persp(mP,Math.PI/2,1,.5,4000);M4.mul(mC,mP,mV);UB[O.misc+2]=1;const cs=UB[O.misc+1];UB[O.misc+1]=0;view(mC,e);bindScene(c.none);gl.bindFramebuffer(36160,c.f[c.face]);gl.viewport(0,0,c.n,c.n);gl.clear(256);
   if(c.face!==2){roadsDraw(160);land(e[0],e[2],true);statics(0);gl.disable(2884);trees(s,420,false);gl.enable(2884);seaDraw()}skyDraw(mC);UB[O.misc+2]=0;UB[O.misc+1]=cs;if(++c.face===6){c.face=0;bind(0,TC,c.t);gl.generateMipmap(TC);bind(0,TC,c.none)}}};
 let fr=0;const qs=[];
 E.render=(s,w,h,at=[0,0,w,h])=>{ // s: everything the game wants on screen
  E.stats.draws=E.stats.tris=0;fr++;let q=null;if(tq&&qs.length<4&&fr%5===0){q=gl.createQuery();gl.beginQuery(tq.TIME_ELAPSED_EXT,q)}
  UB[O.cam+3]=s.time;UB.set([...s.sun,s.night],O.sunD);UB.set([...s.sunC,s.expo],O.sunC);UB.set(s.skyA,O.skyA);UB.set(s.gndA,O.gndA);UB.set([...s.hor,.00085],O.fogC);UB.set(s.top,O.topC);UB.set([...s.spotP,s.spotI],O.spP);UB.set([...s.spotD,.80],O.spD);UB.set(s.em,O.em);UB[O.misc+3]=Q.trees;
  const first=!E.once;if(first||s.jump){E.once=true;E.sky.row=0;sky(s,true)}else sky(s,false);
  ground(s.fx,s.fz);shadows(s);if(first||s.jump){E.cube.face=0;reflect(s,true)}else if(E.vf++%Q.envEvery===0)reflect(s,false);
  E.prof?.('cached');
  /* main picture */
  const rw=Math.max(64,Math.round(w*E.scale/2)*2),rh=Math.max(64,Math.round(h*E.scale/2)*2);targets(rw,rh);E.rw=rw;E.rh=rh;
  M4.look(mV,s.eye,s.at,s.up);M4.persp(mP,s.fov*Math.PI/180,w/h,s.near,5000);const vp=M4.mul(E.vp??=M4.id(),mP,mV);UB[O.misc+2]=0;view(vp,s.eye);bindScene(E.cube.t);
  gl.bindFramebuffer(36160,main.f);gl.viewport(0,0,rw,rh);gl.clear(256);const a2c=Q.msaa>0;
  /* cars first: they hide the most */
  {const u=use('lit');gl.uniform4f(u.uHide,0,0,0,0);gl.uniform1f(u.uGlass,0);gl.vertexAttrib4f(5,0,0,0,1);for(const k of s.cars){const d=Math.hypot(k.x-s.eye[0],k.z-s.eye[2]);if(d<700&&inBall(k.x,k.y,k.z,3.2)){k.lod=d<Q.cars?(k.me||d<9?0:1):d<110?2:3;gl.disable(2884);carDraw(k,u,k.lod);gl.enable(2884);k.seen=true}else k.seen=false}
   for(const p of s.props)if(inBall(p.x,p.y,p.z,p.r)){gl.vertexAttrib4f(6,0,...(p.c||[1,1,1]));gl.uniform3f(u.uK,0,0,0);gl.disable(2884);draw(u,p.mesh,p.m);gl.enable(2884)}
   for(const c of W.postCells)if(Math.hypot(c.x-s.eye[0],c.z-s.eye[2])<260&&inBall(c.x,c.y,c.z,c.r)){gl.uniform3f(u.uK,0,0,0);drawI(u,W.mesh.post,W.postQ,c.o,c.n)}}
  E.prof?.('cars');
  {const u=use('lit');gl.uniform4f(u.uHide,0,0,0,0);gl.disable(2884);for(const k of W.decor||[])if(k.on){gl.uniform3f(u.uK,0,0,0);for(const c of k.cells)if(Math.hypot(c.x-s.eye[0],c.z-s.eye[2])<k.far&&inBall(c.x,c.y,c.z,c.r))drawI(u,k.mesh,k.q,c.o,c.n)}gl.enable(2884)}
  statics(E.tier?220:130);
  E.prof?.('houses');
  {const u=use('litTF');gl.disable(2884);for(const k of s.pools)if(!k.leaf&&k.q.n){gl.uniform4f(u.uHide,s.fx,s.fz,k.tree?s.treeR:k.rad,1);gl.uniform3f(u.uK,k.tint?1:0,k.sway||0,0);if(k.mesh2){if(k.nHi)drawI(u,k.mesh,k.q,0,k.nHi);if(k.q.n>k.nHi)drawI(u,k.mesh2,k.q,k.nHi,k.q.n-k.nHi)}else drawI(u,k.mesh,k.q,0,k.q.n)}
   for(const k of W.farKinds){gl.uniform4f(u.uHide,s.fx,s.fz,k.pool.rad,k.pool.q.n?2:0);gl.uniform3f(u.uK,0,0,0);for(const c of k.cells)if(Math.hypot(c.x-s.eye[0],c.z-s.eye[2])<520&&inBall(c.x,c.y,c.z,c.r))drawI(u,k.mesh,k.inst,c.o,c.n)}gl.enable(2884)}
  E.prof?.('bark+rocks');
  roadsDraw(3000);E.prof?.('road');land(s.eye[0],s.eye[2],false);
  E.prof?.('land+road');
  if(s.skid.n){gl.enable(3042);gl.blendFuncSeparate(1,771,0,1);gl.depthMask(false);gl.disable(2884);const u=use('fx');gl.uniformMatrix4fv(u.uM,false,ID);gl.uniform4f(u.uCol,.004,.004,.005,.5);gl.uniform1f(u.uMode,0);gl.bindVertexArray(s.skid.v);gl.drawArrays(4,0,s.skid.n);count(s.skid.n);gl.enable(2884);gl.depthMask(true);gl.disable(3042)}
  {gl.enable(3042);gl.blendFuncSeparate(1,771,0,1);gl.depthMask(false);const u=use('fx');gl.uniform1f(u.uMode,2);gl.disable(2884);for(const k of s.cars)if(k.seen&&k.lod<3){gl.uniform4f(u.uCol,0,0,0,.62);gl.uniformMatrix4fv(u.uM,false,k.gm);gl.bindVertexArray(k.blob.v);gl.drawElements(4,6,5123,0);count(6)}gl.depthMask(true);gl.disable(3042)}
  gl.disable(2884);
  {const u=use('leaf');bind(5,TA,E.t.leaf);gl.uniform3f(u.uK,1,.004,0);for(const k of s.pools)if(k.leaf&&k.q.n){gl.uniform4f(u.uHide,s.fx,s.fz,s.treeR,1);if(k.nHi)drawI(u,k.mesh,k.q,0,k.nHi);if(k.q.n>k.nHi)drawI(u,k.mesh2,k.q,k.nHi,k.q.n-k.nHi)}}
  E.prof?.('leaf');
  {const u=use('grass'),n=Q.grass;bind(3,T2,E.t.grass);bind(4,T2,E.t.gm);gl.uniform4f(u.uF,s.gx,s.gz,Q.grassR,0);gl.uniform2i(u.uN,n,E.tier?3:2);gl.bindVertexArray(E.gv);const k=E.tier?18:12;gl.drawElementsInstanced(4,k,5123,0,n*n);count(k,n*n)}
  E.prof?.('grass');
  trees(s,Q.imp,true);gl.enable(2884);seaDraw();skyDraw(vp);
  E.prof?.('imp+sea+sky');
  /* see-through things */
  gl.enable(3042);gl.blendFuncSeparate(1,771,0,1);gl.depthMask(false);
  {const u=use('lit');gl.uniform1f(u.uGlass,1);gl.uniform4f(u.uHide,0,0,0,0);gl.uniform3f(u.uK,0,0,0);gl.vertexAttrib4f(5,0,0,0,1);gl.vertexAttrib4f(6,0,.6,.65,.68);for(const k of s.cars)if(k.seen&&k.lod<2){const g=W.car[k.inside?k.view:k.file].glass;if(g){gl.uniform1f(u.uGlass,k.inside?2:1);draw(u,g,k.inside?k.vm:k.bm)}}gl.uniform1f(u.uGlass,0)}
  {const u=use('fx');gl.disable(2884);for(const g of s.glows)if(inBall(g.x,g.y,g.z,g.r)){gl.uniform4f(u.uCol,g.c[0],g.c[1],g.c[2],g.a);gl.uniform1f(u.uMode,g.mode);gl.uniformMatrix4fv(u.uM,false,g.m);gl.bindVertexArray(g.s.v);if(g.add)gl.blendFuncSeparate(1,1,0,1);gl.drawElements(4,g.s.n,5123,0);count(g.s.n);if(g.add)gl.blendFuncSeparate(1,771,0,1)}gl.enable(2884)}
  if(s.parts.n){const u=use('pt');gl.uniform1f(u.uPx,rh*1.05);gl.bindBuffer(34962,E.pb);gl.bufferSubData(34962,0,s.parts.a,0,s.parts.n*8);gl.bindVertexArray(E.pv);gl.drawArrays(0,0,s.parts.n);count(3,s.parts.n)}
  gl.depthMask(true);gl.disable(3042);
  E.prof?.('fx');
  /* finish */
  if(main.r!==main.f){gl.bindFramebuffer(36008,main.f);gl.bindFramebuffer(36009,main.r);gl.blitFramebuffer(0,0,rw,rh,0,0,rw,rh,main.dt?16640:16384,9728);gl.bindFramebuffer(36008,main.f);gl.invalidateFramebuffer(36008,[36064,36096])}else if(!main.dt){gl.bindFramebuffer(36160,main.f);gl.invalidateFramebuffer(36160,[36096])}
  gl.disable(2929);gl.disable(2884);gl.bindVertexArray(empty);const quad=u=>{gl.uniform4f(u.uQ,-1,-1,1,1);gl.drawArrays(5,0,4)};
  {let u=use('br');bind(3,T2,main.c);gl.bindFramebuffer(36160,main.bf[0]);gl.viewport(0,0,main.bw,main.bh);gl.uniform2f(u.uPx,1/rw,1/rh);quad(u);u=use('bl');for(const[a,b,x,y]of[[0,1,1,0],[1,0,0,1]]){bind(3,T2,main.b[a]);gl.bindFramebuffer(36160,main.bf[b]);gl.uniform2f(u.uPx,x*1.6/main.bw,y*1.6/main.bh);quad(u)}}
  let sunU=0;
  if(main.dt){const n=s.near,f=5000,pr=[1/mP[0],1/mP[5],f*n/(f-n),f/(f-n)];bind(17,T2,main.dt);
   if(Q.ao){let u=use('ao');gl.bindFramebuffer(36160,main.af[0]);gl.viewport(0,0,main.hw,main.hh);gl.uniform4f(u.uPr,...pr);gl.uniform2f(u.uPx,1/rw,1/rh);quad(u);u=use('aob');gl.uniform4f(u.uPr,...pr);for(const[a,b,x,y]of[[0,1,1,0],[1,0,0,1]]){bind(3,T2,main.a[a]);gl.bindFramebuffer(36160,main.af[b]);gl.uniform2f(u.uPx,x/main.hw,y/main.hh);quad(u)}}
   if(Q.rays){const S=s.sun,x=vp[0]*S[0]+vp[4]*S[1]+vp[8]*S[2],y=vp[1]*S[0]+vp[5]*S[1]+vp[9]*S[2],w2=vp[3]*S[0]+vp[7]*S[1]+vp[11]*S[2];if(w2>.05&&s.night<.6){const sx=x/w2,sy=y/w2,o=Math.max(Math.abs(sx),Math.abs(sy));sunU=Math.max(0,Math.min(1,(1.9-o)/.7))*(1-s.night/.6);if(sunU>0){const u=use('ray');gl.bindFramebuffer(36160,main.rf);gl.viewport(0,0,main.bw,main.bh);gl.uniform4f(u.uS2,sx*.5+.5,sy*.5+.5,rw/rh,sunU);quad(u)}}}}
  E.prof?.('ao+rays');
  {const u=use('up');bind(18,T2,Q.ao?main.a[0]:E.white);bind(19,T2,sunU>0?main.ry:E.black);{const m=Math.max(...s.sunC,1e-3);if(u.uSn)gl.uniform3f(u.uSn,s.sunC[0]/m*.42,s.sunC[1]/m*.42,s.sunC[2]/m*.42)}gl.bindFramebuffer(36160,null);gl.viewport(...at);bind(3,T2,main.c);bind(4,T2,main.b[0]);gl.uniform1i(u.uB,4);gl.uniform2f(u.uPx,1/rw,1/rh);gl.uniform3f(u.uK,1,.13+.05*(1-Math.min(1,E.scale)),0);quad(u)}
  E.prof?.('post');gl.enable(2929);gl.enable(2884);
  if(q){gl.endQuery(tq.TIME_ELAPSED_EXT);qs.push(q)}while(qs.length&&gl.getQueryParameter(qs[0],34919)){const k=qs.shift();if(!gl.getParameter(tq.GPU_DISJOINT_EXT)){const v=gl.getQueryParameter(k,34918)/1e6;E.stats.gpu=E.stats.gpu?E.stats.gpu*.8+v*.2:v}gl.deleteQuery(k)}};
 // change level while running: the picture buffers follow at the next frame, the shadow map here; texture sizes stay as loaded
 E.setTier=t=>{E.freeView?.();t=Math.max(0,Math.min(TIERS.length-1,t|0));E.tier=t;Q=E.Q=TIERS[t];tw=0;if(E.sh){farMap();if(Q.pcf!==E.pcf)lightProgs()}if(E.sh&&E.sh.n!==Q.shadow){gl.deleteFramebuffer(E.sh.f);gl.deleteTexture(E.sh.t);E.sh=mkSh(Q.shadow);E.sh.x=1e9}return Q};
 E.hasTimer=!!tq;E.finish=()=>gl.readPixels(0,0,1,1,6408,5121,new Uint8Array(4));
 return E}
