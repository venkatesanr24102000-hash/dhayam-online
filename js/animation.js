/* Coin walking, capture animation (sword sound, blood splash, ghost flies home), dice rolling animation + sound */
let LOCK=false,ANIM=null,lastEv=0,lastMv=0,BUD=0;const MEMO=new Map();
document.addEventListener('pointerdown',()=>{['#sword','#ghost','#dsnd'].forEach(id=>{const a=$(id);a.muted=true;a.play().then(()=>{a.pause();a.currentTime=0;a.muted=false}).catch(()=>{a.muted=false})})},{once:true});
/* Smooth movement: the coin glides along the whole path in ONE continuous motion (rounded corners, soft start and stop,
   one gentle lift for the whole move) instead of hopping square by square. Display only - game state is untouched. */
function stk(p,i,k,arr){const q0=pos(p,k,i),key=q0[0]+','+q0[1];let n=0;for(let pp=0;pp<2;pp++)for(let j=0;j<arr[pp].length;j++){if(pp==p&&j==i)return n;const q=pos(pp,arr[pp][j],j);if(q[0]+','+q[1]==key)n++}return n}
function walk(m){const ev=S.ev&&S.ev.id>lastEv?S.ev.c.filter(c=>!(c[0]==m.p&&c[1]==m.i)):[],ST=m.to-m.from,
 me={p:m.p,i:m.i,k:m.from,fr:0,hop:0,jx:0,jy:0,sc:1,px:null,py:0,pr:1,so:0},t0=performance.now();
 ANIM=[me,...ev.map(([p,i,k])=>({p,i,k,jx:0,jy:0,sc:1}))];LOCK=true;
 if(ST<=0){ANIM=null;LOCK=false;draw();drive();return}
 const P=[];for(let k=m.from;k<=m.to;k++)P.push(pos(m.p,k,m.i));
 const L=[0];for(let j=0;j<ST;j++)L.push(L[j]+Math.hypot(P[j+1][0]-P[j][0],P[j+1][1]-P[j][1]));const TL=L[ST]||1;
 const arr=S.t.map(t=>t.slice());ev.forEach(([p,i,k])=>{arr[p][i]=k});arr[m.p][m.i]=m.from;const so0=stk(m.p,m.i,m.from,arr);arr[m.p][m.i]=m.to;const so1=stk(m.p,m.i,m.to,arr);
 const D=Math.min(2000,Math.max(500,ST*150+280)),SET=170,H=Math.min(26,12+ST*2.2),A=.18,B=.22,V=1/(1-(A+B)/2);
 /* trapezoid speed profile: ease in, cruise, ease out (continuous speed, no stops between squares) */
 const prof=u=>u<A?V*u*u/(2*A):u<1-B?V*(A/2+(u-A)):1-V*(1-u)*(1-u)/(2*B);
 const cr=(a,b,c,d,t)=>.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
 function f(now){const e=now-t0;if(e>=D+SET){ANIM=null;LOCK=false;draw();drive();return}
  const u=Math.min(1,e/D),sp=prof(u),d=sp*TL;let j=0;while(j<ST-1&&L[j+1]<d)j++;
  const fl=Math.min(1,Math.max(0,(d-L[j])/((L[j+1]-L[j])||1))),p0=P[Math.max(0,j-1)],p1=P[j],p2=P[j+1],p3=P[Math.min(ST,j+2)];
  me.px=cr(p0[0],p1[0],p2[0],p3[0],fl);me.py=cr(p0[1],p1[1],p2[1],p3[1],fl);me.pr=p1[2]+(p2[2]-p1[2])*fl;
  me.k=m.from+Math.min(ST,Math.round(sp*ST));me.so=so0+(so1-so0)*sp;
  if(e<D){const r=Math.min(1,u/.15),sm=r*r*(3-2*r);me.hop=H*Math.sin(Math.PI*u);me.sc=1+.15*sm+.08*Math.sin(Math.PI*u)}
  else{const w=(e-D)/SET;me.hop=0;me.sc=1+.15*(1-w)*(1-w)}
  draw();requestAnimationFrame(f)}
 requestAnimationFrame(f)}
function playEv(){if(!S||LOCK)return;if(S.mv&&S.mv.id>lastMv){lastMv=S.mv.id;return walk(S.mv)}capEv()}
/* ===== Capture sequence (display only - the game state already has the coin back in its base) =====
   1. sword sound + blood splash on the square (fades away by itself in 2.6 s)
   2. the captured coin turns into a ghost
   3. the ghost floats back along the SAME path in reverse, to its own base circle; the ghost sound plays only during this flight
   4. in the circle the sound stops and the ghost turns back into a coin of its own colour (red stays red, blue stays blue) */
const HIT=120,TS=640,REFORM=520,GHV=.9;
function capEv(){if(!S||!S.ev||S.ev.id<=lastEv)return;lastEv=S.ev.id;
 const items=S.ev.c.map(([p,i,k])=>({p,i,k,k0:k,kf:k,fr:0,jx:0,jy:0,gh:0,rg:0,mw:0,D:Math.min(6000,Math.max(2000,k*105+1400))})),sw=$('#sword'),gs=$('#ghost'),
  TE=TS+Math.max(...items.map(it=>it.D)),END=TE+REFORM+120,t0=performance.now();let hit=false,gOn=false;
 LOCK=true;ANIM=items;
 try{sw.currentTime=0;sw.volume=1;const pr=sw.play();if(pr)pr.catch(()=>{})}catch(e){}
 const ss=u=>{u=Math.min(1,Math.max(0,u));return u*u*(3-2*u)};
 function f(now){const e=now-t0;
  if(!hit&&e>=HIT){hit=true;const seen={};items.forEach(it=>{const q=pos(it.p,it.k0,it.i),key=q[0]+','+q[1];if(!seen[key]){seen[key]=1;splash(q[0],q[1])}})}
  if(!gOn&&e>=TS){gOn=true;try{gs.currentTime=0;gs.volume=GHV;const pr=gs.play();if(pr)pr.catch(()=>{})}catch(x){}}
  /* the ghost sound belongs to the flight: it fades out and stops as the last ghost reaches its circle */
  if(gOn&&e>=TE){const v=Math.max(0,1-(e-TE)/160);try{gs.volume=GHV*v;if(v<=0&&!gs.paused)gs.pause()}catch(x){}}
  items.forEach(it=>{const te=TS+it.D;
   if(e<HIT){it.gh=0;it.jx=it.jy=0}
   else if(e<TS){const m=ss((e-HIT)/(TS-HIT-120));it.gh=m;it.jx=(1-m)*(Math.random()-.5)*10;it.jy=-14*m}                  /* coin shudders, turns into a ghost and lifts */
   else if(e<te){const u=(e-TS)/it.D,s=.5-.5*Math.cos(Math.PI*u);it.gh=1;it.kf=it.k0*(1-s);it.jx=Math.sin(e/170)*4;it.jy=-14+Math.sin(e/230)*4;it.mw=.5+.5*Math.sin(e/110)}   /* same path, backwards */
   else{const m=ss((e-te)/REFORM);it.kf=0;it.gh=1-m;it.rg=m>0&&m<1?m:0;it.jx=0;it.jy=-14*(1-m)}                                  /* back in the circle: ghost turns into a coin */
   it.k=Math.floor(it.kf);it.fr=it.kf-it.k});
  draw();
  if(e<END)requestAnimationFrame(f);else{ANIM=null;LOCK=false;try{gs.pause();gs.volume=GHV}catch(x){}draw();drive()}}
 requestAnimationFrame(f)}
const FACE=['assets/images/dice_0.png','assets/images/dice_1.png','assets/images/dice_2.png','assets/images/dice_3.png'];
let DC=[0,0],HELD=null,ROLLT=-1;
function buildDice(){[0,1].forEach(i=>{$('#d'+i).innerHTML='<div class="pr">'+[0,1,2,3].map(n=>`<div class="fc" style="background-image:url(${FACE[n]});transform:rotateX(${n*90}deg) translateZ(14px)"></div>`).join('')+'</div>'})}
function face(el,n){if(rolling)return;if(HELD&&M=='online')n=HELD[+el.id.slice(1)];const pr=el.querySelector('.pr');if(!pr)return;const i=+el.id.slice(1),g=-(n||0)*90-360*DC[i];ANG[i]=g;el.style.opacity=n==null?.45:1;pr.style.transform='rotateX('+g+'deg)'}
const DENV=[0.01,0.01,0.01,0.01,0.01,0.01,0.01,0.01,0.01,0.01,0.01,0.01,0.01,0.01,0.01,0.02,0.08,0.18,0.20,0.66,0.80,1.00,0.67,0.66,0.69,0.61,0.62,0.65,0.76,0.63,0.50,0.36,0.39,0.50,0.56,0.44,0.18,0.04,0.01,0.01],DENVS=[0.02,0.01,0.01,0.01,0.01,0.01,0.01,0.01,0.01,0.01,0.01,0.01,0.01,0.04,0.08,0.10,0.32,0.42,0.52,0.60,0.70,0.81,0.83,0.89,1.00,0.87,0.81,0.79,0.74,0.70,0.71,0.72,0.63,0.50,0.41,0.36,0.29,0.15,0.06,0.00],DDUR=0.580,ANG=[0,0];let DCUM=[0];DENV.forEach(v=>DCUM.push(DCUM[DCUM.length-1]+v+.06));
function dAt(A,x){const m=A.length,z=Math.min(1,Math.max(0,x))*m,i=Math.min(m-1,z|0),j=Math.min(m-1,i+1);return A[i]+(A[j]-A[i])*(z-i)}
function dCum(x){const m=DENV.length,z=Math.min(1,Math.max(0,x))*m,i=Math.min(m-1,z|0);return DCUM[i]+(DCUM[i+1]-DCUM[i])*(z-i)}
function rollSync(to,done){const q=$('#dsnd'),els=[$('#d0'),$('#d1')],prs=els.map(e=>e.querySelector('.pr')),from=ANG.slice(),w0=performance.now();let T0=null,p=0,lift=0,stopped=false;
 const begin=()=>{if(T0===null)T0=performance.now()};
 try{q.muted=false;q.volume=1;q.onplaying=begin;q.onended=()=>{stopped=true};q.currentTime=0;const pr=q.play();if(pr)pr.catch(()=>{})}catch(e){}
 function f(){const now=performance.now();
  if(T0===null){if(now-w0>250)begin();else{requestAnimationFrame(f);return}}
  const el=Math.max(0,(now-T0)/1000),x=Math.min(1,el/DDUR);
  if(q.ended||el>DDUR+.12)stopped=true;
  let tl=0;
  if(!stopped){const u=x*x*(3-2*x);p=Math.max(p,1-Math.pow(1-u,3));const s=x<.7?Math.sin(Math.PI*x/.7):0.2*Math.sin(Math.PI*(x-.7)/.3);tl=(x<.7?30:30)*s*s*(x<.7?1:1)}else{p+=(1-p)*.22}
  lift=stopped?lift*.75:tl;
  els.forEach((e,i)=>{prs[i].style.transform='rotateX('+(from[i]+(to[i]-from[i])*p)+'deg)';e.style.transform='translateY('+(-lift*(i?.85:1))+'px)'});
  if(p>.998&&lift<.4&&(stopped||x>=1)){els.forEach((e,i)=>{prs[i].style.transform='rotateX('+to[i]+'deg)';e.style.transform='';ANG[i]=to[i]});done();return}
  requestAnimationFrame(f)}
 requestAnimationFrame(f)}
