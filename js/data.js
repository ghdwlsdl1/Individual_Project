'use strict';
// ───────────── 고정 게임 데이터 (원본 Data.cs에서 이식) ─────────────

const STAT_NAMES = { str: '힘', dex: '민첩', int: '지능', con: '건강', wis: '지혜', luk: '행운' };

const JOBS = [
  null,
  { name: '전사', bonus: { str: 2, dex: 2, con: 3 }, desc: '균형 잡힌 근접 전투가. 강타로 때리고 붕대로 버틴다.' },
  { name: '도적', bonus: { dex: 4, str: 1, con: 2 }, desc: '빠르고 잘 피한다. 위험하면 연막탄으로 도주.' },
  // 건강 +1 → +2: 시뮬레이션상 3층 승률이 다른 직업보다 15~30%p 낮았음
  { name: '마법사', bonus: { int: 3, wis: 3, con: 2 }, desc: '약한 몸, 강력한 마법. 마나 관리가 핵심.' },
  { name: '야만인', bonus: { str: 2, con: 5 }, desc: '압도적인 체력. 피를 대가로 분노한다.' },
];

// 무기: 공격력 + 힘/민첩/지능
const WEAPONS = [
  { name: '없음', atk: 0, price: 0 },
  { name: '롱소드', atk: 5, price: 1000 },
  { name: '단검', atk: 5, price: 1000 },
  { name: '지팡이', atk: 7, int: 5, price: 1000 },
  { name: '도끼', atk: 3, str: 5, price: 1000 },
  { name: '천상의 검', atk: 8, dex: 5, price: 5000 },
  { name: '밤의 송곳니', atk: 8, dex: 7, price: 5000 },
  { name: '빛의 지팡이', atk: 8, int: 7, price: 5000 },
  { name: '파멸의 도끼', atk: 8, str: 7, price: 5000 },
  // 추가: 1000G와 5000G 사이를 잇는 중급 장비 (저장 호환을 위해 배열 끝에 추가, 화면에선 가격순 정렬)
  { name: '바스타드 소드', atk: 7, str: 3, price: 2500 },
  { name: '쌍단검', atk: 6, dex: 4, price: 2500 },
  { name: '마도서', atk: 3, int: 6, wis: 2, price: 2500 },
  { name: '전투 망치', atk: 5, str: 2, con: 3, price: 2500 },
  // 보스 전용 드랍 (unique: 상점에서 팔지 않음, 판매만 가능)
  { name: '심연의 홀', atk: 12, int: 6, str: 4, price: 10000, unique: true },
];

// 보조장비: 방어력 + 건강/지혜/행운
const ASSISTS = [
  { name: '없음', def: 0, price: 0 },
  { name: '히터 실드', def: 1, wis: 2, price: 1000 },
  { name: '행운의 부적', def: 2, luk: 5, price: 1000 },
  { name: '빛나는 반지', def: 0, wis: 3, price: 1000 },
  { name: '도바킨 투구', def: 0, con: 2, price: 1000 },
  { name: '태양 목걸이', def: 0, con: 5, price: 1000 },
  { name: '수호의 방패', def: 4, con: 2, price: 2500 },
  { name: '마력의 귀걸이', def: 0, wis: 4, int: 2, price: 2500 },
  { name: '고블린 왕관', def: 2, dex: 3, luk: 5, price: 4000, unique: true },
];

const ARMORS = [
  { name: '없음', def: 0, price: 0 },
  { name: '낡은 갑옷', def: 1, price: 1000 },
  { name: '가죽 갑옷', def: 3, price: 2000 },
  { name: '사슬 갑옷', def: 5, price: 3000 },
  { name: '강철 갑옷', def: 7, price: 4000 },
  { name: '판금 갑옷', def: 10, price: 5000 },
  { name: '마법사 로브', def: 2, wis: 4, price: 2000 },
  { name: '그림자 망토', def: 3, dex: 3, price: 2500 },
];

const POTIONS = [
  { name: '없음', hp: 0, mp: 0, price: 0 },
  { name: '체력 물약', hp: 10, mp: 0, price: 200 },
  { name: '마나 물약', hp: 0, mp: 10, price: 200 },
  { name: '고급 체력 물약', hp: 30, mp: 0, price: 500 },
  { name: '고급 마나 물약', hp: 0, mp: 30, price: 500 },
  { name: '파워 엘릭서', hp: 50, mp: 50, price: 1000 },
  { name: '각성 물약', hp: 0, mp: 0, tired: 10, price: 300 },      // 던전에서 피로 -10
  { name: '연막 두루마리', hp: 0, mp: 0, escape: true, price: 400 }, // 전투에서 즉시 도주
  // 던전 탈출: 붕괴를 기다리지 않고 즉시 마을로 (비싼 값이 '버티기' 구조의 대가)
  { name: '귀환 주문서', hp: 0, mp: 0, recall: true, price: 1500 },
];
const POTION_MAX = 5;

const ITEM_TABLES = {
  weapon: { label: '무기', list: WEAPONS },
  assist: { label: '보조장비', list: ASSISTS },
  armor: { label: '갑옷', list: ARMORS },
  potion: { label: '포션', list: POTIONS },
};

// ch / color: 맵에 보이는 글자와 색 (원본은 모두 'M'이었음 → 종류별 색으로 구분)
const MONSTERS = [
  { name: '고블린', atk: 0, hp: 5, dex: 5, drop: 2, ch: '고', color: '#6cc25a' },
  { name: '오크', atk: 3, hp: 10, dex: 0, drop: 1, ch: '오', color: '#ef8a3c' },
  { name: '골렘', atk: 3, hp: 15, dex: -5, drop: 3, ch: '골', color: '#a9b6c6' },
  { name: '리치', atk: 10, hp: 5, dex: 0, drop: 4, ch: '리', color: '#c58af0' },
];
const MAP_ICONS = { player: '●', portal: '◆', event: '?', boss: '♛' };

// 직업별 스킬 (ult: 궁극기, 게이지 20 필요 / lv: 해금 레벨)
const SKILLS = {
  1: [
    { id: 'smash', name: '강타', mp: 2, desc: '힘 비례 피해' },
    { id: 'bandage', name: '붕대 감기', mp: 5, desc: '최대 HP 50% 회복' },
    { id: 'guard', name: '철벽 방어', mp: 3, lv: 3, desc: '다음 적 공격 피해 75% 감소' },
    { id: 'execute', name: '처형', ult: true, desc: '적 최대 HP의 50% 피해' },
  ],
  2: [
    { id: 'shuriken', name: '표창 투척', mp: 2, desc: '민첩 비례 피해' },
    { id: 'smoke', name: '연막탄', mp: 5, desc: '즉시 전투에서 도주' },
    { id: 'vital', name: '급소 찌르기', mp: 4, lv: 3, desc: '주사위 없이 항상 치명타(공격력 ×3)' },
    { id: 'shadow', name: '그림자 분신', ult: true, desc: '이번 전투 동안 회피율 2배' },
  ],
  3: [
    { id: 'fireball', name: '파이어 볼', mp: 1, desc: '지능 비례 피해' },
    { id: 'explosion', name: '익스플로전', mp: 3, desc: '지능 비례 강한 피해' },
    { id: 'frost', name: '프로스트 노바', mp: 4, lv: 3, desc: '지능 비례 피해 + 적 1턴 빙결' },
    { id: 'meteor', name: '메테오', ult: true, desc: '지능 x10~15 피해' },
  ],
  4: [
    { id: 'tackle', name: '몸통 박치기', mp: 2, desc: '건강 비례 피해' },
    { id: 'rage', name: '분노', mp: 5, desc: 'HP 절반을 바쳐 공격에 건강 추가 + 흡혈' },
    { id: 'roar', name: '위협의 포효', mp: 3, lv: 3, desc: '이번 전투 동안 적 공격력 30% 감소' },
    { id: 'lastStand', name: '마지막 발악', ult: true, desc: '4턴간 HP가 1 밑으로 떨어지지 않음. 끝나면 쓰러짐' },
  ],
};
const SKILL_UNLOCK_LV = 3;

// ───── 던전 / 엘리트 ─────
const MAX_FLOOR = 10;   // 최하층: 포탈이 없음
const MAP_VIEW = 21;    // 맵이 이보다 크면 플레이어 주변만 보여줌 (10층은 55×55)

// 엘리트(특수 적): 맵에 ★로 보여서 피하거나 노릴 수 있음. 2층부터 등장
const ELITE_TRAITS = [
  // 배율은 시뮬레이션으로 조정: 5층·Lv6·중급 장비에서 직업별 승률 대략 30~90% (노릴 만하지만 위험)
  { name: '광폭한', hp: 1.4, atk: 1.6, spd: 0, desc: '공격력이 매우 높다' },
  { name: '거대한', hp: 2.2, atk: 1.15, spd: 0, desc: '체력이 매우 높다' },
  { name: '날쌘', hp: 1.5, atk: 1.3, spd: 10, desc: '항상 먼저 움직인다' },
];
// 몬스터를 쓰러뜨리면 낮은 확률로 배우는 전용 스킬 (직업 무관, 이미 배운 건 다시 안 나옴)
const MONSTER_SKILLS = {
  고블린: { id: 'm_ambush', name: '비열한 기습', mp: 3, from: '고블린', desc: '공격력 + 민첩×2 피해' },
  오크: { id: 'm_warcry', name: '전투 함성', mp: 3, from: '오크', desc: '이번 전투 동안 주는 피해 +30%' },
  골렘: { id: 'm_stoneskin', name: '바위 피부', mp: 3, from: '골렘', desc: '이번 전투 동안 받는 피해 -30%' },
  리치: { id: 'm_drain', name: '생명 흡수', mp: 4, from: '리치', desc: '지능 비례 피해, 피해의 50% 회복' },
};
const MONSTER_SKILL_CHANCE = 0.05;
// 엘리트 전용 강력한 스킬 (특성별)
const ELITE_SKILLS = [
  { id: 'e_berserk', name: '광폭화', mp: 6, from: '광폭한 엘리트', elite: true, desc: '3턴 동안 주는 피해 2배' },
  { id: 'e_titan', name: '거인의 일격', mp: 6, from: '거대한 엘리트', elite: true, desc: '적 현재 HP의 40% 피해 (최소 공격력×2)' },
  { id: 'e_gale', name: '질풍 연격', mp: 6, from: '날쌘 엘리트', elite: true, desc: '주사위를 따로 굴리는 공격 3연타' },
];
const ELITE_SKILL_CHANCE = 0.35;
const LEARNED_KEYS = 'qwertyu'; // 배운 스킬 단축키

const ELITE_REWARD = 3; // 경험치·골드 배율 (+ 무기 확정 드랍)
const eliteChance = (floor) => (floor < 2 ? 0 : 0.08 + floor * 0.02); // 2층 12% → 10층 28%
const ULT_COST = 20;

// ───── 층 특성 (2층부터 일정 확률로 층마다 하나) ─────
const FLOOR_TRAITS = [
  { id: 'dark', name: '어둠', good: false, desc: '시야가 주변 3칸으로 좁아진다' },
  { id: 'poison', name: '독안개', good: false, desc: '이동할 때마다 HP -1 (1 밑으로는 떨어지지 않음)' },
  { id: 'chaos', name: '혼돈', good: false, desc: '엘리트 출현 확률 2배' },
  { id: 'rich', name: '풍요', good: true, desc: '전투·보물 골드 2배, 대신 몬스터 1.5배' },
  { id: 'calm', name: '고요', good: true, desc: '몬스터가 절반만 움직인다' },
  { id: 'mana', name: '마력의 샘', good: true, desc: '궁극기 게이지가 두 배로 찬다' },
];
const FLOOR_TRAIT_CHANCE = 0.6;
const DARK_SIGHT = 3;

// ───── 이벤트 칸 (❓) : 밟으면 발생하고 사라짐. 층마다 1 + 층/3 개 ─────
const EVENTS = [
  { id: 'merchant', name: '떠돌이 상인', w: 3 },
  { id: 'altar', name: '피의 제단', w: 2 },
  { id: 'trap', name: '함정', w: 3 },
  { id: 'corpse', name: '쓰러진 모험가', w: 3 },
  { id: 'spring', name: '맑은 샘', w: 2 },
];

// ───── 보스: 해당 층에서 몬스터를 need마리 쓰러뜨리면 등장, 움직이지 않음 ─────
// 시뮬레이션(평타만): 5층 Lv6 중급 장비 42~66% / 10층 Lv11 전설 무기+3·판금 약 15~35% → 스킬·포션으로 끌어올리는 최종 관문
const BOSSES = {
  5: { name: '고블린 왕 그룩', img: 'monster0', hp: 150, atk: 13, spd: 8, need: 3, drop: { cat: 'assist', name: '고블린 왕관' }, mult: 5 },
  10: { name: '심연의 군주', img: 'monster3', hp: 350, atk: 23, spd: 16, need: 5, drop: { cat: 'weapon', name: '심연의 홀' }, mult: 5 },
};
const BOSS_CHARGE_EVERY = 3; // 보스는 3턴마다 힘을 모아 다음 공격이 2배

// ───── 세금 이벤트 (다음 세금에 적용, 마을에서 미리 알 수 있음) ─────
const TAX_EVENTS = [
  { id: 'normal', w: 55, mult: 1 },
  { id: 'free', name: '면세일', w: 8, mult: 0, desc: '영주의 생일! 다음 세금이 면제된다' },
  { id: 'up', name: '세율 인상', w: 15, mult: 1.5, desc: '성벽 보수 비용으로 다음 세금 1.5배' },
  { id: 'down', name: '풍작 감면', w: 12, mult: 0.7, desc: '풍작으로 다음 세금 30% 감면' },
  { id: 'bribe', name: '부패한 징수관', w: 10, mult: 1, desc: '뇌물(세금의 60%)을 주면 넘어가 준다. 들키면(25%) 세금 2배' },
];
const BRIBE_RATE = 0.6, BRIBE_CAUGHT = 0.25;

// ───── 대장간 강화 ─────
const ENH_MAX = 5;
const ENH_RATE = [0.9, 0.75, 0.6, 0.45, 0.3]; // +1 ~ +5 성공률
const ENH_BREAK = 0.35;                         // +3 이상 도전 실패 시 장비가 부서질 확률
const ENH_ATK = 2, ENH_DEF = 1;                 // 단계당 무기 공격력 / 방어구 방어력
const enhCost = (it, lv) => Math.max(200, Math.round(it.price * 0.25 * (lv + 1)));

// ───── 유산 (영혼석): 죽으면 쌓이고 다음 캐릭터를 강화 ─────
const LEGACY_KEY = 'dns_legacy_v1';
const LEGACY_UPS = [
  { id: 'gold', name: '정착금', max: 5, desc: (lv) => `시작 골드 +${lv * 200}` },
  { id: 'reroll', name: '운명 재굴림', max: 3, desc: (lv) => `캐릭터 생성 때 주사위 다시 굴리기 ${lv}회` },
  { id: 'supply', name: '보급품', max: 3, desc: (lv) => `체력 물약 ${lv}개를 들고 시작` },
  { id: 'body', name: '단련된 몸', max: 3, desc: (lv) => `기본 건강 +${lv}` },
];
const legacyCost = (lv) => 4 * (lv + 1);

const TAX_PER_DAY = 143;
const INN_PRICE = 500;
const START_GOLD = 500;
const DUNGEON_REST_HEAL = 0.25; // 원본 10%: 6시간 쉬어도 HP 1~2라 던전 안 회복 수단이 사실상 없었음
