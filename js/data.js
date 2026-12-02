'use strict';
// ───────────── 고정 게임 데이터 (원본 Data.cs에서 이식) ─────────────

const STAT_NAMES = { str: '힘', dex: '민첩', int: '지능', con: '건강', wis: '지혜', luk: '행운' };

const JOBS = [
  null,
  { name: '전사', bonus: { str: 2, dex: 2, con: 3 }, desc: '균형 잡힌 근접 전투가. 강타로 때리고 붕대로 버틴다.' },
  { name: '도적', bonus: { dex: 4, str: 1, con: 2 }, desc: '빠르고 잘 피한다. 위험하면 연막탄으로 도주.' },
  { name: '마법사', bonus: { int: 3, wis: 3, con: 1 }, desc: '약한 몸, 강력한 마법. 마나 관리가 핵심.' },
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
];

// 보조장비: 방어력 + 건강/지혜/행운
const ASSISTS = [
  { name: '없음', def: 0, price: 0 },
  { name: '히터 실드', def: 1, wis: 2, price: 1000 },
  { name: '행운의 부적', def: 2, luk: 5, price: 1000 },
  { name: '빛나는 반지', def: 0, wis: 3, price: 1000 },
  { name: '도바킨 투구', def: 0, con: 2, price: 1000 },
  { name: '태양 목걸이', def: 0, con: 5, price: 1000 },
];

const ARMORS = [
  { name: '없음', def: 0, price: 0 },
  { name: '낡은 갑옷', def: 1, price: 1000 },
  { name: '가죽 갑옷', def: 3, price: 2000 },
  { name: '사슬 갑옷', def: 5, price: 3000 },
  { name: '강철 갑옷', def: 7, price: 4000 },
  { name: '판금 갑옷', def: 10, price: 5000 },
];

const POTIONS = [
  { name: '없음', hp: 0, mp: 0, price: 0 },
  { name: '체력 물약', hp: 10, mp: 0, price: 200 },
  { name: '마나 물약', hp: 0, mp: 10, price: 200 },
  { name: '고급 체력 물약', hp: 30, mp: 0, price: 500 },
  { name: '고급 마나 물약', hp: 0, mp: 30, price: 500 },
  { name: '파워 엘릭서', hp: 50, mp: 50, price: 1000 },
];
const POTION_MAX = 5;

const ITEM_TABLES = {
  weapon: { label: '무기', list: WEAPONS },
  assist: { label: '보조장비', list: ASSISTS },
  armor: { label: '갑옷', list: ARMORS },
  potion: { label: '포션', list: POTIONS },
};

const MONSTERS = [
  { name: '고블린', atk: 0, hp: 5, dex: 5, drop: 2 },
  { name: '오크', atk: 3, hp: 10, dex: 0, drop: 1 },
  { name: '골렘', atk: 3, hp: 15, dex: -5, drop: 3 },
  { name: '리치', atk: 10, hp: 5, dex: 0, drop: 4 },
];

// 직업별 스킬 (ult: 궁극기, 게이지 20 필요)
const SKILLS = {
  1: [
    { id: 'smash', name: '강타', mp: 2, desc: '힘 비례 피해' },
    { id: 'bandage', name: '붕대 감기', mp: 5, desc: '최대 HP 50% 회복' },
    { id: 'execute', name: '처형', ult: true, desc: '적 최대 HP의 50% 피해' },
  ],
  2: [
    { id: 'shuriken', name: '표창 투척', mp: 2, desc: '민첩 비례 피해' },
    { id: 'smoke', name: '연막탄', mp: 5, desc: '즉시 전투에서 도주' },
    { id: 'shadow', name: '그림자 분신', ult: true, desc: '이번 전투 동안 회피율 2배' },
  ],
  3: [
    { id: 'fireball', name: '파이어 볼', mp: 1, desc: '지능 비례 피해' },
    { id: 'explosion', name: '익스플로전', mp: 3, desc: '지능 비례 강한 피해' },
    { id: 'meteor', name: '메테오', ult: true, desc: '지능 x10~15 피해' },
  ],
  4: [
    { id: 'tackle', name: '몸통 박치기', mp: 2, desc: '건강 비례 피해' },
    { id: 'rage', name: '분노', mp: 5, desc: 'HP 절반을 바쳐 공격에 건강 추가 + 흡혈' },
    { id: 'lastStand', name: '마지막 발악', ult: true, desc: '4턴간 HP가 1 밑으로 떨어지지 않음. 끝나면 쓰러짐' },
  ],
};
const ULT_COST = 20;

const TAX_PER_DAY = 143;
const INN_PRICE = 500;
const START_GOLD = 2000;
