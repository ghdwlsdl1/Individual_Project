'use strict';
// ───────────── 인트로, 마을, 상태창, 인벤토리, 상점, 여관, 가이드북 ─────────────

function itemDesc(cat, it) {
  const p = [];
  if (cat === 'potion') {
    if (it.hp) p.push(`HP +${it.hp}`);
    if (it.mp) p.push(`MP +${it.mp}`);
    return p.join(' · ');
  }
  if (it.atk) p.push(`공격 +${it.atk}`);
  if (it.def) p.push(`방어 +${it.def}`);
  for (const k of Object.keys(STAT_NAMES)) if (it[k]) p.push(`${STAT_NAMES[k]} +${it[k]}`);
  return p.join(' · ') || '효과 없음';
}

function catTabs(active, cats = ['weapon', 'assist', 'armor', 'potion']) {
  return cats.map((c, i) => ({ label: ITEM_TABLES[c].label, value: { tab: c }, key: String(i + 1), cls: c === active ? 'active' : '' }));
}

const Town = {
  // ── 인트로 (원본 GameStarter) ──
  async intro() {
    UI.scene({ title: '' });
    await UI.type('. . 정신 차리는 중 . .', { speed: 120, cls: 'c-red center big' });
    await sleep(400);
    UI.clearLog();
    await UI.type('뭐지? 기절했던 건가?');
    await UI.type('어리둥절해하며 몸을 일으켜 보니, 마치 중세 같아 보이는 마을의 광장 한복판이었다.');
    await UI.type('어처구니없는 상황도 상황이지만, 몸속에서 느껴지는 {y:이 알 수 없는 힘}은 뭐지?');
    await UI.choose([{ label: '전직하기', value: 1, key: '0', alt: ['Enter'] }]);
  },

  async chooseJob() {
    UI.scene({ title: '직업 선택', sub: '직업에 따라 시작 스탯이 다르며, 주사위로 보너스 스탯이 더해집니다.' });
    UI.panel(h('div', { class: 'cards cols-2' }, JOBS.slice(1).map((j, i) => h('button', {
      class: 'card job', type: 'button', onclick: () => UI.fire(i + 1),
    }, h('b', null, `${i + 1}. ${j.name}`),
    h('span', { class: 'c-gold small' }, Object.entries(j.bonus).map(([k, v]) => `${STAT_NAMES[k]} +${v}`).join(' · ')),
    h('p', { class: 'muted small' }, j.desc)))));
    // 카드 자체가 버튼이므로 숫자키만 연결 (버튼 중복 표시 방지)
    const job = await UI.choose([], { keys: { 1: 1, 2: 2, 3: 3, 4: 4 } });
    rollJob(job);
    UI.clearLog();
    UI.panel(this.statTable(true));
    await UI.type(`[{y:${JOBS[job].name}}의 적성이 개화합니다!]`, { cls: 'center big' });
  },

  async nameCharacter() {
    UI.scene({ img: 'writename', title: '모험가 명부' });
    UI.say('당신의 이름을 적어주세요. (10자 이하)');
    G.name = await UI.input({
      placeholder: '이름', max: 10,
      validate: (v) => (!v ? '이름을 입력하세요.' : v.length > 10 ? '10자 이하로 입력하세요.' : null),
    });
  },

  async story() {
    UI.scene({ title: '' });
    await UI.type('지나가는 사람을 붙잡아 물어보니, 이런 일이 처음이 아니라는 듯 자연스럽게 {y:<모험가 연합>}이라 써 있는 간판을 가리켰다.');
    await UI.choose([{ label: '건물로 들어가기', value: 1, key: '0', alt: ['Enter'] }]);

    UI.scene({ img: 'receptionist', title: '모험가 연합' });
    await UI.type('건물로 들어가니, 퉁명스러운 표정의 안내원이 귀찮다는 듯 날 맞이했다.', { cls: 'muted' });
    await UI.type('『저희는 마을 밖의 마물들로부터의 보호는 물론, 여러분들의 식량, 치안 관리까지 생존을 위한 모든 것을 제공하고 있습니다. 물론 무료는 아니고 {r:매일 세금을 납부}하셔야 합니다. 못 내면 마을에서 즉시 추방입니다!』');
    await UI.choose([{ label: '그러면 돈은 어떻게...?', value: 1, key: '0', alt: ['Enter'] }]);
    await UI.type('『낼 돈은 뭐 알아서 버시는 거고. 당신 같은 모험가가 한 달에 몇 명이나 되는지 알아요? 아, 여기 모험가 명부에 이름 적으면 초기 정착금 드리니까 받아 가시고, 더 궁금한 거 있으면 저기 {y:가이드북} 있으니 알아서 찾아보세요』');
    await UI.choose([{ label: '명부에 이름 적기', value: 1, key: '0', alt: ['Enter'] }]);

    await this.nameCharacter();

    UI.scene({ img: 'guidebook', title: '가이드북' });
    UI.say(`(명부에 내 이름({y:${G.name}})을 적고 가이드북을 살펴보았다.)`, 'muted');
    await UI.type('가이드북의 첫 장에는, 나처럼 맨몸으로 갑자기 떨어진 사람들은 {r:던전에 입장}해서 그곳의 전리품을 팔아 돈을 벌어야 한다고 쓰여 있었다. 기술도 인맥도 없으니 결국 목숨을 걸 수밖에 없는 건가…');
    await UI.type('거대한 성벽으로 둘러싸인 낯선 마을에서의 내 생존기는, 이렇게 {r:시작}되었다.');
    await UI.choose([{ label: '건물 밖으로 나선다', value: 1, key: '0', alt: ['Enter'] }]);
  },

  // ── 마을 메인 ──
  // 반환: 'dungeon' | 'title'
  async menu(notice) {
    Sound.play('town');
    while (true) {
      saveGame(); // 마을 화면마다 자동 저장
      const s = St();
      UI.scene({ img: 'village', title: `스파르탄 마을 · Day ${G.day}`, sub: '오늘은 무엇을 할까?' });
      if (notice) { UI.say(notice); notice = null; }
      const tax = taxFor(G.day + 1);
      UI.say(`다음 던전에서 돌아오면 {r:세금 ${tax.toLocaleString()} G}를 내야 합니다. (현재 ${G.gold.toLocaleString()} G)`, G.gold < tax ? '' : 'muted');
      if (G.hp < s.hpMax * 0.5) UI.say('{r:몸 상태가 좋지 않다. 여관에서 쉬는 게 좋겠다.}');
      const ready = G.quests.filter((q) => q.state === 'done').length;
      const v = await UI.choose([
        { label: '상태 보기', value: 'stat' },
        { label: '인벤토리', value: 'inv' },
        { label: '상점', value: 'shop' },
        { label: '퀘스트', value: 'quest', hint: ready ? `보상 ${ready}건` : null, cls: ready ? 'notify' : '' },
        { label: '여관 (휴식)', value: 'inn' },
        { label: '던전 진입', value: 'dungeon', cls: 'danger' },
        { label: '가이드북', value: 'guide' },
        { label: '저장 후 타이틀로', value: 'title', key: '0' },
      ], { cols: 2 });
      if (v === 'stat') await this.status();
      else if (v === 'inv') await this.inventory();
      else if (v === 'shop') await this.shop();
      else if (v === 'quest') await Quests.screen();
      else if (v === 'inn') notice = await this.inn();
      else if (v === 'guide') await this.guide();
      else if (v === 'dungeon') return 'dungeon';
      else if (v === 'title') { saveGame(); return 'title'; }
    }
  },

  statTable(compact = false) {
    const s = St();
    const b = G.base;
    const rows = Object.keys(STAT_NAMES).map((k) => {
      const lvl = k === 'luk' ? 0 : G.level; // 행운은 레벨 보너스 없음
      const etc = s[k] - b[k] - lvl; // 장비 보너스 (피로 감소 포함)
      return h('tr', null, h('th', null, STAT_NAMES[k]), h('td', null, h('b', null, s[k])),
        h('td', { class: 'muted small' }, `기본 ${b[k]}` + (lvl ? ` · 레벨 +${lvl}` : '') + (etc ? ` · 장비 ${etc > 0 ? '+' : ''}${etc}` : '')));
    });
    if (compact) return h('table', { class: 'stats' }, rows);
    return h('div', { class: 'stat-wrap' },
      h('table', { class: 'stats' },
        h('tr', null, h('th', null, '이름'), h('td', { colspan: 2 }, `${G.name} (${JOBS[G.job].name})`)),
        h('tr', null, h('th', null, '레벨'), h('td', { colspan: 2 }, `Lv.${G.level}  `, h('span', { class: 'muted small' }, `경험치 ${G.exp} / ${expNeed()}`))),
        rows,
        h('tr', null, h('th', null, '공격력'), h('td', { colspan: 2 }, h('b', null, s.atk))),
        h('tr', null, h('th', null, '방어력'), h('td', { colspan: 2 }, h('b', null, s.def), h('span', { class: 'muted small' }, `  피해 ${Math.round((s.def / (20 + s.def)) * 100)}% 감소`))),
        h('tr', null, h('th', null, 'HP'), h('td', { colspan: 2 }, UI.bar(G.hp, s.hpMax, 'hp'))),
        h('tr', null, h('th', null, 'MP'), h('td', { colspan: 2 }, UI.bar(G.mp, s.mpMax, 'mp'))),
      ),
      h('div', { class: 'equip-list' },
        h('h3', null, '장착 장비'),
        ['weapon', 'assist', 'armor'].map((c) => {
          const it = ITEM_TABLES[c].list[G.equip[c]];
          return h('p', null, h('span', { class: 'muted' }, ITEM_TABLES[c].label + ': '), G.equip[c] ? it.name : '없음',
            G.equip[c] ? h('span', { class: 'muted small' }, `  (${itemDesc(c, it)})`) : null);
        }),
        s.fatigue < 1 ? h('p', { class: 'c-red' }, `극심한 피로: 힘·민첩·지능 ${Math.round(s.fatigue * 100)}%`) : null,
      ));
  },

  async status() {
    UI.scene({ img: 'stats', title: '상태 보기' });
    UI.panel(this.statTable());
    await UI.choose([{ label: '나가기', value: 0, key: '0', alt: ['Enter'] }]);
  },

  // ── 인벤토리 ──
  async inventory() {
    let tab = 'weapon';
    let msg = '';
    while (true) {
      UI.scene({ img: 'inventory', title: '인벤토리', sub: ITEM_TABLES[tab].label });
      const list = ITEM_TABLES[tab].list;
      const owned = list.map((it, i) => ({ it, i })).filter(({ i }) => i > 0 && G.inv[tab][i] > 0);
      const s = St();
      UI.panel(owned.length ? h('div', { class: 'cards' }, owned.map(({ it, i }) => {
        const equipped = tab !== 'potion' && G.equip[tab] === i;
        let btn;
        if (tab === 'potion') {
          const useless = (!it.hp || G.hp >= s.hpMax) && (!it.mp || G.mp >= s.mpMax);
          btn = h('button', { class: 'mini', disabled: useless, onclick: () => UI.fire({ use: i }) }, useless ? '가득 참' : '사용');
        } else {
          btn = h('button', { class: 'mini' + (equipped ? '' : ' primary'), onclick: () => UI.fire(equipped ? { unequip: 1 } : { equip: i }) }, equipped ? '해제' : '장착');
        }
        return h('div', { class: 'card item' + (equipped ? ' equipped' : '') },
          h('div', { class: 'row' }, h('b', null, it.name), h('span', { class: 'muted small' }, `x${G.inv[tab][i]}`), equipped ? h('span', { class: 'badge b-active' }, '장착중') : null),
          h('div', { class: 'row' }, h('span', { class: 'small' }, itemDesc(tab, it)), btn));
      })) : h('p', { class: 'muted' }, '가진 것이 없다.'));
      if (msg) UI.say(msg);
      msg = '';
      const v = await UI.choose([...catTabs(tab), { label: '뒤로가기', value: 'back', key: '0' }], { cols: 5 });
      if (v === 'back') return;
      if (v.tab) tab = v.tab;
      else if (v.equip) { G.equip[tab] = v.equip; clampVitals(); msg = `{y:${josa(list[v.equip].name, '을', '를')}} 장착했습니다!`; }
      else if (v.unequip) { G.equip[tab] = 0; clampVitals(); msg = '장비를 해제했습니다.'; }
      else if (v.use) {
        const it = POTIONS[v.use];
        G.inv.potion[v.use]--;
        const got = heal(it.hp, it.mp);
        msg = `${josa(it.name, '을', '를')} 마셨다. ` + [got.hp ? `{r:HP +${got.hp}}` : '', got.mp ? `{b:MP +${got.mp}}` : ''].join(' ');
      }
    }
  },

  // ── 상점 (원본 Item.cs) ──
  async shop() {
    let tab = 'weapon';
    let msg = '장비를 구입하거나 판매하는 상점입니다. 판매가는 구매가의 절반입니다.';
    while (true) {
      UI.scene({ img: 'store', title: '상점', sub: ITEM_TABLES[tab].label });
      const list = ITEM_TABLES[tab].list;
      UI.panel(h('div', { class: 'cards' }, list.map((it, i) => {
        if (i === 0) return null;
        const n = G.inv[tab][i];
        const isPotion = tab === 'potion';
        const canBuy = isPotion ? n < POTION_MAX : n === 0;
        return h('div', { class: 'card item' },
          h('div', { class: 'row' }, h('b', null, it.name),
            n ? h('span', { class: 'badge b-active' }, isPotion ? `${n}/${POTION_MAX}` : `보유 ${n}`) : null,
            h('span', { class: 'c-gold' }, `${it.price.toLocaleString()} G`)),
          h('div', { class: 'row' }, h('span', { class: 'small' }, itemDesc(tab, it)),
            h('span', { class: 'btns' },
              h('button', { class: 'mini primary', disabled: !canBuy || G.gold < it.price, onclick: () => UI.fire({ buy: i }) }, '구매'),
              !isPotion && n > 0 ? h('button', { class: 'mini', onclick: () => UI.fire({ sell: i }) }, `판매 ${Math.floor(it.price / 2).toLocaleString()}`) : null)));
      })));
      if (msg) UI.say(msg);
      msg = '';
      const v = await UI.choose([...catTabs(tab), { label: '나가기', value: 'back', key: '0' }], { cols: 5 });
      if (v === 'back') return;
      if (v.tab) { tab = v.tab; continue; }
      const it = list[v.buy || v.sell];
      if (v.buy) {
        const n = G.inv[tab][v.buy];
        if (tab === 'potion' && n >= POTION_MAX) msg = '포션은 최대 5개까지만 소지할 수 있습니다.';
        else if (G.gold < it.price) msg = '{r:돈이 부족합니다.}';
        else {
          G.gold -= it.price;
          G.inv[tab][v.buy]++;
          msg = `"{y:${it.name}}" 구매 완료!`;
        }
      } else if (v.sell) {
        G.inv[tab][v.sell]--;
        G.gold += Math.floor(it.price / 2);
        fixEquip();
        msg = `"{y:${it.name}}" 판매 완료! (+${Math.floor(it.price / 2).toLocaleString()} G)`;
      }
      saveGame();
    }
  },

  async inn() {
    const s = St();
    UI.scene({ img: 'hotel', title: '여관' });
    UI.say('당신은 지친 몸을 눕히기 위해 여관으로 향했습니다.', 'muted');
    await UI.type(`여관 주인: 『마침 좋은 방이 남았다네. {y:${INN_PRICE} G}만 내고 잠시 쉬고 가는 건 어떤가?』`);
    const full = G.hp >= s.hpMax && G.mp >= s.mpMax;
    const v = await UI.choose([
      { label: `휴식하기 (HP·MP 완전 회복 / -${INN_PRICE} G)`, value: 1, disabled: G.gold < INN_PRICE, hint: G.gold < INN_PRICE ? '골드 부족' : full ? '이미 건강함' : null },
      { label: '돌아가기', value: 0, key: '0' },
    ]);
    if (v !== 1) return null;
    G.gold -= INN_PRICE;
    heal(s.hpMax, s.mpMax);
    UI.clearLog();
    await UI.type('휴식 취하는 중 ▶▷▶▷▶', { speed: 70, cls: 'c-blue' });
    return '푹 쉬었다. {r:HP}와 {b:MP}가 모두 회복되었다.';
  },

  // 원본에서 "가이드북 미완성"으로 남아 있던 기능
  async guide() {
    const pages = [
      ['마을과 세금', '던전에 다녀올 때마다 하루가 지나고, 돌아오면 {r:날짜 × 143 G}의 세금을 냅니다. 세금을 못 내면 마을에서 추방되어 죽습니다. 첫날은 면제입니다.'],
      ['던전', '방향키(또는 WASD)로 이동합니다. 한번 들어가면 스스로 나올 수 없고, {y:붕괴 시간}이 다 될 때까지 살아남아야 마을로 돌아옵니다. {b:포탈(◆)}에 닿으면 다음 층으로 내려가 탐사 보상과 추가 시간을 얻거나, 이 층에 머무를 수 있습니다. 내려갈수록 맵이 넓어지고 적이 강해지지만 보상도 커집니다.'],
      ['게임 오버와 점수', '몬스터에게 쓰러지거나 세금을 내지 못하면 게임 오버입니다. 점수는 {y:최대 생존 일수}입니다.'],
      ['행동과 시간', '이동 1시간, 조사 3시간, 휴식 6시간이 걸립니다. 시간이 흐르는 만큼 몬스터(M)도 움직입니다. 몬스터와 붙으면(대각선 포함) 전투가 벌어지고 2시간이 지납니다.'],
      ['피로', '이동·조사로 피로가 쌓이고 휴식으로 풀립니다. 피로 20부터 힘·민첩·지능이 크게 떨어집니다.'],
      ['조사와 보물', '각 층에는 보물 상자가 숨겨져 있습니다. 조사하면 지혜에 비례한 범위 안의 보물 방향을 느낄 수 있고, 보물 위에서 조사하면 골드를 얻습니다.'],
      ['전투', '민첩이 높으면 먼저 공격합니다. d20 주사위가 10 이상이면 2배, 20 이상이면 3배 피해. 민첩이 높을수록 적의 공격을 잘 피합니다. 던전에서 시간을 보내면 {y:궁극기 게이지}가 차고, 20이 되면 직업별 궁극기를 쓸 수 있습니다.'],
      ['성장', '적을 쓰러뜨리면 경험치와 골드를 얻고, 가끔 무기를 떨어뜨립니다. 떨어뜨린 무기는 상점에 팔 수 있습니다. 레벨이 오르면 모든 스탯이 1씩 오릅니다.'],
    ];
    UI.scene({ img: 'guidebook', title: '가이드북' });
    UI.panel(h('div', { class: 'cards' }, pages.map(([t, body]) => h('div', { class: 'card' }, h('b', null, t), h('p', null, rich(body))))));
    await UI.choose([{ label: '덮기', value: 0, key: '0', alt: ['Enter'] }]);
  },
};
