/* M7 无头验收：猎手初始猎弓、角色专属排除、Boss 加强（环爆与二阶段）。由 sim.mjs 调用。 */
export function runM7Tests({ ok, World, DATA, C, DT, PN }) {
  // M7. 猎手开局拿猎弓，守夜人仍是雪球
  {
    const hunter = new World({ seed: 'm7-hunter', save: { unlocked: { hunter: true }, selectedCharacter: 'hunter' } });
    ok(hunter.character === 'hunter' && hunter.weapons.length === 1 && hunter.weapons[0].id === 'bow',
      `雪原猎手开局武器是 ${hunter.weapons.map(w => w.id).join(',')}`);
    const keeper = new World({ seed: 'm7-keeper' });
    ok(keeper.weapons[0].id === 'snowball', '守夜人开局仍然是雪球');
  }

  // M7. 猎手的升级池里永远不出现雪球，但守夜人可以升级到猎弓
  {
    const hunter = new World({ seed: 'm7-pool', save: { unlocked: { hunter: true }, selectedCharacter: 'hunter' } });
    hunter.spawnT = 1e9;
    let sawSnowball = false, sawBow = false;
    for (let i = 0; i < 300; i++) {
      for (const o of hunter.rollUpgradeOptions()) {
        if (o.id === 'snowball') sawSnowball = true;
        if (o.id === 'bow') sawBow = true;
      }
    }
    ok(!sawSnowball && sawBow, '猎手的升级池 300 次内没有雪球，但能升级自己的猎弓');

    const keeper = new World({ seed: 'm7-pool2' });
    let kBow = false;
    for (let i = 0; i < 300; i++) for (const o of keeper.rollUpgradeOptions()) if (o.id === 'bow') kBow = true;
    ok(kBow, '守夜人可以在升级里选到猎弓');
  }

  // M7. 猎弓比雪球更快更远、单发更疼
  {
    const bow = DATA.weapons.bow.levels[0], snow = DATA.weapons.snowball.levels[0];
    ok(bow.speed > snow.speed && bow.range > snow.range && bow.dmg > snow.dmg,
      `猎弓 ${bow.dmg}伤/${bow.speed}速 对 雪球 ${snow.dmg}伤/${snow.speed}速`);
  }

  // M7. Boss 加强：生命更高、会放环爆、半血进二阶段
  {
    ok(DATA.enemies.titan.hp >= 5000, `极夜巨人生命提升到 ${DATA.enemies.titan.hp}`);

    const w = new World({ seed: 'm7-nova' });
    w.spawnT = 1e9; w.weapons.length = 0; w.player.hp = 1e12;
    const boss = w.spawnEnemy('titan', w.player.x + 320, w.player.y);
    boss.speed = 0;                     // 站桩，避免贴脸时冰弹一出生就打到玩家被回收
    let novaEvents = 0, novaCount = 0, maxShots = 0;
    for (let i = 0; i < 10 / DT; i++) {
      w.step(DT);
      for (const ev of w.events) if (ev.type === 'bossNova') { novaEvents++; novaCount = ev.count; }
      maxShots = Math.max(maxShots, w.enemyShots.length);
      w.events.length = 0;
    }
    ok(novaEvents >= 1 && novaCount === DATA.enemies.titan.abilities.novaCount && maxShots >= novaCount - 2,
      `10 秒内触发 ${novaEvents} 次冰霜环爆，每次 ${novaCount} 颗，同屏最多 ${maxShots} 颗`);
    ok(boss.novaState === 'idle' || boss.novaState === 'warn', '环爆结束后状态复位');

    // 半血：阶段切换到 2，技能间隔缩短、移动更快
    boss.speed = DATA.enemies.titan.speed;        // 站桩测试结束后恢复正常速度
    const before = boss.chargeEvery, speedBefore = boss.speed;
    boss.hp = boss.maxHp * DATA.enemies.titan.abilities.phase2At - 1;
    w.step(DT); w.events.length = 0;
    ok(boss.phase === 2 && boss.chargeEvery < before && boss.speed > speedBefore,
      `半血进入二阶段：冲锋间隔 ${before.toFixed(2)}s → ${boss.chargeEvery.toFixed(2)}s，速度 ×${(boss.speed / speedBefore).toFixed(2)}`);
  }

  // M7. 冰弹有寿命，不会一直挂在场上：停掉所有技能后 3 秒内清空
  {
    const w = new World({ seed: 'm7-clean' });
    w.spawnT = 1e9; w.weapons.length = 0; w.player.hp = 1e12;
    const boss = w.spawnEnemy('titan', w.player.x + 320, w.player.y);
    boss.speed = 0;
    let peak = 0;
    for (let i = 0; i < 7 / DT; i++) { w.step(DT); peak = Math.max(peak, w.enemyShots.length); w.events.length = 0; }
    boss.novaEvery = 1e9; boss.novaT = 1e9; boss.chargeEvery = 1e9; boss.summonEvery = 1e9;
    for (let i = 0; i < 3.2 / DT; i++) { w.step(DT); w.events.length = 0; }
    ok(peak > 0 && w.enemyShots.length === 0, `冰弹峰值 ${peak} 颗，停止释放后 3.2 秒清空（剩 ${w.enemyShots.length}）`);
  }
}
