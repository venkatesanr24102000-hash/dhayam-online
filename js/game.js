/* Menus, setup screens and starting/leaving a game */
/* setup & flow */
/* coins per player: 1..12 with minus / plus buttons (fn gets the new value; the screen is NOT rebuilt so typed names stay) */
function chips(el,cur,fn){const lo=1,hi=12;let v=Math.min(hi,Math.max(lo,cur));
 const draw2=()=>{$(el).innerHTML=`<button class="stp" aria-label="Fewer coins" ${v<=lo?'disabled':''}><svg class="ic"><use href="#i-minus"/></svg></button><div class="cnt"><b>${v}</b><span>${v==1?'coin':'coins'}</span></div><button class="stp" aria-label="More coins" ${v>=hi?'disabled':''}><svg class="ic"><use href="#i-plus"/></svg></button>`;
  const [m,pl]=$(el).querySelectorAll('.stp');m.onclick=()=>{if(v>lo){v--;fn(v);draw2()}};pl.onclick=()=>{if(v<hi){v++;fn(v);draw2()}}};draw2()}
function setup(m){M=m;const nm=myName();$('#sut').textContent=m=='cpu'?'Play vs Computer':'Pass & Play';chips('#np',N,v=>{N=v});
 $('#nms').innerHTML=[0,1].map(i=>`<div style="display:flex;gap:8px;align-items:center"><b style="width:20px;height:20px;border-radius:50%;background:${COL[i]};border:2px solid #fff;flex:none"></b><input style="width:100%" id="n${i}" maxlength="12" value="${i==0?nm:(m=='cpu'?'Computer':'Player 2')}" ${m=='cpu'&&i?'disabled':''}></div>`).join('');go('su')}
function startLocal(){cfg={M,N};mk([0,1].map(i=>({name:$('#n'+i).value.trim()||NM[i],cpu:M=='cpu'&&i==1,team:i})),N);begin()}
function again(){M=cfg.M;mk(S.pl.map(p=>({name:p.name,cpu:p.cpu,team:p.team})),cfg.N);begin()}
function begin(){inGame=true;if(!$('#d0 .pr'))buildDice();lastEv=S.ev?S.ev.id:0;lastMv=S.mv?S.mv.id:0;LOCK=false;ANIM=null;clearTimeout(OT);buildBoard();go('gm');draw();drive()}
function leave(){if(M=='online'&&ROOM)leaveRoom();clearTimeout(T);clearTimeout(OT);inGame=false;if(UNSUB){UNSUB();UNSUB=null}ROOM=null;S=null;rolling=false;go('hm')}
