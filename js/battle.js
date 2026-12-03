'use strict';
// ───────────── 전투 (원본 BattleSystem) ─────────────

const Battle = {
  // 반환: 'win' | 'fled' | 'dead'
  // mon: 맵 위의 몬스터 ({elite: 특성 번호 | -1})
  async fight(mon) {
    const f = D.floor;
    const B = mon?.boss ? BOSSES[f] : null;
    // 몬스터 종류는 맵에 놓일 때 정해짐 (보스는 전용 능력치)
    const idx = B ? Number(B.img.slice(-1)) : mon?.type ?? rnd(0, MONSTERS.length);
    const M = MONSTERS[idx];
    const m = B
      ? { name: B.name, base: B.name, idx, boss: B, max: B.hp, atk: B.atk, spd: B.spd, turn: 0 }
      : {
        name: M.name, base: M.name, idx,
        max: M.hp + rnd(1 + f * f, 5 * f + f * f),
        atk: M.atk + rnd(1 + f, 3 + f * 2),
        spd: M.dex + rnd(f, f * 2),
      };
    const trait = !B && mon && mon.elite >= 0 ? ELITE_TRAITS[mon.elite] : null;
    if (trait) {
      m.elite = trait;
      m.name = `${trait.name} ${M.name}`;
      m.max = Math.round(m.max * trait.hp);
      m.atk = Math.round(m.atk * trait.atk);
      m.spd += trait.spd;
    }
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
        buff.warcry && h('span', { class: 'badge b-done' }, '함성 +30%'),
        buff.stoneskin && h('span', { class: 'badge b-active' }, '바위 피부'),
        buff.berserk > 0 && h('span', { class: 'badge c-elite' }, `광폭화 ${buff.berserk}턴`),
        buff.guard && h('span', { class: 'badge b-active' }, '철벽'),
      ];
      UI.panel(h('div', { class: 'versus' },
        h('div', { class: 'card foe' + (m.elite ? ' elite' : '') + (m.boss ? ' boss' : '') },
          h('div', { class: 'row' }, h('b', { style: m.boss ? null : `color:${M.color}` }, (m.boss ? MAP_ICONS.boss + ' ' : '') + m.name),
            m.elite ? h('span', { class: 'badge c-elite' }, '★ 엘리트') : null,
            m.boss ? h('span', { class: 'badge c-red' }, '보스') : null,
            h('span', { class: 'muted small' }, `공격 ${m.atk} · 속도 ${m.spd}`)),
          UI.bar(m.hp, m.max, 'hp'),
          m.elite ? h('span', { class: 'small c-elite' }, `${m.elite.desc} · 보상 ${ELITE_REWARD}배 · 무기 확정 드랍`) : null,
          m.boss ? h('span', { class: 'small ' + (m.charged ? 'c-red' : 'muted') }, m.charged ? '⚠ 힘을 모았다! 다음 공격 2배' : `${BOSS_CHARGE_EVERY}턴마다 힘을 모아 강하게 공격 · 보상 ${m.boss.mult}배 + ${m.boss.drop.name}`) : null),
        h('div', { class: 'vs' }, 'VS'),
        h('div', { class: 'card me' },
          h('div', { class: 'row' }, h('b', null, `${G.name} / ${JOBS[G.job].name}`), h('span', { class: 'muted small' }, `공격 ${s.atk} · 방어 ${s.def}`)),
          UI.bar(G.hp, s.hpMax, 'hp'), UI.bar(G.mp, s.mpMax, 'mp'),
          h('div', { class: 'row tags' }, h('span', { class: 'small ' + (D.ult >= ULT_COST ? 'c-gold' : 'muted') }, `궁극기 ${Math.min(D.ult, ULT_COST)}/${ULT_COST}`), ...tags)),
      ));
      for (const l of log) UI.say(l);
    };

    UI.scene({ img: 'monster' + idx, title: `전투: ${m.name}`, mode: 'battle' });
    await UI.type(m.boss ? `${MAP_ICONS.boss} ${josa(m.name, '이', '가')} 왕좌에서 일어섰다! 보스 전투를 시작합니다.`
      : m.elite ? '★ 강력한 엘리트가 길을 막아섰다! 전투를 시작합니다.' : '적을 만났습니다! 전투를 시작합니다.', { speed: 40, cls: m.elite ? 'c-elite' : 'c-red' });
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
        if (buff.berserk > 0) buff.berserk--;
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
      const roll = d20();
      const t = tier(roll);
      let dmg = s.atk * [1, 2, 3][t];
      const crit = this.diceText(roll, ['', ' 강한 일격 ×2', ' 치명타 ×3'][t]);
      if (buff.rage) dmg += s.con;
      dmg = Math.round(dmg * this.dmgMult(buff));
      if (buff.rage) {
        const got = heal(Math.floor(dmg / 10), 0);
        say(`분노 공격! {r:${dmg}}의 피해${crit}, ${got.hp} 흡혈`);
      } else say(`공격! {r:${dmg}}의 피해${crit}`);
      m.hp -= dmg;
      return 'done';
    }
    if (v === 'skill') return this.skill(m, buff, say);
    return this.potion(say);
  },

  // 배운 스킬 버프에 의한 피해 배율 (전투 함성 ×1.3, 광폭화 ×2)
  dmgMult(buff) { return (buff.warcry ? 1.3 : 1) * (buff.berserk > 0 ? 2 : 1); },

  // 20면 주사위 결과 표시: " 🎲14 강한 일격 ×2"
  diceText(roll, label) {
    return ` {m:🎲${roll}}` + (label ? ` {y:${label.trim()}}` : '');
  },

  async skill(m, buff, say) {
    const s = St();
    const list = SKILLS[G.job];
    // 한 전투에 한 번만 쓰는 버프형 스킬
    const once = { roar: buff.roar, m_warcry: buff.warcry, m_stoneskin: buff.stoneskin };
    const opt = (sk, key) => {
      const locked = sk.lv && G.level < sk.lv;
      const used = !!once[sk.id];
      const ok = !locked && !used && (sk.ult ? D.ult >= ULT_COST : G.mp >= sk.mp);
      const cost = sk.ult ? `궁극기 ${Math.min(D.ult, ULT_COST)}/${ULT_COST}` : `MP ${sk.mp}`;
      const hint = locked ? `Lv.${sk.lv} 해금 · ${sk.desc}` : used ? '이미 사용' : `${cost} · ${sk.desc}`;
      return { label: sk.from ? `${sk.elite ? '★' : '◇'} ${sk.name}` : sk.name, value: sk, key, disabled: !ok, hint, cls: sk.ult || sk.elite ? 'ult' : '' };
    };
    const v = await UI.choose([
      ...list.map((sk) => opt(sk)),
      // 몬스터에게서 배운 스킬은 Q W E R… 단축키
      ...learnedSkills().map((sk, i) => opt(sk, LEARNED_KEYS[i])),
      { label: '뒤로', value: null, key: '0' },
    ]);
    // 원본은 마나가 부족해도 턴이 넘어갔음 → 쓸 수 없는 스킬은 선택 불가
    if (!v) return 'cancel';
    if (v.ult) D.ult = 0; else G.mp -= v.mp;
    const roll = d20();
    const t = tier(roll);
    const crit = this.diceText(roll, ['', '강한 일격', '치명타'][t]);
    const hit = (name, dmg, extra = crit) => {
      dmg = Math.round(dmg * this.dmgMult(buff));
      m.hp -= dmg;
      say(`${name}! {r:${dmg}}의 피해${extra}`);
      return dmg;
    };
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
      case 'guard': buff.guard = true; say('{y:철벽 방어} 자세를 취했다! 다음 공격의 피해가 크게 줄어든다.'); break;
      case 'vital': hit('급소 찌르기', s.atk * 3, ' {y:확정 치명타 ×3}'); break;
      case 'frost':
        hit('프로스트 노바', Math.floor(s.atk / 2) + s.int * [1, 2, 3][t]);
        if (m.hp > 0) { buff.frozen = 1; say(`${josa(m.name, '이', '가')} 얼어붙었다!`); }
        break;
      case 'roar':
        buff.roar = true;
        m.atk = Math.max(1, Math.round(m.atk * 0.7));
        say(`{y:위협의 포효!} ${josa(m.name, '이', '가')} 움츠러들었다. (공격 ${m.atk})`);
        break;
      case 'shadow': buff.shadow = true; say('{y:그림자 분신}을 사용했다! 회피율이 두 배가 된다.'); break;
      case 'lastStand': buff.lastStand = 5; say('{y:마지막 발악}을 시작합니다! 4턴 동안 쓰러지지 않습니다.'); break;
      // ── 몬스터에게서 배운 스킬 ──
      case 'm_ambush': hit('비열한 기습', s.atk + s.dex * 2); break;
      case 'm_warcry': buff.warcry = true; say('{y:전투 함성!} 이번 전투 동안 주는 피해가 30% 늘어난다.'); break;
      case 'm_stoneskin': buff.stoneskin = true; say('{y:바위 피부!} 이번 전투 동안 받는 피해가 30% 줄어든다.'); break;
      case 'm_drain': {
        const dealt = hit('생명 흡수', Math.floor(s.atk / 2) + s.int * [1, 2, 3][t]);
        const got = heal(Math.floor(dealt / 2), 0);
        say(`생명력을 빨아들였다. {r:HP +${got.hp}}`);
        break;
      }
      // ── 엘리트 스킬 ──
      case 'e_berserk': buff.berserk = 4; say('{y:광폭화!} 3턴 동안 주는 피해가 두 배가 된다.'); break;
      case 'e_titan': hit('거인의 일격', Math.max(s.atk * 2, Math.floor(m.hp * 0.4)), ''); break;
      case 'e_gale': {
        let total = 0;
        const rolls = [0, 1, 2].map(() => { const r = d20(); total += s.atk * [1, 2, 3][tier(r)]; return r; });
        hit('질풍 연격', total, ` {m:🎲${rolls.join(' 🎲')}}`);
        break;
      }
    }
    return 'done';
  },

  async potion(say) {
    const v = await UI.choose([
      ...byPrice(POTIONS).map((i) => {
        if (G.inv.potion[i] <= 0) return null;
        const p = POTIONS[i];
        const block = potionBlock(p, true);
        return { label: `${p.name} x${G.inv.potion[i]}`, value: i, hint: block || itemDesc('potion', p), disabled: !!block };
      }),
      { label: '뒤로', value: 0, key: '0' },
    ]);
    if (!v) return 'cancel';
    if (POTIONS[v].escape) { G.inv.potion[v]--; return 'fled'; }
    say(usePotion(v));
    return 'done';
  },

  enemyAttack(m, buff, say) {
    if (buff.frozen > 0) {
      buff.frozen--;
      say(`${josa(m.name, '은', '는')} 얼어붙어 움직이지 못한다!`);
      return;
    }
    // 보스: 몇 턴마다 한 턴을 써서 힘을 모으고, 다음 공격이 2배 (미리 보여주므로 방어·회복으로 대비 가능)
    let power = 1;
    if (m.boss) {
      if (m.charged) { m.charged = false; power = 2; } else if (++m.turn % BOSS_CHARGE_EVERY === 0) {
        m.charged = true;
        say(`{r:${josa(m.name, '이', '가')} 힘을 모으기 시작한다!} 다음 공격이 매우 강할 것이다.`);
        return;
      }
    }
    const s = St();
    const f = D.floor;
    const base = (m.atk + rnd(f, f * 2)) * power;
    // 원본 감소율 def/(100+def)는 판금 갑옷(방어 10)도 9%밖에 안 막아서 /(20+def)로 조정
    let dmg = Math.max(1, Math.floor(base * (1 - s.def / (20 + s.def)) * (buff.stoneskin ? 0.7 : 1)));
    const eva = Math.min(s.dex * 2 * (buff.shadow ? 2 : 1), buff.shadow ? 80 : 60);
    if (rnd(1, 101) <= eva) { say(`{g:회피 성공!} (회피 확률 ${eva}%)`); return; }
    if (buff.guard) {
      buff.guard = false;
      dmg = Math.max(1, Math.floor(dmg / 4));
      G.hp = Math.max(0, G.hp - dmg);
      say(`${m.name}의 공격을 {y:철벽 방어}로 막았다! {r:${dmg}}의 피해만 입었다.`);
      return;
    }
    if (buff.lastStand > 0 && G.hp - dmg < 1) {
      G.hp = 1;
      say(`${m.name}의 공격! {r:${dmg}}의 피해... 하지만 {y:발악}으로 버텼다! (HP 1)`);
      return;
    }
    G.hp = Math.max(0, G.hp - dmg);
    say(`${m.name}의 ${power > 1 ? '{r:강력한 일격}' : '공격'}! {r:${dmg}}의 피해를 입었습니다.`);
  },

  // 처치한 몬스터의 스킬을 낮은 확률로 습득 (엘리트는 특성별 강력한 스킬, 더 높은 확률)
  tryLearn(m) {
    const sk = m.elite ? ELITE_SKILLS[ELITE_TRAITS.indexOf(m.elite)] : MONSTER_SKILLS[m.base];
    const chance = m.elite ? ELITE_SKILL_CHANCE : MONSTER_SKILL_CHANCE;
    if (!sk || G.learned.includes(sk.id) || Math.random() >= chance) return null;
    G.learned.push(sk.id);
    return sk;
  },

  async victory(m, say, render) {
    const f = D.floor;
    say(`{y:${josa(m.name, '을', '를')} 쓰러뜨렸습니다!}`);
    if (m.boss) {
      const B = m.boss;
      G.kills++;
      G.bosses = (G.bosses || 0) + 1;
      const list = ITEM_TABLES[B.drop.cat].list;
      const di = list.findIndex((it) => it.name === B.drop.name);
      let gold = d20() * f * f * B.mult * Dungeon.goldMult();
      if (G.inv[B.drop.cat][di] > 0) { gold += Math.floor(list[di].price / 2); say(`이미 가진 ${B.drop.name} 대신 골드를 더 받았다.`); } else {
        G.inv[B.drop.cat][di]++;
        say(`{y:[보스 전리품] ${josa(B.drop.name, '을', '를')}} 획득했다! (${itemDesc(B.drop.cat, list[di])})`);
      }
      const exp = d20() * f * B.mult;
      G.gold += gold;
      const ups = gainExp(exp);
      say(`경험치 {g:+${exp}}, 골드 {y:+${gold.toLocaleString()}}`);
      if (ups) say(`{y:레벨 업!} Lv.${G.level} 달성 - 모든 스탯 +${ups}`);
      UI.toast(`${MAP_ICONS.boss} 보스 처치: {y:${B.name}}`, 'good');
      render('승리');
      await UI.pause('던전으로');
      return 'win';
    }
    Quests.reportKill(m.base); // 엘리트도 같은 종류 처치 퀘스트에 포함
    G.kills++;
    if (m.elite) G.elites = (G.elites || 0) + 1;
    const drop = MONSTERS[m.idx].drop;
    // 엘리트는 무기 확정 드랍
    if (m.elite || d20() >= 15) { G.inv.weapon[drop]++; say(`[아이템 드랍] {y:${josa(WEAPONS[drop].name, '을', '를')}} 획득했다!`); }
    const mult = m.elite ? ELITE_REWARD : 1;
    const exp = d20() * f * mult, gold = d20() * f * f * mult * Dungeon.goldMult();
    G.gold += gold;
    const ups = gainExp(exp);
    say(`경험치 {g:+${exp}}, 골드 {y:+${gold}}`);
    if (ups) say(`{y:레벨 업!} Lv.${G.level} 달성 - 모든 스탯 +${ups}`);
    const learned = this.tryLearn(m);
    if (learned) {
      say(`{y:[스킬 습득]} ${learned.from}의 힘을 흡수했다! {y:${learned.elite ? '★' : '◇'} ${learned.name}} - ${learned.desc}`);
      UI.toast(`새 스킬 습득: {y:${learned.name}}`, 'good');
    }
    render('승리');
    await UI.pause('던전으로');
    return 'win';
  },
};
