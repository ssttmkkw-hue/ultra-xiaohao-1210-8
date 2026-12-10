// Play-test scripts. Ops: wait ms | down/up key | tap key [ms] | hold key ms | tp x y | js code | bot fn maxS | log label | shot name | until cond ms
// (all times are game time)
const hold = (K, d) => { K.delete('KeyA'); K.delete('KeyD'); if (d > 0) K.add('KeyD'); if (d < 0) K.add('KeyA'); };
// climb a shaft by wall-jumping; done when standing above goalY
const climber = (goalY, startDir) => `(g,p,K,s,t)=>{ if(!s.d) s.d=${startDir}; if(t>(s.n||0)){ s.n=(s.n||0)+0.5; console.log(t.toFixed(1), p.x.toFixed(0), p.y.toFixed(0), p.state, p.wallDir, s.d, g.stats.deaths); } K.delete('Space'); if(p.onGround && p.y < ${goalY}) return 'top y='+p.y.toFixed(0);
  if(p.state==='wall'){ s.d=-p.wallDir; K.add('Space'); } else if(p.onGround && t>0.2 && !s.j){ K.add('Space'); s.j=1; } else if(!p.onGround) s.j=0;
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
  cleft: { q: '?q=low&x=3900&y=1150', steps: [NOFOE, ['wait', 300], ['bot', climber(800, 1), 25], ['shot', 'cleft_top']] },
  gap: { q: '?q=low&x=4420&y=740', steps: [['wait', 300], ['log', 'start'], ['bot', leaper(4545, 5090), 8], ['wait', 1500], ['log', 'after']] },
  bridge: { q: '?q=low&x=4400&y=740', steps: [['wait', 300], ['hold', 'B', 900], ['wait', 3200], ['shot', 'bridge'], ['down', 'R'], ['until', '__game.player.x > 5150', 8000], ['up', 'R'], ['log', 'crossed']] },
  trench: { q: '?q=low&x=5960&y=1170', steps: [NOFOE, ['wait', 300], ['bot', leaper(5978, 6380), 8]] },
  trenchNoDash: { q: '?q=low&x=5960&y=1170', steps: [NOFOE, ['wait', 300], ['bot', leaper(5978, 6380, false), 8]] },
  shaft: { q: '?q=low&x=6440&y=1160', steps: [['wait', 300], ['down', 'R'], ['until', '__game.player.y > 2000 && __game.player.onGround', 30000], ['up', 'R'], ['log', 'bottom'], ['shot', 'shaft_bottom']] },
  well: { q: '?q=low&x=11060&y=2420', steps: [['wait', 300], ['down', 'R'], ['wait', 600], ['up', 'R'], ['bot', climber(1730, 1), 40], ['shot', 'well_top']] },
  pit: { q: '?q=low&x=12000&y=1940', steps: [['wait', 500], ['log', 'pit floor'], ['bot', `(g,p,K,s,t)=>{ K.delete('Space'); K.add('KeyA'); if(p.onGround && p.y<1720) return 'out'; if(p.onGround && !s.w){ K.add('Space'); s.w=1; s.a=1; } else if(!p.onGround){ K.add('Space'); if(s.a===1 && p.vy>-30){ K.delete('Space'); s.a=2; } else if(s.a===2){ s.a=3; } } else s.w=0; if(p.onGround) s.w = s.w && 0; }`, 20]] },
};
module.exports.dbg = { q: '?q=low&x=3900&y=1150', steps: [NOFOE, ['wait', 300], ['log', 'a'], ['down', 'R'], ['wait', 400], ['log', 'b'], ['wait', 400], ['log', 'c'], ['wait', 400], ['log', 'd'], ['wait', 400], ['log', 'e'], ['wait', 800], ['log', 'f'], ['js', 'console.log(JSON.stringify(__game.checkpoint), __game.stats.deaths, __game.player.safeX)']] };
