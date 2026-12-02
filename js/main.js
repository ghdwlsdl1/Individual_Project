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

function recordsView() {
  const recs = getRecords();
  if (!recs.length) return null;
  return h('div', { class: 'records' }, h('h3', null, '최대 생존 일수 순위'),
    h('ol', null, recs.map((r) => h('li', null,
      h('b', null, r.name), ` ${r.job} Lv.${r.level} · `, h('span', { class: 'c-gold' }, `${r.day}일 생존`),
      ` · 최고 ${r.floor}층 · `, h('span', { class: 'muted' }, CAUSE[r.cause] || r.cause)))));
}

async function titleScreen() {
  G = null; D = null;
  Sound.play('town');
  UI.scene({ mode: 'title' });
  UI.panel(h('div', { class: 'logo' }, LOGO.map(([c, t]) => h('pre', { class: c }, t))), recordsView());
  UI.say('던전 앤 스파르타에 오신 것을 환영합니다.', 'center');
  const saved = Store.get(SAVE_KEY, null)?.G;
  const v = await UI.choose([
    { label: '새로 하기', value: 'new' },
    { label: '이어하기', value: 'load', disabled: !saved, hint: saved ? `${saved.name} · Day ${saved.day}` : '저장 없음' },
    { label: '빠른 시작', value: 'quick', hint: '인트로 생략' },
  ], { cols: 3 });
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
  addRecord(cause);
  UI.scene({ img: 'death', title: '게임 오버' });
  if (cause === 'tax') UI.say('납부할 세금이 부족한 당신은 마을 밖으로 쫓겨났습니다. 마을 밖의 마물들은 너무 강했습니다.');
  else UI.say('당신의 체력이 끝내 고갈되고 말았습니다!');
  await UI.type('사망하셨습니다!', { speed: 150, cls: 'c-red big' });
  UI.say(`점수: 생존 일수 {y:${G.day}일}` + (G.day > prevBest ? ' {g:· 최고 기록 갱신!}' : ` {m:(최고 ${prevBest}일)}`), 'big');
  UI.say(`레벨 ${G.level} · 최고 ${G.maxFloor}층 · 처치 ${G.kills}마리`, 'muted');
  const rec = recordsView();
  if (rec) UI.panel(rec);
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
    notice = '붕괴하는 던전에서 겨우 살아 돌아왔다.';
  }
}

(async function boot() {
  UI.init();
  while (true) {
    await titleScreen();
    if (G && G.job) await play();
  }
})();
