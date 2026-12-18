/* Drawing the players bar, coins, dice values and the win screen */
/* render */
function draw(){if(!S||!$('#cn'))return;playEv();const cur=act();
 $('#pl').innerHTML=S.seats.map((s,i)=>{const ap=act();return `<div class="pc ${i==S.turn&&!S.over?'t':''}"><b style="background:${COL[i]}"></b><span>${S.pl.filter(p=>p.team==i).map(p=>p.name+(p.gone?' (left)':'')+(p.hasRolledFirstOne?'':' 🔒')).join(' & ')} – ${S.t[i].filter(x=>x==80).length}/${S.n}</span></div>`}).join('');
 const mine=S.phase=='move'&&human(),v=S.pool[sel],cnt={};let h='',hg='';
 [0,1].forEach(p=>S.t[p].forEach((k,i)=>{const an=ANIM&&ANIM.find(a=>a.p==p&&a.i==i);if(an&&an.gh!=null){hg+=ghostSVG(p,an);return}const fr=an&&an.fr||0,q=pos(p,an?an.k:k,i),q2=fr?pos(p,an.k+1,i):q,fl=an&&an.px!=null,x=(fl?an.px:q[0]+(q2[0]-q[0])*fr)+(an?an.jx:0),y=(fl?an.py:q[1]+(q2[1]-q[1])*fr)+(an?an.jy-(an.hop||0):0),r=(fl?an.pr:q[2]+(q2[2]-q[2])*fr)*(an?(an.sc||1.25):1),key=q[0]+','+q[1],n=fl?1+an.so:(cnt[key]=(cnt[key]||0)+1);
  const first=k!=0||S.t[p].indexOf(0)==i,m=mine&&p==S.turn&&v!=null&&first&&ok(p,i,v);
  {const cx=x+(n-1)*7,cy=y-(n-1)*7,cl=m||(mine&&p==S.turn);h+=`<circle ${cl?`data-p="${p}" data-i="${i}"`:''} class="${m?'m':''}" cx="${cx}" cy="${cy}" r="${r}" fill="url(#g${p})" stroke="${m||an?'#fff':p?'#0d3c80':'#6a0f0f'}" stroke-width="${m?6:4}" style="${cl?'cursor:pointer':''}"/><ellipse cx="${cx-r*.3}" cy="${cy-r*.38}" rx="${r*.3}" ry="${r*.17}" fill="#fff" opacity=".65" pointer-events="none"/>`}}));
 $('#cn').innerHTML=h+hg;
 [0,1].forEach(i=>face($('#d'+i),S.dice[i]));
 const hb=S.t[S.turn].includes(0)&&S.pool.includes(1);
 $('#pool').innerHTML=S.pool.map((x,i)=>`<div class="pv tm${S.turn} ${i==sel&&S.phase=='move'?'on':''} ${S.phase=='move'&&!hb&&!legal(S.turn,x).length?'iv':''}" data-i="${i}">${x}</div>`).join('');
 document.querySelectorAll('.pv').forEach(e=>e.onclick=()=>{sel=+e.dataset.i;draw()});
 const you=human(),th=thrower();
 $('#st').textContent=S.over?'Game over!':LOCK?'💥 Captured! The ghost is flying home…':S.phase=='throw'?(th?(S.bt?'💥 Capture bonus! Throw again':S.dn?S.dn+' only gives another throw — you need your own first 1':S.pool.length?'Extra throw! Tap the sticks':cur.hasRolledFirstOne?'Your turn — tap the sticks':'Your turn — you need your own first 1 🔒'):cur.name+' is throwing…'):S.phase=='skip'?(!cur.hasRolledFirstOne?'No first 1 yet — turn passes':S.aon?'No complete legal move — turn passes':'No legal move — turn passes'):(you?(S.t[S.turn].includes(0)&&S.pool.includes(1)?'You have a 1 — bring a coin out first':'Choose a value, then tap a coin'):cur.name+' is moving…');
 if(!S.over&&!LOCK){const who=you||isSpec?'':cur.name+': ';
  if(S.fm&&S.phase=='move')$('#st').textContent=you?'Final coins on 56 — tap one to finish. Turn then passes':cur.name+' is finishing…';
  else if(S.fm&&S.phase=='skip')$('#st').textContent=S.iv+' is not a 1 — invalid, discarded. Turn passes';
  else if(S.iv&&S.phase=='skip')$('#st').textContent=S.iv+' can\'t be used by any coin — discarded. Turn passes';
  else if(S.iv&&S.phase=='throw')$('#st').textContent=S.iv+' can\'t be used by any coin — discarded'+(th?'. Throw again':'')}
 if(isSpec)$('#st').textContent='👁 Spectating — '+$('#st').textContent;
 $('#st').style.color=cur.cpu||true?(S.turn?'#14337c':'#a01414'):'#fff'}
function showWin(){$('#wt').textContent=S.seats[S.win].name+' wins!';const o=[S.win,1-S.win];
 $('#rks').innerHTML=o.map((k,i)=>`<div class="rk"><span class="md">${i?'2nd':'1st'}</span><b style="background:${COL[k]}"></b>${S.seats[k].name} — ${S.t[k].filter(x=>x==80).length}/${S.n} home</div>`).join('');
 $('#pa').style.display=M=='online'?'none':'';go('wn')}

/* ===== Capture effects: ghost drawing and blood splash (display only) ===== */
const GT=['#ff6b6b','#5aa7ff'];
/* position along the path at a fractional square number kf (squares are interpolated in a straight line) */
function pk(p,kf,i){const k=Math.min(79,Math.max(0,Math.floor(kf))),f=kf-k,a=pos(p,k,i);if(f<=0)return a;const b=pos(p,k+1,i);return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f]}
/* an.gh = how much of the captured coin is a ghost (0 = coin, 1 = ghost); an.rg = ring flash while the ghost turns back into a coin */
function ghostSVG(p,an){const q=pk(p,an.kf,an.i),gh=an.gh,r=q[2],x=q[0]+an.jx,y=q[1]+an.jy,u=r*1.1;let s='';
 if(an.kf<an.k0||gh>0)for(let j=5;j>=1;j--){const t=pk(p,Math.min(an.k0,an.kf+j*.6),an.i);s+=`<circle cx="${t[0]}" cy="${t[1]-12*gh}" r="${r*(1-j*.12)}" fill="${GT[p]}" opacity="${(.2*gh*(1-j/6)).toFixed(3)}"/>`}
 s+=`<ellipse cx="${q[0]}" cy="${q[1]+r*.85}" rx="${r*.8*(1-.15*gh)}" ry="${r*.24}" fill="#000" opacity="${(.3*gh).toFixed(3)}"/>`;
 if(gh<1)s+=`<g opacity="${(1-gh).toFixed(3)}"><circle cx="${x}" cy="${y}" r="${r}" fill="url(#g${p})" stroke="#fff" stroke-width="4"/><ellipse cx="${x-r*.3}" cy="${y-r*.38}" rx="${r*.3}" ry="${r*.17}" fill="#fff" opacity=".65"/></g>`;
 if(gh>0)s+=`<g transform="translate(${x} ${y-r*.15}) scale(${(.75+.25*gh).toFixed(3)})" opacity="${gh.toFixed(3)}" filter="url(#gl)"><path d="M${-.95*u},${.9*u}L${-.95*u},${-.2*u}C${-.95*u},${-1.5*u} ${.95*u},${-1.5*u} ${.95*u},${-.2*u}L${.95*u},${.9*u}Q${.63*u},${1.3*u} ${.32*u},${.9*u}Q0,${.5*u} ${-.32*u},${.9*u}Q${-.63*u},${1.3*u} ${-.95*u},${.9*u}Z" fill="url(#gw${p})" stroke="${GT[p]}" stroke-width="2.5" stroke-linejoin="round"/><ellipse cx="${-.33*u}" cy="${-.38*u}" rx="${.15*u}" ry="${.24*u}" fill="#1b1230"/><ellipse cx="${.33*u}" cy="${-.38*u}" rx="${.15*u}" ry="${.24*u}" fill="#1b1230"/><ellipse cx="0" cy="${.14*u}" rx="${(.13+.05*an.mw)*u}" ry="${(.17+.17*an.mw)*u}" fill="#1b1230"/></g>`;
 if(an.rg>0)s+=`<circle cx="${q[0]}" cy="${q[1]}" r="${r*(1+1.7*an.rg)}" fill="none" stroke="${COL[p]}" stroke-width="${(7*(1-an.rg)).toFixed(2)}" opacity="${(1-an.rg).toFixed(3)}"/>`;
 return s}
/* Blood splash: a blob, tapered streaks and drops around the square. Pops out in 0.17 s, stays 0.8 s, then fades away; gone after 2.6 s. */
let SPL=[],FXR=0;const FXHOLD=800,FXLIFE=2600;
function splash(x,y){const R=(a,b)=>a+Math.random()*(b-a),ang0=R(0,6.28);let s='';
 const N=12,pts=[];for(let j=0;j<N;j++){const a=j/N*6.283+ang0,rr=R(20,36);pts.push([Math.cos(a)*rr,Math.sin(a)*rr])}
 let d=`M${(pts[0][0]+pts[N-1][0])/2},${(pts[0][1]+pts[N-1][1])/2}`;for(let j=0;j<N;j++){const a=pts[j],b=pts[(j+1)%N];d+=`Q${a[0]},${a[1]} ${(a[0]+b[0])/2},${(a[1]+b[1])/2}`}
 s+=`<path d="${d}Z" fill="#8c0a10"/><path d="${d}Z" transform="scale(.62)" fill="#b8141c" opacity=".85"/>`;
 const ns=R(7,10)|0;for(let j=0;j<ns;j++){const a=ang0+j/ns*6.283+R(-.25,.25),L=R(46,98),w=R(4,8),c=Math.cos(a),sn=Math.sin(a),x0=c*14,y0=sn*14;
  s+=`<path d="M${x0-sn*w},${y0+c*w}L${c*L},${sn*L}L${x0+sn*w},${y0-c*w}Z" fill="#8c0a10"/><circle cx="${c*(L+R(4,10))}" cy="${sn*(L+R(4,10))}" r="${R(2.5,5.5)}" fill="#8c0a10"/>`}
 const nd=R(12,17)|0;for(let j=0;j<nd;j++){const a=R(0,6.283),L=R(40,108);s+=`<circle cx="${Math.cos(a)*L}" cy="${Math.sin(a)*L}" r="${R(2,8.5)}" fill="${Math.random()<.35?'#b8141c':'#8c0a10'}"/>`}
 SPL.push({x,y,t0:performance.now(),svg:s});if(!FXR)FXR=requestAnimationFrame(fxTick)}
function fxTick(now){const g=$('#fx');if(!g){SPL=[];FXR=0;return}
 SPL=SPL.filter(q=>now-q.t0<FXLIFE);
 g.innerHTML=SPL.map(q=>{const e=now-q.t0,pop=Math.min(1,e/170),sc=.3+.7*(1-Math.pow(1-pop,3)),f=Math.min(1,Math.max(0,(e-FXHOLD)/(FXLIFE-FXHOLD))),op=1-f*f*(3-2*f);return `<g transform="translate(${q.x.toFixed(1)} ${q.y.toFixed(1)}) scale(${sc.toFixed(3)})" opacity="${op.toFixed(3)}">${q.svg}</g>`}).join('');
 if(SPL.length)FXR=requestAnimationFrame(fxTick);else{FXR=0;g.innerHTML=''}}
