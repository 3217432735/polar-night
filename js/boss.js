/* boss.js — 极夜巨人的冲锋、召唤、冰霜环爆与二阶段。不碰 DOM。 */
(function (PN) {
  'use strict';
  const TAU = Math.PI * 2;

  function init(world, e, def) {
    if (!def.isBoss) return;
    const a = def.abilities;
    e.isBoss = true;
    e.phase = 1;
    e.chargeState = 'idle';
    e.chargeEvery = a.chargeEvery;
    e.chargeDelay = a.chargeEvery;
    e.summonEvery = a.summonEvery;
    e.summonT = a.summonEvery;
    e.novaEvery = a.novaEvery || 1e9;
    e.novaT = e.novaEvery * 0.6;      // 第一次环爆比召唤略早，开场就有压迫感
    e.novaState = 'idle';
    e.novaDelay = 0;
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
      const angle = i * TAU / a.summonCount;
      const x = PN.clamp(e.x + Math.cos(angle) * a.summonRadius, 0, C.WORLD);
      const y = PN.clamp(e.y + Math.sin(angle) * a.summonRadius, 0, C.WORLD);
      world.spawnEnemy(a.summonType, x, y);
    }
    world.emit({ type: 'summon', x: e.x, y: e.y, count: a.summonCount });
  }

  /* 向四周放一整圈冰弹：位置固定、间隔均匀，玩家能从缝隙里穿出去 */
  function nova(world, e, a) {
    const n = a.novaCount;
    for (let i = 0; i < n; i++) {
      const ang = i * TAU / n;
      world.addEnemyShot({
        x: e.x, y: e.y, vx: Math.cos(ang) * a.novaSpeed, vy: Math.sin(ang) * a.novaSpeed,
        r: a.novaRadius, dmg: a.novaDmg, life: a.novaLife, kind: 'ice'
      });
    }
    world.emit({ type: 'bossNova', x: e.x, y: e.y, count: n });
  }

  function update(world, e, dt) {
    const a = PN.DATA.enemies.titan.abilities, p = world.player;

    /* 半血二阶段：技能更快、追得更紧 */
    if (e.phase !== 2 && e.hp <= e.maxHp * a.phase2At) {
      e.phase = 2;
      e.speed *= a.phase2Speed;
      e.chargeEvery = a.chargeEvery * a.phase2Mul;
      e.summonEvery = a.summonEvery * a.phase2Mul;
      e.novaEvery = (a.novaEvery || 1e9) * a.phase2Mul;
      e.summonT = Math.min(e.summonT, 1.2);
      e.novaT = Math.min(e.novaT, 1.5);
      world.emit({ type: 'bossPhase', x: e.x, y: e.y });
    }

    e.summonT -= dt;
    if (e.summonT <= 0) {
      summon(world, e, a);
      e.summonT += e.summonEvery;
    }

    /* 环爆：预警时站定不动，给玩家反应时间 */
    if (e.novaState === 'warn') {
      e.novaDelay -= dt;
      if (e.novaDelay <= 0) {
        nova(world, e, a);
        e.novaState = 'idle';
        e.novaT += e.novaEvery;
      }
      return;
    }
    e.novaT -= dt;
    if (e.novaT <= 0 && e.chargeState === 'idle') {          // 不和冲锋预警叠在一起，两种预警不要同时出现
      e.novaState = 'warn';
      e.novaDelay = a.novaWarn;
      world.emit({ type: 'bossNovaWarn', x: e.x, y: e.y, duration: a.novaWarn });
      return;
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
        e.chargeDelay = Math.max(0, e.chargeEvery - a.chargeWarn - a.chargeDuration);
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
