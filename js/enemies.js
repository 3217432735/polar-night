/* enemies.js — 敌人 AI。每个函数签名：(world, enemy, dt)。不碰 DOM。 */
(function (PN) {
  'use strict';

  PN.AI = {
    /* 直线追玩家，贴到身上就停 */
    chase(world, e, dt) {
      const p = world.player, dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
      if (d < e.r + p.r * 0.5) return;
      e.x += dx / d * e.speed * dt;
      e.y += dy / d * e.speed * dt;
    },

    /* 投掷者保持在玩家约 180px 外，并周期性向玩家预制方向扔出冰块。 */
    thrower(world, e, dt) {
      const p = world.player, def = PN.DATA.enemies.thrower;
      const cfg = def.projectile, dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
      const near = def.keepDistance - def.retreatBand, far = def.keepDistance + def.retreatBand;
      if (d > far) {
        const move = Math.min(d - def.keepDistance, e.speed * dt);
        e.x += dx / d * move; e.y += dy / d * move;
      } else if (d < near) {
        e.x -= dx / d * e.speed * dt; e.y -= dy / d * e.speed * dt;
      }

      e.shootT -= dt;
      if (e.shootT <= 0 && d <= cfg.range) {
        world.addEnemyShot({
          x: e.x, y: e.y, vx: dx / d * cfg.speed, vy: dy / d * cfg.speed,
          r: cfg.radius, dmg: cfg.dmg, life: cfg.life, kind: 'ice'
        });
        e.shootT += cfg.cd;
        world.emit({ type: 'enemyShoot', x: e.x, y: e.y });
      }
    },

    /* 先直奔篝火；偷到燃料后沿反向逃跑，跑出 despawnDistance 后消失。 */
    thief(world, e, dt) {
      const f = world.fire, dx = f.x - e.x, dy = f.y - e.y, d = Math.hypot(dx, dy);
      if (!e.stolen) {
        const contact = e.r + PN.DATA.fire.thiefContactRadius;
        if (d <= contact) {
          PN.Fire.stealFuel(world, e);
          const a = d > 0 ? Math.atan2(-dy, -dx) : 0;
          e.fleeX = Math.cos(a); e.fleeY = Math.sin(a);
        } else {
          const move = Math.min(d - contact, e.speed * dt);
          e.x += dx / d * move; e.y += dy / d * move;
        }
        return;
      }
      e.x += e.fleeX * e.speed * dt;
      e.y += e.fleeY * e.speed * dt;
      if (Math.hypot(e.x - f.x, e.y - f.y) >= PN.DATA.enemies.thief.despawnDistance) {
        e.dead = true; world.dirty = true;
      }
    }
  };
})(globalThis.PN = globalThis.PN || {});
