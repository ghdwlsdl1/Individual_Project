'use strict';
// ───────────── 게임 상태, 능력치 계산, 저장 ─────────────

const SAVE_KEY = 'dns_save_v1';
const REC_KEY = 'dns_records_v1';

const Store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { /* 무시 */ } },
};

let G = null; // 저장되는 플레이어 상태
let D = null; // 던전 진행 상태 (던전 안에서만 존재)

// C# Random.Next(min, max)와 같은 의미: min 이상 max 미만, max<=min이면 min
function rnd(min, max) { return max <= min ? min : min + Math.floor(Math.random() * (max - min)); }
function d6() { return rnd(1, 7); }
// 행운은 주사위에 1/3만 반영 (원본은 행운 전체를 더해 행운 10 이상이면 항상 크리티컬)
function d20() { return rnd(1, 21) + Math.floor(St().luk / 3); }
function tier(roll) { return roll >= 20 ? 2 : roll >= 10 ? 1 : 0; }

function newGame() {
  G = {
    name: '', job: 0, level: 1, exp: 0,
    base: { str: 0, dex: 0, int: 0, con: 0, wis: 0, luk: 0 },
    hp: 0, mp: 0, gold: START_GOLD, day: 1,
    inv: {
      weapon: WEAPONS.map(() => 0), assist: ASSISTS.map(() => 0),
      armor: ARMORS.map(() => 0), potion: POTIONS.map(() => 0),
    },
    equip: { weapon: 0, assist: 0, armor: 0 },
    quests: [], qid: 0, maxFloor: 0, kills: 0,
  };
  D = null;
}

function rollJob(job) {
  G.job = job;
  for (const k of Object.keys(G.base)) G.base[k] = d6();
  for (const [k, v] of Object.entries(JOBS[job].bonus)) G.base[k] += v;
  const s = St();
  G.hp = s.hpMax; G.mp = s.mpMax;
}

function fatigueFactor() {
  const t = D ? D.tired : 0;
  return t >= 20 ? Math.max(5, 100 - Math.min((t - 20) * 5, 95)) / 100 : 1;
}

// 최종 능력치 계산 (원본 Stats.UpdateStats)
function St() {
  const w = WEAPONS[G.equip.weapon], a = ASSISTS[G.equip.assist], r = ARMORS[G.equip.armor];
  const b = G.base, L = G.level, f = fatigueFactor();
  const s = {
    // 피로는 전투 능력치(힘/민첩/지능)에만 적용. 원본은 건강까지 깎아 최대 HP가 줄면서 HP가 영구 손실됐음
    str: Math.floor((b.str + (w.str || 0) + L) * f),
    dex: Math.floor((b.dex + (w.dex || 0) + L) * f),
    int: Math.floor((b.int + (w.int || 0) + L) * f),
    con: b.con + (a.con || 0) + L,
    wis: b.wis + (a.wis || 0) + L,
    luk: b.luk + (a.luk || 0),
  };
  s.hpMax = s.con * 2;
  s.mpMax = s.wis * 2;
  s.atk = 1 + s.str + w.atk;
  s.def = Math.floor(s.con / 3) + a.def + r.def;
  s.fatigue = f;
  return s;
}

function clampVitals() {
  const s = St();
  G.hp = Math.max(0, Math.min(G.hp, s.hpMax));
  G.mp = Math.max(0, Math.min(G.mp, s.mpMax));
}

function heal(hp, mp) {
  const s = St();
  const h0 = G.hp, m0 = G.mp;
  G.hp = Math.min(s.hpMax, G.hp + hp);
  G.mp = Math.min(s.mpMax, G.mp + mp);
  return { hp: G.hp - h0, mp: G.mp - m0 };
}

function expNeed() { return 10 * G.level * G.level; }

// 경험치 획득. 원본은 한 번에 1레벨만 올랐고 최대 HP가 늘어도 HP는 그대로였음
function gainExp(n) {
  G.exp += n;
  let ups = 0;
  while (G.exp >= expNeed()) {
    const before = St();
    G.exp -= expNeed();
    G.level++; ups++;
    const after = St();
    heal(after.hpMax - before.hpMax, after.mpMax - before.mpMax);
  }
  return ups;
}

// 소지 개수가 0이 되면 장착 해제 (원본은 판 장비의 능력치가 그대로 남았음)
function fixEquip() {
  for (const cat of ['weapon', 'assist', 'armor']) {
    if (G.equip[cat] && G.inv[cat][G.equip[cat]] <= 0) G.equip[cat] = 0;
  }
  clampVitals();
}

function taxFor(day) { return day <= 1 ? 0 : day * TAX_PER_DAY; }

// ───────────── 저장 / 기록 ─────────────
function saveGame() { if (G) Store.set(SAVE_KEY, { v: 1, G }); }
function hasSave() { return !!Store.get(SAVE_KEY, null); }
function loadGame() {
  const s = Store.get(SAVE_KEY, null);
  if (!s || !s.G) return false;
  newGame();
  // 새 필드가 추가돼도 옛 세이브가 깨지지 않도록 기본값 위에 덮어씀
  G = Object.assign(G, s.G);
  for (const cat of Object.keys(G.inv)) {
    const want = ITEM_TABLES[cat].list.length;
    while (G.inv[cat].length < want) G.inv[cat].push(0);
  }
  return true;
}
function deleteSave() { Store.del(SAVE_KEY); }

function getRecords() { return Store.get(REC_KEY, []); }
function addRecord(cause) {
  const list = getRecords();
  list.push({
    name: G.name, job: JOBS[G.job]?.name ?? '-', day: G.day, level: G.level,
    floor: G.maxFloor, cause, at: Date.now(),
  });
  list.sort((a, b) => b.day - a.day || b.floor - a.floor);
  Store.set(REC_KEY, list.slice(0, 5));
}
