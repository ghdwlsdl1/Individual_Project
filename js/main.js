'use strict';
// ───────────── 타이틀, 게임 루프, 게임 오버 (원본 MainFrame) ─────────────

// 원본 콘솔의 ASCII 로고 대신 문장(紋章)형 타이틀
function logo() {
  return h('div', { class: 'logo' },
    h('div', { class: 'emblem' }, '⚔️'),
    h('div', { class: 'logo-en' }, 'Dungeon', h('span', null, ' & '), 'Sparta'),
    h('div', { class: 'logo-ko' }, '던전 앤 스파르타'),
    h('div', { class: 'rule' }, '◆'),
    h('div', { class: 'tagline' }, '세금을 내며, 하루라도 더 살아남아라'));
}

// ── 유산: 영혼석으로 다음 캐릭터 강화 ──
async function legacyScreen() {
  let msg = '';
  while (true) {
    const L = getLegacy();
    UI.scene({ img: 'death', title: '유산', sub: '쓰러진 모험가들의 영혼석으로 다음 모험가를 돕습니다. 효과는 새 캐릭터부터 적용됩니다.' });
    UI.panel(h('div', { class: 'records' }, h('h3', null, `💠 영혼석 ${L.souls}개`), h('span', { class: 'muted small' }, `지금까지 모은 영혼석 ${L.total}개`)),
      h('div', { class: 'cards' }, LEGACY_UPS.map((u) => {
        const lv = L.ups[u.id] || 0;
        const maxed = lv >= u.max;
        const cost = legacyCost(lv);
        return h('div', { class: 'card item' },
          h('div', { class: 'row' }, h('b', null, u.name), h('span', { class: 'badge b-active' }, `${lv}/${u.max}`),
            maxed ? null : h('span', { class: 'c-gold' }, `💠 ${cost}`)),
          h('div', { class: 'row' }, h('span', { class: 'small' }, lv ? `현재: ${u.desc(lv)}` : `다음: ${u.desc(1)}`),
            UI.act(maxed ? '최대' : '강화', u.id, { cls: 'primary', disabled: maxed || L.souls < cost })));
      })));
    if (msg) UI.say(msg);
    msg = '';
    const v = await UI.choose([{ label: '돌아가기', value: 0, key: '0' }]);
    if (!v) return;
    const u = LEGACY_UPS.find((x) => x.id === v);
    const lv = L.ups[u.id] || 0;
    L.souls -= legacyCost(lv);
    L.ups[u.id] = lv + 1;
    setLegacy(L);
    msg = `{y:${u.name}} ${lv + 1}단계: ${u.desc(lv + 1)}`;
  }
}

const CAUSE = { dungeon: '던전에서 사망', tax: '세금 미납으로 추방' };

const MEDAL = ['🥇', '🥈', '🥉'];

// 점수판: 점수(생존 일수) 순위표. highlight = 방금 세운 기록의 순위
function rankTable({ recs = null, title = null, limit = RANK_SIZE, highlight = 0, highlightId = null, compact = false } = {}) {
  recs = (recs || getRecords()).slice(0, limit);
  title ??= compact ? `🏆 순위 TOP ${limit}` : '🏆 점수판 · 최대 생존 일수';
  if (!recs.length) return h('div', { class: 'records' }, h('h3', null, title), h('p', { class: 'muted center' }, '아직 기록이 없습니다. 첫 기록의 주인공이 되어 보세요.'));
  const date = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
  return h('div', { class: 'records' },
    h('h3', null, title),
    h('table', { class: 'rank' + (compact ? ' compact' : '') },
      h('tr', { class: 'muted small' }, h('th', null, '순위'), h('th', null, '이름'), h('th', null, '점수'),
        h('th', null, '최고층'), compact ? null : h('th', null, '레벨'), compact ? null : h('th', null, '처치(★)'),
        compact ? null : h('th', null, '사인'), compact ? null : h('th', null, '날짜')),
      recs.map((r, i) => h('tr', { class: i + 1 === highlight || (highlightId && r.id === highlightId) ? 'me' : r.mine ? 'mine' : '' },
        h('td', { class: 'pos' }, MEDAL[i] || i + 1),
        h('td', null, h('b', null, r.name), h('span', { class: 'muted small' }, ` ${r.job}`)),
        h('td', { class: 'c-gold' }, h('b', null, `${r.day}일`)),
        h('td', null, `${r.floor}층`),
        compact ? null : h('td', null, `Lv.${r.level}`),
        compact ? null : h('td', null, `${r.kills ?? '-'}`, r.elites ? h('span', { class: 'c-elite' }, ` (★${r.elites})`) : null, r.bosses ? h('span', { class: 'c-red' }, ` ${MAP_ICONS.boss}${r.bosses}`) : null),
        compact ? null : h('td', { class: 'muted small' }, CAUSE[r.cause] || r.cause),
        compact ? null : h('td', { class: 'muted small' }, r.at ? date(r.at) : '-')))));
}

// 온라인 점수판 자리: 먼저 '불러오는 중'을 그리고, 응답이 오면 그 자리만 바꿔 끼움
// 실패하면 fallback(내 기록)으로 대체
function onlineSlot(opts = {}, fallback = null) {
  const slot = h('div', null, h('div', { class: 'records' }, h('h3', null, opts.title || '🌐 온라인 순위'), h('p', { class: 'muted center' }, '온라인 순위를 불러오는 중…')));
  Online.top(opts.limit).then((list) => {
    if (!slot.isConnected) return;
    if (list) slot.replaceChildren(rankTable({ ...opts, recs: list }));
    else slot.replaceChildren(...[fallback ? fallback() : h('div', { class: 'records' }, h('h3', null, opts.title || '🌐 온라인 순위'),
      h('p', { class: 'muted center' }, '온라인 순위를 불러오지 못했습니다. 인터넷 연결을 확인하세요.'))].filter(Boolean));
  });
  return slot;
}

async function rankScreen() {
  let tab = 'online';
  while (true) {
    UI.scene({ title: '점수판', sub: `점수는 최대 생존 일수입니다. 동점이면 최고 층 → 레벨 순. 상위 ${RANK_SIZE}명까지 보입니다.` });
    UI.panel(tab === 'online'
      ? onlineSlot({ title: '🌐 온라인 순위 · 모든 플레이어' })
      : rankTable({ title: '💾 내 기록 · 이 브라우저' }));
    const v = await UI.choose([
      { label: '🌐 온라인 순위', value: 'online', cls: tab === 'online' ? 'active' : '' },
      { label: '💾 내 기록', value: 'local', cls: tab === 'local' ? 'active' : '' },
      { label: '돌아가기', value: 0, key: '0' },
    ], { cols: 3 });
    if (!v) return;
    tab = v;
  }
}

async function titleScreen() {
  G = null; D = null;
  Sound.play('town');
  UI.scene({ mode: 'title' });
  UI.panel(logo(), onlineSlot({ limit: 3, compact: true, title: '🌐 온라인 TOP 3' },
    () => (getRecords().length ? rankTable({ limit: 3, compact: true, title: '💾 내 기록 TOP 3' }) : null)));
  const saved = Store.get(SAVE_KEY, null)?.G;
  const souls = getLegacy().souls;
  const v = await UI.choose([
    { label: '새로 하기', value: 'new' },
    { label: '이어하기', value: 'load', disabled: !saved, hint: saved ? `${saved.name} · Day ${saved.day}` : '저장 없음' },
    { label: '빠른 시작', value: 'quick', hint: '인트로 생략' },
    { label: '점수판', value: 'rank', hint: '순위 보기' },
    { label: '유산', value: 'legacy', hint: `영혼석 ${souls}개`, cls: souls >= legacyCost(0) ? 'notify' : '' },
  ], { cols: 2 });
  if (v === 'rank') { await rankScreen(); return titleScreen(); }
  if (v === 'legacy') { await legacyScreen(); return titleScreen(); }
  if (v === 'load') { loadGame(); return; }
  if (saved) {
    UI.say('{r:기존 저장 데이터가 지워집니다.} 계속할까요?');
    const ok = await UI.choose([{ label: '새로 시작', value: true, cls: 'danger' }, { label: '취소', value: false, key: '0' }]);
    if (!ok) return titleScreen();
  }
  newGame();
  Quests.init();
  if (v === 'new') {
    await Town.intro();
    await Town.chooseJob();
    await Town.story();
  } else {
    await Town.chooseJob();
    await Town.nameCharacter();
  }
  deleteSave();
  saveGame();
}

async function payTax() {
  const te = taxEvent();
  let tax = taxDue(G.day);
  UI.scene({ img: 'receptionist', title: '세금 징수' });
  UI.say(`마을에 온 지 {y:${G.day}일}이 지났습니다.`);
  if (te.name) UI.say(`{y:[${te.name}]} ${te.desc}`);
  UI.say(`당신은 세금으로 {r:${tax.toLocaleString()} G}를 납부해야 합니다. (현재 소지 골드: ${G.gold.toLocaleString()} G)`);
  // 부패한 징수관: 뇌물을 줄지 선택
  if (te.id === 'bribe' && tax > 0) {
    const bribe = Math.round(tax * BRIBE_RATE);
    await UI.type(`징수관이 슬쩍 다가와 속삭인다: 『{y:${bribe.toLocaleString()} G}만 주면 장부를 고쳐 주지...』`);
    const v = await UI.choose([
      { label: `뇌물 주기 (${bribe.toLocaleString()} G)`, value: true, cls: 'danger', hint: `들키면(${Math.round(BRIBE_CAUGHT * 100)}%) 세금 2배` },
      { label: '정직하게 내기', value: false, key: '0' },
    ]);
    if (v) {
      if (Math.random() < BRIBE_CAUGHT) {
        tax *= 2;
        UI.say(`{r:감찰관에게 들켰다!} 벌금이 붙어 세금이 {r:${tax.toLocaleString()} G}가 되었다.`);
      } else {
        tax = bribe;
        UI.say('{g:징수관이 능글맞게 웃으며 장부를 고쳤다.}');
      }
    }
  }
  await UI.type('세금 정산 중 ▶ ▷ ▶ ▷ ▶', { speed: 60, cls: 'c-blue' });
  G.gold -= tax;
  if (G.gold < 0) return false;
  UI.say(`납부 완료. 남은 골드 {y:${G.gold.toLocaleString()} G}`);
  rollTaxEvent(); // 다음 세금 소식
  await UI.pause('마을로');
  return true;
}

async function gameOver(cause) {
  deleteSave();
  const prevBest = getRecords()[0]?.day ?? 0;
  const rank = addRecord(cause);
  // 온라인 점수판에도 올림 (실패해도 게임 진행에는 영향 없음)
  const sent = Online.submit({
    name: G.name, job: JOBS[G.job]?.name ?? '-', cause, day: G.day, floor: G.maxFloor, level: G.level,
    kills: G.kills, elites: G.elites || 0, bosses: G.bosses || 0,
  });
  const souls = soulsEarned();
  const L = getLegacy();
  setLegacy({ ...L, souls: L.souls + souls, total: L.total + souls });
  UI.scene({ img: 'death', title: '게임 오버' });
  if (cause === 'tax') UI.say('납부할 세금이 부족한 당신은 마을 밖으로 쫓겨났습니다. 마을 밖의 마물들은 너무 강했습니다.');
  else UI.say('당신의 체력이 끝내 고갈되고 말았습니다!');
  await UI.type('사망하셨습니다!', { speed: 150, cls: 'c-red big' });
  UI.say(`점수: 생존 일수 {y:${G.day}일}` + (G.day > prevBest ? ' {g:· 최고 기록 갱신!}' : ` {m:(최고 ${prevBest}일)}`), 'big');
  const onlineLine = UI.say('{m:🌐 온라인 점수판에 기록을 올리는 중…}');
  UI.say(rank ? `{y:💾 내 기록 ${rank}위}` : `{m:💾 내 기록 상위 ${RANK_SIZE}위 밖}`);
  UI.say(`레벨 ${G.level} · 최고 ${G.maxFloor}층 · 처치 ${G.kills}마리 (엘리트 ${G.elites || 0}, 보스 ${G.bosses || 0})`, 'muted');
  UI.say(`{b:💠 영혼석 +${souls}} - 타이틀의 {y:유산}에서 다음 모험가를 강화할 수 있습니다.`);
  const slot = h('div', null, rankTable({ highlight: rank, title: '💾 내 기록' }));
  UI.panel(slot);
  // 온라인 등록이 끝나면 온라인 순위와 표로 바꿔 보여줌
  sent.then(async (id) => {
    const list = id ? await Online.top(60) : null;
    if (!onlineLine.isConnected) return;
    if (!list) { onlineLine.replaceChildren(...rich('{m:🌐 온라인 점수판에 올리지 못했습니다. (인터넷 연결 확인) 내 기록에는 저장되었습니다.}')); return; }
    const pos = list.findIndex((r) => r.id === id) + 1;
    onlineLine.replaceChildren(...rich(pos && pos <= RANK_SIZE ? `{y:🌐 온라인 순위 ${pos}위}에 이름을 올렸습니다!`
      : pos ? `{g:🌐 온라인 순위 ${pos}위} (TOP ${RANK_SIZE}까지 ${list[RANK_SIZE - 1].day - G.day + 1}일 더 필요)` : '{g:🌐 온라인 점수판에 기록되었습니다.}'));
    slot.replaceChildren(rankTable({ recs: list, highlightId: id, title: '🌐 온라인 순위 · 모든 플레이어' }));
  });
  await UI.choose([{ label: '타이틀로', value: 1, key: 'Enter' }]);
}

async function play() {
  let notice = null;
  while (true) {
    const r = await Town.menu(notice);
    notice = null;
    if (r === 'title') return;
    const res = await Dungeon.run();
    if (res === 'dead' || G.hp <= 0) return gameOver('dungeon');
    G.day++;
    if (!(await payTax())) return gameOver('tax');
    notice = res === 'recall' ? '귀환 주문서로 던전을 빠져나왔다.' : '붕괴하는 던전에서 겨우 살아 돌아왔다.';
  }
}

(async function boot() {
  UI.init();
  while (true) {
    await titleScreen();
    if (G && G.job) await play();
  }
})();
