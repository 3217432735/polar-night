/* boss.js — 极夜巨人的冲锋预警、冲撞和召唤。不碰 DOM。 */
(function (PN) {
  'use strict';

  function init(world, e, def) {
    if (!def.isBoss) return;
    const a = def.abilities;
    e.isBoss = true;
    e.chargeState = 'idle';
    e.chargeDelay = a.chargeEvery;
    e.summonT = a.summonEvery;
    e.chargeX = 1;
    e.chargeY = 0;
  }

  function move(world, e, dx, dy, speed, dt) {
    const d = Math.hypot(dx, dy);
    if (d < 0.001) return;
    const C = PN.C, lo = -C.MARGIN + e.r, hi = C.WORLD + C.MARGIN - e.r;
    e.x = PN.clamp(e.x + dx / d * speed * dt, lo, hi);
    e.y = PN.clamp(e.y + dy / d * speed * dt, lo, hi);
  }

  function summon(world, e, a) {
    const C = PN.C;
    for (let i = 0; i < a.summonCount; i++) {
      const angle = i * Math.PI * 2 / a.summonCount;
      const x = PN.clamp(e.x + Math.cos(angle) * a.summonRadius, 0, C.WORLD);
      const y = PN.clamp(e.y + Math.sin(angle) * a.summonRadius, 0, C.WORLD);
      world.spawnEnemy(a.summonType, x, y);
    }
    world.emit({ type: 'summon', x: e.x, y: e.y, count: a.summonCount });
  }

  function update(world, e, dt) {
    const a = PN.DATA.enemies.titan.abilities, p = world.player;
    e.summonT -= dt;
    if (e.summonT <= 0) {
      summon(world, e, a);
      e.summonT += a.summonEvery;
    }

    if (e.chargeState === 'warning') {
      e.chargeDelay -= dt;
      if (e.chargeDelay <= 0) {
        const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
        e.chargeX = dx / d; e.chargeY = dy / d;
        e.chargeState = 'charging';
        e.chargeDelay = a.chargeDuration;
        world.emit({ type: 'bossCharge', x: e.x, y: e.y });
      }
      return;
    }

    if (e.chargeState === 'charging') {
      move(world, e, e.chargeX, e.chargeY, e.speed * a.chargeSpeedMul, dt);
      e.chargeDelay -= dt;
      if (e.chargeDelay <= 0) {
        e.chargeState = 'idle';
        e.chargeDelay = Math.max(0, a.chargeEvery - a.chargeWarn - a.chargeDuration);
      }
      return;
    }

    e.chargeDelay -= dt;
    if (e.chargeDelay <= 0) {
      e.chargeState = 'warning';
      e.chargeDelay = a.chargeWarn;
      world.emit({ type: 'bossWarn', x: e.x, y: e.y, duration: a.chargeWarn });
    }
    move(world, e, p.x - e.x, p.y - e.y, e.speed, dt);
  }

  PN.Boss = { init, update };
  PN.AI.boss = update;
})(globalThis.PN = globalThis.PN || {});
