'use strict';
// ───────────── 전투 (원본 BattleSystem) ─────────────

const Battle = {
  // 반환: 'win' | 'fled' | 'dead'
  async fight() {
    const f = D.floor;
    const idx = rnd(0, MONSTERS.length);
    const M = MONSTERS[idx];
    const m = {
      name: M.name, idx,
      max: M.hp + rnd(1 + f * f, 5 * f + f * f),
      atk: M.atk + rnd(1 + f, 3 + f * 2),
      spd: M.dex + rnd(f, f * 2),
    };
    m.hp = m.max;
    // 전투 버프는 전투가 끝나면 사라짐 (원본은 도주/사망 시 분노·불사가 다음 전투까지 남았음)
    const buff = { rage: false, lastStand: -1, shadow: false };
    const log = [];
    const say = (t) => { log.push(t); if (log.length > 6) log.shift(); };
    let playerTurn = St().dex >= m.spd;

    const render = (sub) => {
      const s = St();
      UI.scene({ img: 'monster' + idx, title: `전투: ${m.name}`, sub, mode: 'battle' });
      const tags = [
        buff.rage && h('span', { class: 'badge b-done' }, '분노'),
        buff.shadow && h('span', { class: 'badge b-active' }, '그림자 분신'),
        buff.lastStand >= 0 && h('span', { class: 'badge b-open' }, `발악 ${buff.lastStand}턴`),
      ];
      UI.panel(h('div', { class: 'versus' },
        h('div', { class: 'card foe' }, h('div', { class: 'row' }, h('b', null, m.name), h('span', { class: 'muted small' }, `공격 ${m.atk} · 속도 ${m.spd}`)), UI.bar(m.hp, m.max, 'hp')),
        h('div', { class: 'vs' }, 'VS'),
        h('div', { class: 'card me' },
          h('div', { class: 'row' }, h('b', null, `${G.name} / ${JOBS[G.job].name}`), h('span', { class: 'muted small' }, `공격 ${s.atk} · 방어 ${s.def}`)),
          UI.bar(G.hp, s.hpMax, 'hp'), UI.bar(G.mp, s.mpMax, 'mp'),
          h('div', { class: 'row tags' }, h('span', { class: 'small ' + (D.ult >= ULT_COST ? 'c-gold' : 'muted') }, `궁극기 ${Math.min(D.ult, ULT_COST)}/${ULT_COST}`), ...tags)),
      ));
      for (const l of log) UI.say(l);
    };

    UI.scene({ img: 'monster' + idx, title: `전투: ${m.name}`, mode: 'battle' });
    await UI.type('적을 만났습니다! 전투를 시작합니다.', { speed: 40, cls: 'c-red' });
    say(`${josa(m.name, '이', '가')} 나타났다! ` + (playerTurn ? '당신이 먼저 움직인다.' : '적이 더 빠르다!'));

    while (true) {
      if (playerTurn) {
        if (buff.lastStand === 0) {
          say('{r:불사의 힘이 빠져나가는 것이 느껴집니다...}');
          G.hp = 0;
          render('패배');
          await UI.pause();
          return 'dead';
        }
        render('나의 차례');
        const r = await this.playerAction(m, buff, say);
        if (r === 'cancel') continue;
        if (buff.lastStand > 0) buff.lastStand--;
        if (r === 'fled') {
          say('자욱한 연기 사이로 몰래 도망쳤습니다!');
          render('도주');
          await UI.pause('던전으로');
          return 'fled';
        }
        if (m.hp <= 0) return this.victory(m, say, render);
        playerTurn = false;
      } else {
        render('적의 차례');
        await sleep(600);
        this.enemyAttack(m, buff, say);
        if (G.hp <= 0) {
          say('{r:당신은 쓰러졌습니다...}');
          render('패배');
          await UI.pause();
          return 'dead';
        }
        playerTurn = true;
      }
    }
  },

  async playerAction(m, buff, say) {
    const s = St();
    const hasPotion = G.inv.potion.some((n, i) => i > 0 && n > 0);
    const v = await UI.choose([
      { label: '공격하기', value: 'atk' },
      { label: '스킬', value: 'skill' },
      { label: '포션', value: 'potion', disabled: !hasPotion, hint: hasPotion ? null : '없음' },
    ], { cols: 3 });
    if (v === 'atk') {
      const t = tier(d20());
      let dmg = s.atk * [1, 2, 3][t];
      const crit = ['', ' {y:(강한 일격)}', ' {y:(치명타!)}'][t];
      if (buff.rage) {
        dmg += s.con;
        const got = heal(Math.floor(dmg / 10), 0);
        say(`분노 공격! {r:${dmg}}의 피해${crit}, ${got.hp} 흡혈`);
      } else say(`공격! {r:${dmg}}의 피해${crit}`);
      m.hp -= dmg;
      return 'done';
    }
    if (v === 'skill') return this.skill(m, buff, say);
    return this.potion(say);
  },

  async skill(m, buff, say) {
    const s = St();
    const list = SKILLS[G.job];
    const v = await UI.choose([
      ...list.map((sk) => {
        const ok = sk.ult ? D.ult >= ULT_COST : G.mp >= sk.mp;
        const cost = sk.ult ? `궁극기 ${Math.min(D.ult, ULT_COST)}/${ULT_COST}` : `MP ${sk.mp}`;
        return { label: sk.name, value: sk, disabled: !ok, hint: `${cost} · ${sk.desc}`, cls: sk.ult ? 'ult' : '' };
      }),
      { label: '뒤로', value: null, key: '0' },
    ]);
    // 원본은 마나가 부족해도 턴이 넘어갔음 → 쓸 수 없는 스킬은 선택 불가
    if (!v) return 'cancel';
    if (v.ult) D.ult = 0; else G.mp -= v.mp;
    const t = tier(d20());
    const crit = ['', ' {y:(강한 일격)}', ' {y:(치명타!)}'][t];
    const hit = (name, dmg) => { m.hp -= dmg; say(`${name}! {r:${dmg}}의 피해${crit}`); };
    switch (v.id) {
      case 'smash': hit('강타', s.atk + Math.floor(s.str * [0.5, 1, 2][t])); break;
      case 'shuriken': hit('표창 투척', s.atk + Math.floor(s.dex * [0.5, 1, 2][t])); break;
      case 'tackle': hit('몸통 박치기', s.atk + Math.floor(s.con * [0.5, 1, 2][t])); break;
      case 'fireball': hit('파이어 볼', Math.floor(s.atk / 2) + s.int * [1, 2, 3][t]); break;
      // 원본은 익스플로전이 전사 강타 공식(힘)을 복사해 써서 마법사에게 쓸모가 없었음
      case 'explosion': hit('익스플로전', Math.floor(s.atk / 2) + s.int * [2, 3, 5][t]); break;
      case 'meteor': hit('메테오', s.int * (t === 2 ? 15 : 10)); break;
      case 'execute': m.hp -= Math.floor(m.max / 2); say(`{y:처형!} {r:${Math.floor(m.max / 2)}}의 피해`); break;
      case 'bandage': { const got = heal(Math.floor(s.hpMax / 2), 0); say(`붕대를 감았다. {r:HP +${got.hp}}`); break; }
      case 'smoke': return 'fled';
      case 'rage':
        // 원본은 HP 1에서 쓰면 HP가 0이 되어 즉사
        G.hp = Math.max(1, Math.floor(G.hp / 2));
        buff.rage = true;
        say('{r:분노합니다!} HP를 바쳐 공격에 건강이 더해지고 흡혈합니다.');
        break;
      case 'shadow': buff.shadow = true; say('{y:그림자 분신}을 사용했다! 회피율이 두 배가 된다.'); break;
      case 'lastStand': buff.lastStand = 5; say('{y:마지막 발악}을 시작합니다! 4턴 동안 쓰러지지 않습니다.'); break;
    }
    return 'done';
  },

  async potion(say) {
    const s = St();
    const v = await UI.choose([
      ...POTIONS.map((p, i) => (i > 0 && G.inv.potion[i] > 0 ? {
        label: `${p.name} x${G.inv.potion[i]}`, value: i, hint: itemDesc('potion', p),
        disabled: (!p.hp || G.hp >= s.hpMax) && (!p.mp || G.mp >= s.mpMax),
      } : null)),
      { label: '뒤로', value: 0, key: '0' },
    ]);
    if (!v) return 'cancel';
    G.inv.potion[v]--;
    const got = heal(POTIONS[v].hp, POTIONS[v].mp);
    say(`${josa(POTIONS[v].name, '을', '를')} 마셨다. ` + [got.hp ? `{r:HP +${got.hp}}` : '', got.mp ? `{b:MP +${got.mp}}` : ''].join(' '));
    return 'done';
  },

  enemyAttack(m, buff, say) {
    const s = St();
    const f = D.floor;
    const base = m.atk + rnd(f, f * 2);
    // 원본 감소율 def/(100+def)는 판금 갑옷(방어 10)도 9%밖에 안 막아서 /(20+def)로 조정
    const dmg = Math.max(1, Math.floor(base * (1 - s.def / (20 + s.def))));
    const eva = Math.min(s.dex * 2 * (buff.shadow ? 2 : 1), buff.shadow ? 80 : 60);
    if (rnd(1, 101) <= eva) { say(`{g:회피 성공!} (회피 확률 ${eva}%)`); return; }
    if (buff.lastStand > 0 && G.hp - dmg < 1) {
      G.hp = 1;
      say(`${m.name}의 공격! {r:${dmg}}의 피해... 하지만 {y:발악}으로 버텼다! (HP 1)`);
      return;
    }
    G.hp = Math.max(0, G.hp - dmg);
    say(`${m.name}의 공격! {r:${dmg}}의 피해를 입었습니다.`);
  },

  async victory(m, say, render) {
    const f = D.floor;
    say(`{y:${josa(m.name, '을', '를')} 쓰러뜨렸습니다!}`);
    Quests.reportKill(m.name);
    G.kills++;
    const drop = MONSTERS[m.idx].drop;
    if (d20() >= 15) { G.inv.weapon[drop]++; say(`[아이템 드랍] {y:${josa(WEAPONS[drop].name, '을', '를')}} 획득했다!`); }
    const exp = d20() * f, gold = d20() * f * f;
    G.gold += gold;
    const ups = gainExp(exp);
    say(`경험치 {g:+${exp}}, 골드 {y:+${gold}}`);
    if (ups) say(`{y:레벨 업!} Lv.${G.level} 달성 - 모든 스탯 +${ups}`);
    render('승리');
    await UI.pause('던전으로');
    return 'win';
  },
};
