'use strict';
// ───────────── 인트로, 마을, 상태창, 인벤토리, 상점, 여관, 가이드북 ─────────────

function itemDesc(cat, it) {
  const p = [];
  if (cat === 'potion') {
    if (it.hp) p.push(`HP +${it.hp}`);
    if (it.mp) p.push(`MP +${it.mp}`);
    if (it.tired) p.push(`피로 -${it.tired} (던전)`);
    if (it.escape) p.push('전투에서 즉시 도주');
    if (it.recall) p.push('던전에서 즉시 마을로 귀환');
    return p.join(' · ');
  }
  if (it.atk) p.push(`공격 +${it.atk}`);
  if (it.def) p.push(`방어 +${it.def}`);
  for (const k of Object.keys(STAT_NAMES)) if (it[k]) p.push(`${STAT_NAMES[k]} +${it[k]}`);
  return p.join(' · ') || '효과 없음';
}

// 목록 표시 순서: 가격순 (새 아이템을 배열 끝에 붙여도 상점에선 자연스럽게 정렬)
function byPrice(list) {
  return list.map((_, i) => i).filter((i) => i > 0).sort((a, b) => list[a].price - list[b].price || a - b);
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
    UI.panel(this.rollTable(job));
    await UI.type(`[{y:${JOBS[job].name}}의 적성이 개화합니다!]`, { cls: 'center big' });
    // 유산 '운명 재굴림': 마음에 안 들면 주사위를 다시 굴림
    while (G.rerolls > 0) {
      const v = await UI.choose([
        { label: '이대로 확정', value: 'ok', key: 'Enter', cls: 'primary' },
        { label: `🎲 다시 굴리기`, value: 're', hint: `남은 ${G.rerolls}회 (유산)` },
      ]);
      if (v === 'ok') return;
      G.rerolls--;
      rollJob(job);
      UI.clearLog();
      UI.panel(this.rollTable(job));
      UI.say('주사위를 다시 굴렸다!', 'center');
    }
    await UI.pause();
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
      const tax = taxDue(G.day + 1);
      const te = taxEvent();
      if (te.name) UI.say(`{y:[세금 소식] ${te.name}} - ${te.desc}`);
      UI.say(`다음 던전에서 돌아오면 {r:세금 ${tax.toLocaleString()} G}를 내야 합니다. (현재 ${G.gold.toLocaleString()} G)`, G.gold < tax ? '' : 'muted');
      if (G.hp < s.hpMax * 0.5) UI.say('{r:몸 상태가 좋지 않다. 여관에서 쉬는 게 좋겠다.}');
      const ready = G.quests.filter((q) => q.state === 'done').length;
      const v = await UI.choose([
        { label: '상태 보기', value: 'stat' },
        { label: '인벤토리', value: 'inv' },
        { label: '상점', value: 'shop' },
        { label: '대장간', value: 'smith', hint: '장비 강화' },
        { label: '퀘스트', value: 'quest', hint: ready ? `보상 ${ready}건` : null, cls: ready ? 'notify' : '' },
        { label: '여관 (휴식)', value: 'inn' },
        { label: '던전 진입', value: 'dungeon', cls: 'danger' },
        { label: '가이드북', value: 'guide' },
        { label: '점수판', value: 'rank' },
        { label: '저장 후 타이틀로', value: 'title', key: '0' },
      ], { cols: 2 });
      if (v === 'stat') await this.status();
      else if (v === 'inv') await this.inventory();
      else if (v === 'shop') await this.shop();
      else if (v === 'smith') await this.smith();
      else if (v === 'quest') await Quests.screen();
      else if (v === 'inn') notice = await this.inn();
      else if (v === 'guide') await this.guide();
      else if (v === 'rank') await rankScreen();
      else if (v === 'dungeon') return 'dungeon';
      else if (v === 'title') { saveGame(); return 'title'; }
    }
  },

  // 캐릭터 생성 시: 스탯마다 6면 주사위 결과 + 직업 보너스 + 레벨을 보여줌
  rollTable(job) {
    const s = St();
    const bonus = JOBS[job].bonus;
    return h('table', { class: 'stats roll' },
      h('tr', { class: 'muted small' }, h('th', null, ''), h('th', null, '최종'), h('th', null, '🎲 주사위'), h('th', null, '직업'), h('th', null, '레벨')),
      Object.keys(STAT_NAMES).map((k) => {
        const jb = bonus[k] || 0;
        const lvl = k === 'luk' ? 0 : G.level;
        return h('tr', null, h('th', null, STAT_NAMES[k]), h('td', null, h('b', null, s[k])),
          h('td', null, h('span', { class: 'die' }, G.base[k] - jb)),
          h('td', { class: jb ? 'c-gold' : 'muted' }, jb ? `+${jb}` : '-'),
          h('td', { class: 'muted' }, lvl ? `+${lvl}` : '-'));
      }));
  },

  statTable(compact = false) {
    const s = St();
    // 능력치 구성/역할 설명은 가이드북에 있음
    const rows = Object.keys(STAT_NAMES).map((k) => h('tr', null, h('th', null, STAT_NAMES[k]), h('td', { colspan: 2 }, h('b', null, s[k]))));
    if (compact) return h('table', { class: 'stats' }, rows);
    return h('div', { class: 'stat-wrap' },
      h('table', { class: 'stats' },
        h('tr', null, h('th', null, '이름'), h('td', { colspan: 2 }, `${G.name} (${JOBS[G.job].name})`)),
        h('tr', null, h('th', null, '레벨'), h('td', { colspan: 2 }, `Lv.${G.level}  `, h('span', { class: 'muted small' }, `경험치 ${G.exp} / ${expNeed()}`))),
        rows,
        h('tr', null, h('th', null, '공격력'), h('td', { colspan: 2 }, h('b', null, s.atk))),
        h('tr', null, h('th', null, '방어력'), h('td', { colspan: 2 }, h('b', null, s.def))),
        h('tr', null, h('th', null, 'HP'), h('td', { colspan: 2 }, UI.bar(G.hp, s.hpMax, 'hp'))),
        h('tr', null, h('th', null, 'MP'), h('td', { colspan: 2 }, UI.bar(G.mp, s.mpMax, 'mp'))),
      ),
      h('div', { class: 'equip-list' },
        h('h3', null, '장착 장비'),
        ['weapon', 'assist', 'armor'].map((c) => {
          const it = ITEM_TABLES[c].list[G.equip[c]];
          return h('p', null, h('span', { class: 'muted' }, ITEM_TABLES[c].label + ': '), G.equip[c] ? itemName(c, G.equip[c]) : '없음',
            G.equip[c] ? h('span', { class: 'muted small' }, `  (${itemDesc(c, it)})`) : null);
        }),
        s.fatigue < 1 ? h('p', { class: 'c-red' }, `극심한 피로: 힘·민첩·지능 ${Math.round(s.fatigue * 100)}%`) : null,
        h('h3', null, '배운 스킬'),
        learnedSkills().length
          ? learnedSkills().map((sk) => h('p', null, h('span', { class: sk.elite ? 'c-elite' : 'c-gold' }, `${sk.elite ? '★' : '◇'} ${sk.name}`), h('span', { class: 'muted small' }, `  MP ${sk.mp} · ${sk.desc}`)))
          : h('p', { class: 'muted small' }, '아직 없음 (몬스터를 쓰러뜨리면 낮은 확률로 배움)'),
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
      const owned = byPrice(list).filter((i) => G.inv[tab][i] > 0).map((i) => ({ it: list[i], i }));
      UI.panel(owned.length ? h('div', { class: 'cards' }, owned.map(({ it, i }) => {
        const equipped = tab !== 'potion' && G.equip[tab] === i;
        let btn;
        if (tab === 'potion') {
          const block = potionBlock(it, false);
          btn = UI.act(block || '사용', { use: i }, { disabled: !!block });
        } else {
          btn = UI.act(equipped ? '해제' : '장착', equipped ? { unequip: 1 } : { equip: i }, { cls: equipped ? '' : 'primary' });
        }
        return h('div', { class: 'card item' + (equipped ? ' equipped' : '') },
          h('div', { class: 'row' }, h('b', null, itemName(tab, i)), h('span', { class: 'muted small' }, `x${G.inv[tab][i]}`), equipped ? h('span', { class: 'badge b-active' }, '장착중') : null),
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
        msg = usePotion(v.use);
        if (D && D.recall) return; // 귀환 주문서: 바로 던전으로 돌아가 귀환 처리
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
      // 보스 전용 장비(unique)는 팔지 않고, 가지고 있을 때만 판매 목록에 보임
      UI.panel(h('div', { class: 'cards' }, byPrice(list).filter((i) => !list[i].unique || G.inv[tab][i] > 0).map((i) => {
        const it = list[i];
        const n = G.inv[tab][i];
        const isPotion = tab === 'potion';
        const canBuy = !it.unique && (isPotion ? n < POTION_MAX : n === 0);
        return h('div', { class: 'card item' },
          h('div', { class: 'row' }, h('b', null, itemName(tab, i)), it.unique ? h('span', { class: 'badge c-red' }, '보스 전리품') : null,
            n ? h('span', { class: 'badge b-active' }, isPotion ? `${n}/${POTION_MAX}` : `보유 ${n}`) : null,
            h('span', { class: 'c-gold' }, `${it.price.toLocaleString()} G`)),
          h('div', { class: 'row' }, h('span', { class: 'small' }, itemDesc(tab, it)),
            h('span', { class: 'btns' },
              UI.act('구매', { buy: i }, { cls: 'primary', disabled: !canBuy || G.gold < it.price }),
              !isPotion && n > 0 ? UI.act(`판매 ${Math.floor(it.price / 2).toLocaleString()}`, { sell: i }) : null)));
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

  // ── 대장간: 가진 장비 강화 (+1 ~ +5). +3 이상 도전에 실패하면 부서질 수 있음 ──
  async smith() {
    let msg = `대장장이: 『두드려 줄 장비를 골라 봐. {r:+3부터는 실패하면 부서질 수도 있어.}』`;
    while (true) {
      UI.scene({ img: 'store', title: '대장간', sub: `무기 단계당 공격 +${ENH_ATK} · 방어구 단계당 방어 +${ENH_DEF} · 최대 +${ENH_MAX}` });
      const owned = [];
      for (const cat of ['weapon', 'assist', 'armor']) for (const i of byPrice(ITEM_TABLES[cat].list)) if (G.inv[cat][i] > 0) owned.push({ cat, i });
      UI.panel(owned.length ? h('div', { class: 'cards' }, owned.map(({ cat, i }) => {
        const it = ITEM_TABLES[cat].list[i];
        const lv = enhLv(cat, i);
        const maxed = lv >= ENH_MAX;
        const cost = maxed ? 0 : enhCost(it, lv);
        const rate = maxed ? 0 : Math.round(ENH_RATE[lv] * 100);
        return h('div', { class: 'card item' + (G.equip[cat] === i ? ' equipped' : '') },
          h('div', { class: 'row' }, h('b', null, itemName(cat, i)), h('span', { class: 'muted small' }, ITEM_TABLES[cat].label),
            G.equip[cat] === i ? h('span', { class: 'badge b-active' }, '장착중') : null),
          h('div', { class: 'row' },
            h('span', { class: 'small' }, maxed ? '최대 강화' : `+${lv + 1} 도전 · 성공 ${rate}%` + (lv + 1 >= 3 ? ` · 실패 시 ${Math.round(ENH_BREAK * 100)}% 파괴` : ''),
              maxed ? null : h('span', { class: 'c-gold' }, `  ${cost.toLocaleString()} G`)),
            UI.act('강화', { cat, i }, { cls: 'primary', disabled: maxed || G.gold < cost })));
      })) : h('p', { class: 'muted' }, '강화할 장비가 없다.'));
      if (msg) UI.say(msg);
      msg = '';
      const v = await UI.choose([{ label: '나가기', value: 'back', key: '0' }]);
      if (v === 'back') return;
      const it = ITEM_TABLES[v.cat].list[v.i];
      const lv = enhLv(v.cat, v.i);
      G.gold -= enhCost(it, lv);
      UI.clearLog();
      await UI.type('깡! 깡! 깡! ▶▷▶▷▶', { speed: 60, cls: 'c-blue' });
      if (Math.random() < ENH_RATE[lv]) {
        G.enh[v.cat][v.i] = lv + 1;
        msg = `{g:강화 성공!} {y:${itemName(v.cat, v.i)}}`;
        UI.toast(`강화 성공: {y:${itemName(v.cat, v.i)}}`, 'good');
      } else if (lv + 1 >= 3 && Math.random() < ENH_BREAK) {
        G.inv[v.cat][v.i]--;
        delete G.enh[v.cat][v.i];
        fixEquip();
        msg = `{r:쨍그랑! ${josa(it.name, '이', '가')} 부서졌다...}`;
      } else msg = '{m:강화 실패. 장비는 무사하다.}';
      clampVitals();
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
      ['세금 소식', '마을 화면에 다음 세금에 붙는 소식이 미리 나옵니다.\n'
        + TAX_EVENTS.filter((e) => e.name).map((e) => `· {y:${e.name}}: ${e.desc}`).join('\n')],
      ['맵 기호', `{y:${MAP_ICONS.player}} 나 · 몬스터는 이름 첫 글자와 색으로 구분: {g:고} 고블린 · {y:오} 오크 · {m:골} 골렘 · {b:리} 리치\n금색 테두리 + ★ = 엘리트 · {r:${MAP_ICONS.boss}} 보스 · {b:${MAP_ICONS.portal}} 포탈 · {g:${MAP_ICONS.event}} 이벤트 · 밝은 블록 = 벽\n몬스터 종류는 맵에서 미리 알 수 있습니다.`],
      ['던전', `방향키(또는 WASD)로 이동합니다. 한번 들어가면 스스로 나올 수 없고, {y:붕괴 시간}이 다 될 때까지 살아남아야 마을로 돌아옵니다. {b:포탈(${MAP_ICONS.portal})}에 닿으면 다음 층으로 내려가 탐사 보상과 추가 시간을 얻거나, 이 층에 머무를 수 있습니다. 내려갈수록 맵이 넓어지고 적이 강해지지만 보상도 커집니다.`],
      ['❓ 이벤트 칸', '층마다 1개 이상 놓여 있고, 밟으면 한 번 일어나고 사라집니다.\n· {y:떠돌이 상인}: 포션 3종을 30% 싸게 판매\n· {y:피의 제단}: 현재 HP 절반을 바치면 무작위 능력치 +1 (영구)\n· {y:함정}: 20면 주사위 + 민첩÷2 가 10+층 이상이면 회피, 아니면 피해 (죽지는 않음)\n· {y:쓰러진 모험가}: 골드나 포션\n· {y:맑은 샘}: HP·MP 40% 회복, 피로 -5'],
      ['층 특성', `2층부터 ${Math.round(FLOOR_TRAIT_CHANCE * 100)}% 확률로 층마다 특성이 하나 붙습니다. 맵 위에 표시됩니다.\n`
        + FLOOR_TRAITS.map((t) => `· {${t.good ? 'g' : 'r'}:${t.name}}: ${t.desc}`).join('\n')],
      [`${MAP_ICONS.boss} 보스`, Object.entries(BOSSES).map(([f, b]) => `· {r:${f}층 ${b.name}}: 이 층에서 몬스터를 {y:${b.need}마리} 쓰러뜨리면 등장. 전리품 {y:${b.drop.name}} (${itemDesc(b.drop.cat, ITEM_TABLES[b.drop.cat].list.find((it) => it.name === b.drop.name))})`).join('\n')
        + `\n보스는 움직이지 않고, ${BOSS_CHARGE_EVERY}턴마다 힘을 모아 다음 공격이 2배가 됩니다. 경험치·골드 5배. 도망치면 보스가 자리를 옮깁니다.`],
      ['대장간', `가진 장비를 +${ENH_MAX}까지 강화합니다. 무기는 단계당 공격 +${ENH_ATK}, 보조장비·갑옷은 방어 +${ENH_DEF}.\n성공률 ${ENH_RATE.map((r, i) => `+${i + 1} ${Math.round(r * 100)}%`).join(' · ')}\n{r:+3 이상 도전에 실패하면 ${Math.round(ENH_BREAK * 100)}% 확률로 장비가 부서집니다.}`],
      ['유산 (영혼석)', `게임 오버 때 영혼석을 얻습니다: 생존 일수÷2 + 최고 층 + 엘리트 처치 + 보스 처치×5. 타이틀의 {y:유산} 메뉴에서 다음 캐릭터를 강화합니다.\n`
        + LEGACY_UPS.map((u) => `· {y:${u.name}} (최대 ${u.max}단계): ${u.desc(1)}/단계`).join('\n')],
      ['게임 오버와 점수', '몬스터에게 쓰러지거나 세금을 내지 못하면 게임 오버입니다. 점수는 {y:최대 생존 일수}이며, 동점이면 최고 층 → 레벨 순입니다. 기록은 {y:🌐 온라인 순위}(모든 플레이어)와 {y:💾 내 기록}(이 브라우저)에 함께 남습니다. 인터넷이 안 되면 내 기록에만 저장됩니다.'],
      ['층과 최하층', `던전은 {r:${MAX_FLOOR}층}까지 있습니다. 최하층에는 포탈이 없어 붕괴할 때까지 버텨야 합니다. 맵이 넓은 층에서는 내 주변만 보입니다.`],
      ['★ 엘리트', `2층부터 맵에 {y:금색 테두리와 ★}로 표시되는 강한 적이 나옵니다(깊을수록 자주). 광폭한(공격↑) · 거대한(체력↑) · 날쌘(항상 선공) 중 하나의 특성을 가집니다. 쓰러뜨리면 경험치·골드 {y:${ELITE_REWARD}배}에 무기를 반드시 떨어뜨립니다. 피할지 노릴지는 당신의 선택.`],
      ['◇ 몬스터 전용 스킬', `몬스터를 쓰러뜨리면 {y:${Math.round(MONSTER_SKILL_CHANCE * 100)}%} 확률로 그 몬스터의 스킬을 배웁니다. 직업과 상관없이 쓸 수 있고, 전투의 스킬 메뉴에서 {y:Q W E R…} 키로 사용합니다.\n`
        + Object.values(MONSTER_SKILLS).map((s) => `· ${s.from} → {y:${s.name}} (MP ${s.mp}): ${s.desc}`).join('\n')],
      ['★ 엘리트 전용 스킬', `엘리트를 쓰러뜨리면 {y:${Math.round(ELITE_SKILL_CHANCE * 100)}%} 확률로 특성에 맞는 강력한 스킬을 배웁니다. 이미 배운 스킬은 다시 나오지 않습니다.\n`
        + ELITE_SKILLS.map((s) => `· ${s.from} → {y:${s.name}} (MP ${s.mp}): ${s.desc}`).join('\n')],
      ['탈출 아이템', '{y:연막 두루마리}: 전투에서 즉시 도주. {y:귀환 주문서}: 던전에서 즉시 마을로 돌아옵니다(인벤토리에서 사용). 붕괴를 기다리지 않는 대가는 비싼 값입니다.'],
      ['6면 주사위 (1~6)', '캐릭터를 만들 때 능력치마다 한 번씩 굴려 {y:기본 능력치}를 정합니다. 여기에 직업 보너스가 더해집니다.'],
      ['20면 주사위 (1~20)', '행운 ÷ 3이 더해집니다. 전투 기록의 {m:🎲숫자}가 결과입니다.\n· 공격·스킬: 10 이상 {y:강한 일격(×2)}, 20 이상 {y:치명타(×3)}\n· 적 처치: 15 이상이면 무기 드랍 / 경험치 = 주사위 × 층 / 골드 = 주사위 × 층²\n· 보물 상자: 주사위 × 층 × 70 G\n· 조사: 주사위 + 지혜 ÷ 2 가 10 이상이면 보물 방향을 알아냄'],
      ['행동과 시간', '이동 1시간, 조사 3시간, 휴식 6시간(HP·MP 25% 회복)이 걸립니다. 시간이 흐르는 만큼 몬스터도 움직입니다. 몬스터와 붙으면(대각선 포함) 전투가 벌어지고 2시간이 지납니다.'],
      ['능력치 구성', '각 능력치 = {y:기본}(6면 주사위 + 직업 보너스) + {y:레벨} + {y:장비}. 레벨이 오르면 행운을 뺀 모든 능력치가 1씩 오릅니다.'],
      ['힘', '공격력 = 1 + 힘 + 무기 공격력.'],
      ['민첩', '적보다 민첩이 높으면 먼저 공격합니다. 회피율 = 민첩 × 2% (최대 60%).'],
      ['지능', '지능을 쓰는 스킬의 피해가 커집니다.'],
      ['건강', '최대 HP = 건강 × 2. 방어력에 건강 ÷ 3이 더해집니다.'],
      ['지혜', '최대 MP = 지혜 × 2. 조사할 때 보물을 느끼는 범위(2 + 지혜 ÷ 2)와 성공률이 오릅니다.'],
      ['행운', '모든 20면 주사위에 행운 ÷ 3이 더해집니다. 치명타, 아이템 드랍, 보물 골드에 영향을 줍니다.'],
      ['방어력', '건강 ÷ 3 + 갑옷 + 보조장비. 받는 피해가 방어력 ÷ (20 + 방어력)만큼 줄어듭니다. (방어 10이면 33% 감소)'],
      ['피로', '이동·조사로 피로가 쌓이고 휴식으로 풀립니다. 피로 20부터 힘·민첩·지능이 크게 떨어집니다.'],
      ['조사와 보물', '각 층에는 보물 상자가 숨겨져 있습니다. 조사하면 지혜에 비례한 범위 안의 보물 방향을 느낄 수 있고, 보물 위에서 조사하면 골드를 얻습니다.'],
      ['전투', '민첩이 높으면 먼저 공격합니다. 20면 주사위가 10 이상이면 2배, 20 이상이면 3배 피해. 민첩이 높을수록 적의 공격을 잘 피합니다. 던전에서 시간을 보내면 {y:궁극기 게이지}가 차고, 20이 되면 직업별 궁극기를 쓸 수 있습니다.'],
      ['성장', '적을 쓰러뜨리면 경험치와 골드를 얻고, 가끔 무기를 떨어뜨립니다. 떨어뜨린 무기는 상점에 팔 수 있습니다. 레벨이 오르면 모든 스탯이 1씩 오르고, {y:Lv.3}에 직업별 새 스킬이 열립니다.'],
    ];
    UI.scene({ img: 'guidebook', title: '가이드북' });
    UI.panel(h('div', { class: 'cards cols-2' }, pages.map(([t, body]) => h('div', { class: 'card' }, h('b', null, t), h('p', null, rich(body))))));
    await UI.choose([{ label: '덮기', value: 0, key: '0', alt: ['Enter'] }]);
  },
};
