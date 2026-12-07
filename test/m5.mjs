/* M5 无头验收：暂停、事件边界、反馈事件与高负载。 */
export function runM5Tests({ ok, World, DATA, C, DT, PN }) {
  // M5. 不清理事件数组跑 3 分钟，长度仍受 data.js 上限约束。
  {
    const w = new World({ seed: 'm5-events' });
    w.player.hp = 1e12;
    w.addWeapon('iceRing'); w.addWeapon('torch');
    let maxEvents = 0;
    for (let i = 0; i < 3 * 60 / DT; i++) {
      if (w.upgrading) w.chooseUpgrade(w.upgradeOptions[0].key);
      w.step(DT);
      maxEvents = Math.max(maxEvents, w.events.length);
    }
    ok(w.time >= 179.9 && maxEvents > 0 && maxEvents <= DATA.feedback.eventLimit,
      `M5 事件数组 3 分钟无清理仍有界：峰值 ${maxEvents} / ${DATA.feedback.eventLimit}`);
  }

  // M5. 表现层暂停入口对应的逻辑状态会冻结世界，并可显式恢复。
  {
    const w = new World({ seed: 'm5-pause' });
    w.spawnT = 1e9; w.weapons.length = 0;
    const enemy = w.spawnEnemy('yeti', w.player.x + 180, w.player.y);
    w.setInput(1, 0);
    for (let i = 0; i < 30; i++) w.step(DT);
    const before = { time: w.time, px: w.player.x, ex: enemy.x };
    const entered = w.pause();
    for (let i = 0; i < 120; i++) w.step(DT);
    const frozen = w.paused && w.time === before.time && w.player.x === before.px && enemy.x === before.ex;
    const resumed = w.resume();
    w.step(DT);
    ok(entered && frozen && resumed && w.time > before.time && w.player.x > before.px,
      'M5 暂停时世界完全冻结，恢复后从原状态继续');
  }

  // M5. 表现层所需的五类核心事件都能从正常逻辑路径产生。
  {
    const w = new World({ seed: 'm5-types' });
    w.spawnT = 1e9; w.weapons.length = 0; w.player.hp = 1e12;
    const seen = new Set();
    const collect = () => {
      for (const e of w.events) seen.add(e.type);
      w.events.length = 0;
    };

    const hitTarget = w.spawnEnemy('yeti', w.player.x + 150, w.player.y);
    hitTarget.hp = hitTarget.maxHp = 100;
    w.damageEnemy(hitTarget, 1, 1, 0, 'snowball'); collect();
    const victim = w.spawnEnemy('yeti', w.player.x + 180, w.player.y);
    w.damageEnemy(victim, 999, 1, 0, 'snowball'); collect();
    w.gems.push({ x: w.player.x, y: w.player.y, value: 1, r: DATA.experienceGem.radius, magnet: false });
    w.step(DT); collect();

    const attacker = w.spawnEnemy('yeti', w.player.x + 5, w.player.y);
    attacker.speed = 0; w.player.inv = 0;
    w.step(DT); collect();
    w.gainXp(w.xpForLevel()); collect();
    ok(['hit', 'kill', 'xp', 'hurt', 'levelup'].every(type => seen.has(type)),
      `M5 核心事件齐全：${['hit', 'kill', 'xp', 'hurt', 'levelup'].filter(type => seen.has(type)).join(' / ')}`);
  }

  // M5. 命中事件携带伤害/来源/击退结果；Boss 冲锋撞人标记为重击。
  {
    const w = new World({ seed: 'm5-hit-meta' });
    w.spawnT = 1e9; w.weapons.length = 0;
    const e = w.spawnEnemy('yeti', w.player.x + 150, w.player.y);
    e.speed = 0; e.hp = e.maxHp = 100;
    const x0 = e.x;
    w.damageEnemy(e, 4, 1, 0, 'snowball');
    const hit = w.events.find(v => v.type === 'hit');
    const knockback = e.x - x0;
    ok(hit && hit.source === 'snowball' && hit.damage === 4 &&
      Math.abs(knockback - DATA.feedback.enemyKnockback) < 1e-9,
      `M5 命中带来源与伤害，并击退 ${knockback.toFixed(0)}px`);

    const bossWorld = new World({ seed: 'm5-heavy-hurt' });
    bossWorld.spawnT = 1e9; bossWorld.weapons.length = 0; bossWorld.player.hp = 1e12;
    const boss = bossWorld.spawnEnemy('titan', bossWorld.player.x + 5, bossWorld.player.y);
    boss.chargeState = 'charging'; boss.chargeDelay = 1;
    bossWorld.player.inv = 0; bossWorld.events.length = 0;
    bossWorld.step(DT);
    ok(bossWorld.events.some(v => v.type === 'hurt' && v.heavy),
      'M5 Boss 冲锋撞到玩家会产生重击反馈事件');
  }

  // M5. 300 敌人且武器持续命中时，单步逻辑耗时仍远低于一帧预算。
  {
    const w = new World({ seed: 'm5-perf' });
    w.spawnT = 1e9; w.player.hp = 1e12;
    w.addWeapon('iceRing'); w.addWeapon('torch');
    for (let i = 0; i < DATA.maxEnemies; i++) {
      const e = w.spawnEnemy('yeti', w.player.x + (i % 20 - 10) * 48, w.player.y + (Math.floor(i / 20) - 7) * 48);
      e.speed = 0; e.dmg = 0; e.hp = e.maxHp = 1e6;
    }
    const t0 = performance.now(), N = 600;
    for (let i = 0; i < N; i++) { w.step(DT); w.events.length = 0; }
    const us = (performance.now() - t0) / N * 1000;
    ok(us < 4000, `M5 300 敌人持续命中每步 ${us.toFixed(0)} 微秒`);
  }
}
