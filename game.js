import {createEngine,TIERS,M4,srgb} from './engine.js';
const $=i=>document.getElementById(i);
const clamp=(v,a,b)=>v<a?a:v>b?b:v, mix=(a,b,t)=>a+(b-a)*t, ss=(a,b,v)=>{v=clamp((v-a)/(b-a),0,1);return v*v*(3-2*v)};
const PI=Math.PI, hyp=Math.hypot;
let seed=7; const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
const angd=(a,b)=>{let d=(a-b)%(2*PI);if(d>PI)d-=2*PI;if(d<-PI)d+=2*PI;return d};
const LOW=matchMedia('(pointer:coarse)').matches;

/* ---------- saved progress ---------- */
let save={car:0,stars:{},best:{},lan:[],points:0,paint:{}};
try{save=Object.assign(save,JSON.parse(localStorage.getItem('saltwind-1')||'{}'))}catch(e){}
const store=()=>{try{localStorage.setItem('saltwind-1',JSON.stringify(save))}catch(e){}};
const starCount=()=>Object.values(save.stars).reduce((a,b)=>a+b,0)+Math.floor(save.lan.length/5);

/* ---------- cars ---------- */
const CARS=[
 {name:'Meridian',file:'electricgt',view:'supercar',lift:.05,need:0,color:0x0f4a3d,note:'Electric grand tourer. Planted and forgiving',top:55,acc:13.5,grip:9.5,turn:1.1,ev:1,roof:1.29},
 {name:'Ironside',file:'muscle',need:0,color:0x8c1512,note:'Old V8 muscle. Loves going sideways',top:57,acc:14,grip:7.8,turn:1.14,roof:1.31},
 {name:'Vela',file:'concept',rim:.155,need:0,color:0xb31217,note:'A show car that escaped the stand',top:66,acc:17.5,grip:9.2,turn:1.1,roof:1.15},
 {name:'Corsair',file:'supercar',need:0,color:0xf06a10,note:'Mid-engined and the fastest thing on the island',top:78,acc:21,grip:10.5,turn:1.06,roof:1.16},
 // these five load after the island does, each from its own file
 {name:'Halcyon',file:'hypercar',own:1,view:'supercar',lift:.02,need:0,color:0x2a2f36,note:'Hypercar with lit wheels. Eats straights',top:82,acc:23,grip:10.8,turn:1.07,roof:1.25,ev:1},
 {name:'Dustrunner',file:'rally',own:1,view:'supercar',lift:.5,need:0,color:0xc9782b,note:'Raid truck. Barely notices leaving the road',top:60,acc:16,grip:8.8,turn:1.08,roof:1.8,dirt:1},
 {name:'Razor 84',file:'wedge',own:1,view:'supercar',lift:.03,need:0,color:0xb31217,note:'Eighties wedge, all angles and attitude',top:63,acc:15.5,grip:8.6,turn:1.12,roof:1.21},
 {name:'Tempest LM',file:'lmdh',own:1,need:0,color:0xd9dde0,note:'Endurance prototype. Glued to the road',top:84,acc:22,grip:12.5,turn:1.12,roof:1.2,rev:1.25,seat:[.15,-.4],rim:.112},
 {name:'Zephyr One',file:'f26',own:1,need:0,color:0x1457b8,note:'Open-wheel racer. Blink and you are off the road',top:88,acc:25,grip:14,turn:1.18,roof:1,rev:1.75,seat:[.155,-.5],rim:.128}];
const RANK=[...CARS.keys()];
for(const c of CARS){c.pi=Math.round(300+(c.top-50)*10+(c.acc-12)*12.9+(c.grip-7)*15);c.cls=c.pi<450?'D':c.pi<550?'C':c.pi<650?'B':c.pi<800?'A':c.pi<900?'S':'X'}
const PAINTS=[0xf06a10,0xb31217,0xe9b411,0x0f4a3d,0x1457b8,0xd9dde0,0x16181c];

RANK.sort((a,b)=>CARS[a].pi-CARS[b].pi);
const newCar=(a,b)=>CARS.filter(c=>c.need>a&&c.need<=b).pop()?.name; // what those extra stars unlocked

/* ---------- loading ---------- */
const MAT=[null,'wall','roof','n_rock_07','n_rock_09','n_boulder_01','n_namaqualand_boulder_02','n_quiver_tree_02','bark_pine','bark_oak','bark_aspen','signs','n_fern_02','n_searsia_lucida','n_shrub_04'];
const GROUND=['grass','wood','sand','rock','ash','road'],LEAF=['leaf_pine','leaf_ash','leaf_oak','leaf_aspen'];
const bytes=async b64=>{const s=atob(b64),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())};
async function loadAll(tier){
 let got=0;const total=13.9e6,bar=$('load').firstElementChild,tick=n=>{got+=n;const p=Math.min(99,got/total*100);bar.style.width=p+'%';$('start').textContent='Loading '+Math.round(p)+'%'};
 const grab=async u=>{for(let t=0;;t++){let part=0;try{const r=await fetch(u);if(!r.ok)throw new Error(u+' '+r.status);const rd=r.body?.getReader?.();if(!rd){const b=await r.arrayBuffer();tick(b.byteLength);return[b]}const c=[];for(;;){const{done,value}=await rd.read();if(done)break;c.push(value);part+=value.length;tick(value.length)}return c}catch(e){tick(-part);if(t>1)throw e;await new Promise(r=>setTimeout(r,600*(t+1)))}}};
 const S=TIERS[tier].tex,img=async(n,s)=>{const b=new Blob(await grab(`assets/${n}.webp`),{type:'image/webp'}),o={premultiplyAlpha:'none',colorSpaceConversion:'none'};if(s){o.resizeWidth=o.resizeHeight=s;o.resizeQuality='high'}return createImageBitmap(b,o)};
 const plain=(c,s)=>{const k=document.createElement('canvas');k.width=k.height=s;const g=k.getContext('2d');g.fillStyle=c;g.fillRect(0,0,s,s);return k};
 const all=a=>Promise.all(a);
 const [mat,matN,leaf,ground,groundN,impC,impN,grass,wj]=await all([
  all(MAT.map(n=>n?img(n==='signs'||/^bark/.test(n)?n:n+'_c',S):plain('#fff',S))),
  all(MAT.map(n=>n&&!/signs|bark/.test(n)?img(n+'_n',S):plain('rgb(128,128,255)',S))),
  all(LEAF.map(n=>img(n,512))),all(GROUND.map(n=>img(n+'_c',S))),all(['grass','sand','rock','ash'].map(n=>img(n+'_n',512))),
  img('imp_c'),img('imp_n'),img('grass_card'),grab('assets/world.json')]);
 const roadN=await img('road_n',512),j=JSON.parse(await new Blob(wj).text());
 const raw=await bytes(j.gz);
 return{ims:{mat,matN,leaf,ground,groundN,impC,impN,grass,roadN,det:ground[2]},m:j.meta,raw}}
/* the world file stores differences between neighbours, one byte plane at a time, which packs far smaller */
function meshes(list,raw){const out={};
 for(const[k,[nv,ni,lo,sc,tm,vo,io]]of Object.entries(list)){const V=new Uint8Array(nv*24),d=new DataView(V.buffer);
  for(let p=0;p<24;p++){if(p<8||p>11&&p<16){if(p&1)continue;let v=0;for(let i=0;i<nv;i++){const z=raw[vo+p*nv+i]|raw[vo+(p+1)*nv+i]<<8;v=(v+((z>>1)^-(z&1)))&65535;d.setUint16(i*24+p,v,true)}}else{let v=0;for(let i=0;i<nv;i++)V[i*24+p]=v=(v+raw[vo+p*nv+i])&255}}
  const I=new Uint32Array(ni);let v=0;for(let i=0;i<ni;i++){const z=(raw[io+i]|raw[io+ni+i]<<8|raw[io+2*ni+i]<<16|raw[io+3*ni+i]<<24)>>>0;v=(v+((z>>>1)^-(z&1)))|0;I[i]=v}out[k]=[V,I,lo,sc,tm]}return out}
function unpack({m,raw}){
 const plane=(r,s)=>{const n=r[1]/s,o=new Uint8Array(r[1]);for(let p=0;p<s;p++){let v=0,k=r[0]+p*n;for(let i=0;i<n;i++)o[i*s+p]=v=(v+raw[k+i])&255}return o};
 const f=r=>new Float32Array(plane(r,4).buffer),W={mesh:meshes(m.mesh,raw)};
 W.gh=f(m.gh);W.wt=plane(m.wt,4);W.tint=plane(m.tint,3);W.gm=plane(m.gm,3);W.items=new Float32Array(plane(m.items,36).buffer);W.solids=new Float32Array(plane(m.solids,24).buffer);W.posts=f(m.posts);
 W.roads=m.roads.map(r=>({name:r.name,closed:r.closed,n:r.n,x:f(r.x),y:f(r.y),z:f(r.z)}));for(const k of['cells','cars','boats','rotors','lans','kinds'])W[k]=m[k];return W}

function start(hot,E,data,tier0){
const D=unpack(data);
/* ---------- land and roads ---------- */
const coast=t=>900+90*Math.sin(2*t+.6)+60*Math.sin(3*t+2)+30*Math.sin(5*t);
const VX=-130,VZ=-90;
const N=300,CS=8,HALF=N*CS/2,NV=N+1;
const gd=new Float32Array(NV*NV).fill(1e9),gr=new Int8Array(NV*NV).fill(-1),gi=new Int32Array(NV*NV),gh=D.gh;
const roads=[],W=6;
const hit={d:1e9,y:0,i:0,r:null,side:0,tx:0,tz:1,f:0};
function roadAt(x,z){
 const a=clamp(Math.round((x+HALF)/CS),0,N),b=clamp(Math.round((z+HALF)/CS),0,N),k=b*NV+a;
 hit.d=1e9;hit.r=null;if(gr[k]<0)return hit;
 const r=roads[gr[k]],n=r.n;
 for(let q=-6;q<=6;q++){
  let i=gi[k]+q;if(r.closed)i=(i+n)%n;else if(i<0||i>n-2)continue;
  const j=(i+1)%n,ax=r.x[i],az=r.z[i],dx=r.x[j]-ax,dz=r.z[j]-az,l2=dx*dx+dz*dz||1e-9;
  const f=clamp(((x-ax)*dx+(z-az)*dz)/l2,0,1),px=x-ax-dx*f,pz=z-az-dz*f,d=hyp(px,pz);
  if(d<hit.d){const l=Math.sqrt(l2);hit.d=d;hit.y=mix(r.y[i],r.y[j],f);hit.i=i;hit.f=f;hit.r=r;hit.tx=dx/l;hit.tz=dz/l;hit.side=(px*dz-pz*dx)/l}
 }
 return hit;
}
for(const r of D.roads){const{n,closed,y}=r;r.id=roads.length;
 r.at=s=>{if(closed)s=((s%n)+n)%n;else s=clamp(s,0,n-1.001);const i=Math.floor(s),j=(i+1)%n,f=s-i;return{x:mix(r.x[i],r.x[j],f),y:mix(y[i],y[j],f),z:mix(r.z[i],r.z[j],f)}};
 r.dirAt=s=>{const a=r.at(s-.8),b=r.at(s+.8);return Math.atan2(b.x-a.x,b.z-a.z)};
 r.k=Array.from(y,(_,i)=>Math.abs(angd(r.dirAt(closed?i+3:Math.min(n-2,i+3)),r.dirAt(closed?i-3:Math.max(1,i-3))))/24);
 roads.push(r);
 for(let i=0;i<n;i++){const a0=Math.round((r.x[i]+HALF)/CS),b0=Math.round((r.z[i]+HALF)/CS);
  for(let b=b0-8;b<=b0+8;b++)for(let a=a0-8;a<=a0+8;a++){if(a<0||b<0||a>N||b>N)continue;const k=b*NV+a,d=hyp(a*CS-HALF-r.x[i],b*CS-HALF-r.z[i]);if(d<gd[k]){gd[k]=d;gr[k]=r.id;gi[k]=i}}}
}
const[ring,passR,pine]=roads;
const polar=(r,t,cx=0,cz=0)=>[cx+r*Math.cos(t),cz+r*Math.sin(t)];
function terr(x,z){const u=clamp((x+HALF)/CS,0,N-.001),v=clamp((z+HALF)/CS,0,N-.001),a=u|0,b=v|0,f=u-a,g=v-b,k=b*NV+a;return mix(mix(gh[k],gh[k+1],f),mix(gh[k+NV],gh[k+NV+1],f),g)}
const ramps=[];
function ground(x,z){const h=roadAt(x,z);let y=h.d>10?terr(x,z):mix(h.y,terr(x,z),ss(6.4,10,h.d));if(h.d<34&&save.party!==false)for(const q of ramps){const dx=x-q.x,dz=z-q.z;if(dx*dx+dz*dz>60)continue;const v=dx*q.s+dz*q.c,u=dx*q.c-dz*q.s;if(v>-6&&v<6&&u>-3.6&&u<3.6)y=Math.max(y,q.y+2.3*Math.pow((v+6)/12,1.25)*ss(3.6,3.1,Math.abs(u)))}return y}

/* ---------- scenery ---------- */
const solids=new Map(),SC=24,skey=(a,b)=>a*4096+b;
function solid(o){const q=o.r||hyp(o.hx,o.hz);for(let a=Math.floor((o.x-q+HALF)/SC);a<=Math.floor((o.x+q+HALF)/SC);a++)for(let b=Math.floor((o.z-q+HALF)/SC);b<=Math.floor((o.z+q+HALF)/SC);b++){const k=skey(a,b);(solids.get(k)||solids.set(k,[]).get(k)).push(o)}}
for(let i=0;i<D.solids.length;i+=6){const[x,z,r,hx,hz,ry]=D.solids.subarray(i,i+6);solid(r?{x,z,r}:{x,z,hx,hz,ry})}
E.init(D,data.ims,tier0);const mesh={};for(const k in D.mesh)mesh[k]=E.mesh(...D.mesh[k]);D.mesh=mesh;data.raw=null;
D.car={};const addCar=(c,mesh,i)=>{const f=c.file,w=s=>['FL','FR','RL','RR'].map(q=>mesh[`${f}_${q}${s}`]);D.car[f]={body0:mesh[f+'_body0'],bodyM:mesh[f+'_bodyM'],body1:mesh[f+'_body1'],body2:mesh[f+'_body2'],glass:mesh[f+'_glass'],sw:mesh[f+'_sw'],wheel0:w('0'),wheelM:w('M'),wheel1:w('1')};Object.assign(c,{L:i.L,W:i.W,wr:i.r,tw:Math.abs(i.tw),rz:i.rz,back:i.back,nose:i.nose,sw:i.sw,wh:['FL','FR','RL','RR'].map(q=>i.wh[q])})};
for(const c of CARS)if(!c.own)addCar(c,mesh,D.cars[c.file]);
const have=c=>!!D.car[c.file],pending={};
function fetchCar(c){if(have(c))return Promise.resolve(true);return pending[c.file]??=(async()=>{try{const r=await fetch(`assets/car_${c.file}.json`);if(!r.ok)throw new Error(r.status);const j=await r.json(),m=meshes(j.meta.mesh,await bytes(j.gz)),o={};for(const k in m)o[k]=E.mesh(...m[k]);addCar(c,o,j.meta.cars[c.file]);if(mode==='title')listCars();return true}catch(e){delete pending[c.file];return false}})()}
// split things into 150 m cells for culling, each a run in one instance list
function cells(list,h){const ch=new Map();for(const o of list){const k=Math.floor((o.x+HALF)/150)*20+Math.floor((o.z+HALF)/150);(ch.get(k)||ch.set(k,[]).get(k)).push(o)}const A=new Float32Array(list.length*8),out=[];let n=0;for(const l of ch.values()){const b=[1e9,1e9,1e9,-1e9,-1e9,-1e9],o0=n;for(const o of l){A.set([o.x,o.y,o.z,o.s,o.pk??o.ry,...(o.c||[1,1,1])],n*8);o.at=n++;b[0]=Math.min(b[0],o.x);b[1]=Math.min(b[1],o.y);b[2]=Math.min(b[2],o.z);b[3]=Math.max(b[3],o.x);b[4]=Math.max(b[4],o.y+h);b[5]=Math.max(b[5],o.z)}out.push({o:o0,n:n-o0,x:(b[0]+b[3])/2,y:(b[1]+b[4])/2,z:(b[2]+b[5])/2,r:hyp(b[3]-b[0],b[4]-b[1],b[5]-b[2])/2+h*.5})}return{cells:out,q:E.inst(A)}}
const items=[],grid=new Map(),GC=40;for(let i=0;i<D.items.length;i+=9){const a=D.items.subarray(i,i+9),o={x:a[0],y:a[1],z:a[2],s:a[3],ry:a[4],c:[a[5],a[6],a[7]],k:D.kinds[a[8]],d:0,e:0};items.push(o);const k=skey(Math.floor((o.x+HALF)/GC),Math.floor((o.z+HALF)/GC));(grid.get(k)||grid.set(k,[]).get(k)).push(o)}
{const t=items.filter(o=>o.k[0]==='t');for(const o of t)o.pk=+o.k[1]*8+((o.ry%(2*PI))+2*PI)%(2*PI);const r=cells(t,22);D.treeCells=r.cells;D.treeQ=r.q;D.half=new Float32Array([7.5,10.5,5.5,6.5,6]);D.tintT=new Float32Array([0xc2d0a8,0xc2d0a8,0xd2d6a4,0xd8dca0,0xffe9b0].flatMap(srgb))}
const MAXI=260;let KIND={},pools=[];function mkPools(){const KIND={},pools=[];for(const k of D.kinds){const q=E.inst(new Float32Array(MAXI*8),true),t=k[0]==='t',o=KIND[k]={k,q,want:[],buf:new Float32Array(MAXI*8),rad:1,parts:[]};
 if(t){for(const p of['b','l'])o.parts.push({q,tree:true,tint:true,leaf:p==='l',mesh:mesh[k+p+'0'],mesh2:mesh[k+p+'1'],shadow:mesh[k+p+'1'],nHi:0})}else{const rock=/rock/.test(k),p={q,mesh:mesh[k],rad:1,sway:rock||k==='quiver'?0:/fern/.test(k)?.02:.012,shadow:rock||k==='quiver'?mesh[k+'lo']:/shrub[AB]/.test(k)?mesh[k]:null};o.parts.push(p)}pools.push(...o.parts)}
return{KIND,pools}}
({KIND,pools}=mkPools());
const REACH={quiver:1.1,shrubA:1,shrubB:1,shrubC:.75,fernA:.7,fernB:.7,rockA:1.2,rockB:1.2,rockC:1.2,rockD:1.2},CAP={quiver:20,shrubA:40,shrubB:26,shrubC:36,fernA:60,fernB:60,rockA:40,rockB:40,rockC:40,rockD:40};
const farAll=['rockA','rockB','rockC','rockD','quiver'].map(k=>{const r=cells(items.filter(o=>o.k===k),6);return{mesh:mesh[k+'lo'],inst:r.q,cells:r.cells,k}}),farFor=K=>farAll.map(f=>({...f,pool:K[f.k].parts[0]}));D.farKinds=farFor(KIND);
let treeR=1;
function near3d(px,pz){const Q=E.Q,R0=Math.max(Q.trees,Q.small*1.2);for(const k in KIND)KIND[k].want.length=0;const tr=[];
 for(let a=Math.floor((px-R0+HALF)/GC);a<=Math.floor((px+R0+HALF)/GC);a++)for(let b=Math.floor((pz-R0+HALF)/GC);b<=Math.floor((pz+R0+HALF)/GC);b++){const l=grid.get(skey(a,b));if(l)for(const o of l){o.d=hyp(o.x-px,o.z-pz);o.e=hyp(o.x-P.x,o.z-P.z);if(o.pk!==undefined){if(o.d<Q.trees)tr.push(o)}else if(o.d<Q.small*REACH[o.k])KIND[o.k].want.push(o)}}
 treeR=Q.trees;if(tr.length>Q.treeMax){tr.sort((a,b)=>a.d-b.d);treeR=tr[Q.treeMax].d;tr.length=Q.treeMax}for(const o of tr)KIND[o.k].want.push(o);
 for(const k in KIND){const K=KIND[k],l=K.want,t=k[0]==='t';if(!t){const cap=E.tier>3?CAP[k]*3:E.tier>2?CAP[k]*2:E.tier?CAP[k]:CAP[k]>>1;let r=Q.small*REACH[k];if(l.length>cap){l.sort((a,b)=>a.d-b.d);r=l[cap].d;l.length=cap}K.parts[0].rad=r}else l.sort((a,b)=>a.e-b.e);let hi=0;const B=K.buf,n=Math.min(l.length,MAXI);for(let i=0;i<n;i++){const o=l[i];if(o.e<Q.hiTree)hi=i+1;const j=i*8;B[j]=o.x;B[j+1]=o.y;B[j+2]=o.z;B[j+3]=o.s;B[j+4]=o.ry;B[j+5]=o.c[0];B[j+6]=o.c[1];B[j+7]=o.c[2]}E.update(K.q,B,n);for(const p of K.parts)p.nHi=hi}}
// roadside posts you can knock over
const posts=[];for(let i=0;i<D.posts.length;i+=4)posts.push({x:D.posts[i],y:D.posts[i+1],z:D.posts[i+2],ry:D.posts[i+3],s:1,up:true});{const r=cells(posts,1);D.postCells=r.cells;D.postQ=r.q}
const pgrid=new Map();for(const p of posts){const k=skey(Math.floor((p.x+HALF)/SC),Math.floor((p.z+HALF)/SC));(pgrid.get(k)||pgrid.set(k,[]).get(k)).push(p)}

/* ---------- things that move or glow ---------- */
const cyl=(r0,r1,y0,y1,n=40)=>{const P=[],I=[];for(let i=0;i<=n;i++){const a=i/n*2*PI;P.push(Math.cos(a)*r1,y1,Math.sin(a)*r1,i/n,0,Math.cos(a)*r0,y0,Math.sin(a)*r0,i/n,1);if(i<n){const k=i*2;I.push(k,k+1,k+2,k+1,k+3,k+2)}}return E.shape(P,I)};
const ringS=(()=>{const P=[],I=[],n=64;for(let i=0;i<=n;i++){const a=i/n*2*PI;P.push(Math.cos(a)*4.3,.25,Math.sin(a)*4.3,0,1,Math.cos(a)*4.7,.25,Math.sin(a)*4.7,1,1);if(i<n){const k=i*2;I.push(k,k+1,k+2,k+1,k+3,k+2)}}return E.shape(P,I)})();
const curt=cyl(4.5,4.5,.1,9),ray=cyl(.22,.22,0,30,10),beamS=cyl(.6,16,0,190,20);
const glows=[],props=[];const glow=(s,x,y,z,r,c,a,mode,o={})=>{const g={s,x,y,z,r,c:srgb(c).map(v=>v*1.6),a,mode,m:M4.trs(M4.id(),x,y,z,0,0,0),on:true,...o};glows.push(g);return g};
const prop=(m,x,y,z,ry=0)=>{const p={mesh:m,x,y,z,r:m.r,m:M4.trs(M4.id(),x,y,z,0,ry,0),on:true};props.push(p);return p};
const rotors=D.rotors.map(r=>prop(mesh.rotor,r[0],r[1],r[2],.6)),boats=D.boats.map(b=>{const p=prop(mesh.boat,b[0],-.1,b[1],b[2]);p.ry=b[2];p.c=b.slice(3);return p}),arch=prop(mesh.arch,0,0,0);arch.on=false;
const LP=polar(coast(.05)-38,.05),beams=[0,1].map(()=>glow(beamS,LP[0],terr(...LP)+25.7,LP[1],200,0xffe2a0,0,0,{add:true}));

/* ---------- sky and light ---------- */
const sL={time:0,sun:[0,1,0],night:0,sunC:[0,0,0],expo:.8,skyA:[0,0,0],gndA:[0,0,0],hor:[0,0,0],top:[0,0,0],sc:[0,0,0],spotP:[0,0,0],spotD:[0,0,1],spotI:0,em:[1.4,.5,0,1.5]};
const DAY=[[0,0x050d24,0x15304a,0x9fc0ff,.5,.38],[5,0x0b1a3a,0x3a4a66,0x9fc0ff,.4,.4],[6.6,0x3f7fa8,0xffb48a,0xffb070,1.7,.6],[9,0x2272c8,0xb4d8ee,0xfff0d6,2.9,.8],[14,0x145cb8,0xa2cfea,0xfff5e4,3.2,.85],[17,0x1d68b8,0xd9dccc,0xffd79a,3.2,.75],[18.6,0x3c5c94,0xff9a6e,0xff9050,2.2,.8],[19.8,0x122048,0x5a4a72,0xaab4ff,.4,.42],[24,0x050d24,0x15304a,0x9fc0ff,.5,.38]].map(k=>[k[0],srgb(k[1]),srgb(k[2]),srgb(k[3]),k[4],k[5]]);
let hour=16.2,night=0;const lerp3=(o,a,b,f)=>{for(let i=0;i<3;i++)o[i]=mix(a[i],b[i],f);return o};
function setSky(){let i=0;while(DAY[i+1][0]<hour)i++;const a=DAY[i],b=DAY[i+1],f=(hour-a[0])/(b[0]-a[0]),s=sL;lerp3(s.top,a[1],b[1],f);lerp3(s.hor,a[2],b[2],f);lerp3(s.sc,a[3],b[3],f);
 const nt=hour<6||hour>19,an=nt?(((hour+5)%24)/11)*PI:(hour-6)/13*PI;const x=Math.cos(an),y=Math.max(.12,Math.sin(an)),l=hyp(x,y,.42);s.sun[0]=x/l;s.sun[1]=y/l;s.sun[2]=.42/l;s.night=night=1-ss(5.6,7,hour)*(1-ss(18.4,19.6,hour));
 const q=.92*mix(a[4],b[4],f)*ss(0,.35,Math.min(Math.abs(hour-6),Math.abs(hour-19))+.1),h=mix(a[5],b[5],f)*.92;for(let k=0;k<3;k++){s.sunC[k]=s.sc[k]*q;s.skyA[k]=(s.top[k]*.45+.55)*h;s.gndA[k]=s.hor[k]*.42*h}
 s.em[0]=1.2+night*5;s.em[2]=night*2.2;for(const g of beams)g.a=.05*night}

/* ---------- cars you can see ---------- */
function makeCar(d,color=d.color){const w=d.W+.5,b=-d.back-.55,n=d.nose+.55,g={file:d.file,d,x:0,y:0,z:0,gm:M4.id(),bm:M4.id(),wm:[0,1,2,3].map(()=>M4.id()),paint:srgb(color),brake:.35,f:[0,0,1],u:[0,1,0],rx:0,rz:0,spin:0,steer:0,r:d.wr,vm:M4.id(),sm:M4.id(),view:d.view||d.file,inside:false,vis:true,blob:E.shape([-w,.05,b,0,0,w,.05,b,1,0,w,.05,n,1,1,-w,.05,n,0,1],[0,1,2,0,2,3])};cars.push(g);return g}
const cars=[];function dropCar(m){const i=cars.indexOf(m);if(i>=0)cars.splice(i,1);E.shapeFree(m.blob)}
// the driver: gloves fixed to the rim, sleeves running back to where the elbows would be
const hF=M4.id(),hW=M4.id(),hT=[0,0,0],hE=[0,0,0];
function hold(m,v,p){m.hands??=[0,1,2,3].map(()=>M4.id());const ax=p[4],az=p[5],R=v.rim||.176,wr=D.wrist;
 for(let i=0;i<2;i++){const s=i?-1:1;hF.set([1,0,0,0,0,az,-ax,0,0,ax,az,0,s*R,0,0,1]);M4.mul(m.hands[i],m.sm,hF);
  const h=m.hands[i],P3=(o,M,x,y,z)=>{for(let k=0;k<3;k++)o[k]=M[k]*x+M[4+k]*y+M[8+k]*z+M[12+k]};P3(hT,h,s*wr[0],wr[1],wr[2]+.012);P3(hE,m.vm,p[0]+s*.27,p[1]-.2,p[2]-.43);
  let zx=hE[0]-hT[0],zy=hE[1]-hT[1],zz=hE[2]-hT[2];const u=m.vm;let xx=u[5]*zz-u[6]*zy,xy=u[6]*zx-u[4]*zz,xz=u[4]*zy-u[5]*zx,l=hyp(xx,xy,xz)||1;xx/=l;xy/=l;xz/=l;l=hyp(zx,zy,zz)||1;const yx=(zy*xz-zz*xy)/l,yy=(zz*xx-zx*xz)/l,yz=(zx*xy-zy*xx)/l;m.hands[2+i].set([xx,xy,xz,0,yx,yy,yz,0,zx,zy,zz,0,hT[0],hT[1],hT[2],1])}}
fetch('assets/driver.json').then(r=>r.json()).then(async j=>{const o=meshes(j.meta.mesh,await bytes(j.gz)),d={};for(const k in o)d[k]=E.mesh(...o[k]);D.wrist=j.meta.wrist;D.driver=d}).catch(()=>{});
const tM=M4.id();function pose(m,x,y,z){m.x=x;m.y=y;m.z=z;const[f0,f1,f2]=m.f,u=m.u;let a=u[1]*f2-u[2]*f1,b=u[2]*f0-u[0]*f2,c=u[0]*f1-u[1]*f0,l=hyp(a,b,c);a/=l;b/=l;c/=l;const g=m.gm;g[0]=a;g[1]=b;g[2]=c;g[4]=f1*c-f2*b;g[5]=f2*a-f0*c;g[6]=f0*b-f1*a;g[8]=f0;g[9]=f1;g[10]=f2;g[12]=x;g[13]=y;g[14]=z;
 M4.mul(m.bm,g,M4.trs(tM,0,0,0,m.rx,0,m.rz));{const v=CARS.find(c=>c.file===m.view),p=v.sw;M4.mul(m.vm,m.bm,M4.trs(tM,0,m.d.lift||0,0,0,0,0));if(p){M4.mul(m.sm,m.vm,M4.about(tM,p,p[3],p[4],p[5],-clamp(m.steer,-.55,.55)*1.7));if(m.inView&&D.driver)hold(m,v,p)}}m.d.wh.forEach((w,i)=>M4.mul(m.wm[i],g,M4.trs(tM,w[0],w[1],w[2],m.spin,i<2?m.steer:0,0)))}
const nrm=v=>{const l=hyp(v[0],v[1],v[2])||1;v[0]/=l;v[1]/=l;v[2]/=l;return v},tF=[0,0,0],tU=[0,0,0];
const ease3=(o,t,k)=>{for(let i=0;i<3;i++)o[i]+=(t[i]-o[i])*k;nrm(o)};
function orient(m,x,y,z,h,dt,snap){const sx=Math.sin(h),sz=Math.cos(h),e=1.4;tF[0]=sx*2*e;tF[1]=ground(x+sx*e,z+sz*e)-ground(x-sx*e,z-sz*e);tF[2]=sz*2*e;nrm(tF);const a=sz*2,b=ground(x+sz,z-sx)-ground(x-sz,z+sx),c=-sx*2;tU[0]=tF[1]*c-tF[2]*b;tU[1]=tF[2]*a-tF[0]*c;tU[2]=tF[0]*b-tF[1]*a;nrm(tU);const k=snap?1:1-Math.exp(-14*dt);ease3(m.f,tF,k);ease3(m.u,tU,k);pose(m,x,y,z)}

/* ---------- particles and skid marks ---------- */
const PN=900,pA=new Float32Array(PN*8),pd=Array.from({length:PN},()=>({l:0})),parts={a:pA,n:0};let pi=0;
function puff(x,y,z,vx,vy,vz,c,size,life,al=.3){pi=(pi+1)%PN;Object.assign(pd[pi],{l:life,m:life,x,y,z,vx,vy,vz,s:size,al,c,g:0});return pd[pi]}
function stepParts(dt){let n=0;for(const p of pd){if(p.l<=0)continue;p.l-=dt;const f=Math.max(0,p.l/p.m);if(p.g)p.vy-=p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;const j=n++*8;pA[j]=p.x;pA[j+1]=p.y;pA[j+2]=p.z;pA[j+3]=p.s*(2.4-1.6*f);pA[j+4]=p.c[0];pA[j+5]=p.c[1];pA[j+6]=p.c[2];pA[j+7]=p.al*f}parts.n=n}
const SN=900,skid=E.shape(new Float32Array(SN*30)),sq=new Float32Array(30);skid.n=0;let si=0;let lastS=[null,null];
function mark(w,x,z,on){if(!on){lastS[w]=null;return}const o=lastS[w];if(o&&hyp(x-o.x,z-o.z)<.5)return;const n={x,z,y:ground(x,z)+.05};if(o){const d=hyp(x-o.x,z-o.z)||1,a=-(z-o.z)/d*.13,b=(x-o.x)/d*.13;const A=[o.x+a,o.y,o.z+b,0,0],B=[o.x-a,o.y,o.z-b,0,0],C=[x+a,n.y,z+b,0,0],F=[x-a,n.y,z-b,0,0];sq.set([...A,...B,...C,...B,...F,...C]);E.shapeSet(skid,si*120,sq);si=(si+1)%SN;skid.n=Math.max(skid.n,Math.min(SN,si||SN)*6)}lastS[w]=n}

/* ---------- player ---------- */
let P={x:0,y:0,z:0,h:0,vx:0,vz:0,vy:0,yaw:0,st:0,air:0,wind:.35,drift:false,vf:0,vl:0,car:CARS[save.car]||CARS[0],m:null,spin:0,off:false,crash:0};
let wantCar=-1;
function setCar(i){const c=CARS[i];if(!have(c)){wantCar=i;fetchCar(c).then(ok=>{if(ok&&wantCar===i){setCar(i);if(mode==='title')listCars()}});return}wantCar=-1;if(cur)save.car2=i;else save.car=i;P.car=c;if(P.m)dropCar(P.m);P.m=makeCar(c,cur?PCOL[1]:save.paint[i]??c.color);rpm=0;hud.g=null}
function place(r,s,dir=1,lane=0){const o=r.at(s),h=r.dirAt(s)+(dir<0?PI:0);P.x=o.x+Math.cos(h)*lane;P.z=o.z-Math.sin(h)*lane;P.h=h;P.y=o.y;P.vx=P.vz=P.vy=P.yaw=P.st=0;P.air=0;lastS[0]=lastS[1]=null;camH=h;snapCam=true}
let camH=0,snapCam=true;
const VIEWS=['Chase','Far chase','Bonnet','Bumper','Driver'],NEXT=[1,4,3,0,2];let camMode=VIEWS[save.view]?save.view:0,back=false;
function setView(v){camMode=v;if(cur)save.view2=v;else save.view=v;snapCam=true;store();$('bview').textContent='View: '+VIEWS[v];if(mode==='menu')listViews()}
function respawn(){if(duel?.tr){const t=duel.tr[cur];place(t.road,t.start+t.dir*Math.max(0,t.p-1),t.dir,cur?2.2:-2.2);return}if(race){const i=race.start+race.dir*race.p;place(race.road,i,race.dir);return}let h=roadAt(P.x,P.z);if(h.r){const back=Math.cos(angd(P.h,Math.atan2(h.tx,h.tz)))<0;place(h.r,h.i,back?-1:1);return}
 let bd=1e9,br=ring,bi=0;for(const r of roads)for(let i=0;i<r.n;i+=2){const d=hyp(r.x[i]-P.x,r.z[i]-P.z);if(d<bd){bd=d;br=r;bi=i}}place(br,bi,1)}

/* ---------- input ---------- */
const K={left:0,right:0,gas:0,brake:0,hand:0,boost:0},MAP={KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'hand',ShiftLeft:'boost',ShiftRight:'boost'};
addEventListener('keydown',e=>{if(e.target.tagName==='INPUT'){if(e.code==='Enter'||e.code==='Escape')e.target.blur();return}if(split&&mode==='drive'){duoKey(e,1);return}
 if(mode==='title'&&!e.repeat){if(e.code==='ArrowLeft'||e.code==='ArrowRight'){stepCar(e.code==='ArrowLeft'?-1:1);e.preventDefault()}else if(e.code==='Enter'&&document.activeElement?.tagName!=='BUTTON'&&!$('start').disabled)$('start').click();return}
 if(mode!=='drive'){if((e.code==='Escape'||e.code==='KeyM')&&mode==='menu'&&!e.repeat)closeMenu();return}
 if(MAP[e.code]){K[MAP[e.code]]=1;e.preventDefault();return}if(e.repeat)return;
 if(e.code==='KeyE'||e.code==='Enter'){if(near)begin(near);e.preventDefault()}else if(e.code==='KeyR')respawn();else if(e.code==='KeyC'){setView(NEXT[camMode]);say(VIEWS[camMode]+' view','',1)}else if(e.code==='KeyB')back=true;else if(e.code==='KeyH')horn(0);else if(e.code==='KeyM'||e.code==='Escape')openMenu('events');else if(e.code==='KeyT'){hour=(hour+2)%24}});
addEventListener('keyup',e=>{if(split)duoKey(e,0);if(e.code==='KeyB')back=false;if(MAP[e.code])K[MAP[e.code]]=0});
addEventListener('blur',()=>{for(const q of K2)for(const k in q)q[k]=0;back=false;for(const k in K)K[k]=0});
document.querySelectorAll('#touch button').forEach(b=>{const k=b.dataset.k;b.onpointerdown=e=>{K[k]=1;try{b.setPointerCapture(e.pointerId)}catch(_){}e.preventDefault()};b.onpointerup=b.onpointercancel=()=>K[k]=0;b.oncontextmenu=e=>e.preventDefault()});
document.addEventListener('click',e=>{if(e.detail>0&&e.target.closest('button'))document.activeElement?.blur?.()});
// two on one keyboard. No Ctrl key: Ctrl with W would close the tab.
const K2=[0,1].map(()=>({left:0,right:0,gas:0,brake:0,hand:0,boost:0})),DUO=[{KeyW:'gas',KeyS:'brake',KeyA:'left',KeyD:'right',Space:'hand',KeyQ:'boost',ShiftLeft:'boost'},{ArrowUp:'gas',ArrowDown:'brake',ArrowLeft:'left',ArrowRight:'right',Enter:'hand',NumpadEnter:'hand',Slash:'boost',ShiftRight:'boost',Numpad0:'hand',NumpadDecimal:'boost'}],DUOX=[{KeyR:'reset',KeyC:'view',KeyE:'horn'},{Backspace:'reset',KeyL:'view',Period:'horn'}];
function duoKey(e,on){if(on&&(e.code==='Escape'||e.code==='KeyM')){openMenu('duo');return}for(let i=0;i<2;i++){const k=DUO[i][e.code],x=DUOX[i][e.code];if(k||x)e.preventDefault();if(k)K2[i][k]=on;if(x&&on&&!e.repeat)duoDo(i,x)}}
function duoDo(i,x){swap(i);if(x==='reset')respawn();else if(x==='view'){setView(NEXT[camMode]);say(VIEWS[camMode]+' view','',1)}else horn(i);swap(0)}
const padP=[{},{}];
function inputFor(i){const k=K2[i];let s=k.left-k.right,g=k.gas,b=k.brake,h=k.hand,w=k.boost,ps=[];try{ps=[...navigator.getGamepads()].filter(q=>q&&q.connected)}catch(e){}const p=ps.length>1?ps[i]:i===1?ps[0]:null;
 if(p){const v=n=>p.buttons[n]?p.buttons[n].value:0,o=padP[i];if(Math.abs(p.axes[0])>.12)s=-p.axes[0];g=Math.max(g,v(7));b=Math.max(b,v(6));h=h||v(0)>.5;w=w||v(2)>.5;for(const[n,x]of[[3,'reset'],[9,'view'],[1,'horn']]){const d=v(n)>.5;if(d&&!o[n])duoDo(i,x);o[n]=d}}return{s,g,b,h:h?1:0,w:w?1:0}}
let padA=0,padV=false;function input(){let s=K.left-K.right,g=K.gas,b=K.brake,h=K.hand,w=K.boost;let p=null;try{p=[...navigator.getGamepads()].find(q=>q&&q.connected)}catch(e){}
 if(p){const v=k=>p.buttons[k]?p.buttons[k].value:0;if(Math.abs(p.axes[0])>.12)s=-p.axes[0];g=Math.max(g,v(7));b=Math.max(b,v(6));h=h||v(0)>.5;w=w||v(2)>.5;if(v(3)>.5&&!padA&&near&&mode==='drive')begin(near);padA=v(3)>.5;if(v(9)>.5&&!padV&&mode==='drive')setView(NEXT[camMode]);padV=v(9)>.5}
 return{s,g,b,h:h?1:0,w:w?1:0}}

/* ---------- chain of skills ---------- */
let chain={p:0,t:0,m:1,k:'',set:new Set()};
function skill(name,pts){if(!chain.set.has(name)){chain.set.add(name);chain.m=Math.min(6,chain.set.size)}chain.p+=pts;chain.t=2.2;chain.k=name}
function stepChain(dt){if(chain.t>0){chain.t-=dt;h$('chain').innerHTML=`<strong>${Math.round(chain.p)} × ${chain.m}</strong><br>${chain.k}`;if(chain.t<=0){const v=Math.round(chain.p*chain.m);save.points+=v;if(v>(save.best.chain||0)){save.best.chain=v;if(v>400)say('Best chain yet: '+v,'',2)}store();chain.p=0;chain.m=1;chain.set.clear();h$('chain').textContent=''}}}
function dropChain(){if(chain.p>60){h$('chain').textContent='Chain lost'}chain.p=0;chain.m=1;chain.t=chain.t>0?.01:0;chain.set.clear()}
const h$=c=>split?panes[cur][c]:$(c);
let msgT=0;function say(a,b='',t=2.4){h$('msg').textContent=a;h$('sub').textContent=b;msgT=t}

/* ---------- physics ---------- */
const red=srgb(0xff6247),smokeC=srgb(0xdedad4),dustC=srgb(0xb89468),foamC=srgb(0xbff0ee);let smokeT=0;
function bump(nx,nz,depth,hard=1){P.x+=nx*depth;P.z+=nz*depth;const v=P.vx*nx+P.vz*nz;if(v<0){P.vx-=nx*v*1.35;P.vz-=nz*v*1.35;const k=-v;P.vx*=1-.012*Math.min(20,k);P.vz*=1-.012*Math.min(20,k);if(k>5*hard){dropChain();P.crash=Math.min(1,k/22);thump(k/25);for(let i=0;i<8;i++)puff(P.x-nx*1.5,P.y+.6,P.z-nz*1.5,(Math.random()-.5)*6,2+Math.random()*3,(Math.random()-.5)*6,dustC,.4,.6,.5)}}}
function physics(dt,I){
 const c=P.car;P.st+=clamp(I.s-P.st,-dt*(I.s===0?7:4.5),dt*(I.s===0?7:4.5));
 let sx=Math.sin(P.h),sz=Math.cos(P.h),vf=P.vx*sx+P.vz*sz,vl=P.vx*sz-P.vz*sx;const sp=hyp(P.vx,P.vz);
 const h=roadAt(P.x,P.z);P.off=h.d>7;const dirt=P.off?(c.dirt?.25:1):0,g=P.air<=0;
 let boost=0;if(I.w&&P.wind>0&&sp>4&&g){boost=1;P.wind=Math.max(0,P.wind-dt*.3)}P.boost=boost;
 const top=c.top*(1-.34*dirt)*(boost?1.22:1)*(P.help||1);
 if(g){
  if(I.g)vf+=I.g*(c.acc*(P.help||1)+boost*11)*(1-dirt*.25)*Math.max(-.6,1-Math.pow(Math.max(0,vf)/top,2.2))*dt;
  if(I.b)vf=vf>.5?Math.max(0,vf-I.b*27*(1-.3*dirt)*dt):Math.max(-13,vf-I.b*9*dt);
  if(!I.g&&!I.b)vf-=Math.sign(vf)*Math.min(Math.abs(vf),(1.6+dirt*4+Math.abs(vf)*.035)*dt);
  if(vf>top)vf-=(vf-top)*1.1*dt;
  if(I.h)vf-=Math.sign(vf)*Math.min(Math.abs(vf),5*dt);
  const slip=Math.atan2(Math.abs(vl),Math.abs(vf)+.1);
  P.drift=sp>9&&(I.h>0||(P.drift&&slip>.13)||slip>.3);
  const k=(P.drift?(I.h?1.3:2.1):c.grip)*(1-.35*dirt),ol=vl;vl*=Math.exp(-k*dt);
  if(vf>5)vf+=Math.min(2.2,Math.abs(ol-vl))*.42*(I.g?1:.3);
  const v=Math.abs(vf),lim=Math.min(v/4.6,(P.drift?39:23)*(1-.2*dirt)/Math.max(v,5),1.75)*c.turn;
  P.yaw+=(P.st*lim*Math.sign(vf||1)-P.yaw)*Math.min(1,(P.drift?4.2:9)*dt);
  const e=1.4,gf=ground(P.x+sx*e,P.z+sz*e)-ground(P.x-sx*e,P.z-sz*e);vf-=gf/(2*e)*7*dt;
 }else P.yaw*=1-dt*.5;
 if(g){P.vx=sx*vf+sz*vl;P.vz=sz*vf-sx*vl} // momentum keeps the old heading, so turning makes the car slide
 P.h+=P.yaw*dt;sx=Math.sin(P.h);sz=Math.cos(P.h);
 P.vf=vf;P.vl=vl;const ox=P.x,oz=P.z;P.x+=P.vx*dt;P.z+=P.vz*dt;
 // solids
 const list=solids.get(skey(Math.floor((P.x+HALF)/SC),Math.floor((P.z+HALF)/SC)));
 if(list)for(const o of list)if(!(o.top&&P.y>o.top||o.party&&save.party===false))for(const e of[1.15,-1.15]){const cx=P.x+sx*e,cz=P.z+sz*e,rr=1.02;let dx=cx-o.x,dz=cz-o.z;
  if(o.r){const d=hyp(dx,dz);if(d<o.r+rr)bump(dx/(d||1),dz/(d||1),o.r+rr-d)}
  else{const a=Math.cos(o.ry),b=Math.sin(o.ry),lx=dx*a-dz*b,lz=dx*b+dz*a,qx=clamp(lx,-o.hx,o.hx),qz=clamp(lz,-o.hz,o.hz);let nx=lx-qx,nz=lz-qz,d=hyp(nx,nz);if(d<rr){if(d<.001){const ex=o.hx-Math.abs(lx),ez=o.hz-Math.abs(lz);nx=ex<ez?Math.sign(lx):0;nz=ex<ez?0:Math.sign(lz);d=1;bump(nx*a+nz*b,-nx*b+nz*a,Math.min(ex,ez)+rr)}else{nx/=d;nz/=d;bump(nx*a+nz*b,-nx*b+nz*a,rr-d)}}}}
 // posts
 const pl=pgrid.get(skey(Math.floor((P.x+HALF)/SC),Math.floor((P.z+HALF)/SC)));
 if(pl&&P.y<ground(P.x,P.z)+1)for(const p of pl)if(p.up&&hyp(p.x-P.x-sx*clamp((p.x-P.x)*sx+(p.z-P.z)*sz,-1.7,1.7),p.z-P.z-sz*clamp((p.x-P.x)*sx+(p.z-P.z)*sz,-1.7,1.7))<1.05){p.up=false;E.patch(D.postQ,p.at,new Float32Array(8));skill('Post clipped',25);thump(.15);for(let i=0;i<5;i++)puff(p.x,p.y+.7,p.z,P.vx*.5+(Math.random()-.5)*5,3+Math.random()*3,P.vz*.5+(Math.random()-.5)*5,i%2?red:foamC,.18,.7,.9)}
 // vertical
 const gy=ground(P.x,P.z),rate=(gy-ground(ox,oz))/dt;P.vy-=21*dt;P.y+=P.vy*dt;
 if(P.y<=gy||(P.air<=0&&P.y-gy<.12&&P.vy<4)){if(P.air>.55){skill('Airtime',Math.round(P.air*180));thump(.3)}if(P.air>0)P.vy=0;P.y=gy;P.vy=clamp(rate,-28,15);P.air=0}else P.air+=dt;
 if(gy<-1.1&&P.y<-.7){for(let i=0;i<20;i++)puff(P.x,0,P.z,(Math.random()-.5)*8,4+Math.random()*6,(Math.random()-.5)*8,foamC,.8,.9,.7);dropChain();say('Too salty','Back to the road',1.6);respawn();return}
 // drift reward
 if(P.drift&&Math.abs(vl)>3.2&&g){const a=Math.min(1,Math.abs(vl)/14);P.wind=Math.min(1,P.wind+dt*.24*(0.4+a));if(!P.off){skill('Drift',dt*sp*(1+a*2.4));if(zone)zone.score+=dt*sp*(1+a*2.4);if(duel?.type==='drift'&&duel.go)duel.score[cur]+=dt*sp*(1+a*2.4)}}
 P.spin+=vf*dt/c.wr;P.crash*=1-dt*3;
}
function drawPlayer(dt,I){const m=P.m,k=Math.min(1,dt*7);m.rz+=(clamp(P.yaw*Math.abs(P.vf)*.0022,-.045,.045)-m.rz)*k;m.rx+=((I.b&&P.vf>2?.018:0)-(I.g?.011:0)-m.rx)*k;m.spin=P.spin;m.steer=P.st*.5+(P.drift?clamp(P.vl*.03,-.4,.4):0);m.brake=I.b?5:.35+night*1.6;
 if(P.air>.1){const a=clamp(-P.vy*.018,-.25,.3),c=Math.cos(a),s=Math.sin(a),e=1-Math.exp(-3*dt);tF[0]=Math.sin(P.h)*c;tF[1]=-s;tF[2]=Math.cos(P.h)*c;tU[0]=Math.sin(P.h)*s;tU[1]=c;tU[2]=Math.cos(P.h)*s;ease3(m.f,tF,e);ease3(m.u,tU,e);pose(m,P.x,P.y,P.z)}else orient(m,P.x,P.y+.04,P.z,P.h,dt,snapCam);
 const sx=Math.sin(P.h),sz=Math.cos(P.h),l=P.car.rz,w=P.car.tw,on=P.air<=0&&(P.drift&&Math.abs(P.vl)>2.4||(I.b&&P.vf>14&&I.h));smokeT-=dt;
 for(const s of[0,1]){const q=s?1:-1,x=P.x-sx*l+sz*w*q,z=P.z-sz*l-sx*w*q;mark(s,x,z,on&&!P.off);if(smokeT<=0&&(on||(P.off&&Math.abs(P.vf)>7&&P.air<=0)))puff(x,P.y+.25,z,P.vx*.15+(Math.random()-.5),.7+Math.random(),P.vz*.15+(Math.random()-.5),P.off?dustC:smokeC,.8,P.off?.8:1.2,P.off?.3:.24)}
 if(P.boost&&smokeT<=0)puff(P.x-sx*P.car.back,P.y+.45,P.z-sz*P.car.back,P.vx*.5,.4,P.vz*.5,foamC,.45,.35,.6);
 if(smokeT<=0)smokeT=.03;
}
function headlights(){const sx=Math.sin(P.h),sz=Math.cos(P.h);sL.spotI=night*42;sL.spotP[0]=P.x+sx*2.2;sL.spotP[1]=P.y+.8;sL.spotP[2]=P.z+sz*2.2;const gy=ground(P.x+sx*22,P.z+sz*22)-P.y-1.4,q=hyp(20,gy);sL.spotD[0]=sx*20/q;sL.spotD[1]=gy/q;sL.spotD[2]=sz*20/q}

/* ---------- cars on the road: rivals and traffic ---------- */
const rails=[],COL=[0xb32318,0x2b5f8c,0xdad8d2,0x23262b,0xd99a14,0x3d4a52,0x4d6f50];
function rail(road,s,dir,lane,car,color){const o={road,s,dir,lane,lt:lane,v:0,car:CARS[car],m:makeCar(CARS[car],color),vmax:18,skill:1,near:0,first:true,x:0,z:0,h:0,p:0};rails.push(o);return o}
function clearRails(){for(const o of rails)dropCar(o.m);rails.length=0}
function traffic(){for(let i=0;i<11;i++){const r=i<7?ring:i<9?passR:pine,o=rail(r,rnd()*r.n,i%2?1:-1,2.9,i%4===3?2:i%2,COL[i%7]);o.vmax=15+rnd()*6;o.traffic=true}}
const me=()=>P;
function stepRails(dt,go){for(const o of rails){const r=o.road;let want=0;
  if(go){want=o.vmax;const look=2+o.v*.12|0;for(let q=0;q<=look+6;q+=2){let i=Math.round(o.s+o.dir*q);i=r.closed?(i%r.n+r.n)%r.n:clamp(i,0,r.n-1);const vc=Math.sqrt((o.traffic?7:15.5*o.skill)/Math.max(r.k[i],.0015));want=Math.min(want,Math.sqrt(vc*vc+2*9*q*4))}
   if(!o.traffic&&(race||duel?.tr)){const gap=((race?race.p:Math.max(duel.tr[0].p,duel.tr[1].p))-o.p)*4;want*=1+clamp(gap/900,-.07,.09)}}
  for(const P of split?[pl[0].P,pl[1].P]:[me()]){const dx0=P.x-o.x,dz0=P.z-o.z,ah=dx0*Math.sin(o.h)+dz0*Math.cos(o.h),sd=dx0*Math.cos(o.h)-dz0*Math.sin(o.h);
  if(ah>0&&ah<9+o.v*.35&&Math.abs(sd)<2.2){const pv=P.vx*Math.sin(o.h)+P.vz*Math.cos(o.h);if(pv<o.v){if(o.traffic)want=Math.min(want,Math.max(0,pv));else o.lt=clamp(o.lane+(sd>0?-3:3),-4,4)}}}
  for(const b of rails)if(b!==o&&b.road===r&&b.dir===o.dir){const g=(b.s-o.s)*o.dir*4;if(g>0&&g<8&&Math.abs(b.lane-o.lane)<2)want=Math.min(want,b.v*.96)}
  o.v+=clamp(want-o.v,-14*dt,(o.traffic?4:o.acc||13)*dt*Math.max(.15,1-o.v/(o.vmax*1.25)));o.lane+=clamp(o.lt-o.lane,-2.6*dt,2.6*dt);
  o.s+=o.dir*o.v*dt/4;o.p+=o.v*dt/4;if(o.fin)o.vmax=20;
  if(!r.closed&&(o.s<2||o.s>r.n-3)){if(o.traffic){o.dir*=-1;o.s=clamp(o.s,2,r.n-3)}else o.s=clamp(o.s,1,r.n-2)}else if(r.closed)o.s=(o.s+r.n)%r.n;
  const c=r.at(o.s),h=r.dirAt(o.s)+(o.dir<0?PI:0),x=c.x-Math.cos(h)*o.lane,z=c.z+Math.sin(h)*o.lane;o.x=x;o.z=z;o.h=h;
  const far=split?Math.min(hyp(x-pl[0].P.x,z-pl[0].P.z),hyp(x-pl[1].P.x,z-pl[1].P.z)):hyp(x-eye[0],z-eye[2]);o.m.x=x;o.m.z=z;if(far<700){o.m.spin+=o.v*dt/o.m.r;o.m.brake=want<o.v-1?5:.35+night*1.6;orient(o.m,x,c.y+.04,z,h,dt,o.first);o.first=false}
  // contact
  for(let who=0;who<(split?2:1);who++){if(split)swap(who);const d=hyp(P.x-x,P.z-z);if(d<6){let touched=false;for(const a of[1.2,-1.2])for(const b of[1.2,-1.2]){const ex=P.x+Math.sin(P.h)*a-x-Math.sin(h)*b,ez=P.z+Math.cos(P.h)*a-z-Math.cos(h)*b,e=hyp(ex,ez);if(e<1.95&&Math.abs(P.y-c.y)<1.6){touched=true;const nx=ex/(e||1),nz=ez/(e||1),ox=Math.sin(h)*o.v,oz=Math.cos(h)*o.v;P.vx-=ox;P.vz-=oz;bump(nx,nz,1.95-e,1.4);P.vx+=ox;P.vz+=oz;o.v*=.985}}
   if(touched)o.near=3;else if(d<3.6&&o.near<=0&&Math.abs(hyp(P.vx,P.vz)-0)>18&&Math.abs(P.vf-o.v*Math.cos(angd(P.h,h)))>8){o.near=3;skill('Close pass',90);P.wind=Math.min(1,P.wind+.06)}}}if(split)swap(0);
  o.near-=dt}}
/* ---------- events ---------- */
const EV=[
 {id:'r1',type:'race',name:'Breakwater Sprint',road:ring,start:12,len:Math.round(ring.n*.36),dir:1,note:'Point to point along the coast'},
 {id:'r2',type:'race',name:'Pinewood Dash',road:pine,start:7,len:pine.n-16,dir:1,note:'Tight bends under the trees'},
 {id:'r3',type:'race',name:'Over the Caldera',road:passR,start:7,len:passR.n-16,dir:1,note:'Up one side of the volcano, down the other'},
 {id:'r4',type:'race',name:'The Long Way Round',road:ring,start:Math.round(ring.n*.5),len:ring.n-6,dir:-1,note:'One full lap of the island'},
 {id:'d1',type:'drift',name:'Needle Bends',road:pine,start:Math.round(pine.n*.28),len:Math.round(pine.n*.42),dir:1,goal:[250,520,820],note:'Drift trial'},
 {id:'d2',type:'drift',name:'Ash Slides',road:passR,start:Math.round(passR.n*.36),len:Math.round(passR.n*.32),dir:1,goal:[350,720,1150],note:'Drift trial'},
 ...[['t1','Lighthouse Straight',ring,.02,[150,185,215]],['t2','Village Gate',ring,.33,[145,175,205]],['t3','West Cliffs',ring,.67,[155,190,220]],['t4','Crater Rim',passR,.52,[120,145,170]]].map(a=>({id:a[0],type:'trap',name:a[1],road:a[2],start:Math.round(a[2].n*a[3]),dir:1,goal:a[4],note:'Speed trap'}))];
for(const e of EV){const o=e.road.at(e.start);Object.assign(e,{x:o.x,y:o.y,z:o.z});if(e.type!=='trap'){const c=e.type==='race'?0xff6247:0xffd9a0;e.vis=[glow(ringS,o.x,o.y,o.z,6,c,.9,0),glow(curt,o.x,o.y,o.z,10,c,.34,1)]}}
const lans=D.lans.map(([x,y,z],id)=>{const on=!save.lan.includes(id),p=prop(mesh.lantern,x,y,z),g=glow(ray,x,y+.5,z,32,0xffd9a0,.3,1);p.on=g.on=on;return{id,x,y,z,p,g}});

let mode='title',race=null,zone=null,near=null;
const NAMES=['Odo','Tamsin','Brack','Ilse','Fennimore'];
const starStr=n=>'★'.repeat(n)+'☆'.repeat(3-n);
const fmt=t=>`${Math.floor(t/60)}:${(t%60).toFixed(1).padStart(4,'0')}`;
function award(id,n){const o=save.stars[id]||0,a=starCount();if(n>o)save.stars[id]=n;store();return newCar(a,starCount())}
function begin(e){near=null;$('prompt').hidden=true;
 if(e.type==='race'){clearRails();race={...e,p:0,t:0,count:3.6,done:false,order:[]};place(e.road,e.start,e.dir,-2.4);
  const pool=CARS.map((c,i)=>i).filter(i=>have(CARS[i])).sort((a,b)=>Math.abs(CARS[a].pi-P.car.pi)-Math.abs(CARS[b].pi-P.car.pi)),c=[0,1,2,3,4].map(i=>pool[i%pool.length]);for(let i=0;i<5;i++){const o=rail(e.road,e.start+e.dir*(3+i*2.6),e.dir,i%2?2.4:-2.4,c[i],COL[(i*2+1)%7]);o.p=3+i*2.6;o.name=NAMES[i];o.skill=.8+i*.055;o.vmax=P.car.top*(.83+i*.03);o.acc=P.car.acc*(.82+i*.03)}
  P.wind=.35;$('race').hidden=$('prog').hidden=$('board').hidden=false;lights(0);showRace(6);say(e.name,e.note,1.4)}
 else if(e.type==='drift'){place(e.road,e.start,e.dir);zone={...e,score:0,p:0,t:75};$('race').hidden=false;say(e.name,'Hold Space and steer. Stay on the road.',3)}}
function track(o){const r=o.road;let b=1e9,bp=o.p;for(let q=-10;q<=40;q++){const p=Math.floor(o.p)+q;if(p<0||p>o.len+4)continue;let i=o.start+o.dir*p;i=r.closed?(i%r.n+r.n)%r.n:clamp(i,0,r.n-1);const d=hyp(r.x[i]-P.x,r.z[i]-P.z);if(d<b){b=d;bp=p}}if(b<32)o.p=bp;return b}
function endRace(){clearRails();traffic();race=null;arch.on=false;hideRace()}
const ORD=['','st','nd','rd','th','th','th'];
function hideRace(){for(const i of['race','prog','board','lights'])$(i).hidden=true}
let lightT=0;function lights(n){const l=$('lights');l.hidden=false;[...l.children].forEach((e,i)=>e.className=n===4?'go':i<n?'on':'');if(n===4){clearTimeout(lightT);lightT=setTimeout(()=>l.hidden=true,900)}}
function showRace(pos){const all=[{me:1,name:'You',p:race.p,fin:0},...rails].sort((a,b)=>(a.fin||1e9)-(b.fin||1e9)||b.p-a.p),v=Math.max(12,hyp(P.vx,P.vz));
 $('race').innerHTML=`<strong>${pos}<sup>${ORD[pos]}</sup><i>/6</i></strong><span>${fmt(race.t)}</span>${save.best[race.id]?`<span>Best ${fmt(save.best[race.id])}</span>`:''}<span>${Math.max(0,(race.len-race.p)*.004).toFixed(1)} km to go</span>`;
 $('board').innerHTML=all.map((o,i)=>`<li class="${o.me?'me':''}"><b>${i+1}</b><span>${o.name}</span><em>${o.me?'':(d=>(d>0?'+':'-')+Math.abs(d).toFixed(1))((o.p-race.p)*4/v)}</em></li>`).join('');
 $('prog').innerHTML=all.slice().reverse().map(o=>`<i class="${o.me?'me':''}" style="left:${clamp(o.p/race.len*100,0,100).toFixed(1)}%"></i>`).join('')}
function stepEvents(dt){
 if(race){if(race.count>0){const a=Math.ceil(race.count-.6);race.count-=dt;const b=Math.ceil(race.count-.6);if(b!==a&&race.count>0){lights(b>0?4-b:4);if(b>0)beep(420);else{say('Go','',.9);beep(840)}}}
  else if(!race.done){race.t+=dt;const off=track(race);for(const o of rails.filter(o=>!o.fin&&o.p>=race.len).sort((a,b)=>b.p-a.p)){o.fin=race.t;race.order.push(o)}
   const pos=1+rails.filter(o=>o.fin||o.p>race.p).length;if(off>30&&msgT<=0)say('Off course','Press R to get back',1);
   if(fr%6===0)showRace(pos);
   const ap=Math.min(race.len,(Math.floor(race.p/30)+1)*30),s=race.start+race.dir*ap,o=race.road.at(s);arch.on=true;arch.x=o.x;arch.y=o.y;arch.z=o.z;M4.trs(arch.m,o.x,o.y,o.z,0,race.road.dirAt(s),0);
   if(race.p>=race.len){race.done=true;showResult(pos)}}
 }else if(zone){zone.t-=dt;track(zone);if(fr%4===0)$('race').innerHTML=`<strong>${Math.round(zone.score)}</strong><span>${starStr(zone.goal.filter(g=>zone.score>=g).length)}</span><span>${zone.goal.find(g=>g>zone.score)?'Next star '+zone.goal.find(g=>g>zone.score):'All stars'}</span><span>${Math.max(0,zone.t).toFixed(0)} s left</span>`;
  if(zone.p>=zone.len||zone.t<=0){const n=zone.goal.filter(g=>zone.score>=g).length,u=award(zone.id,n);save.best[zone.id]=Math.max(save.best[zone.id]||0,Math.round(zone.score));store();say(`${starStr(n)} ${Math.round(zone.score)}`,u?u+' unlocked. It is in the garage.':zone.name+' finished',4);zone=null;hideRace()}}
 else{near=null;for(const e of EV)if(e.type!=='trap'&&hyp(e.x-P.x,e.z-P.z)<8)near=e;const b=$('prompt');b.hidden=!near;if(near)b.textContent=`Start ${near.name} (E)`}
 if(!race)for(const e of EV)if(e.type==='trap'){const d=hyp(e.x-P.x,e.z-P.z);if(d<9&&!e.hot){e.hot=true;const k=Math.round(hyp(P.vx,P.vz)*3.6),n=e.goal.filter(g=>k>=g).length;if(k>40){const u=award(e.id,n);save.best[e.id]=Math.max(save.best[e.id]||0,k);store();say(`${k} km/h ${starStr(n)}`,u?u+' unlocked. It is in the garage.':n<3?`${e.goal[n]} km/h for the next star`:'Top marks',3.2)}}else if(d>30)e.hot=false}
 for(const l of lans)if(l.p.on&&hyp(l.x-P.x,l.z-P.z)<3.4&&Math.abs(P.y-l.y)<5){l.p.on=l.g.on=false;const n0=starCount();save.lan.push(l.id);store();const u=newCar(n0,starCount());skill('Lantern',150);P.wind=Math.min(1,P.wind+.3);beep(1050);say(`Lantern ${save.lan.length} of 20`,u?u+' unlocked. It is in the garage.':save.lan.length%5?'Every five earns a star':'You earned a star',2)}
 for(const e of EV)if(e.vis)for(const v of e.vis)v.on=!race&&!zone}
function showResult(pos){const n=pos===1?3:pos===2?2:pos===3?1:0,u=award(race.id,n),id=race.id,b=save.best[id];if(!b||race.t<b)save.best[id]=+race.t.toFixed(1);store();
 const rest=rails.filter(o=>!o.fin).sort((a,b)=>b.p-a.p),me={me:1,name:'You',fin:race.t},all=[...race.order,me,...rest];
 $('result').innerHTML=`<header><h2>${pos}<sup>${ORD[pos]}</sup> <span>${pos===1?'You won':'Finished'}</span></h2><span class="stars" aria-label="${n} of 3 stars">${starStr(n)}</span></header><ol>${all.map((o,i)=>`<li class="${o.me?'me':''}"><span>${i+1}. ${o.name}</span><span>${o.fin?fmt(o.fin):'+'+((race.len-o.p)*4/45).toFixed(1)+' s'}</span></li>`).join('')}</ol>${u?`<p>${u} unlocked. It is waiting in the garage.</p>`:''}<div class="row"><button class="go" id="again">Race again</button><button id="roam">Keep driving</button></div>`;
 $('result').hidden=false;$('hud').hidden=true;mode='result';const ev=EV.find(e=>e.id===id),done=f=>{$('result').hidden=true;$('hud').hidden=false;endRace();mode='drive';f&&f()};$('again').onclick=()=>done(()=>begin(ev));$('roam').onclick=()=>done()}

/* ---------- rev counter ---------- */
const G0=-225,G1=45,NS='http://www.w3.org/2000/svg',arcP=(a,b,r)=>{const p=d=>[120+Math.cos(d*PI/180)*r,120+Math.sin(d*PI/180)*r].map(v=>v.toFixed(1));return`M${p(a)}A${r} ${r} 0 ${b-a>180?1:0} 1 ${p(b)}`};
{let h=`<path class="ring" d="${arcP(G0,G1,104)}"/><path class="red" d="${arcP(mix(G0,G1,.85),G1,104)}"/><path id="revs" pathLength="100" d="${arcP(G0,G1,104)}"/>`;for(let i=0;i<=40;i++){const a=mix(G0,G1,i/40)*PI/180,big=i%5===0,q=big?86:92;h+=`<line class="${i>33?'hot':''}" x1="${120+Math.cos(a)*97}" y1="${120+Math.sin(a)*97}" x2="${120+Math.cos(a)*q}" y2="${120+Math.sin(a)*q}" stroke-width="${big?3:1.5}"/>`;if(big)h+=`<text x="${120+Math.cos(a)*73}" y="${125+Math.sin(a)*73}">${i/5}</text>`}
 $('dial').innerHTML=h+'<path id="needle" d="M117.5 126L120 22L122.500 126Z"/><circle cx="120" cy="120" r="9"/>'}
function gauge(){const v=clamp(rpm,0,1.04),d=mix(G0,G1,.08+v*.9)+90;$('needle').setAttribute('transform',`rotate(${d.toFixed(1)} 120 120)`);$('revs').style.strokeDashoffset=(100-(.08+v*.9)*100).toFixed(1);const hot=v>.9;if(hot!==hud.hot){hud.hot=hot;$('speed').classList.toggle('hot',hot)}}

/* ---------- maps ---------- */
const mapC=document.createElement('canvas');mapC.width=mapC.height=900;{const g=mapC.getContext('2d'),im=g.createImageData(300,300);for(let b=0;b<300;b++)for(let a=0;a<300;a++){const y=gh[b*NV+a],k=(b*300+a)*4,s=clamp((gh[b*NV+a]-gh[b*NV+Math.max(0,a-1)])*9,-26,26);let c=y<0?[13,88,98]:y<4?[224,190,140]:hyp(a*CS-HALF-VX,b*CS-HALF-VZ)<210?[120,92,84]:[150,168,92];if(y>=0)c=c.map(v=>v+s);im.data.set([...c,255],k)}
 const t=document.createElement('canvas');t.width=t.height=300;t.getContext('2d').putImageData(im,0,0);g.drawImage(t,0,0,900,900);for(const [w,c] of[[13,'#3a3a40'],[8,'#fff6e6']])for(const r of roads){g.lineWidth=w;g.strokeStyle=c;g.lineJoin='round';g.beginPath();r.x.forEach((x,i)=>g[i?'lineTo':'moveTo']((x+HALF)*.375,(r.z[i]+HALF)*.375));if(r.closed)g.closePath();g.stroke()}}
const dot=(g,x,y,r,c)=>{g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=c;g.fill();g.lineWidth=2.5;g.strokeStyle='#04262b';g.stroke()};
const EC={race:'#ff6247',drift:'#ffd9a0',trap:'#fff6e6'};
function mini(cvs=$('map')){const g=cvs.getContext('2d');g.setTransform(1,0,0,1,0,0);g.fillStyle='#0d5862';g.fillRect(0,0,360,360);g.translate(180,205);g.rotate(P.h-PI);const z=1.7;g.scale(z,z);const px=(P.x+HALF)*.375,py=(P.z+HALF)*.375;g.drawImage(mapC,-px,-py);
 for(const e of EV)if(!race&&!split)dot(g,(e.x+HALF)*.375-px,(e.z+HALF)*.375-py,e.type==='trap'?4:6,EC[e.type]);
 if(split){const o=cur?pl0():pl1();dot(g,(o.x+HALF)*.375-px,(o.z+HALF)*.375-py,8,WHO[1-cur]);if(duel?.type==='hunt')dot(g,(duel.tx+HALF)*.375-px,(duel.tz+HALF)*.375-py,8,'#ffc21a')}
 if(race||duel?.tr)for(const o of rails)dot(g,(o.x+HALF)*.375-px,(o.z+HALF)*.375-py,5,'#ffc53d');
 g.setTransform(1,0,0,1,180,205);g.beginPath();g.moveTo(0,-15);g.lineTo(11,13);g.lineTo(0,7);g.lineTo(-11,13);g.closePath();g.fillStyle='#ff6247';g.fill();g.lineWidth=3;g.strokeStyle='#fff';g.stroke()}
const icon={race:'Race',drift:'Drift trial',trap:'Speed trap'};let tab='events';
function setTab(t){tab=t;document.querySelectorAll('#tabs button').forEach(b=>b.setAttribute('aria-selected',b.dataset.t===t));document.querySelectorAll('#menu [data-tab]').forEach(s=>s.hidden=s.dataset.tab!==t);if(t==='settings'){listQ();listViews()}if(t==='duo')listDuo()}
function listViews(){keep('views','v',()=>{$('views').innerHTML=[0,1,4,2,3].map(v=>`<button data-v="${v}" aria-pressed="${v===camMode}">${VIEWS[v]}</button>`).join('');$('views').querySelectorAll('button').forEach(b=>b.onclick=()=>setView(+b.dataset.v))})}
let from='drive';
function openMenu(t){if(mode!=='drive'&&mode!=='title')return;from=mode;mode='menu';for(const k in K)K[k]=0;$('title').hidden=true;$('menu').hidden=false;$('hud').hidden=$('duo').hidden=true;for(const q of K2)for(const k in q)q[k]=0;$('close').textContent=from==='title'?'Back':'Drive';$('total').innerHTML=`<b>${starCount()}</b> stars <b>${save.lan.length}</b>/20 lanterns <b>${save.points.toLocaleString()}</b> points`;
 const g=$('big').getContext('2d');g.drawImage(mapC,0,0,600,600);const q=600/2400;for(const l of lans)if(l.p.on)dot(g,(l.x+HALF)*q,(l.z+HALF)*q,5,'#ffc06a');for(const e of EV)dot(g,(e.x+HALF)*q,(e.z+HALF)*q,e.type==='trap'?6:9,EC[e.type]);dot(g,(P.x+HALF)*q,(P.z+HALF)*q,8,'#2fd0c0');g.fillStyle='#04262b';g.font='600 19px "Barlow Condensed",sans-serif';g.fillText('You',(P.x+HALF)*q+12,(P.z+HALF)*q+6);
 const bt=e=>{const b=save.best[e.id];return b?(e.type==='race'?fmt(b):e.type==='trap'?b+' km/h':b):'Not tried'};
 $('events').innerHTML=(race||zone?'<button class="go" id="quit">Leave this event</button>':'')+['race','drift','trap'].map(ty=>`<h3>${icon[ty]}s</h3><div class="cards">${EV.map((e,i)=>e.type!==ty?'':`<button data-e="${i}" class="${ty}"><b>${e.name}</b><small>${ty==='race'?e.note+', '+(e.len*.004).toFixed(1)+' km':ty==='drift'?'3 stars at '+e.goal[2]+' points':'3 stars at '+e.goal[2]+' km/h'}</small><span class="stars" aria-label="${save.stars[e.id]||0} of 3 stars">${starStr(save.stars[e.id]||0)}</span><em>${bt(e)}</em></button>`).join('')}</div>`).join('');
 $('events').querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{endSplit();leave();const e=EV[b.dataset.e];from='drive';closeMenu();audioOn();if(e.type==='trap'){const back=e.road.closed?e.start-80:Math.max(6,e.start-70);place(e.road,back,1);say(e.name,'The trap is 300 m ahead. Flat out.',3)}else begin(e)});
 if($('quit'))$('quit').onclick=()=>{leave();closeMenu()};setTab(typeof t==='string'?t:'events')}
function leave(){if(race)endRace();zone=null;hideRace()}
function showHud(){$('hud').hidden=split;$('duo').hidden=!split}
function closeMenu(){$('menu').hidden=true;if(from==='title'){toTitle();return}mode='drive';showHud()}
$('close').onclick=closeMenu;$('prompt').onclick=()=>near&&begin(near);
$('garage').onclick=()=>{endSplit();leave();$('menu').hidden=true;toTitle()};document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>setTab(b.dataset.t));$('bview').onclick=()=>setView(NEXT[camMode]);$('tevents').onclick=()=>openMenu('events');$('tduo').onclick=()=>openMenu('duo');$('tsettings').onclick=()=>openMenu('settings');

// redrawing a group of buttons must not lose the one the keyboard is on
function keep(id,key,draw){const a=document.activeElement,v=a&&$(id).contains(a)?a.dataset[key]:null;draw();if(v!=null)$(id).querySelector(`[data-${key}="${v}"]`)?.focus()}

/* ---------- title and garage ---------- */
function toTitle(){endSplit();mode='title';$('title').hidden=false;$('hud').hidden=true;listCars()}
function listCars(){const n=starCount(),shown=wantCar>=0?wantCar:save.car;$('tstars').innerHTML=`<b>${n}</b> stars`;
 keep('cars','c',()=>{const sc=$('cars').scrollLeft;$('cars').innerHTML=RANK.map(i=>{const c=CARS[i],lock=c.need>n;return`<button data-c="${i}" aria-pressed="${i===shown}" ${lock?'disabled':''}><b class="cls ${c.cls}">${c.cls} ${c.pi}</b><span>${c.name}</span><small>${have(c)?Math.round(c.top*3.6)+' km/h':'Loading'}</small></button>`}).join('');$('cars').scrollLeft=sc});
 const c=CARS[shown],now=save.paint[shown]??c.color;$('cname').textContent=c.name;$('ccls').textContent=`${c.cls} ${c.pi}`;$('ccls').className='cls '+c.cls;$('cnote').textContent=c.note+'.';
 $('stats').innerHTML=[['Speed',c.top/90],['Launch',c.acc/26],['Grip',c.grip/14.5],['Off-road',c.dirt?.95:.3]].map(s=>`<div class="stat"><span>${s[0]}</span><i><b style="width:${Math.min(100,s[1]*100)}%"></b></i></div>`).join('');
 const all=[...new Set([c.color,...PAINTS])].slice(0,7),nm={0xf06a10:'Orange',0xb31217:'Red',0x8c1512:'Dark red',0xe9b411:'Yellow',0x0f4a3d:'Green',0x1457b8:'Blue',0xd9dde0:'Silver',0x16181c:'Black',0x2a2f36:'Graphite',0xc9782b:'Sand'};
 $('paint').innerHTML=all.map(p=>`<button data-p="${p}" aria-label="${nm[p]}" aria-pressed="${p===now}" style="background:#${p.toString(16).padStart(6,'0')}"></button>`).join('');
 $('paint').querySelectorAll('button').forEach(b=>b.onclick=()=>{save.paint[save.car]=+b.dataset.p;P.m.paint=srgb(+b.dataset.p);store();keep('paint','p',listCars)});
 $('cars').querySelectorAll('button').forEach(b=>b.onclick=()=>{setCar(+b.dataset.c);snapCam=true;store();listCars()})}
function stepCar(d){const ok=RANK.filter(i=>CARS[i].need<=starCount()),k=ok.indexOf(wantCar>=0?wantCar:save.car);setCar(ok[(k+d+ok.length)%ok.length]);snapCam=true;store();listCars();$('cars').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'center'})}
$('prev').onclick=()=>stepCar(-1);$('nextc').onclick=()=>stepCar(1);
$('start').onclick=()=>{$('title').hidden=true;$('hud').hidden=false;mode='drive';snapCam=true;audioOn();if(save.party!==false&&save.guest)greet();else say('Drive anywhere','Glowing rings start events. M opens the map.',4)};

/* ---------- sound ---------- */
let A=null,muted=false;
function audioOn(){if(A){A.c.resume();return}try{const c=new(window.AudioContext||window.webkitAudioContext)(),out=c.createGain();out.gain.value=muted?0:.5;out.connect(c.destination);
 const buf=c.createBuffer(1,c.sampleRate*2,c.sampleRate),d=buf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
 const voice=side=>{let out2=out;if(c.createStereoPanner){out2=c.createStereoPanner();out2.pan.value=side;out2.connect(out)}const eg=c.createGain(),f=c.createBiquadFilter();eg.gain.value=0;f.type='lowpass';f.frequency.value=600;f.connect(eg);eg.connect(out2);const os=[['sawtooth',1,.32],['square',.5,.26],['sawtooth',1.503,.12]].map(([t,m,v])=>{const o=c.createOscillator(),g=c.createGain();o.type=t;g.gain.value=v;o.connect(g);g.connect(f);o.start();return{o,m,t}});
 const nz=(ty,fr,q)=>{const s=c.createBufferSource();s.buffer=buf;s.loop=true;const b=c.createBiquadFilter();b.type=ty;b.frequency.value=fr;b.Q.value=q;const g=c.createGain();g.gain.value=0;s.connect(b);b.connect(g);g.connect(out2);s.start();return g};return{eg,f,os,pan:out2,skid:nz('bandpass',1150,3),wind:nz('lowpass',500,.5)}};
 A={c,out,buf,v:[voice(0),voice(0)]}}catch(e){A=null}}
function beep(f){if(!A)return;const o=A.c.createOscillator(),g=A.c.createGain(),t=A.c.currentTime;o.frequency.value=f;o.type='triangle';g.gain.setValueAtTime(.35,t);g.gain.exponentialRampToValueAtTime(.001,t+.4);o.connect(g);g.connect(A.out);o.start();o.stop(t+.42)}
function thump(v){if(!A)return;const s=A.c.createBufferSource(),b=A.c.createBiquadFilter(),g=A.c.createGain(),t=A.c.currentTime;s.buffer=A.buf;b.type='lowpass';b.frequency.value=260;g.gain.setValueAtTime(clamp(v,.1,1)*1.6,t);g.gain.exponentialRampToValueAtTime(.001,t+.28);s.connect(b);b.connect(g);g.connect(A.out);s.start();s.stop(t+.3)}
let gear=1,rpm=0;const GR8=[0,.17,.32,.48,.66,.84,1.4];
function engine(dt,I){const f=Math.abs(P.vf)/P.car.top,ev=P.car.ev;if(P.vf<-.5)gear=0;else{if(gear<1)gear=1;if(f>GR8[gear]*.98&&gear<6)gear++;else if(gear>1&&f<GR8[gear-1]*.8)gear--}
 const lo=gear>1?GR8[gear-1]*.62:0,tr=ev?f:clamp((f-lo)/((GR8[Math.max(1,gear)])-lo),0,1.05);rpm+=(tr-rpm)*Math.min(1,dt*9);
 if(A){const V=A.v[cur],t=A.c.currentTime,live=mode==='drive',lv=split?.6:1;if(V.pan.pan)V.pan.pan.value=split?(cur?.6:-.6):0;for(const o of V.os){const ty=ev?'sine':o.t;if(o.o.type!==ty)o.o.type=ty;o.o.frequency.setTargetAtTime(ev?(90+rpm*620)*o.m:(46+rpm*150)*o.m*(P.car.rev||(P.car.top>60?1.12:1)),t,.03)}V.f.frequency.setTargetAtTime(380+rpm*1500+I.g*900,t,.05);V.eg.gain.setTargetAtTime(live?lv*(ev?.03+Math.min(.12,f*.2)+I.g*.05:.11+I.g*.13):0,t,.06);V.skid.gain.setTargetAtTime(live&&P.air<=0&&P.drift&&!P.off?clamp(Math.abs(P.vl)*.025,0,.3):0,t,.05);V.wind.gain.setTargetAtTime(live?clamp(hyp(P.vx,P.vz)*.0035+(P.boost?.25:0)+(P.off?.12*Math.min(1,Math.abs(P.vf)/10):0),0,.6):0,t,.1)}}
$('bsound').onclick=()=>{muted=!muted;if(A)A.out.gain.value=muted?0:.5;$('bsound').textContent=muted?'Sound off':'Sound on'};

/* ---------- camera ---------- */
let shake=0,orb=.55,fov=58;let eye=[0,5,0],at=[0,0,1],up=[0,1,0];let look=0,near0=.25;
const setv=(o,x,y,z)=>{o[0]=x;o[1]=y;o[2]=z};
function camera(dt){up[0]=up[2]=0;up[1]=1;near0=.25;const inside=mode!=='title'&&camMode===4&&!back;P.m.inView=inside;
 if(mode==='title'){orb+=dt*.1;const w=innerWidth>640,r=w?6.6:8.2,x=P.x+Math.sin(orb)*r,z=P.z+Math.cos(orb)*r;setv(eye,x,Math.max(P.y+1.35,ground(x,z)+.7),z);const s=w?-1.25:0;setv(at,P.x+Math.cos(orb)*s,P.y+(w?.3:1.15),P.z-Math.sin(orb)*s);fov=46;return}
 const sp=hyp(P.vx,P.vz),vh=sp>5&&P.vf>0?P.h+clamp(angd(Math.atan2(P.vx,P.vz),P.h),-.7,.7)*.55:P.h;camH=snapCam?P.h:camH+angd(vh,camH)*(1-Math.exp(-7*dt));
 const sx=Math.sin(camH),sz=Math.cos(camH);shake=P.crash*.5+(P.boost?.035:0)+Math.max(0,sp-50)*.0006;const jx=(Math.random()-.5)*shake,jy=(Math.random()-.5)*shake;
 if(back){const hx=Math.sin(P.h),hz=Math.cos(P.h);setv(eye,P.x+hx*5.8,Math.max(P.y+1.9,ground(P.x+hx*5.8,P.z+hz*5.8)+1),P.z+hz*5.8);setv(at,P.x-hx*4,P.y+.9,P.z-hz*4)}
 else if(inside){const m=P.m.vm,c=CARS.find(q=>q.file===P.m.view),s=c.sw;look+=(P.st*.2+(P.drift?clamp(P.vl*.02,-.25,.25):0)-look)*Math.min(1,dt*4);
  const lx=s[0]*.94,[dy,dz]=c.seat||[.245,-.5],ly=s[1]+dy,lz=s[2]+dz,T=(x,y,z,o)=>{for(let i=0;i<3;i++)o[i]=m[i]*x+m[4+i]*y+m[8+i]*z+m[12+i]};T(lx+jx*.25,ly+jy*.25,lz,eye);T(lx+Math.sin(look)*10,ly-.5,lz+Math.cos(look)*10,at);up[0]=m[4];up[1]=m[5];up[2]=m[6];near0=.07}
 else if(camMode===2||camMode===3){const hx=Math.sin(P.h),hz=Math.cos(P.h),n=camMode===3?P.car.nose+.12:.95,q=camMode===3?.62:Math.max(1.2,P.car.roof*.93);setv(eye,P.x+hx*n+jx*.3,P.y+q+jy*.3,P.z+hz*n);setv(at,P.x+hx*20,P.y+q-.2+(ground(P.x+hx*14,P.z+hz*14)-P.y)*.9,P.z+hz*20)}
 else{const d=(camMode?9:6)+sp*.018,hh=camMode?3.3:1.95,x=P.x-sx*d,z=P.z-sz*d,ty=Math.max(P.y+hh,ground(x,z)+1);setv(eye,x+jx,snapCam?ty:eye[1]+(ty-eye[1])*(1-Math.exp(-9*dt))+jy,z);setv(at,P.x+sx*5,P.y+1.1,P.z+sz*5)}
 const f=(inside?64:58)+clamp(sp*(inside?.12:.26),0,19)+(P.boost?(inside?3:7):0);fov+=(f-fov)*Math.min(1,dt*4);snapCam=false}
const cv=$('view');function size(){const d=Math.min(devicePixelRatio||1,E.Q.dpr);const w=Math.max(1,Math.round(innerWidth*d)),h=Math.max(1,Math.round(innerHeight*d));if(cv.width!==w)cv.width=w;if(cv.height!==h)cv.height=h}addEventListener('resize',size);

/* ---------- party things: balloons, ramps, a cake and presents ---------- */
// small models made here, in the engine's own 24-byte format
function build(parts,rough=.45){let nv=0,ni=0;for(const p of parts){nv+=p.p.length;ni+=p.i.length}const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(const q of parts)for(const v of q.p)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],v[k]);hi[k]=Math.max(hi[k],v[k])}
 const sc=lo.map((l,k)=>Math.max(hi[k]-l,1e-4)),V=new Uint8Array(nv*24),d=new DataView(V.buffer),I=new Uint32Array(ni);let b=0,c=0;for(const q of parts){const col=typeof q.c==='number'?srgb(q.c):null;q.p.forEach((v,i)=>{const o=(b+i)*24,n=q.n[i],w=col||srgb(q.c(v));for(let k=0;k<3;k++){d.setUint16(o+k*2,Math.round((v[k]-lo[k])/sc[k]*65535),true);d.setInt8(o+8+k,Math.round(n[k]*127));V[o+16+k]=Math.round(255*Math.sqrt(Math.min(1,w[k]/2)))}V[o+19]=255;V[o+20]=Math.round((q.r??rough)*255);V[o+22]=q.f||0});for(const i of q.i)I[c++]=i+b;b+=q.p.length}
 return E.mesh(V,I,lo,sc,1)}
function lathe(prof,c,o={}){const M=o.m||28,p=[],n=[],i=[],w=o.wave||0;prof.forEach(([r,y],j)=>{const a=prof[Math.max(0,j-1)],b=prof[Math.min(prof.length-1,j+1)],dr=b[0]-a[0],dy=b[1]-a[1],l=hyp(dr,dy)||1;for(let k=0;k<=M;k++){const t=k/M*2*PI,x=Math.cos(t),z=Math.sin(t);p.push([(o.x||0)+x*r,(o.y||0)+y-(prof[j][2]?w*(.5+.5*Math.sin(t*(o.k||14))):0),(o.z||0)+z*r]);n.push([x*dy/l,-dr/l,z*dy/l])}});for(let j=0;j<prof.length-1;j++)for(let k=0;k<M;k++){const a=j*(M+1)+k;i.push(a,a+M+1,a+1,a+1,a+M+1,a+M+2)}return{p,n,i,c,f:o.f,r:o.r}}
function box(x,y,z,w,h,d,c,o={}){const p=[],n=[],i=[];for(const[ax,s]of[[0,1],[0,-1],[1,1],[1,-1],[2,1],[2,-1]]){const u=(ax+1)%3,v=(ax+2)%3,b=p.length,H=[w/2,h/2,d/2];for(const[a,e]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const q=[x,y,z],m=[0,0,0];q[ax]+=s*H[ax];q[u]+=a*H[u];q[v]+=e*H[v];m[ax]=s;p.push(q);n.push(m)}i.push(b,b+1,b+2,b,b+2,b+3)}return{p,n,i,c,...o}}
const PARTY=[0xff3b5c,0xffc21a,0x25b8ff,0x39d353,0xb15cff,0xff7a1a].map(srgb),PCOL=[0xb31217,0x1457b8],WHO=['#ff6247','#4aa8ff'];
const ballP=Array.from({length:17},(_,i)=>{const t=i/16*PI,r=Math.sin(t)*.52*(1-.16*Math.cos(t+PI)*-1);return[Math.max(.001,r),.62-Math.cos(t)*.66]});
const mBall=build([{...lathe(ballP,0xffffff,{f:1,r:.16}),r:.16},{...lathe([[.001,-.02],[.07,-.1],[.001,-.1]],0xffffff,{f:1,m:8})},box(0,-1.05,0,.018,1.95,.018,0xe8e4da)]);
const stripe=v=>(Math.floor((v[2]+6)/1.5)&1)?0xfff6e6:0xff6247;
const mRamp=(()=>{const p=[],n=[],i=[],S=16;for(let j=0;j<=S;j++){const f=j/S,y=2.3*Math.pow(f,1.25)+.03,sl=2.3*1.25*Math.pow(Math.max(f,.01),.25)/12,l=hyp(sl,1);for(const u of[-3.2,3.2]){p.push([u,y,-6+12*f]);n.push([0,1/l,-sl/l])}if(j<S){const a=j*2;i.push(a,a+2,a+1,a+1,a+2,a+3)}}const side=[];for(const s of[-1,1]){const q=[],m=[],k=[];for(let j=0;j<=S;j++){const f=j/S;q.push([s*3.2,-1.2,-6+12*f],[s*3.2,2.3*Math.pow(f,1.25)+.03,-6+12*f]);m.push([s,0,0],[s,0,0]);if(j<S){const a=j*2;k.push(a,a+1,a+2,a+1,a+3,a+2)}}side.push({p:q,n:m,i:k,c:0x31444a})}return build([{p,n,i,c:stripe},...side,box(0,.55,6,6.4,3.5,.12,0x31444a),...[-3.2,3.2].map(x=>box(x,2.35,5.95,.16,.16,.16,0xffc21a,{f:6}))],.6)})();
const mCake=(()=>{const a=[];let y=0;for(const[r,h,c,d]of[[4.6,2.3,0xf7a8c0,0xfffaf0],[3.3,2,0xfff1dc,0xff6f91],[2,1.7,0x8fd9d2,0xfffaf0]]){a.push(lathe([[r,0],[r,h-.25],[r-.12,h-.05],[r-.3,h]],c,{y,m:48}),lathe([[r+.07,h-.75,1],[r+.1,h-.5],[r+.08,h-.1],[r-.15,h+.09],[.001,h+.1]],d,{y,wave:.42,k:Math.round(r*5),m:120}));const n=Math.round(r*7);for(let k=0;k<n;k++){const t=k/n*2*PI;a.push(lathe([[.001,0],[.2,.1],[.16,.24],[.001,.4]],d,{x:Math.cos(t)*(r-.3),z:Math.sin(t)*(r-.3),y:y+h+.06,m:8}))}y+=h}
 for(let k=0;k<7;k++){const t=k/7*2*PI,x=Math.cos(t)*1.05,z=Math.sin(t)*1.05;a.push(lathe([[.1,0],[.1,1.15],[.001,1.16]],v=>Math.floor(v[1]*5)&1?0xffffff:0xff4d6d,{x,z,y,m:10}),lathe([[.001,1.2],[.12,1.38],[.07,1.56],[.001,1.8]],0xffd070,{x,z,y,m:10,f:6}))}return build(a,.5)})();
const mGift=build([box(0,.8,0,1.6,1.6,1.6,0xffffff,{f:1}),box(0,.81,0,1.64,1.64,.3,0xfff6e6),box(0,.81,0,.3,1.64,1.64,0xfff6e6),lathe([[.001,.0],[.34,.12],[.38,.3],[.16,.42],[.001,.3]],0xfff6e6,{x:.3,y:1.58,m:12}),lathe([[.001,.0],[.34,.12],[.38,.3],[.16,.42],[.001,.3]],0xfff6e6,{x:-.3,y:1.58,m:12})],.35);
D.decor=[];const decor=(mesh,list,h,far,shadow)=>{const r=cells(list,h),k={mesh,q:r.q,cells:r.cells,far,shadow,on:save.party!==false,list};D.decor.push(k);return k};
let dseed=11;const drnd=()=>(dseed=dseed*16807%2147483647)/2147483647;
{ // ramps beside the roads, wherever the ground is level enough
 const spots=[];for(const[r,fs]of[[ring,[.955,.06,.13,.27,.39,.47,.55,.71,.8,.88]],[pine,[.2,.5,.8]],[passR,[.16,.86]]])for(const f of fs)for(let t=0;t<14;t++){const s=f*r.n+t*3,o=r.at(s),h=r.dirAt(s),sd=t&1?1:-1,x=o.x+Math.cos(h)*12.5*sd,z=o.z-Math.sin(h)*12.5*sd,y0=terr(x-Math.sin(h)*6,z-Math.cos(h)*6),y1=terr(x+Math.sin(h)*6,z+Math.cos(h)*6),y=Math.min(y0,terr(x,z));if(y<3||Math.abs(y1-y0)>1.3||roadAt(x,z).d<10.5)continue;let ok=true;for(let q=-12;q<=34;q+=3)for(const w of[-3,0,3]){const xx=x+Math.sin(h)*q+Math.cos(h)*w,zz=z+Math.cos(h)*q-Math.sin(h)*w;for(const o2 of solids.get(skey(Math.floor((xx+HALF)/SC),Math.floor((zz+HALF)/SC)))||[])if(hyp(o2.x-xx,o2.z-zz)<(o2.r||6)+2.6)ok=false}if(!ok)continue;spots.push({x,y:y-.05,z,ry:h,s:1});break}
 decor(mRamp,spots,3,420,true);for(const o of spots){ramps.push({x:o.x,y:o.y,z:o.z,s:Math.sin(o.ry),c:Math.cos(o.ry)});solid({x:o.x+Math.sin(o.ry)*6.1,z:o.z+Math.cos(o.ry)*6.1,hx:3.1,hz:.15,ry:o.ry,top:o.y+1.7,party:1})}}
const cakeAt=(()=>{for(let t=0;t<60;t++){const s=ring.n-8+t*2,o=ring.at(s),h=ring.dirAt(s);for(const sd of[1,-1]){const x=o.x+Math.cos(h)*23*sd,z=o.z-Math.sin(h)*23*sd,y=terr(x,z);if(y<4||roadAt(x,z).d<17||Math.abs(terr(x+5,z)-y)+Math.abs(terr(x,z+5)-y)>1.6)continue;let ok=true;for(const q of solids.values())for(const o2 of q)if(hyp(o2.x-x,o2.z-z)<8.5)ok=false;if(ok)return{x,y:y-.4,z,ry:0,s:1}}}const o=ring.at(4);return{x:o.x+24,y:terr(o.x+24,o.z)-.4,z:o.z,ry:0,s:1}})();
decor(mCake,[cakeAt],9,900,true);solid({x:cakeAt.x,z:cakeAt.z,r:4.8,party:1});
decor(mGift,Array.from({length:11},(_,i)=>{const t=i/11*2*PI+.3,q=6.6+(i%3)*.9,x=cakeAt.x+Math.cos(t)*q,z=cakeAt.z+Math.sin(t)*q;return{x,y:terr(x,z)-.05,z,ry:t*2,s:.6+(i%4)*.22,c:PARTY[i%6]}}),3,260,true);
const ballList=[];for(const r of roads)for(let i=8;i<r.n-8;i+=r===ring?15:19)for(const sd of[-1,1]){if(drnd()<.3)continue;const o=r.at(i),h=r.dirAt(i),q=4.6+drnd()*4.4,n=2+(drnd()*3|0);for(let k=0;k<n;k++){const x=o.x+Math.cos(h)*q*sd+(drnd()-.5)*1.7,z=o.z-Math.sin(h)*q*sd+(drnd()-.5)*1.7;ballList.push({x,y:ground(x,z)+1.75+drnd()*.55,z,ry:drnd()*6,s:.85+drnd()*.4,c:PARTY[drnd()*6|0],up:true})}}
const balls=decor(mBall,ballList,2,300,true),bgrid=new Map();for(const b of ballList){const k=skey(Math.floor((b.x+HALF)/SC),Math.floor((b.z+HALF)/SC));(bgrid.get(k)||bgrid.set(k,[]).get(k)).push(b)}
let popped=0;const white8=new Float32Array(8);
function confetti(x,y,z,n=22,v=6){for(let i=0;i<n;i++){const a=Math.random()*6.3,q=Math.random()*v,p=puff(x,y,z,Math.cos(a)*q,2+Math.random()*v,Math.sin(a)*q,PARTY[Math.random()*6|0].map(c=>c*1.7),.16+Math.random()*.12,1+Math.random()*.8,1);p.g=9}}
function popBalloons(){if(!balls.on)return;const a=Math.floor((P.x+HALF)/SC),b=Math.floor((P.z+HALF)/SC);for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++)for(const o of bgrid.get(skey(i,j))||[])if(o.up&&hyp(o.x-P.x,o.z-P.z)<2.1&&Math.abs(o.y-P.y)<3.6){o.up=false;o.t=clock+40;E.patch(balls.q,o.at,white8);confetti(o.x,o.y+.6,o.z,14,5);pop();popped++;skill('Balloon popped',40);P.wind=Math.min(1,P.wind+.04);if(duel?.type==='free')duel.score[cur]++}}
// fireworks
let show=0,nextF=0;const party=t=>{show=Math.max(show,t)};
function partyStep(dt){if(balls.on)for(const o of ballList)if(!o.up&&clock>o.t){o.up=true;E.patch(balls.q,o.at,new Float32Array([o.x,o.y,o.z,o.s,o.ry,...o.c]))}
 if(show<=0)return;show-=dt;if((nextF-=dt)>0)return;nextF=.38+Math.random()*.35;const a=P.h+(Math.random()-.5)*1.1,d=55+Math.random()*50,x=P.x+Math.sin(a)*d,z=P.z+Math.cos(a)*d,y=P.y+24+Math.random()*20,c=PARTY[Math.random()*6|0].map(v=>v*7+.5),n=E.tier?70:36,v=13+Math.random()*6;for(let i=0;i<n;i++){const u=Math.random()*2-1,t=Math.random()*6.3,q=Math.sqrt(1-u*u),p=puff(x,y,z,q*Math.cos(t)*v,u*v,q*Math.sin(t)*v,c,1.15,1.3+Math.random()*.6,1);p.g=5}pop(.5)}
function pop(v=.9){if(!A)return;const s=A.c.createBufferSource(),b=A.c.createBiquadFilter(),q=A.c.createGain(),t=A.c.currentTime;s.buffer=A.buf;b.type='bandpass';b.frequency.value=900+Math.random()*900;q.gain.setValueAtTime(v,t);q.gain.exponentialRampToValueAtTime(.001,t+.11);s.connect(b);b.connect(q);q.connect(A.out);s.start();s.stop(t+.12)}
function horn(i){if(!A)return;const t=A.c.currentTime;for(const f of i?[311,392]:[370,466]){const o=A.c.createOscillator(),q=A.c.createGain(),l=A.c.createBiquadFilter();o.type='sawtooth';o.frequency.value=f;l.type='lowpass';l.frequency.value=1700;q.gain.setValueAtTime(.0001,t);q.gain.linearRampToValueAtTime(.2,t+.02);q.gain.setValueAtTime(.2,t+.32);q.gain.linearRampToValueAtTime(.0001,t+.4);o.connect(l);l.connect(q);q.connect(A.out);o.start();o.stop(t+.42)}}
function tune(){if(!A)return;[[523,0],[659,.13],[784,.26],[1047,.39],[784,.56],[1047,.69]].forEach(([f,d])=>setTimeout(()=>beep(f),d*1000))}
function greet(){const n=(save.guest||'').trim();say(n?`Happy name day, ${n}!`:'Happy name day!','Pop the balloons and find the cake',6);party(9);tune()}
function setParty(on){save.party=on;store();for(const k of D.decor)k.on=on}

/* ---------- two players, one screen ---------- */
let split=false,cur=0,duel=null,panes=null;
const newP=()=>({x:0,y:0,z:0,h:0,vx:0,vz:0,vy:0,yaw:0,st:0,air:0,wind:.35,drift:false,vf:0,vl:0,car:CARS[1],m:null,spin:0,off:false,crash:0});
const newChain=()=>({p:0,t:0,m:1,k:'',set:new Set()});
const pl=[{},null];
// everything that belongs to one driver is parked here while the other one is being worked on
function swap(i){if(i===cur)return;Object.assign(pl[cur],{P,camH,snapCam,camMode,shake,fov,look,near0,eye,at,up,lastS,smokeT,gear,rpm,chain,msgT,lx,lz,treeR,jump,KIND,pools,hud});cur=i;
 ({P,camH,snapCam,camMode,shake,fov,look,near0,eye,at,up,lastS,smokeT,gear,rpm,chain,msgT,lx,lz,treeR,jump,KIND,pools,hud}=pl[i]);D.farKinds=pl[i].far||(pl[i].far=farFor(KIND))}
const names=()=>[0,1].map(i=>(save.names?.[i]||'').trim()||'Player '+(i+1));
const MODES={race:['Race','First to the finish. Bumping is allowed'],drift:['Drift battle','Most drift points in 90 seconds'],tag:['Tag','Bump the other car to pass it on. Whoever is "it" the least wins'],hunt:['Balloon dash','Follow your arrow to the giant balloon. First to five'],free:['Free drive','Explore together, no winner. Counts popped balloons']};
function startSplit(){if(split)return;race=zone=null;hideRace();const q=mkPools();pl[1]={P:newP(),camH:0,snapCam:true,camMode:VIEWS[save.view2]?save.view2:0,shake:0,fov:58,look:0,near0:.25,eye:[0,5,0],at:[0,0,1],up:[0,1,0],lastS:[null,null],smokeT:0,gear:1,rpm:0,chain:newChain(),msgT:0,lx:1e9,lz:1e9,treeR:1,jump:true,...q,hud:{}};
 split=true;panes=[...document.querySelectorAll('#duo .pane')].map(e=>{const o={el:e};for(const x of e.querySelectorAll('[data-x]'))o[x.dataset.x]=x;return o});
 for(const l of lans)l.p.on=l.g.on=false;for(const e of EV)if(e.vis)for(const v of e.vis)v.on=false;$('prompt').hidden=true;
 swap(1);setCar(CARS[save.car2]&&have(CARS[save.car2])?save.car2:1);swap(0);jump=true}
function endSplit(){if(!split)return;swap(0);const m=pl[1].P.m;if(m)dropCar(m);clearRails();duel=null;big.on=bigRay.on=false;arch.on=false;for(const K of Object.values(pl[1].KIND))E.gl.deleteBuffer(K.q.b);split=false;E.freeView();for(const l of lans)l.p.on=l.g.on=!save.lan.includes(l.id);for(const e of EV)if(e.vis)for(const v of e.vis)v.on=true;$('duo').hidden=true;$('lights').hidden=true;P.help=1;if(P.m){dropCar(P.m);P.m=null;setCar(save.car)}traffic();jump=snapCam=true}
// the giant balloon everybody chases
const big=(()=>{const p=prop(mBall,0,-50,0);p.c=null;p.on=false;return p})(),bigRay=glow(cyl(.7,.7,0,60,14),0,0,0,70,0xffc21a,.55,1);bigRay.on=false;
const mBig=build([{...lathe(ballP,0xffc21a,{r:.14}),r:.14,f:7},box(0,-1.05,0,.03,1.95,.03,0xfff6e6)]);big.mesh=mBig;
function newTarget(){const a=pl0(),b=pl1(),cx=(a.x+b.x)/2,cz=(a.z+b.z)/2;let best=null,bs=1e9;for(let t=0;t<60;t++){const r=roads[Math.random()*3|0],s=6+Math.random()*(r.n-12),o=r.at(s),d1=hyp(o.x-a.x,o.z-a.z),d2=hyp(o.x-b.x,o.z-b.z);if(Math.min(d1,d2)<90)continue;const k=Math.abs(d1-d2)*1.6+Math.abs((d1+d2)/2-230)+Math.random()*60;if(k<bs){bs=k;best=o}}duel.tx=best.x;duel.tz=best.z;duel.ty=best.y;bigRay.x=best.x;bigRay.y=best.y;bigRay.z=best.z;M4.trs(bigRay.m,best.x,best.y,best.z,0,0,0)}
const pl0=()=>cur===0?P:pl[0].P,pl1=()=>cur===1?P:pl[1].P;
function startDuel(type,evId){audioOn();if(type==='race'&&!evId)evId=save.track||'r1';startSplit();clearRails();arch.on=big.on=bigRay.on=false;$('result').hidden=$('menu').hidden=$('title').hidden=true;mode='drive';
 const e=EV.find(q=>q.id===evId)||EV[0];duel={type,ev:e,t:type==='tag'?120:type==='drift'?90:0,score:[0,0],count:3.6,go:false,done:0,it:Math.random()<.5?0:1,imm:0,order:[],tr:null};
 const rd=type==='race'?e.road:type==='drift'?pine:ring,st=type==='race'?e.start:type==='drift'?Math.round(pine.n*.26):type==='tag'?Math.round(ring.n*.21)+20:ring.n-20,dir=type==='race'?e.dir:1;
 for(const i of[0,1]){swap(i);place(rd,st+(type==='tag'?i*16:0),dir,i?2.2:-2.2);P.wind=.4;P.help=1;chain=newChain();panes[i].chain.textContent=panes[i].msg.textContent=panes[i].sub.textContent='';P.crash=0;jump=true;hud={};panes[i].name.textContent=names()[i];say(MODES[type][0],type==='race'?e.name:MODES[type][1],3.2)}swap(0);
 if(type==='race'){duel.tr=[0,1].map(()=>({road:e.road,start:e.start,dir:e.dir,len:e.len,p:0}));if(save.bots!==false){const top=Math.min(pl0().car.top,pl1().car.top),acc=Math.min(pl0().car.acc,pl1().car.acc),pool=CARS.map((c,i)=>i).filter(i=>have(CARS[i])).sort((a,b)=>Math.abs(CARS[a].pi-P.car.pi)-Math.abs(CARS[b].pi-P.car.pi));for(let i=0;i<4;i++){const o=rail(e.road,e.start+e.dir*(3+i*2.6),e.dir,i%2?2.4:-2.4,pool[(i+1)%pool.length],COL[(i*2+1)%7]);o.p=3+i*2.6;o.name=NAMES[i];o.skill=.7+i*.05;o.vmax=top*(.74+i*.035);o.acc=acc*(.76+i*.03)}}}
 else traffic();
 if(type==='hunt'){newTarget();big.on=bigRay.on=true}if(type==='free')duel.count=.5;
 $('duo').className=save.side?'side':'';showHud();$('lights').hidden=true;if(type!=='free')lights(0);if(type==='free'&&save.party!==false&&save.guest)greet()}
// the two cars bump each other
function clash(){const a=pl0(),b=pl1();if(duel.imm>0)return;if(Math.abs(a.y-b.y)>1.7||hyp(a.x-b.x,a.z-b.z)>6)return;let hitN=null,dep=0;for(const u of[1.2,-1.2])for(const v of[1.2,-1.2]){const ex=a.x+Math.sin(a.h)*u-b.x-Math.sin(b.h)*v,ez=a.z+Math.cos(a.h)*u-b.z-Math.cos(b.h)*v,d=hyp(ex,ez);if(d<2&&2-d>dep){dep=2-d;hitN=[ex/(d||1),ez/(d||1)]}}if(!hitN)return;const[nx,nz]=hitN;a.x+=nx*dep/2;a.z+=nz*dep/2;b.x-=nx*dep/2;b.z-=nz*dep/2;const rv=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;if(rv<0){const j=-rv*.8;a.vx+=nx*j;a.vz+=nz*j;b.vx-=nx*j;b.vz-=nz*j;const f=Math.min(1,-rv/16);a.crash=Math.max(a.crash,f*.7);b.crash=Math.max(b.crash,f*.7);if(-rv>2)thump(f)}
 if(duel.type==='tag'&&duel.go&&!(duel.safe>0)){duel.it=1-duel.it;duel.safe=2.5;confetti((a.x+b.x)/2,a.y+1.2,(a.z+b.z)/2,26,7);beep(880);for(const i of[0,1]){swap(i);say(duel.it===i?'You are it!':'Run!','',1.4)}swap(0)}}
function stepDuel(dt){const d=duel;if(d.count>0){const a=Math.ceil(d.count-.6);d.count-=dt;const b=Math.ceil(d.count-.6);if(d.type!=='free'&&b!==a&&d.count>0){lights(b>0?4-b:4);beep(b>0?420:840)}if(d.count<=.6)d.go=true;if(!d.go)return}
 d.safe=Math.max(0,(d.safe||0)-dt);
 if(d.type==='race'){for(const i of[0,1]){const t=d.tr[i];if(t.fin)continue;swap(i);track(t);if(t.p>=t.len){t.fin=d.t;d.order.push(i);say(d.order.length===1&&!rails.some(o=>o.fin)?'Winner!':'Finished','',5);if(d.order.length===1){party(6);confetti(P.x,P.y+1.5,P.z,60,9);tune();d.wait=save.bots!==false?14:18}}}swap(0);for(const o of rails.filter(o=>!o.fin&&o.p>=d.ev.len).sort((a,b)=>b.p-a.p))o.fin=d.t;d.t+=dt;
  const g=(d.tr[0].p-d.tr[1].p)*4;pl0().help=1+clamp((-g-30)/900,0,.11);pl1().help=1+clamp((g-30)/900,0,.11);const lead=Math.min(d.ev.len,(Math.floor(Math.min(...d.tr.filter(t=>!t.fin).map(t=>t.p),d.ev.len)/30)+1)*30),s=d.ev.start+d.ev.dir*lead,o=d.ev.road.at(s);arch.on=true;arch.x=o.x;arch.y=o.y;arch.z=o.z;M4.trs(arch.m,o.x,o.y,o.z,0,d.ev.road.dirAt(s),0);
  if(d.order.length===2||(d.order.length&&(d.wait-=dt)<=0))finish()}
 else if(d.type==='free')return;
 else if(d.type==='hunt'){M4.trs(big.m,d.tx,d.ty+3.4+Math.sin(clock*2)*.3,d.tz,0,clock,0,2.6);big.x=d.tx;big.y=d.ty+3;big.z=d.tz;big.r=8;const near=[pl0(),pl1()].map(p=>hyp(p.x-d.tx,p.z-d.tz)),i=near[0]<near[1]?0:1;if(near[i]<4.2){d.score[i]++;confetti(d.tx,d.ty+4,d.tz,80,10);pop();beep(1050);for(const k of[0,1]){swap(k);say(k===i?'Got it!':names()[i]+' got it',d.score[i]+' of 5',1.8)}swap(0);if(d.score[i]>=5)finish();else newTarget()}}
 else{d.t-=dt;if(d.type==='tag')d.score[d.it]+=dt;if(d.t<=0)finish()}}
function finish(){const d=duel;if(d.done)return;d.done=1;let win;if(d.type==='race'){const f=d.tr.map(t=>t.fin||1e9);win=f[0]===f[1]?-1:f[0]<f[1]?0:1}else if(d.type==='tag')win=Math.abs(d.score[0]-d.score[1])<.05?-1:d.score[0]<d.score[1]?0:1;else win=d.score[0]===d.score[1]?-1:d.score[0]>d.score[1]?0:1;
 save.wins??=[0,0];if(win>=0)save.wins[win]++;store();party(8);if(d.type!=='race')tune();const n=names(),esc=s=>s.replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
 const row=i=>d.type==='race'?(d.tr[i].fin?fmt(d.tr[i].fin):'Not finished'):d.type==='tag'?d.score[i].toFixed(1)+' s as it':d.type==='drift'?Math.round(d.score[i])+' points':d.score[i]+' balloons';let list=[0,1].map(i=>({n:n[i],v:row(i),f:d.tr?.[i].fin||1e9,c:WHO[i],me:i===win}));if(d.type==='race'){list.push(...rails.map(o=>({n:o.name,v:o.fin?fmt(o.fin):'',f:o.fin||1e8+1e7-o.p})));list.sort((a,b)=>a.f-b.f)}else if(win===1)list.reverse();
 setTimeout(()=>{if(duel!==d)return;mode='result';$('duo').hidden=true;$('result').innerHTML=`<header><h2><span>${win<0?'It is a draw':esc(n[win])+' wins!'}</span></h2></header><ol>${list.map((o,i)=>`<li class="${o.me?'me':''}"><span>${i+1}. ${o.c?`<i class="dot" style="background:${o.c}"></i>`:''}${esc(o.n)}</span><span>${o.v}</span></li>`).join('')}</ol><p class="tally">${esc(n[0])} <b>${save.wins[0]}</b> : <b>${save.wins[1]}</b> ${esc(n[1])}</p><div class="row"><button class="go" id="again">Play again</button><button id="other">Other game</button></div>`;$('result').hidden=false;$('again').onclick=()=>startDuel(d.type,d.ev.id);$('other').onclick=()=>{$('result').hidden=true;mode='drive';openMenu('duo')}},d.type==='race'?1200:900)}
function paneHud(){const a=panes[cur],o=cur?pl0():pl1(),d=duel,k=Math.round(hyp(P.vx,P.vz)*3.6);if(k!==hud.k){hud.k=k;a.kmh.textContent=k}const gr=gear===0?'R':P.car.ev?'D':gear;if(gr!==hud.g){hud.g=gr;a.gear.textContent=gr}const w=Math.round(P.wind*100);if(w!==hud.w){hud.w=w;a.wind.style.width=w+'%'}a.rev.style.width=clamp(8+rpm*90,0,100).toFixed(0)+'%';
 if(fr%4===cur){let big='',sub='';if(d.type==='race'){const all=[...d.tr.map((t,i)=>({i,p:t.p,f:t.fin})),...rails.map(r=>({p:r.p,f:r.fin}))].sort((x,y)=>(x.f||1e9)-(y.f||1e9)||y.p-x.p),q=all.findIndex(x=>x.i===cur)+1;big=q+`<sup>${ORD[q]}</sup>`;sub=Math.max(0,(d.ev.len-d.tr[cur].p)*.004).toFixed(1)+' km to go'}else if(d.type==='drift'){big=Math.round(d.score[cur]);sub=Math.ceil(Math.max(0,d.t))+' s left'}else if(d.type==='tag'){big=d.it===cur?'IT':'Safe';sub=Math.ceil(Math.max(0,d.t))+' s left, it for '+d.score[cur].toFixed(0)+' s'}else if(d.type==='hunt'){big=d.score[cur]+'<i>/5</i>';sub=Math.round(hyp(d.tx-P.x,d.tz-P.z))+' m away'}else{big=d.score[cur];sub='balloons popped'}a.big.innerHTML=big;a.info.textContent=sub;a.el.classList.toggle('it',d.type==='tag'&&d.it===cur)}
 const tx=d.type==='hunt'?d.tx:o.x,tz=d.type==='hunt'?d.tz:o.z,show=d.type==='hunt'||d.type==='tag'||d.type==='free';a.arrow.style.display=show?'':'none';if(show)a.arrow.style.transform=`rotate(${(-angd(Math.atan2(tx-P.x,tz-P.z),camH)*180/PI).toFixed(0)}deg)`;
 if(fr%(E.tier?6:14)===cur*3)mini(a.map)}
function frame2(dt,draw){const t0=performance.now(),live=mode==='drive',go=live&&duel.go,inp=[0,1].map(i=>go&&!duel.tr?.[i].fin?inputFor(i):{s:0,g:0,b:duel.tr?.[i].fin||!live?1:0,h:0,w:0});
 if(live||mode==='result'){acc+=dt;let n=0;while(acc>=1/120&&n++<12){for(const i of[0,1]){swap(i);physics(1/120,inp[i])}swap(0);clash();acc-=1/120}if(n>=12)acc=0;stepRails(dt,go||mode==='result');if(live&&!duel.done)stepDuel(dt);hour=(hour+dt*.02)%24}
 clock+=dt;setSky();for(const i of[0,1]){swap(i);if(live)popBalloons();stepChain(dt);if(msgT>0&&(msgT-=dt)<=0)h$('msg').textContent=h$('sub').textContent='';if(snapCam)jump=true;drawPlayer(dt,inp[i]);engine(dt,inp[i]);camera(dt);if(live)paneHud()}swap(0);partyStep(dt);stepParts(dt);moveThings(dt);fr++;if(!draw)return;
 const w=cv.width,h=cv.height,s=save.side,hw=s?w>>1:w,hh=s?h:h>>1;for(const i of[0,1]){swap(i);E.useView(i);view3d(s&&i?w-hw:0,!s&&!i?h-hh:0,hw,hh,hw<hh)}swap(0);E.useView(0);perf.cpu=perf.cpu*.95+(performance.now()-t0)*.05}
/* the two-player page of the menu */
function listDuo(){const n=save.names||['',''],ck=i=>[save.car,save.car2??1][i],w=save.wins||[0,0];
 $('duoset').innerHTML=[0,1].map(i=>`<div class="who" style="--c:${WHO[i]}"><label>Player ${i+1}<input id="n${i}" maxlength="14" placeholder="Name" autocomplete="off"></label><div class="pick"><button data-pc="${i},-1" aria-label="Previous car">‹</button><b>${CARS[ck(i)].name}<small>${CARS[ck(i)].cls} ${CARS[ck(i)].pi}</small></b><button data-pc="${i},1" aria-label="Next car">›</button></div><p class="ks">${i?'<kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> drive <kbd>Enter</kbd> drift <kbd>/</kbd> boost <kbd>.</kbd> horn <kbd>Backspace</kbd> reset <kbd>L</kbd> view':'<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> drive <kbd>Space</kbd> drift <kbd>Q</kbd> boost <kbd>E</kbd> horn <kbd>R</kbd> reset <kbd>C</kbd> view'}</p></div>`).join('');
 for(const i of[0,1]){const q=$('n'+i);q.value=n[i]||'';q.oninput=()=>{save.names??=['',''];save.names[i]=q.value;store()}}
 $('duoset').querySelectorAll('[data-pc]').forEach(b=>b.onclick=()=>{const[i,d]=b.dataset.pc.split(',').map(Number),ok=RANK.filter(k=>have(CARS[k])),k=ok[(ok.indexOf(ck(i))+d+ok.length)%ok.length];if(i&&!split){save.car2=k}else{swap(i);setCar(k);swap(0)}store();keep('duoset','pc',listDuo)});
 $('modes').innerHTML=Object.entries(MODES).map(([k,[t,s]])=>`<button data-m="${k}"><b>${t}</b><small>${s}</small></button>`).join('');$('modes').querySelectorAll('button').forEach(b=>b.onclick=()=>startDuel(b.dataset.m));
 const seg=(id,list,now,f)=>{$(id).innerHTML=list.map(([v,t])=>`<button data-s="${v}" aria-pressed="${v===now}">${t}</button>`).join('');$(id).querySelectorAll('button').forEach(b=>b.onclick=()=>{f(list.find(l=>String(l[0])===b.dataset.s)[0]);store();keep(id,'s',listDuo)})};
 seg('dtrack',EV.filter(e=>e.type==='race').map(e=>[e.id,e.name]),save.track||'r1',v=>save.track=v);seg('dbots',[[true,'Computer rivals'],[false,'Just us two']],save.bots!==false,v=>save.bots=v);seg('dside',[[false,'Top and bottom'],[true,'Side by side']],!!save.side,v=>save.side=v);
 $('dwins').innerHTML=`Wins so far: <b>${w[0]}</b> to <b>${w[1]}</b>`;$('dreset').onclick=()=>{save.wins=[0,0];store();listDuo()};const gs=$('guest');gs.value=save.guest||'';gs.oninput=()=>{save.guest=gs.value;store()};seg('dparty',[[true,'On'],[false,'Off']],save.party!==false,setParty)}

/* ---------- keeping it smooth ---------- */
const NAMES_Q=['auto',...TIERS.map(t=>t.name)];
const perf={cpu:0,n:0,sum:0,good:0,bad:0,cap:1};
function setTier(t){E.setTier(t);E.scale=clamp(E.scale,E.Q.minScale,1);size();lx=1e9;perf.good=perf.bad=0}
function adapt(raw){ // raw: ms since the last frame
 if(raw>250||document.hidden)return;perf.sum+=raw;if(++perf.n<20)return;const ms=perf.sum/perf.n;perf.n=perf.sum=0;const gpu=E.hasTimer&&E.stats.gpu*(split?2:1),auto=save.q==null||save.q===-1;
 perf.ref=Math.min(perf.ref||99,ms);if(perf.ref<12&&ms<=18.6&&ms>perf.ref*1.2&&gpu&&gpu>perf.ref*.85&&E.scale>.8){E.scale=Math.max(.8,E.scale*.95);perf.good=0;return}
 if(ms>18.6){perf.good=0;if(gpu&&gpu<9&&perf.cpu<8)return; // held back by the screen or the browser, not by us
  if(E.scale>E.Q.minScale+.01&&!(gpu&&gpu<9)){E.scale=Math.max(E.Q.minScale,E.scale*clamp(Math.sqrt(16/ms),.75,.96));perf.cap=E.scale}
  else if(auto&&E.tier>0&&++perf.bad>=3){setTier(E.tier-1);save.auto=E.tier;store()}}
 else{perf.bad=0;if(gpu?gpu<Math.min(10.5,(perf.ref||16)*.7):++perf.good>12){perf.good=0;if(E.scale<1)E.scale=Math.min(1,E.scale*1.05);else if(auto&&gpu&&gpu<5&&E.tier<TIERS.length-1&&E.tier<tier0+2&&++perf.up>30){perf.up=0;setTier(E.tier+1);save.auto=E.tier;store()}}}}
perf.up=0;
function listQ(){const c=save.q??-1;$('quality').innerHTML=NAMES_Q.map((n,i)=>`<button data-q="${i-1}" aria-pressed="${i-1===c}">${i?n:'Auto'}</button>`).join('');$('qnote').textContent=`Drawing ${E.rw||0} by ${E.rh||0} on ${E.Q.name}, ${Math.round(perf.fps||0)} frames a second.`;$('quality').querySelectorAll('button').forEach(b=>b.onclick=()=>{save.q=+b.dataset.q;store();E.scale=1;if(save.q>=0)setTier(save.q);keep('quality','q',listQ)})}

/* ---------- main loop ---------- */
let last=performance.now(),acc=0,fr=0,clock=0,lx=1e9,lz=1e9,jump=true;
function moveThings(dt){for(const r of rotors)M4.trs(r.m,r.x,r.y,r.z,0,.6,clock*1.1);boats.forEach((b,i)=>M4.trs(b.m,b.x,b.y,b.z,0,b.ry,.06+Math.sin(clock*.8+i)*.05));for(const l of lans)if(l.p.on)M4.trs(l.p.m,l.x,l.y+Math.sin(clock*1.6+l.id)*.25,l.z,0,clock*.5,0);beams.forEach((g,i)=>{g.on=night>.05;M4.trs(g.m,g.x,g.y,g.z,PI/2,clock*.5+i*PI,0)});}
function frame(dt,draw=true){if(split){frame2(dt,draw);return}const t0=performance.now();
 const live=mode==='drive',I=live&&!(race&&race.count>0)?input():{s:0,g:0,b:race&&race.done?1:0,h:0,w:0};
 if(live||mode==='result'){acc+=dt;let n=0;while(acc>=1/120&&n++<12){physics(1/120,I);acc-=1/120}if(n>=12)acc=0;stepRails(dt,!(race&&race.count>0));if(live)stepEvents(dt);stepChain(dt);hour=(hour+dt*.02)%24;if(msgT>0&&(msgT-=dt)<=0){$('msg').textContent='';$('sub').textContent=''}}
 clock+=dt;setSky();if(live)popBalloons();partyStep(dt);if(snapCam)jump=true;drawPlayer(dt,I);engine(dt,I);stepParts(dt);camera(dt);
 moveThings(dt);
 if(!$('hud').hidden&&fr%2===0){const k=Math.round(hyp(P.vx,P.vz)*3.6);if(k!==hud.k){hud.k=k;$('kmh').textContent=k}if(gear!==hud.g){hud.g=gear;$('gear').textContent=gear===0?'R':P.car.ev?'D':gear}const w=Math.round(P.wind*100);if(w!==hud.w){hud.w=w;$('wind').style.width=w+'%'}gauge();if(P.boost!==hud.b){hud.b=P.boost;$('speed').classList.toggle('boost',!!P.boost)}if(fr%(E.tier?2:6)===0)mini()}
 fr++;if(!draw)return;
 view3d(0,0,cv.width,cv.height,innerWidth<innerHeight);perf.cpu=perf.cpu*.95+(performance.now()-t0)*.05}
function view3d(vx,vy,vw,vh,tall){const sx=Math.sin(camH),sz=Math.cos(camH),R=Math.min(E.Q.trees,95)*.33,s=sL;s.fx=P.x+sx*R;s.fz=P.z+sz*R;s.fy=P.y;s.poolsNew=false;if(hyp(s.fx-lx,s.fz-lz)>3||jump){lx=s.fx;lz=s.fz;near3d(lx,lz);s.poolsNew=true}
 s.fx=lx;s.fz=lz;s.treeR=treeR;s.gx=P.x+sx*E.Q.grassR*.55;s.gz=P.z+sz*E.Q.grassR*.55;s.px=P.x;s.py=P.y;s.pz=P.z;s.time=clock;s.eye=eye;s.at=at;s.fov=tall&&camMode===4?Math.min(86,fov*1.25):vw/vh>2.6?fov*.8:fov;s.up=up;s.near=near0;s.cars=cars;s.pools=pools;s.props=props.filter(p=>p.on);s.glows=glows.filter(g=>g.on&&g.a>0);s.skid=skid;s.parts=parts;s.jump=jump;for(const c of cars){c.me=c===P.m;c.inside=c.me&&c.inView}headlights();E.render(s,vw,vh,[vx,vy,vw,vh]);jump=false}
let hud={};
function loop(t){requestAnimationFrame(loop);const raw=t-last;last=t;if(raw<1)return;perf.fps=perf.fps?perf.fps*.95+1000/raw*.05:60;adapt(raw);frame(clamp(raw/1000,.001,.05))}
if(!CARS[save.car]||CARS[save.car].need>starCount())save.car=0;const later=save.car;if(!have(CARS[save.car]))save.car=0;
size();setSky();setCar(save.car);place(ring,ring.n-20,1);traffic();listCars();
if(hot&&hot.x!==undefined){Object.assign(P,{x:hot.x,z:hot.z,h:hot.h,y:ground(hot.x,hot.z)});hour=hot.hour;if(hot.live){$('title').hidden=true;$('hud').hidden=false;mode='drive'}}
$('bmenu').onclick=()=>openMenu('events');
window.saltwind={get P(){return P},K,K2,startDuel,endSplit,swap,get duel(){return duel},get split(){return split},pl,ramps,decor:D.decor,greet,showDuo:listDuo,EV,lans,roads,frame,begin,rails,cars,save,roadAt,ground,E,perf,adapt,setCar,place,CARS,setTier,D,setMode(m){mode=m;$('title').hidden=true;$('hud').hidden=false},set camMode(v){camMode=v},VIEWS,fetchCar,openMenu,setTab,stepCar,ready:()=>CARS.every(have),get race(){return race},get mode(){return mode},set hour(v){hour=v;jump=true}};
$('bview').textContent='View: '+VIEWS[camMode];if(later!==save.car)setCar(later);(async()=>{for(const i of RANK)await fetchCar(CARS[i])})();
$('load').hidden=true;const b=$('start');b.disabled=false;b.textContent='Drive';if(!window.noLoop)requestAnimationFrame(loop);
}
function guess(gl){let n='';try{const x=gl.getExtension('WEBGL_debug_renderer_info');n=gl.getParameter(x?x.UNMASKED_RENDERER_WEBGL:7937)}catch(e){}
 if(/swiftshader|llvmpipe|basic render|software/i.test(n))return 0;if(LOW)return/apple gpu|adreno.*[78]\d\d|mali-g[67]|immortalis|xclipse/i.test(n)?1:0;if(/(hd|uhd) graphics|gma|radeon(\(tm\))? (hd|r[2-5])|vega 3|geforce (g?t ?)?[2-7]\d\d|mali|adreno|videocore/i.test(n))return 1;if(/rtx|radeon rx [6-9]\d{3}|arc.* [ab]\d{3}|apple m\d (pro|max|ultra)/i.test(n))return 3;return 2}
const boot=async hot=>{const E=createEngine($('view'));if(!E){$('intro').style.display='block';$('intro').textContent='This game needs WebGL 2, and the browser would not start it. Turn on hardware acceleration and reload.';$('start').textContent='Cannot start';return}
 $('view').addEventListener('webglcontextlost',e=>{e.preventDefault();location.reload()});
 const okT=v=>Number.isInteger(v)&&v>=0&&v<TIERS.length;if(!okT(save.q))save.q=-1;if(!okT(save.auto))delete save.auto;
 try{const t=window.forceTier??(save.q>=0?save.q:save.auto??guess(E.gl)),d=await loadAll(t);$('start').textContent='Building the island';await new Promise(r=>setTimeout(r,40));start(hot,E,d,t)}
 catch(e){console.error(e);$('intro').style.display='block';$('intro').textContent='The game files did not load. Check your connection and reload.';$('start').textContent='Could not load'}};
boot({});
