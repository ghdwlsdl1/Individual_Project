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
    quests: [], qid: 0, maxFloor: 0, kills: 0, elites: 0, bosses: 0,
    learned: [], // 몬스터에게서 배운 스킬 id
    enh: { weapon: {}, assist: {}, armor: {} }, // 대장간 강화 단계 {아이템 번호: 단계}
    taxEvent: 'normal',
    rerolls: 0,
  };
  // 유산 효과
  const L = getLegacy().ups;
  G.gold += (L.gold || 0) * 200;
  G.inv.potion[1] += L.supply || 0;
  G.rerolls = L.reroll || 0;
  rollTaxEvent();
  D = null;
}

function rollJob(job) {
  G.job = job;
  for (const k of Object.keys(G.base)) G.base[k] = d6();
  for (const [k, v] of Object.entries(JOBS[job].bonus)) G.base[k] += v;
  G.base.con += getLegacy().ups.body || 0;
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
  const eq = (k) => (w[k] || 0) + (a[k] || 0) + (r[k] || 0); // 모든 장비 부위의 능력치 합
  const s = {
    // 피로는 전투 능력치(힘/민첩/지능)에만 적용. 원본은 건강까지 깎아 최대 HP가 줄면서 HP가 영구 손실됐음
    str: Math.floor((b.str + eq('str') + L) * f),
    dex: Math.floor((b.dex + eq('dex') + L) * f),
    int: Math.floor((b.int + eq('int') + L) * f),
    con: b.con + eq('con') + L,
    wis: b.wis + eq('wis') + L,
    luk: b.luk + eq('luk'),
  };
  s.hpMax = s.con * 2;
  s.mpMax = s.wis * 2;
  s.atk = 1 + s.str + w.atk + enhLv('weapon') * ENH_ATK;
  s.def = Math.floor(s.con / 3) + a.def + r.def + (enhLv('assist') + enhLv('armor')) * ENH_DEF;
  s.fatigue = f;
  return s;
}

// 장착 중인(또는 지정한) 장비의 강화 단계
function enhLv(cat, i = G.equip[cat]) { return (i && G.enh?.[cat]?.[i]) || 0; }
function itemName(cat, i) {
  const lv = cat === 'potion' ? 0 : enhLv(cat, i);
  return ITEM_TABLES[cat].list[i].name + (lv ? ` +${lv}` : '');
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

// 포션을 지금 쓸 수 없는 이유 (쓸 수 있으면 null)
function potionBlock(p, inBattle) {
  if (p.escape) return inBattle ? null : '전투 전용';
  if (p.recall) return !D ? '던전 전용' : inBattle ? '전투 중 불가' : null;
  if (p.tired) return !D ? '던전 전용' : D.tired <= 0 ? '피로 없음' : null;
  const s = St();
  return (!p.hp || G.hp >= s.hpMax) && (!p.mp || G.mp >= s.mpMax) ? '가득 참' : null;
}

// 포션 사용 (도주 두루마리는 전투 쪽에서 처리). 결과 문구 반환
function usePotion(i) {
  const p = POTIONS[i];
  G.inv.potion[i]--;
  const parts = [];
  if (p.hp || p.mp) {
    const got = heal(p.hp, p.mp);
    if (got.hp) parts.push(`{r:HP +${got.hp}}`);
    if (got.mp) parts.push(`{b:MP +${got.mp}}`);
  }
  if (p.recall && D) {
    D.recall = true; // 던전 루프가 인벤토리에서 돌아오면 확인하고 귀환
    parts.push('{b:몸이 빛에 휩싸인다...}');
  }
  if (p.tired && D) {
    const before = D.tired;
    D.tired = Math.max(0, D.tired - p.tired);
    parts.push(`{g:피로 -${before - D.tired}}`);
  }
  return `${josa(p.name, '을', '를')} 사용했다. ${parts.join(' ')}`;
}

const ALL_LEARNABLE = [...Object.values(MONSTER_SKILLS), ...ELITE_SKILLS];
function learnedSkills() { return ALL_LEARNABLE.filter((s) => G.learned.includes(s.id)); }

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
    // 마지막 한 개까지 없어지면 강화도 사라짐
    for (const i of Object.keys(G.enh[cat])) if (G.inv[cat][i] <= 0) delete G.enh[cat][i];
  }
  clampVitals();
}

function taxFor(day) { return day <= 1 ? 0 : day * TAX_PER_DAY; }

function pickWeighted(list) {
  let r = Math.random() * list.reduce((a, e) => a + e.w, 0);
  for (const e of list) if ((r -= e.w) < 0) return e;
  return list[0];
}
function taxEvent() { return TAX_EVENTS.find((e) => e.id === G.taxEvent) || TAX_EVENTS[0]; }
function rollTaxEvent() { G.taxEvent = pickWeighted(TAX_EVENTS).id; }
// 이벤트가 적용된 세금 (day: 세금을 내는 날)
function taxDue(day) { return Math.round(taxFor(day) * taxEvent().mult); }

// ───────────── 유산 (영혼석) ─────────────
function getLegacy() { const l = Store.get(LEGACY_KEY, null) || {}; return { souls: l.souls || 0, total: l.total || 0, ups: l.ups || {} }; }
function setLegacy(l) { Store.set(LEGACY_KEY, l); }
// 영혼석 = 생존 일수/2 + 최고 층 + 엘리트 처치 + 보스 처치×5
function soulsEarned() { return Math.floor(G.day / 2) + G.maxFloor + (G.elites || 0) + (G.bosses || 0) * 5; }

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
const RANK_SIZE = 10;
// 점수 = 최대 생존 일수. 동점이면 최고 층 → 레벨 → 먼저 세운 기록 순
function rankCompare(a, b) { return b.day - a.day || b.floor - a.floor || b.level - a.level || a.at - b.at; }

// 기록 추가 후 순위(1부터, 순위권 밖이면 0) 반환
function addRecord(cause) {
  const list = getRecords();
  const rec = {
    name: G.name, job: JOBS[G.job]?.name ?? '-', day: G.day, level: G.level,
    floor: G.maxFloor, kills: G.kills, elites: G.elites || 0, bosses: G.bosses || 0, cause, at: Date.now(),
  };
  list.push(rec);
  list.sort(rankCompare);
  const top = list.slice(0, RANK_SIZE);
  Store.set(REC_KEY, top);
  return top.indexOf(rec) + 1;
}
