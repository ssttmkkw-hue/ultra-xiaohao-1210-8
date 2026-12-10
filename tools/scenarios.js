// Play-test scripts. Ops: wait ms | down/up key | tap key [ms] | hold key ms | tp x y | js code | bot fn maxS | log label | shot name | until cond ms
// (all times are game time)
const hold = (K, d) => { K.delete('KeyA'); K.delete('KeyD'); if (d > 0) K.add('KeyD'); if (d < 0) K.add('KeyA'); };
// climb a shaft by wall-jumping; done when standing above goalY
const climber = (goalY, startDir, shaftX) => `(g,p,K,s,t)=>{ if(!s.d) s.d=${startDir};
  if(p.onGround && p.y < ${goalY}) return 'top y='+p.y.toFixed(0)+' x='+p.x.toFixed(0)+' t='+t.toFixed(1);
  const press=()=>{ if(!K.has('Space') && t>(s.rel||0)){ K.add('Space'); s.hold=t+0.3; return true; } return false; };
  if(K.has('Space') && t>(s.hold||0)){ K.delete('Space'); s.rel=t+0.03; }
  if(p.onGround){ const dx=${shaftX}-p.x; s.d = Math.abs(dx)>30 ? Math.sign(dx) : s.d; if(Math.abs(dx)<=30) press(); }
  else if(p.state==='wall'){ if(press()) s.d=-p.wallDir; }
  else if(p.vy>40 && p.canDouble && p.wallGrace<=0) press();
  K.delete('KeyA'); K.delete('KeyD'); K.add(s.d>0?'KeyD':'KeyA'); }`;
// run right, jump at takeX, double-jump at apex, dash when falling; done when grounded past goalX
const leaper = (takeX, goalX, dash = true) => `(g,p,K,s,t)=>{ K.delete('Space'); K.delete('ShiftLeft'); K.add('KeyD'); if(p.dead) return 'dead';
  if(p.hp<4 && !s.h){ s.h=1; return 'hurt at x='+p.x.toFixed(0); }
  if(p.onGround && p.x > ${goalX}) return 'landed x='+p.x.toFixed(0);
  if(!s.a && p.onGround && p.x >= ${takeX}){ K.add('Space'); s.a=1; s.hold=1; }
  else if(s.a===1){ K.add('Space'); if(p.vy > -40){ s.a=2; K.delete('Space'); } }
  else if(s.a===2){ K.add('Space'); s.a=3; }
  else if(s.a===3){ K.add('Space'); if(p.vy > 60){ s.a=4; ${dash ? "K.add('ShiftLeft');" : ''} } }
  else if(s.a===4){ K.add('Space'); } }`;
const NOFOE = ['js', '__game.ents.list.forEach(e => { if (e.H.enemy) e.dead = true; })'];
module.exports = {
  intro: { steps: [['wait', 300], ['tap', 'J'], ['wait', 1500], ['shot', 'p_stir'], ['wait', 1700], ['shot', 'p_hatch'], ['wait', 1500], ['log', 'after hatch'],
    ['down', 'R'], ['wait', 1500], ['log', 'walk'], ['wait', 4000], ['log', 'out'], ['shot', 'p_reveal'], ['up', 'R'], ['log', 'end']] },
  cleft: { q: '?q=low&x=3900&y=1150', steps: [NOFOE, ['wait', 300], ['bot', climber(800, 1, 4150), 25], ['shot', 'cleft_top']] },
  gap: { q: '?q=low&x=4420&y=740', steps: [['wait', 300], ['log', 'start'], ['bot', leaper(4545, 5090), 8], ['wait', 1500], ['log', 'after']] },
  bridge: { q: '?q=low&x=4400&y=740', steps: [['wait', 300], ['hold', 'B', 900], ['wait', 3200], ['shot', 'bridge'], ['down', 'R'], ['until', '__game.player.x > 5150', 8000], ['up', 'R'], ['log', 'crossed']] },
  trench: { q: '?q=low&x=5960&y=1170', steps: [NOFOE, ['wait', 300], ['bot', leaper(5978, 6380), 8]] },
  trenchNoDash: { q: '?q=low&x=5960&y=1170', steps: [NOFOE, ['wait', 300], ['bot', leaper(5978, 6380, false), 8]] },
  shaft: { q: '?q=low&x=6440&y=1160', steps: [['wait', 300], ['down', 'R'], ['until', '__game.player.y > 2000 && __game.player.onGround', 30000], ['up', 'R'], ['log', 'bottom'], ['shot', 'shaft_bottom']] },
  well: { q: '?q=low&x=11060&y=2420', steps: [['wait', 300], ['down', 'R'], ['wait', 600], ['up', 'R'], ['bot', climber(1730, 1, 11158), 40], ['shot', 'well_top']] },
};
module.exports.dbg = { q: '?q=low&x=3900&y=1150', steps: [NOFOE, ['wait', 300], ['log', 'a'], ['down', 'R'], ['wait', 400], ['log', 'b'], ['wait', 400], ['log', 'c'], ['wait', 400], ['log', 'd'], ['wait', 400], ['log', 'e'], ['wait', 800], ['log', 'f'], ['js', 'console.log(JSON.stringify(__game.checkpoint), __game.stats.deaths, __game.player.safeX)']] };

// walk / jump through a list of waypoints [x, y] (standing positions)
const hopper = (wps) => `(g,p,K,s,t)=>{ const W=${JSON.stringify(wps)}; s.i=s.i||0; if(p.dead) return 'dead at wp '+s.i; if(s.i>=W.length) return 'done t='+t.toFixed(1); const [wx,wy,ty=12]=W[s.i];
  if(p.onGround && Math.abs(p.y-wy)<ty && Math.abs(p.x-wx)<34){ s.i++; return; }
  if(p.onGround && Math.abs(p.vx)<20 && Math.abs(wx-p.x)>40){ s.st=(s.st||0)+1; } else s.st=0;
  if(K.has('Space') && t>(s.hold||0)){ K.delete('Space'); s.rel=t+0.04; }
  const press=()=>{ if(!K.has('Space') && t>(s.rel||0)){ K.add('Space'); s.hold=t+0.34; return true; } };
  const dx=wx-p.x, d=Math.sign(dx); K.delete('KeyA'); K.delete('KeyD'); if(Math.abs(dx)>6) K.add(dx>0?'KeyD':'KeyA');
  if(p.onGround){ if(s.st>6 || (wy < p.y-12 && Math.abs(dx)<190) || (Math.abs(dx)>40 && g.terrain.groundBelow(p.x+d*24, p.y-12, 70)===null && !p.oneway(p.x+d*24,p.y-2,p.y+60))) press(); }
  else if(p.state==='wall') press();
  else if(p.vy>-60 && p.canDouble && p.y > wy-16) press(); }`;
const strike = (x, y, n = 1) => { const a = [['tp', x, y], ['wait', 700], ['js', '__game.player.facing = 1']]; for (let i = 0; i < n; i++) a.push(['tap', 'A', 80], ['wait', 600]); return a; };
const bossBot = `(g,p,K,s,t)=>{ const E=g.ents, B=E.boss; p.invT=1; p.hp=4;
  if(s.ph!==B.phase+B.state){ s.ph=B.phase+B.state; console.log(t.toFixed(1),'boss',B.phase,B.state,'hits',B.hits,'hero',p.x.toFixed(0),p.y.toFixed(0)); }
  if(B.defeated) return 'defeated t='+t.toFixed(1);
  const tap=(k,gap)=>{ if(K.has(k)){ K.delete(k); s['r'+k]=t+gap; } else if(t>(s['r'+k]||0)) K.add(k); };
  const L=[...E.lanterns].sort((a,b)=>a.idx-b.idx).find(l=>!l.sacred); if(!L){ K.delete('KeyA'); K.delete('KeyD'); K.delete('KeyJ'); return; }
  if(L.idx===2 && p.y>1320) p.place(14700,1299); if(L.idx!==2 && p.y<1320) p.place(L.x+(L.idx?-70:70),1748);
  let tx, face, atk;
  if(B.state==='stun'){ tx=B.x+(p.x<B.x?-45:45); face=Math.sign(B.x-p.x); atk=true; }
  else { tx=L.x+(p.x<L.x?-40:40); face=Math.sign(L.x-p.x); atk=L.fire<=0&&L.cool<=0&&B.state==='hunt'; }
  K.delete('KeyA'); K.delete('KeyD');
  if(Math.abs(p.x-tx)>12) K.add(tx>p.x?'KeyD':'KeyA'); else if(p.facing!==face) K.add(face>0?'KeyD':'KeyA');
  if(atk && Math.abs(p.x-tx)<40) tap('KeyJ',0.12); else K.delete('KeyJ'); }`;
const ST = `(()=>{const g=__game,E=g.ents; console.log('STATE', JSON.stringify({tones:E.tones.seq, solved:E.tones.solved, gates:E.byType.gate.map(x=>[x.id,x.box.on,+x.open.toFixed(2)]), seal:(E.byType.seal||[]).map(x=>[+x.k.toFixed(2),x.done]), mir:(E.mirrors||[]).map(m=>m.state), boss:[E.boss.state,E.boss.phase,E.boss.defeated], ritual:!!E.ritual, aw:+g.awaken.toFixed(2), ended:!!g.ended, cp:g.checkpoint&&[g.checkpoint.x|0,g.checkpoint.y|0]}))})()`;
Object.assign(module.exports, {
  pit: { q: '?q=low&x=12000&y=1940', steps: [NOFOE, ['wait', 500], ['log', 'pit floor'], ['bot', hopper([[11812, 1812], [11690, 1712]]), 20]] },
  lake: { q: '?q=low&x=7180&y=2090', steps: [NOFOE, ['wait', 400], ['bot', hopper([[7440, 2401], [7725, 2361], [8020, 2391], [8300, 2301], [8600, 2380], [8820, 2372]]), 40], ['shot', 'lake_end']] },
  tones: { q: '?q=low&x=9300&y=2400', steps: [NOFOE, ['wait', 400], ...strike(9920, 2400), ['js', ST], ...strike(9290, 2400), ...strike(9628, 2270), ['wait', 1800], ['js', ST], ['shot', 'tones'],
    ['tp', 9990, 2400], ['wait', 500], ['down', 'R'], ['until', '__game.player.x > 10300', 20000], ['up', 'R'], ['log', 'through gate']] },
  tonesWrong: { q: '?q=low&x=9300&y=2400', steps: [NOFOE, ['wait', 400], ...strike(9290, 2400), ...strike(9920, 2400), ['js', ST], ...strike(9290, 2400), ...strike(9628, 2270), ['wait', 1500], ['js', ST]] },
  toneClimb: { q: '?q=low&x=9300&y=2400', steps: [NOFOE, ['wait', 400], ['bot', hopper([[9668, 2289]]), 15]] },
  mirrors: { q: '?q=low&x=13120&y=1700', steps: [NOFOE, ['wait', 400], ['js', ST], ...strike(13160, 1700, 2), ['js', ST], ...strike(13420, 1425, 2), ['wait', 1600], ['js', ST], ['shot', 'mirrors'], ['wait', 4500], ['js', ST],
    ['tp', 13700, 1700], ['wait', 500], ['down', 'R'], ['until', '__game.player.x > 13900', 20000], ['up', 'R'], ['log', 'through sun gate']] },
  mirrorClimb: { q: '?q=low&x=13120&y=1700', steps: [NOFOE, ['wait', 400], ['bot', hopper([[13310, 1560], [13460, 1430]]), 20]] },
  stairs: { q: '?q=low&x=14100&y=1740', steps: [['js', '__game.ents.boss.defeated = true'], ['wait', 400], ['bot', hopper([[14280, 1612], [14420, 1502], [14560, 1402], [14700, 1300]]), 25], ['shot', 'stairs_top']] },
  boss: { q: '?q=low&x=14060&y=1740', steps: [['wait', 400], ['down', 'R'], ['wait', 600], ['up', 'R'], ['wait', 3200], ['shot', 'boss_rise'], ['bot', bossBot, 150], ['js', ST], ['shot', 'boss_dead'],
    ['js', '__game.player.place(14600, 1748)'], ['wait', 600], ['down', 'R'], ['wait', 250], ['up', 'R'], ['hold', 'B', 800], ['js', ST], ['wait', 3000], ['shot', 'rit3'], ['wait', 3500], ['shot', 'rit6'], ['wait', 3500], ['shot', 'rit10'], ['wait', 4000], ['js', ST], ['shot', 'rit14'], ['wait', 4000], ['shot', 'rit18']] },
});
Object.assign(module.exports, {
  route1: { q: '?q=low&skip=1', steps: [NOFOE, ['wait', 400], ['bot', hopper([[2000, 1200, 400], [2200, 1103, 30], [2450, 1010, 30], [2700, 1236, 400], [2834, 1221, 30], [2982, 1219, 30], [3112, 1225, 30], [3400, 1190, 400], [3900, 1184, 400]]), 60]] },
  route2: { q: '?q=low&x=5173&y=760', steps: [NOFOE, ['wait', 400], ['bot', hopper([[5500, 897, 60], [5700, 1041, 60], [5960, 1184, 60]]), 30]] },
  route3: { q: '?q=low&x=8700&y=2360', steps: [NOFOE, ['wait', 400], ['bot', hopper([[9300, 2442, 80]]), 30]] },
  route4: { q: '?q=low&x=10240&y=2390', steps: [NOFOE, ['wait', 400], ['bot', hopper([[10446, 2342, 24], [10565, 2190, 30], [11060, 2430, 90]]), 40]] },
  route5: { q: '?q=low&x=11300&y=1700', steps: [NOFOE, ['wait', 400], ['bot', hopper([[11700, 1712, 30], [11850, 1640, 20], [12000, 1588, 20], [12150, 1640, 20], [12300, 1712, 30], [12800, 1712, 40], [13120, 1712, 40]]), 40]] },
});
module.exports.zones = { q: '?q=low&skip=1', steps: [NOFOE, ['wait', 500], ['tp', 12000, 1700], ['wait', 2500], ['js', `console.log('loaded', JSON.stringify(__game.zoneLoaded || __game.loaded || Object.keys(__game.bd.layers || {}).length))`], ['shot', 'z_temple'], ['tp', 3000, 1150], ['wait', 6000], ['shot', 'z_forest_back'], ['tp', 7700, 2350], ['wait', 4000], ['shot', 'z_cave_back'], ['log', 'done']] };
