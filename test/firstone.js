'use strict';
/* Rule tests for the Individual First 1 Unlock System (every player has their own hasRolledFirstOne).
   Loads the real js/config.js, board.js, rules.js in a vm (same as the server).  Run: node test/firstone.js */
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const J = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
function mkCtx() {
  const timers = [];
  const sb = { document: { querySelector: () => ({ value: '', textContent: '', style: {}, classList: { add() {}, remove() {}, toggle() {} } }), querySelectorAll: () => [] }, localStorage: { getItem: () => null, setItem() {} }, setTimeout: () => 0, clearTimeout: () => 0 };
  const c = vm.createContext(sb);
  vm.runInContext(J('config.js'), c); sb.setTimeout = f => { timers.push(f); return timers.length; }; sb.clearTimeout = () => {};
  vm.runInContext(J('board.js'), c);
  vm.runInContext('let LOCK=false,BUD=0;const MEMO=new Map();function draw(){}function push(){}', c);
  vm.runInContext(J('rules.js'), c);
  vm.runInContext("drive=function(){};M='online';", c);
  return { run: x => vm.runInContext(x, c), flush() { while (timers.length) timers.shift()(); } };
}
const PAIR = { 1: [0, 1], 2: [1, 1], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3], 12: [0, 0] };
const roll = (x, v) => { x.run(`applyThrow(${PAIR[v][0]},${PAIR[v][1]})`); x.flush(); };
/* team games: players alternate Red, Blue, Red, Blue, ... (A,B,C,D,E,F) */
function game(size, coins = 4) {
  const x = mkCtx(), names = 'ABCDEF'.slice(0, size).split('');
  x.run(`mk(${JSON.stringify(names.map((n, i) => ({ name: n, uid: 'u' + n, team: i % 2 })))},${coins},[${names.map((_, i) => i)}])`);
  return x;
}
const flags = x => JSON.parse(x.run('JSON.stringify(S.pl.map(p=>p.hasRolledFirstOne))'));
const active = x => x.run('act().name'), pool = x => x.run('JSON.stringify(S.pool)'), phase = x => x.run('S.phase');
let pass = 0; const T = (name, f) => { try { f(); pass++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '\n    ', e.message); process.exitCode = 1; } };

for (const size of [2, 4, 6]) {
  T(`[${size} players] every player starts locked`, () => { assert.deepStrictEqual(flags(game(size)), Array(size).fill(false)) });
  T(`[${size} players] A throws 1 -> only A unlocks (teammates and opponents stay locked)`, () => {
    const x = game(size); roll(x, 1);
    assert.deepStrictEqual(flags(x), [true, ...Array(size - 1).fill(false)]);
  });
  T(`[${size} players] 12, 6, 5 before the 1: extra throws continue, nothing becomes a movement value`, () => {
    const x = game(size);
    for (const v of [12, 6, 5]) { roll(x, v); assert.strictEqual(active(x), 'A'); assert.strictEqual(phase(x), 'throw'); assert.strictEqual(pool(x), '[]'); assert.strictEqual(flags(x)[0], false); }
    assert.strictEqual(x.run('S.dn'), 5);
  });
  T(`[${size} players] 2, 3 and 4 before the first 1 are not valid: nothing moves, turn passes`, () => {
    for (const v of [2, 3, 4]) { const x = game(size); roll(x, v); assert.strictEqual(pool(x), '[]'); assert.strictEqual(x.run('S.t[0].every(k=>k==0)'), true); assert.strictEqual(active(x), 'B'); assert.deepStrictEqual(flags(x), Array(size).fill(false)); }
  });
  T(`[${size} players] 12,6,5,1,3 -> after the 1 the later value is kept and usable (1 first brings a coin out, then the 3 moves it)`, () => {
    const x = game(size); for (const v of [12, 6, 5, 1]) roll(x, v);
    assert.strictEqual(flags(x)[0], true); assert.strictEqual(phase(x), 'throw'); assert.strictEqual(pool(x), '[1]');
    roll(x, 3); assert.strictEqual(pool(x), '[1,3]'); assert.strictEqual(phase(x), 'move');
    assert.strictEqual(x.run('legal(0,3).length'), 0, '3 cannot be played while the 1 is unused');
    x.run('mv(0,1)'); assert.strictEqual(pool(x), '[3]'); assert.strictEqual(x.run('legal(0,3).length'), 1); x.run('mv(0,3)');
    assert.strictEqual(x.run('S.t[0][0]'), 4); assert.strictEqual(active(x), 'B');
  });
}

T('[4 players] A unlocked (coin out); teammate C is still locked: C\'s 5 only gives an extra throw, 2/3/4 pass the turn', () => {
  const x = game(4); roll(x, 1); roll(x, 4); x.run('mv(0,1)'); x.run('mv(0,4)');           // A: the 1 brings a coin out, the 4 moves it; the turn passes
  assert.strictEqual(active(x), 'B'); assert.strictEqual(x.run('S.t[0][0]'), 5);
  x.run('endTurn()'); assert.strictEqual(active(x), 'C'); assert.deepStrictEqual(flags(x), [true, false, false, false]);
  roll(x, 5); assert.strictEqual(pool(x), '[]'); assert.strictEqual(active(x), 'C'); assert.strictEqual(phase(x), 'throw');
  assert.strictEqual(x.run('S.t[0].filter(k=>k==0).length'), 3, 'a teammate\'s unlock does not let C\'s 5 bring a coin out');
  roll(x, 3); assert.strictEqual(pool(x), '[]'); assert.strictEqual(active(x), 'D'); assert.strictEqual(flags(x)[2], false);
});
T('[4 players] C later throws their OWN first 1 and unlocks independently; A stays unlocked', () => {
  const x = game(4); roll(x, 1); roll(x, 4); x.run('mv(0,1)'); x.run('mv(0,4)');   // A unlocked, the turn passed to B
  roll(x, 2); assert.strictEqual(active(x), 'C');                                       // B has no 1: turn passes to C
  assert.deepStrictEqual(flags(x), [true, false, false, false]);
  roll(x, 1); assert.deepStrictEqual(flags(x), [true, false, true, false]);               // C unlocks by their own 1
  roll(x, 5); assert.strictEqual(pool(x), '[1,5]', 'now C\'s values are kept');
});
T('[4 players] the opponents\' unlock states are completely independent', () => {
  const x = game(4); roll(x, 2); assert.strictEqual(active(x), 'B'); roll(x, 1);        // B unlocks
  assert.deepStrictEqual(flags(x), [false, true, false, false]);
  x.run('mv(0,1)'); x.run('S.phase="throw";S.pool=[];endTurn()');
  assert.deepStrictEqual(flags(x), [false, true, false, false], 'B\'s unlock changes nobody else');
});
T('[6 players] six independent flags: one 1 per player, nobody else changes', () => {
  const x = game(6); const expect = Array(6).fill(false);
  for (let i = 0; i < 6; i++) {
    assert.strictEqual(x.run('S.tp'), i);
    roll(x, 1); expect[i] = true; assert.deepStrictEqual(flags(x), expect.slice());
    x.run('S.pool=[];S.phase="throw";endTurn()');
  }
});
T('[6 players] turn order alternates Red, Blue, Red, Blue, Red, Blue', () => {
  const x = game(6), seq = [];
  for (let i = 0; i < 12; i++) { seq.push(x.run('act().name+S.turn')); x.run('endTurn()'); }
  assert.deepStrictEqual(seq, ['A0', 'B1', 'C0', 'D1', 'E0', 'F1', 'A0', 'B1', 'C0', 'D1', 'E0', 'F1']);
});
T('[4 players] who may move coins online: the thrower and teammates who have their OWN first 1 (locked teammates and opponents may not)', () => {
  const x = game(4); roll(x, 1);                                                    // A unlocked, move/throw phase on Red
  const may = id => x.run(`ME='${id}';human()`);
  assert.strictEqual(may('uA'), true); assert.strictEqual(may('uC'), false, 'C has not thrown their own 1'); assert.strictEqual(may('uB'), false); assert.strictEqual(may('uD'), false);
  x.run('S.pl[2].hasRolledFirstOne=true');                                          // C gets their own 1 -> may take part in the team\'s decisions
  assert.strictEqual(may('uC'), true); assert.strictEqual(may('uB'), false);
  x.run("ME='uZ'"); assert.strictEqual(x.run('human()'), false, 'a spectator (not in S.pl) never moves');
  assert.strictEqual(x.run("ME='uZ';canAct()"), false);
});
T('unlock status is part of the broadcast state: it survives a JSON round trip (reconnect / state resend)', () => {
  const x = game(6); roll(x, 1); x.run('S.pool=[];S.phase="throw";endTurn()'); roll(x, 12); roll(x, 1);
  const before = flags(x); const copy = JSON.parse(x.run('JSON.stringify(S)')); assert.deepStrictEqual(copy.pl.map(p => p.hasRolledFirstOne), before);
  assert.deepStrictEqual(copy.pl.map(p => p.uid), ['uA', 'uB', 'uC', 'uD', 'uE', 'uF'], 'players are identified by unique uid');
  assert.strictEqual(new Set(copy.pl.map(p => p.uid)).size, 6);
});
T('a new match resets every unlock state (mk)', () => {
  const x = game(4); roll(x, 1); assert.strictEqual(flags(x)[0], true);
  x.run("mk(S.pl.map(p=>({name:p.name,uid:p.uid,team:p.team})),4,S.order)"); assert.deepStrictEqual(flags(x), [false, false, false, false]);
  x.run("const old=S.pl;S.pl[0].hasRolledFirstOne=true;mk(old,4,S.order)"); assert.deepStrictEqual(flags(x), [false, false, false, false], 'mk also clears flags on reused player objects');
});
T('2-player game behaves as before: 5 before the 1 is only an extra throw; after the 1 a 5 can bring another coin out or move', () => {
  const x = game(2); roll(x, 5); assert.strictEqual(pool(x), '[]'); assert.strictEqual(x.run('S.t[0].every(k=>k==0)'), true);
  roll(x, 1); roll(x, 5); assert.strictEqual(pool(x), '[1,5]');
  x.run('mv(0,1)'); assert.strictEqual(pool(x), '[5]'); assert.strictEqual(x.run('legal(0,5).length'), 2, 'the 5 can move the coin on the board or bring a second coin out');
});
console.log(pass + ' passed');
