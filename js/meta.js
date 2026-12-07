/* meta.js — 局外金币、永久强化、角色与历史最佳的纯规则。不碰 DOM。 */
(function (PN) {
  'use strict';

  function finite(v, fallback) {
    return Number.isFinite(v) ? v : fallback;
  }

  function whole(v, lo, hi, fallback) {
    v = Math.floor(finite(v, fallback));
    return Math.max(lo, Math.min(hi, v));
  }

  function defaultSave() {
    const upgrades = {};
    for (const id in PN.DATA.meta.upgrades) upgrades[id] = 0;
    return {
      version: 1,
      coins: PN.DATA.meta.startingCoins,
      selectedCharacter: 'keeper',
      upgrades,
      unlocked: { keeper: true },
      best: { time: 0, kills: 0, victories: 0, totalKills: 0 }
    };
  }

  function normalize(raw) {
    const save = defaultSave(), src = raw && typeof raw === 'object' ? raw : {};
    save.coins = whole(src.coins, 0, Number.MAX_SAFE_INTEGER, save.coins);
    save.upgrades = {};
    for (const id in PN.DATA.meta.upgrades) {
      save.upgrades[id] = whole(src.upgrades && src.upgrades[id], 0,
        PN.DATA.meta.upgradeMaxLevel, 0);
    }
    save.unlocked = { keeper: true };
    for (const id in PN.DATA.meta.characters) {
      const def = PN.DATA.meta.characters[id];
      if (id === 'keeper' || def.price === 0 || (src.unlocked && src.unlocked[id] === true)) {
        save.unlocked[id] = true;
      }
    }
    if (save.unlocked[src.selectedCharacter]) save.selectedCharacter = src.selectedCharacter;
    const best = src.best && typeof src.best === 'object' ? src.best : {};
    save.best = {
      time: Math.max(0, finite(best.time, 0)),
      kills: whole(best.kills, 0, Number.MAX_SAFE_INTEGER, 0),
      victories: whole(best.victories, 0, Number.MAX_SAFE_INTEGER, 0),
      totalKills: whole(best.totalKills, 0, Number.MAX_SAFE_INTEGER, 0)
    };
    return save;
  }

  function coinsFor(time, kills, outcome) {
    const C = PN.DATA.meta.coin;
    const earned = Math.max(0, finite(time, 0)) / 60 * C.perMinute +
      Math.max(0, finite(kills, 0)) * C.perKill +
      (outcome === 'victory' ? C.victoryBonus : 0);
    return Math.max(0, Math.floor(earned));
  }

  function upgradePrice(id, level) {
    const def = PN.DATA.meta.upgrades[id];
    if (!def || level >= PN.DATA.meta.upgradeMaxLevel) return null;
    return def.priceBase + def.priceStep * Math.max(0, level);
  }

  function buyUpgrade(save, id) {
    const def = PN.DATA.meta.upgrades[id];
    if (!def) return { ok: false, reason: 'unknown' };
    const level = save.upgrades[id] || 0;
    const price = upgradePrice(id, level);
    if (price == null) return { ok: false, reason: 'max', level, price: null };
    if (save.coins < price) {
      return { ok: false, reason: 'coins', level, price, missing: price - save.coins };
    }
    save.coins -= price;
    save.upgrades[id] = level + 1;
    return { ok: true, level: level + 1, price, coins: save.coins };
  }

  function unlockCharacter(save, id) {
    const def = PN.DATA.meta.characters[id];
    if (!def) return { ok: false, reason: 'unknown' };
    if (save.unlocked[id]) return { ok: true, already: true, coins: save.coins };
    if (save.coins < def.price) {
      return { ok: false, reason: 'coins', price: def.price, missing: def.price - save.coins };
    }
    save.coins -= def.price;
    save.unlocked[id] = true;
    save.selectedCharacter = id;
    return { ok: true, price: def.price, coins: save.coins };
  }

  function selectCharacter(save, id) {
    if (!PN.DATA.meta.characters[id] || !save.unlocked[id]) return false;
    save.selectedCharacter = id;
    return true;
  }

  function startStats(save) {
    const normalized = normalize(save);
    const D = PN.DATA, id = normalized.selectedCharacter;
    const character = D.meta.characters[id];
    const maxHpLevel = normalized.upgrades.maxHp;
    const speedLevel = normalized.upgrades.speed;
    const pickupLevel = normalized.upgrades.pickup;
    const fuelLevel = normalized.upgrades.fuel;
    return {
      character: id,
      maxHp: character.hp + D.meta.upgrades.maxHp.per * maxHpLevel,
      speed: character.speed * (1 + D.meta.upgrades.speed.per * speedLevel),
      pickup: character.pickup * (1 + D.meta.upgrades.pickup.per * pickupLevel),
      fuel: D.fire.fuelStart + D.meta.upgrades.fuel.per * fuelLevel,
      damageScale: character.damageScale,
      coldResist: character.coldResist
    };
  }

  function recordRun(save, time, kills, outcome) {
    const safeTime = Math.max(0, finite(time, 0));
    const safeKills = whole(kills, 0, Number.MAX_SAFE_INTEGER, 0);
    const earned = coinsFor(safeTime, safeKills, outcome);
    const newBestTime = safeTime > save.best.time;
    const newBestKills = safeKills > save.best.kills;
    save.coins += earned;
    save.best.time = Math.max(save.best.time, safeTime);
    save.best.kills = Math.max(save.best.kills, safeKills);
    save.best.totalKills += safeKills;
    if (outcome === 'victory') save.best.victories++;
    return { earned, newBestTime, newBestKills };
  }

  PN.Progress = {
    defaultSave, normalize, coinsFor, upgradePrice, buyUpgrade,
    unlockCharacter, selectCharacter, startStats, recordRun
  };
})(globalThis.PN = globalThis.PN || {});
