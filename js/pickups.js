/* pickups.js — 经验宝石与宝箱的移动、拾取。不碰 DOM。 */
(function (PN) {
  'use strict';

  function gems(world, dt) {
    const list = world.gems, p = world.player, speed = PN.DATA.experienceGem.speed;
    for (let i = list.length - 1; i >= 0; i--) {
      const gem = list[i];
      let dx = p.x - gem.x, dy = p.y - gem.y, d = Math.hypot(dx, dy);
      if (!gem.magnet && d <= p.pickup) gem.magnet = true;
      if (gem.magnet && d > p.r + gem.r) {
        const move = Math.min(d - p.r - gem.r, speed * dt);
        gem.x += dx / d * move; gem.y += dy / d * move;
        dx = p.x - gem.x; dy = p.y - gem.y; d = Math.hypot(dx, dy);
      }
      if (d <= p.r + gem.r) {
        list.splice(i, 1);
        world.gainXp(gem.value);
        world.emit({ type: 'xp', x: gem.x, y: gem.y, value: gem.value });
      }
    }
  }

  function chests(world, dt) {
    const list = world.chestDrops, p = world.player, speed = PN.DATA.chest.speed;
    for (let i = list.length - 1; i >= 0; i--) {
      const chest = list[i];
      let dx = p.x - chest.x, dy = p.y - chest.y, d = Math.hypot(dx, dy);
      if (!chest.magnet && d <= p.pickup) chest.magnet = true;
      if (chest.magnet && d > p.r + chest.r) {
        const move = Math.min(d - p.r - chest.r, speed * dt);
        chest.x += dx / d * move; chest.y += dy / d * move;
      }
      if (Math.hypot(p.x - chest.x, p.y - chest.y) <= p.r + chest.r) {
        list.splice(i, 1);
        world.level++;
        world.pendingLevels++;
        world.emit({ type: 'chest', x: chest.x, y: chest.y, level: world.level });
        if (!world.upgrading) world.openUpgrade();
      }
    }
  }

  PN.Pickups = { gems, chests };
})(globalThis.PN = globalThis.PN || {});
