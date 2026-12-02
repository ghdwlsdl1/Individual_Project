'use strict';
// ───────────── 타이틀, 게임 루프, 게임 오버 (원본 MainFrame) ─────────────

const LOGO = [
  ['c-blue', `________                     ____
\\______ \\   __ __   ____    / ___\\   ____   ____    ____
 |    |  \\ |  |  \\ /    \\  / /_/  >_/ __ \\ /  _ \\  /    \\
 |    \`   \\|  |  /|   |  \\ \\___  / \\  ___/(  <_> )|   |  \\
/_______  /|____/ |___|  //_____/   \\___  >\\____/ |___|  /
        \\/             \\/               \\/             \\/`],
  ['c-cyan', `                          ____
                         /  _ \\
                         >  _ </\\
                        /  <_\\ \\/
                        \\_____\\ \\
                               \\/`],
  ['c-red', `      _________                        __
     /   _____/______ _____  _______ _/  |_ _____
     \\_____  \\ \\____ \\\\__  \\ \\_  __ \\\\   __\\\\__  \\
     /        \\|  |_> >/ __ \\_|  | \\/ |  |   / __ \\_
    /_______  /|   __/(____  /|__|    |__|  (____  /
            \\/ |__|        \\/                    \\/`],
];

const CAUSE = { dungeon: '던전에서 사망', tax: '세금 미납으로 추방' };

const MEDAL = ['🥇', '🥈', '🥉'];

// 점수판: 점수(생존 일수) 순위표. highlight = 방금 세운 기록의 순위
function rankTable({ limit = RANK_SIZE, highlight = 0, compact = false } = {}) {
  const recs = getRecords().slice(0, limit);
  if (!recs.length) return h('p', { class: 'muted center' }, '아직 기록이 없습니다. 첫 기록의 주인공이 되어 보세요.');
  const date = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
  return h('div', { class: 'records' },
    h('h3', null, compact ? `🏆 순위 TOP ${limit}` : '🏆 점수판 · 최대 생존 일수'),
    h('table', { class: 'rank' + (compact ? ' compact' : '') },
      h('tr', { class: 'muted small' }, h('th', null, '순위'), h('th', null, '이름'), h('th', null, '점수'),
        h('th', null, '최고층'), compact ? null : h('th', null, '레벨'), compact ? null : h('th', null, '처치(★)'),
        compact ? null : h('th', null, '사인'), compact ? null : h('th', null, '날짜')),
      recs.map((r, i) => h('tr', { class: i + 1 === highlight ? 'me' : '' },
        h('td', { class: 'pos' }, MEDAL[i] || i + 1),
        h('td', null, h('b', null, r.name), h('span', { class: 'muted small' }, ` ${r.job}`)),
        h('td', { class: 'c-gold' }, h('b', null, `${r.day}일`)),
        h('td', null, `${r.floor}층`),
        compact ? null : h('td', null, `Lv.${r.level}`),
        compact ? null : h('td', null, `${r.kills ?? '-'}`, r.elites ? h('span', { class: 'c-elite' }, ` (★${r.elites})`) : null),
        compact ? null : h('td', { class: 'muted small' }, CAUSE[r.cause] || r.cause),
        compact ? null : h('td', { class: 'muted small' }, r.at ? date(r.at) : '-')))));
}

async function rankScreen() {
  UI.scene({ title: '점수판', sub: `점수는 최대 생존 일수입니다. 동점이면 최고 층 → 레벨 순. 상위 ${RANK_SIZE}명까지 기록됩니다.` });
  UI.panel(rankTable());
  await UI.choose([{ label: '돌아가기', value: 0, key: '0', alt: ['Enter'] }]);
}

async function titleScreen() {
  G = null; D = null;
  Sound.play('town');
  UI.scene({ mode: 'title' });
  UI.panel(h('div', { class: 'logo' }, LOGO.map(([c, t]) => h('pre', { class: c }, t))),
    getRecords().length ? rankTable({ limit: 3, compact: true }) : null);
  UI.say('던전 앤 스파르타에 오신 것을 환영합니다.', 'center');
  const saved = Store.get(SAVE_KEY, null)?.G;
  const v = await UI.choose([
    { label: '새로 하기', value: 'new' },
    { label: '이어하기', value: 'load', disabled: !saved, hint: saved ? `${saved.name} · Day ${saved.day}` : '저장 없음' },
    { label: '빠른 시작', value: 'quick', hint: '인트로 생략' },
    { label: '점수판', value: 'rank', hint: '순위 보기' },
  ], { cols: 2 });
  if (v === 'rank') { await rankScreen(); return titleScreen(); }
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
    await UI.pause();
    await Town.story();
  } else {
    await Town.chooseJob();
    await UI.pause();
    await Town.nameCharacter();
  }
  deleteSave();
  saveGame();
}

async function payTax() {
  const tax = taxFor(G.day);
  UI.scene({ img: 'receptionist', title: '세금 징수' });
  UI.say(`마을에 온 지 {y:${G.day}일}이 지났습니다.`);
  UI.say(`당신은 세금으로 {r:${tax.toLocaleString()} G}를 납부해야 합니다. (현재 소지 골드: ${G.gold.toLocaleString()} G)`);
  await UI.type('세금 정산 중 ▶ ▷ ▶ ▷ ▶', { speed: 60, cls: 'c-blue' });
  G.gold -= tax;
  if (G.gold < 0) return false;
  UI.say(`납부 완료. 남은 골드 {y:${G.gold.toLocaleString()} G}`);
  await UI.pause('마을로');
  return true;
}

async function gameOver(cause) {
  deleteSave();
  const prevBest = getRecords()[0]?.day ?? 0;
  const rank = addRecord(cause);
  UI.scene({ img: 'death', title: '게임 오버' });
  if (cause === 'tax') UI.say('납부할 세금이 부족한 당신은 마을 밖으로 쫓겨났습니다. 마을 밖의 마물들은 너무 강했습니다.');
  else UI.say('당신의 체력이 끝내 고갈되고 말았습니다!');
  await UI.type('사망하셨습니다!', { speed: 150, cls: 'c-red big' });
  UI.say(`점수: 생존 일수 {y:${G.day}일}` + (G.day > prevBest ? ' {g:· 최고 기록 갱신!}' : ` {m:(최고 ${prevBest}일)}`), 'big');
  UI.say(rank ? `{y:점수판 ${rank}위}에 이름을 올렸습니다!` : `{m:아쉽게도 상위 ${RANK_SIZE}위 안에 들지 못했습니다.}`);
  UI.say(`레벨 ${G.level} · 최고 ${G.maxFloor}층 · 처치 ${G.kills}마리 (엘리트 ${G.elites || 0})`, 'muted');
  UI.panel(rankTable({ highlight: rank }));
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
