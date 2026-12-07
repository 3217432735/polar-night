/* waves.js — 波次选择、屏幕外生成与精英/Boss 时间点。不碰 DOM。 */
(function (PN) {
  'use strict';

  function current(world) {
    const waves = PN.DATA.waves;
    let cur = waves[0];
    for (let i = 0; i < waves.length; i++) if (waves[i].t <= world.time) cur = waves[i];
    return cur;
  }

  function ringPoint(world) {
    const C = PN.C, p = world.player;
    const r = Math.hypot(world.viewW, world.viewH) / 2 + 40;
    const lo = -C.MARGIN + 20, hi = C.WORLD + C.MARGIN - 20;
    let x = 0, y = 0;
    for (let k = 0; k < 8; k++) {
      const a = world.rand() * Math.PI * 2;
      x = PN.clamp(p.x + Math.cos(a) * r, lo, hi);
      y = PN.clamp(p.y + Math.sin(a) * r, lo, hi);
      if (Math.abs(x - p.x) > world.viewW / 2 + 10 || Math.abs(y - p.y) > world.viewH / 2 + 10) break;
    }
    return { x, y };
  }

  function spawnGroup(world, type, x, y) {
    const worldStart = world.enemies.length;
    world.spawnEnemy(type, x, y);
    const def = PN.DATA.enemies[type], count = def.groupSize || 1;
    for (let i = 1; i < count && world.enemies.length < PN.DATA.maxEnemies; i++) {
      const a = i * Math.PI * 2 / count;
      const spread = def.groupSpread || 0;
      world.spawnEnemy(type, PN.clamp(x + Math.cos(a) * spread, 0, PN.C.WORLD),
        PN.clamp(y + Math.sin(a) * spread, 0, PN.C.WORLD));
    }
    return world.enemies.length - worldStart;
  }

  function milestones(world) {
    const s = PN.DATA.schedule;
    if (!world.eliteSpawned && world.time >= s.elite.t) {
      world.eliteSpawned = true;
      for (let i = 0; i < s.elite.count; i++) {
        const p = ringPoint(world);
        world.spawnEnemy(s.elite.type, p.x, p.y);
      }
      world.emit({ type: 'elite', enemy: s.elite.type });
    }
    if (!world.bossSpawned && world.time >= s.boss.t) {
      world.bossSpawned = true;
      for (let i = 0; i < s.boss.count; i++) {
        const p = ringPoint(world);
        world.spawnEnemy(s.boss.type, p.x, p.y);
      }
      world.emit({ type: 'boss', enemy: s.boss.type });
    }
  }

  function tick(world, dt) {
    milestones(world);
    if (world.bossSpawned) return;
    const D = PN.DATA;
    world.spawnT -= dt;
    while (world.spawnT <= 0) {
      const wave = current(world);
      world.spawnT += wave.interval;
      if (world.enemies.length >= D.maxEnemies) continue;
      const types = wave.types.filter(t => D.enemies[t]);
      if (!types.length) continue;
      const type = types[Math.floor(world.rand() * types.length)];
      const point = ringPoint(world);
      spawnGroup(world, type, point.x, point.y);
    }
  }

  PN.Waves = { current, tick, milestones, ringPoint, spawnGroup };
})(globalThis.PN = globalThis.PN || {});
