/* M6 无头验收：金币、永久强化、角色、存档与历史最佳。 */
export function runM6Tests({ ok, World, DATA, PN }) {
  // 金币：通关奖励必须高于长局死亡，长局死亡高于短局死亡。
  {
    const P = PN.Progress;
    const short = P.coinsFor(180, 25, 'death');
    const long = P.coinsFor(540, 120, 'death');
    const victory = P.coinsFor(600, 120, 'victory');
    ok(victory > long && long > short,
      `M6 金币结算：短局 ${short} < 长局死亡 ${long} < 通关 ${victory}`);
  }

  // 8 金币买不起首级 20 金币；补足后购买扣款、等级与下一阶价格正确。
  {
    const P = PN.Progress, save = P.defaultSave();
    save.coins = 8;
    const price = P.upgradePrice('maxHp', 0);
    const denied = P.buyUpgrade(save, 'maxHp');
    save.coins = 55;
    const bought = P.buyUpgrade(save, 'maxHp');
    const nextPrice = P.upgradePrice('maxHp', 1);
    ok(price === 20 && !denied.ok && denied.reason === 'coins' && denied.missing === 12,
      'M6 8 金币时无法购买 20 金币的升级，并提示还差 12');
    ok(bought.ok && save.coins === 35 && save.upgrades.maxHp === 1 && nextPrice > price,
      `M6 购买后余额 ${save.coins}、等级 ${save.upgrades.maxHp}，价格 20 → ${nextPrice}`);
  }

  // 永久强化只影响下一局开局；同一存档直接构造新 World 即可验证。
  {
    const P = PN.Progress, save = P.defaultSave();
    save.upgrades.maxHp = 2;
    save.upgrades.speed = 1;
    save.upgrades.fuel = 2;
    const w = new World({ seed: 'm6-start', save });
    const hp = DATA.player.hp + DATA.meta.upgrades.maxHp.per * 2;
    const speed = DATA.player.speed * (1 + DATA.meta.upgrades.speed.per);
    const fuel = DATA.fire.fuelStart + DATA.meta.upgrades.fuel.per * 2;
    ok(w.player.maxHp === hp && w.player.hp === hp &&
      Math.abs(w.player.speed - speed) < 1e-9 && w.fire.fuel === fuel,
      `M6 永久强化下一局生效：生命 ${hp}、移速 ${speed}、初始燃料 ${fuel}`);
  }

  // 两个角色使用同一种子开局，初始战斗/生存属性仍明显不同。
  {
    const P = PN.Progress, a = P.defaultSave(), b = P.defaultSave();
    b.unlocked.hunter = true; b.selectedCharacter = 'hunter';
    const keeper = new World({ seed: 'm6-role', save: a });
    const hunter = new World({ seed: 'm6-role', save: b });
    ok(keeper.character !== hunter.character &&
      keeper.player.maxHp !== hunter.player.maxHp &&
      keeper.player.speed !== hunter.player.speed &&
      keeper.damageScale !== hunter.damageScale,
      `M6 角色属性不同：${keeper.character} ${keeper.player.maxHp}HP/${keeper.player.speed}速 ` +
      `vs ${hunter.character} ${hunter.player.maxHp}HP/${hunter.player.speed}速`);
  }

  // 存档使用 pn_ 前缀往返一致；坏 JSON 不抛异常并返回给定默认档。
  {
    const P = PN.Progress, S = PN.Storage, map = new Map();
    const fake = {
      getItem(k) { return map.has(k) ? map.get(k) : null; },
      setItem(k, v) { map.set(k, v); }
    };
    const save = P.defaultSave();
    save.coins = 123; save.unlocked.hunter = true; save.selectedCharacter = 'hunter';
    save.upgrades.fuel = 3; save.best = { time: 456, kills: 78, victories: 2, totalKills: 901 };
    const wrote = S.write('save', save, fake);
    const loaded = S.read('save', null, fake);
    const roundtrip = JSON.stringify(loaded) === JSON.stringify(save);
    map.set('pn_save', '{broken json');
    const fallback = P.defaultSave();
    let threw = false, bad;
    try { bad = S.read('save', fallback, fake); } catch (e) { threw = true; }
    ok(wrote && map.has('pn_save') && roundtrip,
      'M6 存档以 pn_ 前缀写入，金币、购买、角色和历史最佳往返一致');
    ok(!threw && JSON.stringify(bad) === JSON.stringify(fallback),
      'M6 损坏 JSON 不抛异常，并安全回退到默认档');
  }

  // 更好的成绩更新；更差成绩不覆盖最佳，但总击杀继续累计。
  {
    const P = PN.Progress, save = P.defaultSave();
    P.recordRun(save, 480, 60, 'death');
    const best = { ...save.best };
    const worse = P.recordRun(save, 180, 20, 'death');
    const sameBest = save.best.time === best.time && save.best.kills === best.kills;
    P.recordRun(save, 600, 80, 'victory');
    ok(sameBest && !worse.newBestTime && !worse.newBestKills && save.best.totalKills === 160,
      'M6 更差成绩不覆盖最长存活/最高击杀，总击杀仍累计');
    ok(save.best.victories === 1 && save.best.time === 600 && save.best.kills === 80,
      'M6 通关次数、最长存活和最高击杀持久化字段均正确更新');
  }
}
