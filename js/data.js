/* data.js — 全部数值都在这里。只放数据，不放逻辑。 */
(function (PN) {
  'use strict';

  PN.DATA = {
    player: { hp: 100, speed: 150, radius: 12, pickup: 40, iframe: 0.5 },

    /* M6 局外成长。金币公式：
       floor(存活分钟数 × perMinute + 击杀数 × perKill + 通关奖励)。 */
    meta: {
      startingCoins: 0,
      coin: { perMinute: 12, perKill: 1, victoryBonus: 180 },
      upgradeMaxLevel: 5,
      upgrades: {
        maxHp: { name: '健康体魄', description: '每级 +15 初始生命上限', per: 15, priceBase: 20, priceStep: 10 },
        speed: { name: '轻装踏雪', description: '每级 +3% 初始移速', per: 0.03, priceBase: 20, priceStep: 10 },
        pickup: { name: '雪地目力', description: '每级 +12% 初始拾取范围', per: 0.12, priceBase: 20, priceStep: 10 },
        fuel: { name: '耐燃火种', description: '每级 +5 每局初始燃料', per: 5, priceBase: 20, priceStep: 10 }
      },
      characters: {
        keeper: {
          name: '守夜人', price: 0, description: '生命均衡，适合守住篝火。',
          hp: 100, speed: 150, pickup: 40, damageScale: 1, coldResist: 0, color: '#b8352c',
          startWeapon: 'snowball'
        },
        hunter: {
          name: '雪原猎手', price: 200, description: '身轻而伤害更高，但生命较低。开局带猎弓。',
          hp: 82, speed: 168, pickup: 50, damageScale: 1.12, coldResist: 0, color: '#3f9ea5',
          startWeapon: 'bow', excludeWeapons: ['snowball']
        }
      }
    },

    /* 篝火核心参数：光圈半径在最低与最高燃料之间线性插值 */
    fire: {
      fuelMax: 100,
      fuelStart: 70,
      drainPerSec: 1,
      radiusMin: 120,
      radiusMax: 320,
      thiefSteal: 10,
      woodFuel: 12,
      woodUseRadius: 48,
      thiefContactRadius: 24
    },

    cold: {
      max: 100,
      gainPerSec: 8,
      recoveryPerSec: 20,
      damagePerSec: 5
    },

    wood: {
      dropChance: 0.15,
      radius: 7,
      pickupSpeed: 520
    },

    progression: {
      xpBase: 5,
      xpPerLevel: 5,
      choices: 3,
      maxWeapons: 4,
      maxPassives: 4,
      maxLevel: 5
    },

    experienceGem: { radius: 5, speed: 520 },

    /* 武器：behavior 对应 weapons.js 里的行为函数；levels[0] 是 1 级 */
    weapons: {
      snowball: {
        name: '雪球', behavior: 'projectile',
        levels: [
          { dmg: 10, cd: 0.9, speed: 380, pierce: 1, count: 1, spread: 0.16, range: 420, radius: 5 },
          { dmg: 12, cd: 0.85, speed: 390, pierce: 1, count: 1, spread: 0.16, range: 430, radius: 5 },
          { dmg: 14, cd: 0.8, speed: 400, pierce: 2, count: 1, spread: 0.16, range: 445, radius: 6 },
          { dmg: 17, cd: 0.75, speed: 420, pierce: 2, count: 2, spread: 0.16, range: 460, radius: 6 },
          { dmg: 20, cd: 0.7, speed: 450, pierce: 3, count: 2, spread: 0.16, range: 500, radius: 7 }
        ]
      },
      iceRing: {
        name: '冰锥环', behavior: 'iceRing',
        levels: [
          { dmg: 6, count: 2, radius: 60, rot: Math.PI, hitCd: 0.5, spike: 8 },
          { dmg: 7, count: 3, radius: 66, rot: Math.PI, hitCd: 0.48, spike: 8 },
          { dmg: 8, count: 3, radius: 72, rot: Math.PI * 1.1, hitCd: 0.45, spike: 9 },
          { dmg: 10, count: 4, radius: 80, rot: Math.PI * 1.1, hitCd: 0.42, spike: 9 },
          { dmg: 12, count: 5, radius: 90, rot: Math.PI * 1.2, hitCd: 0.4, spike: 10 }
        ]
      },
      torch: {
        name: '火把', behavior: 'torch',
        levels: [
          { dmg: 14, cd: 1.2, radius: 70, arc: Math.PI / 2, swing: 0.2 },
          { dmg: 17, cd: 1.1, radius: 78, arc: Math.PI / 2, swing: 0.2 },
          { dmg: 20, cd: 1.0, radius: 88, arc: Math.PI / 2, swing: 0.22 },
          { dmg: 24, cd: 0.9, radius: 98, arc: Math.PI / 2, swing: 0.22 },
          { dmg: 28, cd: 0.8, radius: 112, arc: Math.PI / 2, swing: 0.24 }
        ]
      },
      /* 篝火自身朝光圈内目标发射火星；等级数据依次提高伤害、弹数、射程并缩短冷却 */
      ember: {
        name: '余烬', behavior: 'ember',
        levels: [
          { dmg: 15, count: 3, cd: 2.0, speed: 320, pierce: 1, spread: 0.18, range: 320, radius: 4, retry: 0.1 },
          { dmg: 17, count: 3, cd: 1.9, speed: 335, pierce: 1, spread: 0.18, range: 330, radius: 4, retry: 0.1 },
          { dmg: 19, count: 4, cd: 1.8, speed: 350, pierce: 2, spread: 0.18, range: 340, radius: 5, retry: 0.1 },
          { dmg: 22, count: 4, cd: 1.65, speed: 365, pierce: 2, spread: 0.18, range: 350, radius: 5, retry: 0.1 },
          { dmg: 26, count: 5, cd: 1.5, speed: 380, pierce: 3, spread: 0.18, range: 360, radius: 6, retry: 0.1 }
        ]
      },
      /* 雪橇犬追咬最近的敌人；1 级只有 1 只，高等级增加伤害、速度与随从数量。 */
      sledDog: {
        name: '雪橇犬', behavior: 'sledDog',
        levels: [
          { dmg: 8, cd: 0.6, speed: 220, count: 1, range: 360, follow: 72, bite: 10, delay: 0.08 },
          { dmg: 10, cd: 0.56, speed: 230, count: 1, range: 380, follow: 76, bite: 10, delay: 0.08 },
          { dmg: 12, cd: 0.52, speed: 240, count: 1, range: 400, follow: 80, bite: 11, delay: 0.08 },
          { dmg: 14, cd: 0.48, speed: 255, count: 2, range: 420, follow: 84, bite: 12, delay: 0.08 },
          { dmg: 17, cd: 0.42, speed: 270, count: 2, range: 450, follow: 88, bite: 14, delay: 0.08 }
        ]
      },
      /* 雪原猎手的初始武器：单发快箭，穿透强、弹速快，靠预判而不是弹幕覆盖 */
      bow: {
        name: '猎弓', behavior: 'projectile', kind: 'arrow',
        levels: [
          { dmg: 13, cd: 1.0, speed: 780, pierce: 1, count: 1, spread: 0.07, range: 560, radius: 4, kind: 'arrow' },
          { dmg: 16, cd: 0.95, speed: 800, pierce: 1, count: 1, spread: 0.07, range: 580, radius: 4, kind: 'arrow' },
          { dmg: 19, cd: 0.88, speed: 820, pierce: 2, count: 1, spread: 0.07, range: 600, radius: 4, kind: 'arrow' },
          { dmg: 23, cd: 0.8, speed: 850, pierce: 2, count: 2, spread: 0.07, range: 620, radius: 5, kind: 'arrow' },
          { dmg: 27, cd: 0.72, speed: 880, pierce: 3, count: 2, spread: 0.07, range: 650, radius: 5, kind: 'arrow' }
        ]
      }
    },

    passives: {
      speed: { name: '移速', short: '速', per: 0.08 },
      maxHp: { name: '生命', short: '命', per: 20 },
      cooldown: { name: '冷却', short: '冷', per: 0.08 },
      pickup: { name: '拾取范围', short: '拾', per: 0.25 },
      damage: { name: '伤害', short: '伤', per: 0.10 },
      coldResist: { name: '御寒', short: '暖', per: 0.15 }
    },

    /* 敌人：ai 对应 enemies.js 里的行为函数 */
    enemies: {
      yeti: { name: '雪怪', hp: 10, speed: 55, dmg: 8, xp: 1, radius: 13, ai: 'chase', color: '#cfe0f0', eye: '#e0564a' },
      thief: {
        name: '偷火贼', hp: 14, speed: 80, dmg: 0, xp: 2, radius: 11, ai: 'thief',
        color: '#71808c', eye: '#ffc46b', guaranteedWood: true, despawnDistance: 900
      },
      wolf: {
        name: '冰狼', hp: 6, speed: 110, dmg: 6, xp: 1, radius: 10, ai: 'chase',
        color: '#93b9d6', eye: '#e8f6ff', groupSize: 3, groupSpread: 24
      },
      beetle: {
        name: '冰甲虫', hp: 60, speed: 35, dmg: 15, xp: 5, radius: 17, ai: 'chase',
        color: '#5d84a8', eye: '#bfefff'
      },
      thrower: {
        name: '投掷者', hp: 18, speed: 50, dmg: 10, xp: 3, radius: 12, ai: 'thrower',
        color: '#536b8b', eye: '#ffb45f', keepDistance: 180, retreatBand: 18,
        projectile: { speed: 210, radius: 7, life: 2.4, cd: 2.5, range: 520, dmg: 10, color: '#9be6ff' }
      },
      eliteBeetle: {
        name: '精英冰甲虫', hp: 60, speed: 35, dmg: 15, xp: 5, radius: 24, ai: 'chase',
        color: '#536c92', eye: '#ffd37a', hpMul: 8, dropsChest: true, elite: true
      },
      titan: {
        name: '极夜巨人', hp: 15000, speed: 50, dmg: 30, xp: 0, radius: 38, ai: 'boss',
        color: '#273b5b', eye: '#ff6f61', isBoss: true,
        abilities: {
          chargeEvery: 5, chargeWarn: 1.1, chargeDuration: 0.7, chargeSpeedMul: 6,
          summonEvery: 8, summonCount: 8, summonType: 'wolf', summonRadius: 120,
          /* 冰霜环爆：原地预警后向四周放出一整圈冰弹，逼玩家走位而不是绕圈风筝 */
          novaEvery: 7, novaWarn: 0.85, novaCount: 12, novaSpeed: 200, novaDmg: 12, novaLife: 2.4, novaRadius: 7,
          /* 半血进入二阶段：技能间隔变短、移动更快 */
          phase2At: 0.5, phase2Mul: 0.68, phase2Speed: 1.25
        }
      }
    },

    /* 波次：到达 t 秒后生效。types 里还没实现的敌人会被自动跳过。 */
    waves: [
      { t: 0,   types: ['yeti'], interval: 1.0 },
      { t: 60,  types: ['yeti', 'wolf'], interval: 0.8 },
      { t: 120, types: ['yeti', 'wolf', 'thief'], interval: 0.7 },
      { t: 180, types: ['yeti', 'wolf', 'thief', 'beetle'], interval: 0.6 },
      { t: 300, types: ['yeti', 'wolf', 'thief', 'beetle'], interval: 0.5 },
      { t: 420, types: ['yeti', 'wolf', 'thief', 'beetle', 'thrower'], interval: 0.4 },
      { t: 540, types: ['yeti', 'wolf', 'thief', 'beetle', 'thrower'], interval: 0.3 }
    ],

    schedule: {
      elite: { t: 300, type: 'eliteBeetle', count: 1 },
      boss: { t: 600, type: 'titan', count: 1 }
    },

    chest: { radius: 11, speed: 440 },
    enemyShot: { boundsPad: 80 },
    feedback: {
      eventLimit: 512,
      enemyFlash: 0.08,
      enemyKnockback: 6,
      eliteKnockbackScale: 0.45,
      bossKnockbackScale: 0.1,
      coldHurtEvery: 0.5
    },
    hpScalePerMin: 0.15,   // 敌人生命每过一整分钟 +15%
    maxEnemies: 300        // 同屏敌人上限
  };
})(globalThis.PN = globalThis.PN || {});
