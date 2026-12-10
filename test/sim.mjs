// 无头测试：node test/sim.mjs
// 在一个没有 window / document 的沙箱里加载逻辑层，所以逻辑层一旦碰 DOM 就会直接报错。
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const sandbox = vm.createContext({ console });
for (const f of ['core', 'data', 'meta', 'pickups', 'enemies', 'boss', 'fire', 'waves', 'weapons', 'world', 'storage']) {
  vm.runInContext(readFileSync(new URL(`../js/${f}.js`, import.meta.url), 'utf8'), sandbox, { filename: `js/${f}.js` });
}
const PN = sandbox.PN, { C, World, DATA } = PN, DT = C.STEP;

let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS  ' : 'FAIL  ') + msg); if (!c) fails++; };
const fmt = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

function check(w, tag) {
  const p = w.player;
  if (![p.x, p.y, p.hp, w.time].every(Number.isFinite)) throw new Error(tag + ': 玩家出现 NaN');
  if (p.x < p.r - 1e-6 || p.x > C.WORLD - p.r + 1e-6 || p.y < p.r - 1e-6 || p.y > C.WORLD - p.r + 1e-6) throw new Error(tag + ': 玩家跑出世界');
  const lo = -C.MARGIN - 60, hi = C.WORLD + C.MARGIN + 60;
  for (const e of w.enemies) {
    if (!Number.isFinite(e.x) || !Number.isFinite(e.y) || !Number.isFinite(e.hp)) throw new Error(tag + ': 敌人出现 NaN');
    if (e.x < lo || e.x > hi || e.y < lo || e.y > hi) throw new Error(`${tag}: 敌人跑出边缘 (${e.x.toFixed(0)}, ${e.y.toFixed(0)})`);
  }
  if (w.enemies.length > DATA.maxEnemies) throw new Error(tag + ': 敌人数量超过上限');
  if (w.shots.length > 200) throw new Error(tag + ': 子弹数量失控');
}

/* 跑一局。bot(world) 每步决定移动方向。 */
function run(seed, bot, maxSec) {
  const w = new World({ seed });
  let overs = 0, steps = 0;
  while (!w.over && w.time < maxSec) {
    if (w.upgrading) { w.chooseUpgrade(w.upgradeOptions[0].key); continue; }
    if (bot) bot(w);
    w.step(DT); steps++;
    for (const e of w.events) if (e.type === 'over') overs++;
    w.events.length = 0;
    if (steps % 10 === 0) check(w, 'seed ' + seed);
  }
  return { w, overs, steps };
}

/* 绕着篝火转圈的机器人 */
const circle = R => w => {
  const p = w.player, f = w.fire, a = Math.atan2(p.y - f.y, p.x - f.x), d = Math.hypot(p.x - f.x, p.y - f.y), k = (R - d) / 50;
  w.setInput(-Math.sin(a) + Math.cos(a) * k, Math.cos(a) + Math.sin(a) * k);
};

// 1. 原地不动会死
{
  const { w, overs } = run('idle', null, 300);
  ok(w.over && w.player.hp === 0 && overs === 1, `原地不动的玩家会被打死，结束事件只触发一次（撑了 ${fmt(w.time)}，击杀 ${w.kills}）`);
  const t = w.time; w.step(DT); w.step(DT);
  ok(w.time === t, '结束后世界不再推进');
}

// 2. 雪球能打死雪怪
{
  const w = new World({ seed: 'kill' });
  w.spawnT = 1e9;
  const e = w.spawnEnemy('yeti', w.player.x + 150, w.player.y);
  let kill = 0, shoot = 0;
  for (let i = 0; i < 120; i++) { w.step(DT); for (const ev of w.events) { if (ev.type === 'kill') kill++; if (ev.type === 'shoot') shoot++; } w.events.length = 0; }
  ok(kill === 1 && w.kills === 1 && w.enemies.length === 0 && e.dead, `雪球打死了雪怪（开了 ${shoot} 枪）`);
  ok(w.shots.length === 0, '子弹命中后消失');
}

// 3. 受伤后有无敌时间
{
  const w = new World({ seed: 'hurt' });
  w.spawnT = 1e9; w.weapons.length = 0;
  for (let i = 0; i < 5; i++) w.spawnEnemy('yeti', w.player.x + 6 + i, w.player.y + i);
  for (let i = 0; i < 24; i++) w.step(DT);   // 0.4 秒
  ok(w.player.hp === 100 - DATA.enemies.yeti.dmg, `被 5 只雪怪贴身 0.4 秒只掉一次血（剩 ${w.player.hp}）`);
}

// 4. 同一个种子结果完全一样
{
  const a = run('same', circle(140), 90).w, b = run('same', circle(140), 90).w, c = run('other', circle(140), 90).w;
  ok(a.kills === b.kills && a.time === b.time && a.player.hp === b.player.hp && a.uid === b.uid, `同一个种子两次结果一致（击杀 ${a.kills}，剩余生命 ${a.player.hp}）`);
  ok(a.kills !== c.kills || a.player.hp !== c.player.hp || a.uid !== c.uid, '换一个种子结果不同');
}

// 5. 玩家出不了世界
{
  const { w } = run('wall', w => w.setInput(-1, -0.3), 40);
  ok(w.player.x === w.player.r && w.player.y === w.player.r, '一直往左上走会停在世界边缘');
  ok(w.enemies.every(e => Math.abs(e.x - w.player.x) < 2000), '玩家在角落时敌人照常生成');
}

// 6. 生命随分钟增长、波次按时间切换
{
  const w = new World({ seed: 'scale' });
  w.time = 59; const a = w.spawnEnemy('yeti', 0, 0).hp;
  w.time = 125; const b = w.spawnEnemy('yeti', 0, 0).hp;
  ok(a === 10 && Math.abs(b - 13) < 1e-9, `雪怪生命：第 1 分钟内 ${a}，过了 2 分钟 ${b}`);
  w.time = 0; const i0 = w.wave().interval; w.time = 61; const i1 = w.wave().interval; w.time = 9999; const i2 = w.wave().interval;
  ok(i0 === 1 && i1 === 0.8 && i2 === 0.3, `生成间隔随时间缩短：${i0}s → ${i1}s → ${i2}s`);
}

// 7. 敌人数量有上限 + 性能
{
  const w = new World({ seed: 'cap' });
  w.weapons.length = 0; w.player.hp = 1e12;
  while (w.time < 420) { w.step(DT); w.events.length = 0; }
  ok(w.enemies.length === DATA.maxEnemies, `没有武器站 7 分钟，敌人停在上限 ${w.enemies.length}`);
  w.addWeapon('snowball');
  const t0 = performance.now(), N = 1200;
  for (let i = 0; i < N; i++) { w.step(DT); w.events.length = 0; }
  const us = (performance.now() - t0) / N * 1000;
  ok(us < 4000, `300 个敌人时每步 ${us.toFixed(0)} 微秒（一帧的预算是 16667 微秒）`);
  check(w, 'cap');
}

// 8. 转圈机器人跑一局：全程不出 NaN、不越界
{
  const res = [];
  for (let s = 1; s <= 6; s++) { const { w } = run('bot' + s, circle(110 + s * 25), 600); res.push(w); }
  ok(res.every(w => w.kills > 0), '6 局转圈机器人全程没有 NaN 或越界');
  console.log('      ' + res.map(w => `${fmt(w.time)}${w.over ? '' : '+'}/${w.kills}杀`).join('  ') + '   （+ 表示撑满 10 分钟没死）');
}

// M2. 击杀掉落经验宝石；原地不动时会被吸入拾取范围并触发升级
{
  const w = new World({ seed: 'm2-xp' });
  w.spawnT = 1e9; w.weapons.length = 0;
  for (let i = 0; i < 10; i++) {
    const e = w.spawnEnemy('yeti', w.player.x + 20 + i, w.player.y);
    w.damageEnemy(e, 999, 0, 0);
  }
  ok(w.gems.length === 10 && w.gems.every(g => g.value === DATA.enemies.yeti.xp), '每个被击杀的敌人掉落对应经验宝石');
  for (let i = 0; i < 30 && !w.upgrading; i++) w.step(DT);
  ok(w.kills === 10 && w.level === 2 && w.xp === 0 && w.upgrading, '拾取经验达到 10 点后从 1 级升到 2 级');
}

// M2. 升级选择期间世界完全暂停
{
  const w = new World({ seed: 'm2-pause' });
  w.spawnT = 1e9; w.weapons.length = 0;
  const e = w.spawnEnemy('yeti', w.player.x + 200, w.player.y);
  w.addShot({ x: 100, y: 100, vx: 100, vy: 0, r: 5, dmg: 1, pierce: 1, life: 5 });
  w.gainXp(w.xpForLevel());
  const time = w.time, ex = e.x, sx = w.shots[0].x;
  for (let i = 0; i < 30; i++) w.step(DT);
  ok(w.upgrading && w.time === time && e.x === ex && w.shots[0].x === sx, '升级面板打开时时间、敌人与子弹都不再移动');
}

// M2. 三选一无重复，满级项不进入候选
{
  const w = new World({ seed: 'm2-options' });
  w.addWeapon('torch').level = DATA.progression.maxLevel;
  w.addPassive('speed').level = DATA.progression.maxLevel;
  w.gainXp(w.xpForLevel());
  const keys = w.upgradeOptions.map(o => o.key);
  ok(keys.length === DATA.progression.choices && new Set(keys).size === keys.length, '升级面板提供 3 个互不重复的选项');
  ok(!keys.includes('weapon:torch') && !keys.includes('passive:speed'), '已经 5 级的武器和被动不再出现在候选里');
}

// M2. 武器槽与被动槽上限均为 4，满槽后不再提供该类新项目
{
  DATA.weapons.testFourth = {
    name: '测试武器', behavior: 'projectile',
    levels: DATA.weapons.snowball.levels.map(v => ({ ...v }))
  };
  DATA.passives.testFourth = { name: '测试被动', short: '测', per: 0.01 };
  const w = new World({ seed: 'm2-slots' });
  w.weapons.length = 0; w.passives.length = 0;
  for (const id of ['snowball', 'iceRing', 'torch', 'testFourth']) {
    w.addWeapon(id).level = 2;
  }
  for (const id of ['speed', 'maxHp', 'cooldown', 'testFourth']) {
    w.addPassive(id).level = 2;
  }
  const opts = w.rollUpgradeOptions();
  ok(w.weapons.length === 4 && w.passives.length === 4, '武器槽与被动槽都能达到 4 个且不超过上限');
  ok(opts.every(o => !o.isNew), '两类槽位都满后，候选只剩已有项目的升级');
  delete DATA.weapons.testFourth; delete DATA.passives.testFourth;
}

// M2. 冰锥环持续造成伤害
{
  const w = new World({ seed: 'm2-ice' });
  w.spawnT = 1e9; w.weapons.length = 0; w.addWeapon('iceRing');
  const e = w.spawnEnemy('yeti', w.player.x + 60, w.player.y); e.speed = 0;
  for (let i = 0; i < 30 && e.hp === e.maxHp; i++) w.step(DT);
  ok(e.hp < e.maxHp, `冰锥环命中环形范围内的敌人（剩余 ${e.hp} 生命）`);
}

// M2. 火把朝面向方向造成扇形伤害
{
  const w = new World({ seed: 'm2-torch' });
  w.spawnT = 1e9; w.weapons.length = 0; w.addWeapon('torch');
  w.player.fx = 1; w.player.fy = 0;
  const front = w.spawnEnemy('yeti', w.player.x + 55, w.player.y); front.speed = 0;
  const back = w.spawnEnemy('yeti', w.player.x - 55, w.player.y); back.speed = 0;
  for (let i = 0; i < 30 && front.hp === front.maxHp; i++) w.step(DT);
  ok(front.hp < front.maxHp && back.hp === back.maxHp, '火把只烧到面向扇区内的敌人');
}

// M2. 三种被动分别改变移速、最大生命和武器冷却
{
  const w = new World({ seed: 'm2-passives' });
  for (const id of ['speed', 'maxHp', 'cooldown']) {
    const v = w.addPassive(id); v.level = 1; w.applyPassive(id);
  }
  ok(w.player.speed === DATA.player.speed * 1.08, `移速被动升到 1 级后速度为 ${w.player.speed}`);
  ok(w.player.maxHp === DATA.player.hp + 20 && w.player.hp === w.player.maxHp, '最大生命被动提高上限并补足新增生命');
  ok(w.cooldownScale === 0.92, `冷却被动升到 1 级后冷却倍率为 ${w.cooldownScale}`);
}

// M2. 连续升级不会卡住，选项始终符合槽位和满级约束
{
  const w = new World({ seed: 'm2-ten-levels' });
  for (let i = 0; i < 10; i++) {
    w.gainXp(w.xpForLevel());
    if (!w.upgrading || !w.upgradeOptions.length) break;
    w.chooseUpgrade(w.upgradeOptions[0].key);
  }
  ok(w.level === 11, `连续完成 10 次升级，当前等级 ${w.level}`);
}

// M3. 燃料随时间消耗，光圈半径由燃料线性决定
{
  const w = new World({ seed: 'm3-fuel' });
  w.spawnT = 1e9; w.weapons.length = 0; w.player.hp = 1e12;
  for (let i = 0; i < 30 / DT; i++) w.step(DT);
  ok(Math.abs(w.fire.fuel - 40) <= 1, `篝火 30 秒后燃料为 ${w.fire.fuel.toFixed(2)}（70 → 40）`);
  w.fire.fuel = DATA.fire.fuelMax; PN.Fire.sync(w);
  const high = w.fire.radius;
  w.fire.fuel = 0; PN.Fire.sync(w);
  const low = w.fire.radius;
  ok(Math.abs(high - 320) < 1e-9 && Math.abs(low - 120) < 1e-9, `光圈半径随燃料线性变化：100 → ${high}px，0 → ${low}px`);
}

// M3. 光圈外寒冷积累，满值后开始掉血；熄灭的篝火中心也算光圈外
{
  const w = new World({ seed: 'm3-cold' });
  w.spawnT = 1e9; w.weapons.length = 0; w.player.hp = 1e12;
  w.fire.fuel = DATA.fire.fuelMax; PN.Fire.sync(w);
  w.player.x = w.fire.x + w.fire.radius + 80; w.player.y = w.fire.y;
  for (let i = 0; i < 1 / DT; i++) w.step(DT);
  ok(Math.abs(w.player.cold - 8) < 0.01, `光圈外寒冷每秒增加 8，1 秒后为 ${w.player.cold.toFixed(2)}`);
  w.fire.fuel = 0; PN.Fire.sync(w); w.player.x = w.fire.x; w.player.y = w.fire.y;
  w.player.cold = DATA.cold.max; w.player.hp = 100;
  for (let i = 0; i < 2 / DT; i++) w.step(DT);
  ok(w.player.inLight === false && Math.abs(w.player.hp - 90) < 0.02, `燃料归零后篝火中心也在光圈外，2 秒寒冷伤害后剩 ${w.player.hp.toFixed(1)} 生命`);
}

// M3. 回到光圈内后寒冷快速回落且不再掉血
{
  const w = new World({ seed: 'm3-warm' });
  w.spawnT = 1e9; w.weapons.length = 0; w.player.hp = 100;
  w.fire.fuel = DATA.fire.fuelMax; PN.Fire.sync(w);
  w.player.x = w.fire.x; w.player.y = w.fire.y; w.player.cold = DATA.cold.max; w.player.frozen = true;
  for (let i = 0; i < 1 / DT; i++) w.step(DT);
  ok(Math.abs(w.player.cold - 80) < 0.01 && w.player.hp === 100, `回到光圈内寒冷每秒回落 20，1 秒后为 ${w.player.cold.toFixed(2)} 且不掉血`);
}

// M3. 木柴与经验宝石分开拾取，带到篝火旁每根补充 12 燃料
{
  const w = new World({ seed: 'm3-wood' });
  w.spawnT = 1e9; w.weapons.length = 0; w.player.hp = 1e12;
  w.fire.fuel = 20; PN.Fire.sync(w);
  w.player.x = w.fire.x + 180; w.player.y = w.fire.y;
  w.dropWood(w.player.x, w.player.y);
  w.step(DT);
  const picked = w.wood === 1 && w.gems.length === 0;
  w.player.x = w.fire.x; w.player.y = w.fire.y;
  const before = w.fire.fuel;
  w.step(DT);
  ok(picked && w.wood === 0 && Math.abs(w.fire.fuel - (before + 12 - DT)) < 1e-9,
    `木柴被单独拾取，走近篝火后燃料增加 12（${before.toFixed(2)} → ${w.fire.fuel.toFixed(2)}）`);
}

// M3. 偷火贼碰到篝火会扣 10 燃料；击杀时必掉木柴
{
  const w = new World({ seed: 'm3-thief' });
  w.spawnT = 1e9; w.weapons.length = 0; w.player.hp = 1e12;
  const e = w.spawnEnemy('thief', w.fire.x + eRadius('thief') + DATA.fire.thiefContactRadius + 12, w.fire.y);
  let before = w.fire.fuel, stole = false;
  for (let i = 0; i < 30 && !stole; i++) {
    before = w.fire.fuel; w.step(DT);
    for (const ev of w.events) if (ev.type === 'steal') stole = true;
    w.events.length = 0;
  }
  ok(stole && Math.abs(w.fire.fuel - (before - DT - DATA.fire.thiefSteal)) < 1e-9,
    `偷火贼接触篝火后偷走 ${DATA.fire.thiefSteal} 燃料`);

  const w2 = new World({ seed: 'm3-thief-drop' });
  w2.spawnT = 1e9; w2.weapons.length = 0;
  const victim = w2.spawnEnemy('thief', w2.player.x + 100, w2.player.y);
  w2.damageEnemy(victim, 999, 0, 0);
  ok(w2.woodDrops.length === 1 && w2.gems.length === 1, '偷火贼被击杀时必掉 1 根木柴');
}

function eRadius(type) { return DATA.enemies[type].radius; }

// M3. 余烬只在有火时发射 3 颗火星，熄火后不产生火星或伤害
{
  const lit = new World({ seed: 'm3-ember-lit' });
  lit.spawnT = 1e9; lit.weapons.length = 0; lit.addWeapon('ember');
  const target = lit.spawnEnemy('yeti', lit.fire.x + 110, lit.fire.y);
  target.speed = 0; target.hp = target.maxHp = 200;
  let emitted = 0;
  for (let i = 0; i < 1 / DT && !emitted; i++) {
    lit.step(DT);
    for (const ev of lit.events) if (ev.type === 'shoot' && ev.weapon === 'ember') emitted++;
    lit.events.length = 0;
  }
  ok(emitted === 1 && lit.shots.length === 3, '余烬武器每轮向光圈内目标发射 3 颗火星');

  const dark = new World({ seed: 'm3-ember-dark' });
  dark.spawnT = 1e9; dark.weapons.length = 0; dark.addWeapon('ember');
  dark.fire.fuel = 0; PN.Fire.sync(dark);
  const victim = dark.spawnEnemy('yeti', dark.fire.x + 110, dark.fire.y);
  victim.speed = 0; victim.hp = victim.maxHp = 200;
  for (let i = 0; i < 3 / DT; i++) dark.step(DT);
  ok(dark.shots.length === 0 && victim.hp === victim.maxHp, '篝火熄灭后余烬不发射火星，也不造成伤害');
}

// M3. 300 敌人时，篝火、寒冷与空格查询仍保持可控的单步耗时
{
  const w = new World({ seed: 'm3-perf' });
  w.spawnT = 1e9; w.weapons.length = 0; w.player.hp = 1e12; w.player.cold = 100;
  w.fire.fuel = 0; PN.Fire.sync(w);
  for (let i = 0; i < DATA.maxEnemies; i++) {
    const e = w.spawnEnemy('yeti', w.fire.x + (i % 20) * 50, w.fire.y + Math.floor(i / 20) * 50);
    e.speed = 0; e.dmg = 0;
  }
  const t0 = performance.now(), N = 600;
  for (let i = 0; i < N; i++) { w.step(DT); w.events.length = 0; }
  const us = (performance.now() - t0) / N * 1000;
  const coldDamage = DATA.cold.damagePerSec * N * DT;
  const damage = 1e12 - w.player.hp;
  ok(us < 4000 && Math.abs(damage - coldDamage) < 0.1,
    `300 敌人 + 篝火寒冷结算每步 ${us.toFixed(0)} 微秒（寒冷伤害 ${damage.toFixed(2)}）`);
  check(w, 'm3-perf');
}

const { runM4Tests } = await import('./m4.mjs');
runM4Tests({ ok, World, DATA, C, DT, run, circle, PN });
const { runM5Tests } = await import('./m5.mjs');
runM5Tests({ ok, World, DATA, C, DT, PN });
const { runM6Tests } = await import('./m6.mjs');
runM6Tests({ ok, World, DATA, C, DT, PN });
const { runM7Tests } = await import('./m7.mjs');
runM7Tests({ ok, World, DATA, C, DT, PN });

console.log(fails ? `\n${fails} 项失败` : '\n全部通过');
process.exit(fails ? 1 : 0);
