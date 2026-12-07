/* M4 无头验收。由 sim.mjs 调用，复用其中已加载的纯逻辑层。 */
export function runM4Tests({ ok, World, DATA, C, DT, run, circle, PN }) {
  // M4. 3.7 的波次种类与生成间隔
  {
    const expected = [
      [0, ['yeti'], 1.0],
      [60, ['yeti', 'wolf'], 0.8],
      [120, ['yeti', 'wolf', 'thief'], 0.7],
      [180, ['yeti', 'wolf', 'thief', 'beetle'], 0.6],
      [300, ['yeti', 'wolf', 'thief', 'beetle'], 0.5],
      [420, ['yeti', 'wolf', 'thief', 'beetle', 'thrower'], 0.4],
      [540, ['yeti', 'wolf', 'thief', 'beetle', 'thrower'], 0.3]
    ];
    const w = new World({ seed: 'm4-waves' });
    const pass = expected.every(([t, types, interval]) => {
      w.time = t;
      const wave = w.wave();
      return wave.interval === interval && wave.types.join(',') === types.join(',');
    });
    ok(pass, 'M4 波次表在 0/1/2/3/5/7/9 分钟的种类与间隔全部符合 3.7');
  }

  // M4. 生命按“已过整分钟”增长
  {
    const w = new World({ seed: 'm4-hp-scale' });
    w.time = 60;
    const at1 = w.spawnEnemy('wolf', 100, 100).hp;
    w.time = 300;
    const at5 = w.spawnEnemy('wolf', 100, 100).hp;
    const baseRatio = (1 + 5 * DATA.hpScalePerMin) / (1 + 1 * DATA.hpScalePerMin);
    ok(Math.abs(at1 - 6.9) < 1e-9 && Math.abs(at5 - 10.5) < 1e-9 &&
      Math.abs(at5 / at1 - baseRatio) < 1e-9,
      `M4 敌人生命随分钟增长：冰狼 1 分钟 ${at1.toFixed(2)}，5 分钟 ${at5.toFixed(2)}`);
  }

  // M4. 冰狼成群，投掷者保持距离并投掷可命中的冰块
  {
    const w = new World({ seed: 'm4-wolf-pack' });
    w.spawnT = 1e9; w.weapons.length = 0;
    const before = w.enemies.length;
    PN.Waves.spawnGroup(w, 'wolf', w.player.x + 300, w.player.y);
    ok(w.enemies.length - before === DATA.enemies.wolf.groupSize,
      `M4 冰狼成群出现（一次 ${DATA.enemies.wolf.groupSize} 只）`);

    const t = new World({ seed: 'm4-thrower' });
    t.spawnT = 1e9; t.weapons.length = 0; t.player.hp = 500;
    const thrower = t.spawnEnemy('thrower', t.player.x + 280, t.player.y);
    let threw = 0;
    for (let i = 0; i < 3.2 / DT; i++) {
      t.step(DT);
      for (const ev of t.events) if (ev.type === 'enemyShoot') threw++;
      t.events.length = 0;
    }
    const distance = Math.abs(thrower.x - t.player.x);
    ok(threw > 0 && distance > 160 && distance < 200,
      `M4 投掷者保持约 ${distance.toFixed(0)}px 距离并投出 ${threw} 块冰`);

    const hit = new World({ seed: 'm4-ice-hit' });
    hit.spawnT = 1e9; hit.weapons.length = 0; hit.player.hp = 100; hit.player.inv = 0;
    const p = hit.player, cfg = DATA.enemies.thrower.projectile;
    hit.addEnemyShot({ x: p.x - 30, y: p.y, vx: cfg.speed, vy: 0, r: cfg.radius, dmg: cfg.dmg, life: 1 });
    for (let i = 0; i < 20 && hit.enemyShots.length; i++) hit.step(DT);
    ok(Math.abs(hit.player.hp - (100 - cfg.dmg)) < 1e-9,
      `M4 投掷者冰块命中玩家后生命 100 → ${hit.player.hp}`);
  }

  // M4. 雪橇犬自动追踪并咬击
  {
    const w = new World({ seed: 'm4-dog' });
    w.spawnT = 1e9; w.weapons.length = 0; w.addWeapon('sledDog');
    const e = w.spawnEnemy('beetle', w.player.x + 120, w.player.y);
    e.speed = 0; e.hp = e.maxHp = 500;
    const start = w.player.x - DATA.weapons.sledDog.levels[0].follow;
    for (let i = 0; i < 1 / DT; i++) w.step(DT);
    const dog = w.weapons[0].dogs[0];
    ok(w.weapons[0].dogs.length === 1 && dog.x > start && e.hp < e.maxHp,
      `M4 雪橇犬自动追咬，1 秒后甲虫生命降至 ${e.hp.toFixed(0)}`);
  }

  // M4. 拾取范围、伤害、御寒三种被动
  {
    const w = new World({ seed: 'm4-passives' });
    for (const id of ['pickup', 'damage', 'coldResist']) {
      w.addPassive(id).level = 1;
      w.applyPassive(id);
    }
    ok(Math.abs(w.player.pickup - DATA.player.pickup * 1.25) < 1e-9,
      `M4 拾取范围被动：${DATA.player.pickup} → ${w.player.pickup}`);
    ok(Math.abs(w.damageScale - 1.1) < 1e-9,
      `M4 伤害被动：伤害倍率 ${w.damageScale.toFixed(2)}`);

    w.spawnT = 1e9; w.weapons.length = 0; w.player.hp = 1e12;
    w.fire.fuel = DATA.fire.fuelMax; PN.Fire.sync(w);
    w.player.x = w.fire.x + w.fire.radius + 50; w.player.y = w.fire.y;
    for (let i = 0; i < 1 / DT; i++) w.step(DT);
    ok(Math.abs(w.player.cold - DATA.cold.gainPerSec * 0.85) < 0.02,
      `M4 御寒被动：光圈外 1 秒寒冷为 ${w.player.cold.toFixed(2)}`);
  }

  // M4. 5:00 精英冰甲虫、宝箱与直接升级
  {
    const w = new World({ seed: 'm4-elite' });
    w.spawnT = 1e9; w.weapons.length = 0; w.player.hp = 1e12; w.time = 299.99;
    w.step(DT);
    const elite = w.enemies.find(e => e.type === 'eliteBeetle');
    const expectedHp = DATA.enemies.eliteBeetle.hp * 8 * (1 + 5 * DATA.hpScalePerMin);
    ok(elite && Math.abs(elite.hp - expectedHp) < 1e-9,
      `M4 5:00 出现精英冰甲虫（生命 ×8 = ${expectedHp}）`);
    w.damageEnemy(elite, expectedHp * 2, 0, 0);
    ok(w.chestDrops.length === 1, 'M4 精英冰甲虫死亡后必掉宝箱');
    w.player.x = w.chestDrops[0].x; w.player.y = w.chestDrops[0].y;
    const before = w.level;
    w.stepChests(DT);
    ok(w.chestDrops.length === 0 && w.level === before + 1 && w.upgrading,
      `M4 拾取宝箱直接升级：Lv.${before} → Lv.${w.level}`);
  }

  // M4. 10:00 Boss、冲锋预警/冲锋、每 10 秒召唤 8 只冰狼
  let bossWorld = null;
  {
    const w = new World({ seed: 'm4-boss-ability' });
    bossWorld = w;
    w.spawnT = 1e9; w.weapons.length = 0; w.player.hp = 1e12; w.time = 599.99;
    w.step(DT);
    const boss = w.enemies.find(e => e.isBoss);
    ok(boss && boss.type === 'titan' && boss.hp === DATA.enemies.titan.hp,
      `M4 10:00 出现极夜巨人（${boss ? boss.hp : 0} 生命）`);
    const order = [];
    let summoned = 0;
    for (let i = 0; i < 13.5 / DT; i++) {
      w.step(DT);
      for (const ev of w.events) {
        if (ev.type === 'bossWarn' || ev.type === 'bossCharge') order.push(ev.type);
        if (ev.type === 'summon') summoned += ev.count;
      }
      w.events.length = 0;
    }
    ok(order[0] === 'bossWarn' && order.filter(x => x === 'bossCharge').length === 2,
      'M4 Boss 每 6 秒冲锋且每次先产生预警再冲撞');
    ok(summoned === DATA.enemies.titan.abilities.summonCount &&
      w.enemies.filter(e => e.type === 'wolf').length === summoned,
      `M4 Boss 每 10 秒召唤 ${summoned} 只冰狼`);
  }

  // M4. 转圈机器人跑到 10:00；测试用高生命避免随机升级分支干扰日程验收
  {
    const w = new World({ seed: 'm4-boss-run' });
    w.player.hp = 1e12; w.spawnT = 1e9;
    let steps = 0;
    while (!w.over && w.time < 600.1) {
      if (w.upgrading) { w.chooseUpgrade(w.upgradeOptions[0].key); continue; }
      circle(150)(w);
      w.step(DT); steps++;
      w.events.length = 0;
    }
    const boss = w.enemies.find(e => e.isBoss);
    ok(boss && w.time >= DATA.schedule.boss.t,
      `M4 转圈机器人 ${Math.floor(steps * DT / 60)}:${String(Math.floor(steps * DT % 60)).padStart(2, '0')} 见到 Boss`);
  }

  // M4. Boss 死亡为通关；生命归零为死亡，二者都可结算
  {
    const boss = bossWorld.enemies.find(e => e.isBoss);
    bossWorld.damageEnemy(boss, boss.hp + 1, 0, 0);
    ok(bossWorld.over && bossWorld.outcome === 'victory',
      'M4 Boss 被击败后 world.outcome 为 victory');

    const dead = new World({ seed: 'm4-death-result' });
    dead.spawnT = 1e9; dead.weapons.length = 0; dead.player.hp = 1;
    dead.spawnEnemy('yeti', dead.player.x + 5, dead.player.y);
    dead.step(DT);
    ok(dead.over && dead.outcome === 'death',
      'M4 玩家生命归零后 world.outcome 为 death');
  }

  // M4. 300 个普通敌人 + Boss 同屏性能
  {
    const w = new World({ seed: 'm4-perf' });
    w.spawnT = 1e9; w.player.hp = 1e12; w.addWeapon('iceRing'); w.addWeapon('torch'); w.addWeapon('sledDog');
    w.fire.fuel = DATA.fire.fuelMax; PN.Fire.sync(w);
    w.spawnEnemy('titan', w.player.x + 220, w.player.y).speed = 0;
    for (let i = 0; i < DATA.maxEnemies; i++) {
      const e = w.spawnEnemy('yeti', w.fire.x + (i % 20) * 50, w.fire.y + Math.floor(i / 20) * 50);
      e.speed = 0; e.dmg = 0;
    }
    w.enemies.find(e => e.isBoss).dmg = 0;
    const t0 = performance.now(), N = 600;
    for (let i = 0; i < N; i++) { w.step(DT); w.events.length = 0; }
    const us = (performance.now() - t0) / N * 1000;
    ok(us < 4000 && w.enemies.filter(e => e.isBoss).length === 1,
      `M4 300 敌人 + Boss 同屏每步 ${us.toFixed(0)} 微秒`);
  }
}
