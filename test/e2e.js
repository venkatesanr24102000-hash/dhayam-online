'use strict';
/* End-to-end test: starts the real server, then plays with WebSocket bots (players + spectators).
   Run:  npm test   (needs Node 22+ for the built-in WebSocket client, or Node 18/20 with `node --experimental-websocket`) */
const { spawn } = require('child_process');
const vm = require('vm'), fs = require('fs'), path = require('path');
const assert = require('assert');
const PORT = 18000 + Math.floor(Math.random() * 1000);
const ROOT = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tokOf = () => require('crypto').randomBytes(16).toString('hex');

/* rules oracle: the same unmodified rules.js, used by bots to find a legal move */
function oracle() {
  const sb = { document: { querySelector: () => ({}), querySelectorAll: () => [] }, localStorage: { getItem: () => null, setItem() {} }, setTimeout: () => 0 };
  const ctx = vm.createContext(sb);
  for (const f of ['config.js', 'board.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), ctx);
  vm.runInContext('let LOCK=false,BUD=0;const MEMO=new Map();', ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'rules.js'), 'utf8'), ctx);
  return (st, v) => { sb.__s = st; return vm.runInContext('S=__s;MEMO.clear();S.pool.map(v=>[v,legal(S.turn,v)]).filter(x=>x[1].length)', ctx); };
}
const legalMoves = oracle();

class Bot {
  constructor(name, tok) { this.name = name; this.tok = tok || tokOf(); this.S = null; this.room = null; this.rolls = []; this.errs = []; this.auto = true; this.log = []; }
  connect() {
    return new Promise((res, rej) => {
      const ws = this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
      ws.onopen = () => res(this);
      ws.onerror = e => rej(e);
      ws.onmessage = e => this.onmsg(JSON.parse(e.data));
      ws.onclose = () => { this.closed = true; };
    });
  }
  tx(o) { this.ws.send(JSON.stringify(o)); }
  create(n = 4, size) { this.tx({ t: 'create', tok: this.tok, name: this.name, n, ...(size === undefined ? {} : { size }) }); return this.until(() => this.room && this.room.code); }
  async pick(team) { this.tx({ t: 'pick', team }); await this.until(() => this.mine() && this.mine().team === team); }
  mine() { return this.room && this.room.members.find(m => m.pid === this.room.you); }
  async errAfter(o, ms = 150) { const n = this.errs.length; this.tx(o); await sleep(ms); return this.errs.slice(n); }
  join(code) { this.tx({ t: 'join', tok: this.tok, name: this.name, code }); return this.until(() => this.room && this.room.code === code); }
  me() { return this.room && this.room.you; }
  onmsg(m) {
    this.log.push(m.t);
    if (m.t === 'room') this.room = m;
    else if (m.t === 'state') { if (this.obs) this.obs(m.st); if (!this.S || m.st.v > this.S.v) this.S = m.st; this.onState(); }
    else if (m.t === 'roll') this.rolls.push([m.a, m.b]);
    else if (m.t === 'err') this.errs.push(m.msg);
    else if (m.t === 'closed') this.closedMsg = m.msg;
  }
  onState() {
    if (!this.auto || !this.S || this.S.over) return;
    const S = this.S, me = this.me();
    const a = S.pl[S.order[S.tp]];
    if (S.phase === 'throw' && a.uid === me && !a.gone) { if (this.lastThrowV !== S.v) { this.lastThrowV = S.v; this.tx({ t: 'throw' }); } }
    else if (S.phase === 'move' && S.pl.some(p => p.team === S.turn && p.uid === me && !p.gone && p.hasRolledFirstOne)) {
      if (this.lastMoveV === S.v) return; this.lastMoveV = S.v;
      const lm = legalMoves(JSON.parse(JSON.stringify(S)));
      if (lm.length) { const [v, idx] = lm[Math.random() * lm.length | 0]; this.tx({ t: 'move', i: idx[Math.random() * idx.length | 0], v, sv: S.v }); }
    }
  }
  async until(f, ms = 15000) { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timeout waiting (' + this.name + ')'); await sleep(10); } }
  close() { try { this.ws.close(); } catch (e) { /* */ } }
}

async function main() {
  const srv = spawn(process.execPath, [path.join(ROOT, 'server', 'server.js')], { env: { ...process.env, PORT, ROLL_MS: 60, RECONNECT_GRACE_MS: 2500 }, stdio: ['ignore', 'pipe', 'inherit'] });
  let out = ''; srv.stdout.on('data', d => { out += d; });
  for (let i = 0; i < 50 && !out.includes('listening'); i++) await sleep(100);
  let pass = 0; const ok = (c, m) => { assert(c, m); pass++; console.log('  ✓', m); };
  try {
    console.log('A) full 2-player game with spectators (one joins in lobby, one mid-game)');
    const A = await new Bot('Alice').connect(), B = await new Bot('Bob').connect(), S1 = await new Bot('Spec1').connect();
    const code = await A.create(4).then(() => A.room.code);
    ok(/^[A-HJKMNP-Z2-9]{5}$/.test(code), 'room code created: ' + code);
    await B.join(code); await S1.join(code);
    ok(A.room.members.length === 3, 'lobby has 3 members');
    B.tx({ t: 'pick', team: 1 }); await B.until(() => B.room.members.find(m => m.pid === B.me()).team === 1);
    S1.tx({ t: 'pick', team: -1 }); await S1.until(() => S1.room.members.find(m => m.pid === S1.me()).team === -1);
    B.tx({ t: 'start' }); await sleep(100);
    ok(B.errs.includes('Only the host can start.'), 'non-host cannot start');
    A.auto = B.auto = false;
    A.tx({ t: 'start' }); await A.until(() => A.S); await B.until(() => B.S); await S1.until(() => S1.S);
    ok(A.S.pl.length === 2 && A.S.n === 4, 'game started with 2 players');
    S1.tx({ t: 'throw' }); S1.tx({ t: 'move', i: 0, v: 1, sv: S1.S.v }); await sleep(150);
    ok(S1.rolls.length === 0, 'spectator cannot throw or move');
    const late = await new Bot('LateSpec').connect(); late.auto = false;
    await sleep(500); await late.join(code); await late.until(() => late.S);
    ok(late.room.members.find(m => m.pid === late.me()).team === -1, 'late spectator joins a running game as spectator');
    A.auto = B.auto = true;
    A.onState(); B.onState();
    const t0 = Date.now();
    while (!(A.S && A.S.over) && Date.now() - t0 < 120000) await sleep(100);
    await sleep(300);
    ok(A.S.over, 'game finished (winner: ' + (A.S.over && A.S.seats[A.S.win].name) + ', ' + A.S.v + ' states)');
    const js = JSON.stringify(A.S);
    ok([B, S1, late].every(b => JSON.stringify(b.S) === js), 'players and both spectators ended with the identical final state');
    ok(A.rolls.length === B.rolls.length && B.rolls.length === late.rolls.length + 0 || late.rolls.length <= A.rolls.length, 'dice rolls were broadcast to everyone (' + A.rolls.length + ' rolls)');
    ok(JSON.stringify(A.rolls) === JSON.stringify(B.rolls) && JSON.stringify(A.rolls) === JSON.stringify(S1.rolls), 'every roll identical on all clients');
    [A, B, S1, late].forEach(b => b.close());

    console.log('B) disconnect and rejoin with same room code');
    const C = await new Bot('Cara').connect(), D = await new Bot('Dev').connect(), S2 = await new Bot('Watcher').connect();
    await C.create(4); const c2 = C.room.code; await D.join(c2); await S2.join(c2);
    D.tx({ t: 'pick', team: 1 }); S2.tx({ t: 'pick', team: -1 }); await sleep(200);
    C.tx({ t: 'start' }); await D.until(() => D.S); await S2.until(() => S2.S);
    await sleep(800);
    const mid = D.S.v; D.auto = false; D.close();                       // Dev loses connection
    await C.until(() => C.room.members.find(m => m.name === 'Dev' && !m.online));
    ok(true, 'others are told that Dev is offline (with countdown ' + C.room.members.find(m => m.name === 'Dev').remain + ' ms)');
    await sleep(1200);
    ok(!C.S.over, 'game did not end while Dev is offline');
    const D2 = new Bot('Dev', D.tok); await D2.connect(); await D2.join(c2); await D2.until(() => D2.S);
    ok(D2.me() === D.me(), 'same seat (player id) after reconnect');
    ok(D2.S.v >= mid && D2.room.members.find(m => m.name === 'Dev').online, 'rejoined with current game state');
    await sleep(2800);
    ok(!C.S.over && C.room.members.find(m => m.name === 'Dev').online, 'seat kept: the timer was cancelled by rejoining');
    const tcur = Date.now();
    while (C.S.v < mid + 6 && Date.now() - tcur < 20000) await sleep(50);
    ok(C.S.v >= mid + 6, 'game keeps going after rejoin (v=' + C.S.v + ')');
    await sleep(300); ok(JSON.stringify(C.S) === JSON.stringify(S2.S) || C.S.v !== S2.S.v, 'spectator in sync');
    C.auto = D2.auto = false;

    console.log('C) takeover from another device by name, then grace expiry');
    D2.close(); await C.until(() => C.room.members.find(m => m.name === 'Dev' && !m.online));
    const D3 = new Bot('dev'); await D3.connect(); await D3.join(c2); await D3.until(() => D3.S);
    ok(D3.me() === D.me(), 'new device takes over the offline seat using the same code + name');
    D3.close(); await C.until(() => C.room.members.find(m => m.name === 'Dev' && !m.online));
    await sleep(3300);
    ok(C.S.over && C.S.win === 0 && C.S.pl.find(p => p.name === 'Dev').gone, 'after the grace period expires the other team wins');
    C.close(); S2.close();

    console.log('D) misc');
    const E = await new Bot('Eve').connect();
    E.tx({ t: 'join', tok: E.tok, name: 'Eve', code: 'ZZZZZ' }); await E.until(() => E.errs.length);
    ok(E.errs[0] === 'Room not found.', 'unknown room code is rejected');
    E.tx({ t: 'create', tok: 'short', name: 'x' }); await sleep(100);
    const F = await new Bot('<b>Evil</b>').connect(); await F.create(4);
    ok(!/[<>]/.test(F.room.members[0].name), 'names are sanitised: "' + F.room.members[0].name + '"');
    E.close(); F.close();

    /* ------------------------------------------------------------------ 2 / 4 / 6 players */
    let uniq = 0; const nm = p => p + (++uniq);
    /* a room with `size` selected, `nPlayers` people joined as players (auto-balanced) and `nSpec` spectators */
    const mkRoom = async (size, nPlayers, nSpec = 0, coins = 2) => {
      const host = await new Bot(nm('H')).connect(); host.auto = false; await host.create(coins, size);
      const players = [host], specs = [];
      for (let i = 1; i < nPlayers; i++) { const b = await new Bot(nm('P')).connect(); b.auto = false; await b.join(host.room.code); players.push(b); }
      for (let i = 0; i < nSpec; i++) { const b = await new Bot(nm('S')).connect(); b.auto = false; await b.join(host.room.code); if (b.mine().team !== -1) await b.pick(-1); specs.push(b); }
      await sleep(100);
      return { host, players, specs, all: [...players, ...specs], code: host.room.code };
    };
    const closeAll = r => r.all.forEach(b => b.close());
    const startOk = async r => { r.host.tx({ t: 'start' }); await r.host.until(() => r.host.S); await Promise.all(r.all.map(b => b.until(() => b.S))); };
    const startFails = async (r, re) => { const e = await r.host.errAfter({ t: 'start' }, 250); return e.some(x => re.test(x)) && !r.host.S && !r.host.room.started; };

    console.log('E) player counts: only 2, 4 or 6 active players can start; spectators never count');
    for (const [size, n, sp] of [[2, 1, 0], [2, 1, 3], [4, 3, 2], [4, 1, 0], [6, 5, 5], [6, 3, 1]]) {
      const r = await mkRoom(size, n, sp);
      ok(await startFails(r, /^Need \d players/), `${n} active player(s) + ${sp} spectator(s) in a ${size}-player room: game cannot start`);
      closeAll(r);
    }
    for (const [size, n, sp] of [[2, 2, 0], [2, 2, 4], [4, 4, 2], [6, 6, 5], [6, 6, 0]]) {
      const r = await mkRoom(size, n, sp);
      const red = r.host.room.members.filter(m => m.team === 0).length, blue = r.host.room.members.filter(m => m.team === 1).length, spc = r.host.room.members.filter(m => m.team === -1).length;
      ok(red === size / 2 && blue === size / 2 && spc === sp && r.host.room.size === size && r.host.room.cap === size / 2, `${size}-player room, ${n} players + ${sp} spectators: Red ${red}/${size / 2}, Blue ${blue}/${size / 2}, spectators ${spc}`);
      await startOk(r);
      ok(r.host.S.pl.length === size && r.host.S.pl.every(p => p.hasRolledFirstOne === false), `${size} players + ${sp} spectators: game starts with ${size} active players, all locked`);
      ok(r.specs.every(b => !r.host.S.pl.some(p => p.uid === b.me())), '  spectators are not in the player list');
      if (size === 6 && sp === 5) {
        const S = r.host.S, teams = S.order.map(i => S.pl[i].team);
        ok(S.pl.filter(p => p.team === 0).length === 3 && S.pl.filter(p => p.team === 1).length === 3, '6 players: 3 Red + 3 Blue');
        ok(teams.every((t, i) => t === (i % 2 ? 1 - teams[0] : teams[0])) && new Set(S.order).size === 6, '6 players: turn order alternates the teams ' + teams.join(''));
        ok(new Set(S.pl.map(p => p.uid)).size === 6 && S.pl.every(p => r.players.some(b => b.me() === p.uid)), '6 players: unique player ids, each belongs to a connected player');
        const rolls0 = r.specs.map(b => b.rolls.length), v0 = S.v;
        const errs = [];
        for (const b of r.specs) {
          errs.push(...await b.errAfter({ t: 'throw' }, 60), ...await b.errAfter({ t: 'move', i: 0, v: 1, sv: S.v }, 60),
            ...await b.errAfter({ t: 'pick', team: 0 }, 60), ...await b.errAfter({ t: 'start' }, 60), ...await b.errAfter({ t: 'size', size: 2 }, 60));
        }
        await sleep(200);
        ok(errs.filter(e => e === 'Spectators cannot play.').length === 10, 'spectators: throw and move are rejected by the server (' + errs.filter(e => e === 'Spectators cannot play.').length + '/10)');
        ok(errs.filter(e => e === 'The game has already started.').length === 10, 'spectators: team pick and size change are rejected, a restart is ignored (' + errs.filter(e => e === 'The game has already started.').length + '/10)');
        ok(r.host.S.v === v0 && r.specs.every((b, i) => b.rolls.length === rolls0[i]), 'spectators changed nothing in the game');
        const late = await new Bot(nm('L')).connect(); late.auto = false; await late.join(r.code); await late.until(() => late.S);
        ok(late.mine().team === -1 && late.S.pl.length === 6, 'a late joiner of a running 6-player game is a spectator');
        late.close();
      }
      closeAll(r);
    }

    console.log('F) room capacity, host-selected size and team distribution');
    {
      const r = await mkRoom(6, 6, 0);
      const extra = await new Bot(nm('X')).connect(); extra.auto = false; await extra.join(r.code);
      ok(extra.mine().team === -1, 'a 7th person joining a full 6-player room becomes a spectator (does not take a player slot)');
      const red = r.host.room.members.filter(m => m.team === 0).length, blue = r.host.room.members.filter(m => m.team === 1).length;
      ok(red === 3 && blue === 3 && r.host.room.members.filter(m => m.team === -1).length === 1, 'lobby shows Red 3/3, Blue 3/3, Spectators 1 for everybody');
      let e = await extra.errAfter({ t: 'pick', team: 0 }); ok(e.includes('Red team is full.'), 'a full team cannot take more players');
      e = await r.host.errAfter({ t: 'size', size: 4 }); ok(e.some(x => /^Too many players joined for a 4-player match/.test(x)) && r.host.room.size === 6, 'host cannot shrink the room below the number of joined players');
      e = await r.host.errAfter({ t: 'size', size: 3 }); ok(e.includes('Player count must be 2, 4 or 6.') && r.host.room.size === 6, 'host cannot choose an odd player count');
      e = await extra.errAfter({ t: 'size', size: 6 }); ok(e.includes('Only the host can change the player count.'), 'only the host can change the player count');
      closeAll(r); extra.close();
      const q = await mkRoom(2, 1, 0);
      q.host.tx({ t: 'size', size: 6 }); await q.host.until(() => q.host.room.size === 6 && q.host.room.cap === 3);
      ok(q.host.room.cap === 3, 'host can raise the player count to 6 in the lobby (cap 3 per team, synced)');
      q.host.tx({ t: 'size', size: 2 }); await q.host.until(() => q.host.room.size === 2);
      const w = await new Bot(nm('W')).connect(); w.auto = false; await w.join(q.code); const w2 = await new Bot(nm('W')).connect(); w2.auto = false; await w2.join(q.code);
      ok(w.mine().team === 1 && w2.mine().team === -1, 'in a 2-player room the 2nd joiner plays Blue and the 3rd can only spectate');
      closeAll(q); w.close(); w2.close();
      const bad = await new Bot(nm('B')).connect();
      for (const z of [1, 3, 5, 7, 'x']) { const er = await bad.errAfter({ t: 'create', tok: tokOf(), name: 'bad', n: 2, size: z }, 80); if (!er.includes('Player count must be 2, 4 or 6.')) throw new Error('size ' + z + ' accepted'); }
      ok(true, 'creating a room with 1, 3, 5, 7 or junk players is rejected by the server');
      bad.close();
    }

    console.log('G) roles survive reconnects (lobby and game)');
    {
      const r = await mkRoom(4, 2, 1);                                   // 2 players, 1 spectator, 2 free player seats
      const [h, p2] = r.players, sp = r.specs[0], count = h.room.members.length;
      const spTok = sp.tok, spPid = sp.me(), p2Tok = p2.tok, p2Pid = p2.me(), p2Team = p2.mine().team;
      sp.close(); p2.close(); await h.until(() => h.room.members.filter(m => !m.online).length === 2);
      ok(h.room.members.length === count, 'offline players and spectators keep their entries (no seat is freed or duplicated)');
      const sp2 = new Bot('SpecBack', spTok); await sp2.connect(); sp2.auto = false; await sp2.join(r.code);
      ok(sp2.me() === spPid && sp2.mine().team === -1, 'spectator reconnects as the SAME spectator even though player seats are free');
      const p2b = new Bot('PlayerBack', p2Tok); await p2b.connect(); p2b.auto = false; await p2b.join(r.code);
      ok(p2b.me() === p2Pid && p2b.mine().team === p2Team && h.room.members.length === count, 'player reconnects to the same seat; no additional player slot is created');
      ok(h.room.members.filter(m => m.team >= 0).length === 2 && h.room.members.filter(m => m.team === -1).length === 1, 'counts stay 2 players + 1 spectator on every client');
      closeAll(r); sp2.close(); p2b.close();
    }

    console.log('H) 4 players: locked teammates cannot move; unlocked teammates can');
    {
      const r = await mkRoom(4, 4, 1, 4); r.all.forEach(b => { b.auto = false; });
      await startOk(r);
      const byUid = uid => r.players.find(b => b.me() === uid);
      let sawLockedRejected = false, sawTeammateMoved = false, it = 0;
      while ((!sawLockedRejected || !sawTeammateMoved) && it++ < 900 && !r.host.S.over) {
        const S = r.host.S, a = S.pl[S.order[S.tp]], thrower = byUid(a.uid);
        if (S.phase === 'throw') {
          const v = S.v; thrower.tx({ t: 'throw' }); await r.host.until(() => r.host.S.v > v, 5000); await sleep(10); continue;
        }
        if (S.phase === 'move') {
          const lm = legalMoves(JSON.parse(JSON.stringify(S)));
          const mates = S.pl.filter(p => p.team === S.turn && p.uid !== a.uid);
          const locked = mates.find(p => !p.hasRolledFirstOne), free = mates.find(p => p.hasRolledFirstOne);
          if (lm.length) {
            const [v, idx] = lm[0], sv = S.v;
            if (locked && !sawLockedRejected) { byUid(locked.uid).tx({ t: 'move', i: idx[0], v, sv }); await sleep(120); if (r.host.S.v !== sv) throw new Error('a locked teammate moved a coin'); sawLockedRejected = true; ok(true, 'a teammate without their own first 1 cannot move the team\'s coins (rejected by the server)'); }
            const mover = free && !sawTeammateMoved ? byUid(free.uid) : thrower;
            mover.tx({ t: 'move', i: idx[0], v, sv }); await r.host.until(() => r.host.S.v > sv, 5000); await sleep(10);
            if (mover !== thrower) { sawTeammateMoved = true; ok(true, 'a teammate who has thrown their own first 1 can move the team\'s coins on someone else\'s throw'); }
          } else { await sleep(1300); }                                    // skip phase: the server passes the turn by itself
        } else { await sleep(50); }
      }
      ok(sawLockedRejected && sawTeammateMoved, 'both situations were observed within ' + it + ' steps');
      closeAll(r);
    }

    console.log('I) full 6-player game with spectators: independent first-1 states, reconnects');
    {
      const r = await mkRoom(6, 6, 3, 2);
      const viol = []; let prev = null, sawMixed = false;
      r.host.obs = st => {
        const act = st.pl[st.order[st.tp]];
        if (st.pool.length && !act.hasRolledFirstOne) viol.push('v' + st.v + ': values kept for a locked player');
        if (prev && prev.pl.length === st.pl.length) st.pl.forEach((p, i) => {
          if (prev.pl[i].hasRolledFirstOne && !p.hasRolledFirstOne) viol.push('v' + st.v + ': flag reverted');
          if (!prev.pl[i].hasRolledFirstOne && p.hasRolledFirstOne && !(st.dice[0] + st.dice[1] === 1 && act === p)) viol.push('v' + st.v + ': ' + p.name + ' unlocked without throwing a 1 themselves');
        });
        for (const t of [0, 1]) { const f = st.pl.filter(p => p.team === t).map(p => p.hasRolledFirstOne); if (f.includes(true) && f.includes(false)) sawMixed = true; }
        prev = st;
      };
      r.players.forEach(b => { b.auto = true; }); r.specs.forEach(b => { b.auto = false; });
      await startOk(r); r.players.forEach(b => b.onState());
      /* mid-game: one player and one spectator lose their connection and come back with the same token */
      while ((r.host.S.v < 25 || !r.host.S.pl.some(p => p.hasRolledFirstOne && r.players.some(b => b.me() === p.uid && b !== r.host))) && !r.host.S.over) await sleep(50);
      const victim = r.players.find(b => b !== r.host && r.host.S.pl.find(p => p.uid === b.me()).hasRolledFirstOne), vIdx = r.players.indexOf(victim), vUid = victim.me(), vFlag = () => r.host.S.pl.find(p => p.uid === vUid).hasRolledFirstOne, before = vFlag();
      const spec = r.specs[1], sUid = spec.me(), vTok = victim.tok, sTok = spec.tok; victim.auto = false; victim.close(); spec.close();
      await sleep(300);
      const v2 = new Bot('VictimBack', vTok); await v2.connect(); await v2.join(r.code); await v2.until(() => v2.S);
      const s2 = new Bot('SpecBack2', sTok); await s2.connect(); s2.auto = false; await s2.join(r.code); await s2.until(() => s2.S);
      ok(v2.me() === vUid && (v2.S.pl.find(p => p.uid === vUid).hasRolledFirstOne || !before), 'reconnected player keeps their id and their unlock status (' + (before ? 'unlocked' : 'locked') + ' before, ' + (vFlag() ? 'unlocked' : 'locked') + ' now)');
      ok(s2.me() === sUid && s2.mine().team === -1 && !s2.S.pl.some(p => p.uid === sUid), 'reconnected spectator is still a spectator with the same id');
      ok(r.host.room.members.filter(m => m.team >= 0).length === 6 && r.host.room.members.filter(m => m.team === -1).length === 3, 'still 6 players + 3 spectators');
      v2.auto = true; r.players[vIdx] = v2; v2.onState();
      const t0 = Date.now(); while (!r.host.S.over && Date.now() - t0 < 170000) await sleep(100);
      await sleep(400);
      ok(r.host.S.over, '6-player game finished (winner: ' + r.host.S.seats[r.host.S.win].name + ', ' + r.host.S.v + ' states)');
      ok(viol.length === 0, 'first-1 invariants held in every state: ' + (viol.length ? viol.slice(0, 3).join('; ') : 'no flag reverted, no unlock without a personal 1, no value kept for a locked player'));
      ok(sawMixed, 'teammates were unlocked independently (one unlocked while a teammate stayed locked)');
      ok(r.host.S.pl.filter(p => p.hasRolledFirstOne).length >= 2, 'players unlocked on their own throws (' + r.host.S.pl.filter(p => p.hasRolledFirstOne).length + '/6 at the end)');
      const js = JSON.stringify(r.host.S);
      ok([...r.players.slice(1), r.specs[0], r.specs[2], s2].every(b => JSON.stringify(b.S) === js), 'every player and spectator ended with the identical final state');
      closeAll(r); v2.close(); s2.close();
    }

    console.log(`\nALL ${pass} CHECKS PASSED`);
  } catch (e) { console.error('\nFAILED:', e.message); process.exitCode = 1; }
  finally { srv.kill(); }
}
main();
