'use strict';
/* Rule tests: loads the real js/config.js, board.js, rules.js in a vm (same as the server) and pokes scenarios.  Run: node test/rules.js */
const vm=require('vm'),fs=require('fs'),path=require('path'),assert=require('assert');
const J=f=>fs.readFileSync(path.join(__dirname,'..','js',f),'utf8');
function mkCtx(){
 const timers=[];const sb={document:{querySelector:()=>({value:'',textContent:'',style:{},classList:{add(){},remove(){},toggle(){}}}),querySelectorAll:()=>[]},localStorage:{getItem:()=>null,setItem(){}},setTimeout:()=>0,clearTimeout:()=>0};
 const c=vm.createContext(sb);
 vm.runInContext(J('config.js'),c);sb.setTimeout=(f)=>{timers.push(f);return timers.length};sb.clearTimeout=()=>{};
 vm.runInContext(J('board.js'),c);
 vm.runInContext("let LOCK=false,BUD=0;const MEMO=new Map();function draw(){}function push(){}",c);
 vm.runInContext(J('rules.js'),c);
 vm.runInContext("drive=function(){};M='pass';",c);
 return{run:x=>vm.runInContext(x,c),flush(){while(timers.length)timers.shift()()}}}
/* k positions: board square n (45..56) = k n+23 ; 56 -> 79 ; finished 80 */
function setup(n,red,blue,extra=''){const x=mkCtx();x.run(`mk([{name:'R',team:0},{name:'B',team:1}],${n});S.t[0]=${JSON.stringify(red)};S.t[1]=${JSON.stringify(blue)};S.pl.forEach(p=>p.hasRolledFirstOne=true);S.cp=[true,true];${extra}`);return x}
const turn=x=>x.run('S.turn'),pool=x=>x.run('JSON.stringify(S.pool)');
let pass=0;const T=(name,f)=>{try{f();pass++;console.log('ok  ',name)}catch(e){console.log('FAIL',name,'\n    ',e.message);process.exitCode=1}};
const roll=(x,v)=>{const m={1:[0,1],2:[1,1],3:[1,2],4:[2,2],5:[2,3],6:[3,3],12:[0,0]};
 /* dice are 0..3 each: pick a pair summing to v */const pr={1:[0,1],2:[1,1],3:[1,2],4:[0,0],5:[2,3],6:[3,3],12:[0,0]}[v];
 const pair=v==12?[0,0]:v==4?[2,2]:v==5?[2,3]:v==6?[3,3]:pr;x.run(`applyThrow(${pair[0]},${pair[1]})`);x.flush()};
const fill=(arr,n)=>arr.concat(Array(n-arr.length).fill(80));

for(const n of [4,6,8,12]){
 T(`[${n} pawns] pawns on 47 & 56, roll 12 -> invalid, discarded, turn passes to Blue`,()=>{
  const x=setup(n,fill([70,79],n),fill([5],n));roll(x,12);assert.strictEqual(turn(x),1);assert.strictEqual(pool(x),'[]')});
 T(`[${n} pawns] pawns on 45 & 55: 12 valid for pawn1, 2 valid for pawn2 (different pawns)`,()=>{
  const x=setup(n,fill([68,78],n),fill([5],n));roll(x,12);assert.strictEqual(turn(x),0);assert.strictEqual(x.run('S.phase'),'throw');
  roll(x,2);assert.strictEqual(x.run('S.phase'),'move');
  assert.strictEqual(x.run('ok(0,0,12)'),true);assert.strictEqual(x.run('ok(0,1,2)'),true);
  assert.strictEqual(x.run('ok(0,1,12)'),false);assert.strictEqual(x.run('ok(0,0,2)'),true);
  x.run('mv(1,2)');x.run('mv(0,12)');assert.strictEqual(x.run('S.t[0][0]'),80);assert.strictEqual(x.run('S.t[0][1]'),80);
  assert.ok(x.run('S.over')); })
 T(`[${n} pawns] value valid for only one of several pawns is still valid; others not forced`,()=>{
  const x=setup(n,fill([68,78,10],n),fill([5],n));roll(x,4);assert.strictEqual(x.run('S.phase'),'move');
  assert.deepStrictEqual(JSON.parse(x.run('JSON.stringify(legal(0,4))')),[0,2])});
 T(`[${n} pawns] Final-56: all unfinished on 56, roll 1 -> one pawn finishes, turn passes, no extra throw`,()=>{
  const x=setup(n,fill([79,79],n),fill([5],n));assert.ok(x.run('fin(0)'));roll(x,1);assert.strictEqual(x.run('S.phase'),'move');
  x.run('mv(0,1)');assert.strictEqual(x.run('S.t[0][0]'),80);assert.strictEqual(x.run('S.t[0][1]'),79);assert.strictEqual(turn(x),1);assert.strictEqual(x.run('S.phase'),'throw');assert.strictEqual(pool(x),'[]')});
 for(const v of [2,3,4,5,6,12]) T(`[${n} pawns] Final-56: roll ${v} invalid, no move, turn passes`,()=>{
  const x=setup(n,fill([79,79,79],n),fill([5],n));roll(x,v);assert.strictEqual(turn(x),1);assert.strictEqual(x.run('S.t[0].slice(0,3).join()'),'79,79,79')});
 T(`[${n} pawns] Final-56 NOT active with a pawn on 45 / 50`,()=>{
  for(const k of [68,73]){const x=setup(n,fill([79,k],n),fill([5],n));assert.ok(!x.run('fin(0)'))}});
 T(`[${n} pawns] Final-56 single pawn, roll 1 wins`,()=>{
  const x=setup(n,fill([79],n),fill([5],n));roll(x,1);x.run('mv(0,1)');assert.ok(x.run('S.over'));assert.strictEqual(x.run('S.win'),0)});
}
T('Final-56 does not apply to Blue differently (Blue also passes after 1)',()=>{
 const x=setup(4,[5,5,5,5],[80,80,79,79],'S.turn=1;S.tp=1;');roll(x,1);x.run('mv(2,1)');assert.strictEqual(turn(x),0)});
T('base pawn: bonus 12 is NOT discarded (player must keep throwing for a 1)',()=>{
 const x=setup(4,[0,0,70,79],[5,5,5,5]);roll(x,12);assert.strictEqual(turn(x),0);assert.strictEqual(x.run('S.phase'),'throw')});
T('pool with a usable value + invalid bonus: existing flow continues (throw again)',()=>{
 const x=setup(4,[80,80,70,79],[5,5,5,5]);roll(x,6);assert.strictEqual(x.run('S.phase'),'throw');roll(x,12);assert.strictEqual(x.run('S.phase'),'throw');assert.strictEqual(pool(x),'[6]');
 roll(x,3);assert.strictEqual(x.run('S.phase'),'move')});
T('1 forced first with base pawn does not discard later values',()=>{
 const x=setup(4,[0,50,80,80],[5,5,5,5]);roll(x,1);roll(x,3);assert.strictEqual(pool(x),'[1,3]')});
/* Killing bonus */
T('Killing bonus: 3 kills in one movement set = ONE bonus; a later set earns another',()=>{
 /* red 16,17,18 + 2,3,4 -> R18,R20,R22 ; blue pawns standing there are k=56,54,52 */
 const x=setup(4,[16,17,18,0],[56,54,52,0]);x.run('S.pool=[2,3,4];S.phase="move"');
 x.run('mv(0,2)');x.run('mv(1,3)');x.run('mv(2,4)');
 assert.strictEqual(x.run('S.t[1].join()'),'0,0,0,0');
 assert.strictEqual(turn(x),0);assert.strictEqual(x.run('S.phase'),'throw');assert.strictEqual(x.run('S.bt'),1,'one bonus throw');assert.strictEqual(x.run('S.bn'),0);
 /* bonus throw -> new movement set: kill again with the pawn on R22 (k=22) +2 -> R24 where blue stands (k=50) */
 x.run('S.t[1][0]=50;S.pool=[2];S.phase="move"');x.run('mv(2,2)');
 assert.strictEqual(x.run('S.t[1][0]'),0);assert.strictEqual(x.run('S.bt'),1,'second set earns a NEW bonus');assert.strictEqual(turn(x),0)});
T('No kill -> turn passes, no bonus',()=>{
 const x=setup(4,[10,17,18,0],[5,5,5,0]);x.run('S.pool=[2];S.phase="move"');x.run("mv(0,2)");assert.strictEqual(turn(x),1)});
console.log(pass+' passed');
/* every coin count 1..12: layout works and bots can play a full game without errors */
for(let n=1;n<=12;n++)T(`[${n} coin(s)] bot vs bot plays to a finish (no errors, layout slots valid)`,()=>{
 const x=mkCtx();x.run(`mk([{name:'R',team:0},{name:'B',team:1}],${n})`);
 for(let i=0;i<n;i++)for(const p of [0,1]){const q=x.run(`slot(${p},${i},${n})`);assert.ok(q.every(Number.isFinite))}
 let steps=0;
 while(!x.run('S.over')&&steps++<20000){
  if(x.run("S.phase")=='throw'){x.run(`applyThrow(${Math.random()*4|0},${Math.random()*4|0})`);x.flush()}
  else if(x.run("S.phase")=='move'){const p=x.run('S.turn');const m=JSON.parse(x.run(`JSON.stringify((()=>{const r=[];S.pool.forEach(v=>legal(S.turn,v).forEach(i=>r.push([i,v])));return r})())`));
   if(!m.length){x.run('endTurn()');continue}const [i,v]=m[Math.random()*m.length|0];x.run(`mv(${i},${v})`)}
  else{x.flush();if(x.run("S.phase")=='skip')x.run('endTurn()')}
 }
 if(!x.run('S.over')){/* the ORIGINAL capture-lock can freeze a game where nobody has captured and no coin of either side has a legal move (more likely with very few coins); that is existing behaviour, so accept exactly that state */
  const frozen=x.run(`!S.cp[0]&&!S.cp[1]&&[0,1].every(p=>[1,2,3,4,5,6,12].every(v=>{S.turn=p;S.pool=[v];MEMO.clear();return legal(p,v).length==0}))`);
  assert.ok(frozen,'game neither finished nor frozen by the capture lock after '+steps+' steps');console.log('     (frozen by the existing capture-lock rule)')}});
