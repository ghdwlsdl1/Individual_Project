'use strict';
// ───────────── 던전 (원본 Dungeon.cs: 맵, 이동, 조사, 몬스터) ─────────────

const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

const Dungeon = {
  size(floor) { return 10 + (floor - 1) * 5; },

  // 플레이어 위치에서 갈 수 있는 칸들 (BFS)
  reach(walls, n, sx, sy) {
    const dist = new Map([[sy * n + sx, 0]]);
    const q = [[sx, sy]];
    while (q.length) {
      const [x, y] = q.shift();
      for (const [dx, dy] of Object.values(DIRS)) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n || walls[ny][nx] || dist.has(ny * n + nx)) continue;
        dist.set(ny * n + nx, dist.get(y * n + x) + 1);
        q.push([nx, ny]);
      }
    }
    return dist;
  },

  // 층 생성. 원본은 벽을 무작위로 깔아서 포탈이 벽에 갇혀 못 가는 층이 생길 수 있었음 → 도달 가능한 칸에만 배치
  genFloor() {
    const n = this.size(D.floor);
    let walls, px, py, dist;
    for (let tries = 0; tries < 100; tries++) {
      walls = Array.from({ length: n }, () => Array(n).fill(false));
      let placed = 0;
      while (placed < Math.floor((n * n) / 10)) {
        const x = rnd(0, n), y = rnd(0, n);
        if (!walls[y][x]) { walls[y][x] = true; placed++; }
      }
      do { px = rnd(0, n); py = rnd(0, n); } while (walls[py][px]);
      dist = this.reach(walls, n, px, py);
      if (dist.size >= n * n * 0.75) break;
    }
    const cells = [...dist.entries()].map(([k, d]) => ({ x: k % n, y: Math.floor(k / n), d }));
    const far = cells.filter((c) => c.d >= n / 2);
    const pool = far.length ? far : cells.filter((c) => c.d > 0);
    // 최하층(10층)에는 포탈이 없음
    const portal = D.floor >= MAX_FLOOR ? null : pool[rnd(0, pool.length)];
    const tCand = cells.filter((c) => c.d >= 3 && !(portal && c.x === portal.x && c.y === portal.y));
    const treasure = tCand[rnd(0, tCand.length)];
    Object.assign(D, { n, walls, px, py, portal: portal ? { x: portal.x, y: portal.y } : null, treasure: treasure ? { x: treasure.x, y: treasure.y } : null, monsters: [], cells });
    this.placeMonsters(D.floor * 2);
  },

  isPortal(x, y) { return !!D.portal && x === D.portal.x && y === D.portal.y; },

  free(x, y) {
    return x >= 0 && y >= 0 && x < D.n && y < D.n && !D.walls[y][x]
      && !(x === D.px && y === D.py) && !this.isPortal(x, y)
      && !D.monsters.some((m) => m.x === x && m.y === y);
  },

  // 플레이어 바로 옆에는 생기지 않게 (원본은 전투 직후 옆에 리젠돼 연속 전투가 날 수 있었음)
  placeMonsters(count) {
    const spots = D.cells.filter((c) => this.free(c.x, c.y) && cheb(c.x, c.y, D.px, D.py) >= 3);
    for (let i = 0; i < count && spots.length; i++) {
      const [c] = spots.splice(rnd(0, spots.length), 1);
      const elite = Math.random() < eliteChance(D.floor) ? rnd(0, ELITE_TRAITS.length) : -1;
      D.monsters.push({ x: c.x, y: c.y, elite });
    }
  },

  moveMonsters() {
    for (const m of D.monsters) {
      const dirs = Object.values(DIRS).sort(() => Math.random() - 0.5);
      for (const [dx, dy] of dirs) {
        if (this.free(m.x + dx, m.y + dy)) { m.x += dx; m.y += dy; break; }
      }
    }
  },

  adjacentMonster() { return D.monsters.findIndex((m) => cheb(m.x, m.y, D.px, D.py) <= 1); },

  timeText() {
    const t = Math.max(0, D.timeLeft);
    return `${Math.floor(t / 24)}일 ${t % 24}시간`;
  },

  render(msgs) {
    UI.scene({ img: 'dungeon', title: `던전 ${D.floor}층`, sub: `붕괴까지 ${this.timeText()}`, mode: 'dungeon' });
    // 넓은 층은 플레이어 중심의 카메라 시야만 그림 (10층 55×55를 한 화면에 그리면 칸이 너무 작음)
    const v = Math.min(D.n, MAP_VIEW);
    const clamp = (c) => Math.max(0, Math.min(D.n - v, c - Math.floor(v / 2)));
    const x0 = clamp(D.px), y0 = clamp(D.py);
    const grid = h('div', { class: 'map', style: `--n:${v}` });
    for (let y = y0; y < y0 + v; y++) {
      for (let x = x0; x < x0 + v; x++) {
        let cls = 'tile', ch = '';
        const mon = D.monsters.find((m) => m.x === x && m.y === y);
        if (D.walls[y][x]) cls += ' wall';
        else if (x === D.px && y === D.py) { cls += ' player'; ch = '●'; }
        else if (mon && mon.elite >= 0) { cls += ' monster elite'; ch = '★'; }
        else if (mon) { cls += ' monster'; ch = 'M'; }
        else if (this.isPortal(x, y)) { cls += ' portal'; ch = '◆'; }
        grid.append(h('div', { class: cls }, ch));
      }
    }
    const pad = h('div', { class: 'dpad' },
      ...[['up', '▲'], ['left', '◀'], ['down', '▼'], ['right', '▶']].map(([d, s]) =>
        h('button', { class: 'pad-' + d, type: 'button', 'aria-label': d, onclick: () => UI.fire(d) }, s)));
    const t = D.tired;
    UI.panel(
      h('div', { class: 'dstat' },
        h('span', { class: t >= 20 ? 'c-red' : t >= 12 ? 'c-gold' : '' }, `피로 ${t}`),
        h('span', { class: D.ult >= ULT_COST ? 'c-gold' : '' }, `궁극기 ${Math.min(D.ult, ULT_COST)}/${ULT_COST}`),
        h('span', null, `몬스터 ${D.monsters.length}`),
        D.monsters.some((m) => m.elite >= 0) ? h('span', { class: 'c-elite' }, `★엘리트 ${D.monsters.filter((m) => m.elite >= 0).length}`) : null,
        v < D.n ? h('span', null, `맵 ${D.n}×${D.n}`) : null,
        D.portal ? null : h('span', { class: 'c-red' }, '최하층')),
      h('div', { class: 'map-wrap' }, grid, pad),
    );
    // 원본은 12 조건을 먼저 검사해서 20 이상 경고가 절대 안 나왔음
    if (t >= 20) UI.say('극심한 피로로 인해 모든 행동에 제약이 생깁니다.', 'c-red');
    else if (t >= 12) UI.say('피로가 몰려오는 것이 느껴집니다.', 'c-gold');
    for (const m of msgs) UI.say(m);
  },

  // 시간 경과: 몬스터가 h칸씩 움직이고 붙으면 전투
  async pass(hours, tired) {
    D.timeLeft -= hours;
    D.ult += hours;
    D.tired = Math.max(0, D.tired + tired);
    // 플레이어가 몬스터 옆으로 다가간 경우 몬스터가 먼저 도망가지 않도록, 이동 전에 먼저 접촉 검사
    for (let i = 0; i < hours && this.adjacentMonster() < 0; i++) {
      this.moveMonsters();
      if (this.adjacentMonster() >= 0) break;
    }
    let i;
    while ((i = this.adjacentMonster()) >= 0) {
      const result = await Battle.fight(D.monsters[i]);
      if (result === 'dead') return 'dead';
      D.monsters.splice(i, 1);
      this.placeMonsters(1);
      D.timeLeft -= 2;
    }
    return 'ok';
  },

  search() {
    if (D.treasure && D.px === D.treasure.x && D.py === D.treasure.y) {
      const gold = d20() * D.floor * 70;
      G.gold += gold;
      D.treasure = null;
      return `수상한 레버를 당기자, 작은 보물상자가 나타났다! {y:${gold.toLocaleString()} G}를 발견했다!`;
    }
    if (!D.treasure) return '이 층의 보물은 이미 찾았다.';
    const s = St();
    const range = 2 + Math.floor(s.wis / 2);
    if (cheb(D.px, D.py, D.treasure.x, D.treasure.y) > range) return '아무것도 느껴지지 않는다…';
    if (d20() + Math.floor(s.wis / 2) < 10) return '희미한 기운이 느껴지지만, 이내 사라졌다…';
    const dx = D.treasure.x - D.px, dy = D.treasure.y - D.py;
    const dir = (dy < 0 ? '북' : dy > 0 ? '남' : '') + (dx < 0 ? '서' : dx > 0 ? '동' : '');
    return `{y:${dir}}쪽에서 희미한 기운이 느껴진다…`;
  },

  enterFloor() {
    this.genFloor();
    G.maxFloor = Math.max(G.maxFloor, D.floor);
    Quests.reportFloor(D.floor);
  },

  // 반환: 'dead' | 'collapse' | 'recall'
  async run() {
    Sound.play('dungeon');
    UI.scene({ img: 'dungeonentry', title: '던전 입구' });
    await UI.type('던전으로 들어가는 중 ▶▷▶▷▶', { speed: 70, cls: 'c-blue' });
    D = { floor: 1, timeLeft: 72, tired: 0, ult: 0 };
    this.enterFloor();
    let msgs = ['차가운 공기가 감돈다. 어딘가에 {b:포탈(◆)}이 있을 것이다.'];
    try {
      while (true) {
        this.render(msgs);
        msgs = [];
        const v = await UI.choose([
          { label: '상태 보기', value: 'stat' },
          { label: '인벤토리', value: 'inv' },
          { label: '휴식하기', value: 'rest', hint: '6시간' },
          { label: '조사하기', value: 'search', hint: '3시간' },
        ], { cols: 4, keys: { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' } });

        let moved = false;
        if (v === 'stat') { await Town.status(); continue; }
        if (v === 'inv') {
          await Town.inventory();
          if (D.recall) {
            UI.scene({ img: 'dungeonentry', title: '귀환', mode: 'dungeon' });
            await UI.type('{b:귀환 주문서}를 펼치자 몸이 빛에 휩싸였다. 눈을 뜨니 마을 입구였다.');
            await UI.pause('마을로');
            return 'recall';
          }
          continue;
        }
        if (DIRS[v]) {
          const nx = D.px + DIRS[v][0], ny = D.py + DIRS[v][1];
          if (nx < 0 || ny < 0 || nx >= D.n || ny >= D.n || D.walls[ny][nx]) {
            msgs.push('{m:벽과 마주한 당신은, 다른 방향으로 이동하기로 했습니다.}');
            continue;
          }
          if (D.monsters.some((m) => m.x === nx && m.y === ny)) {
            msgs.push('{m:앞을 막은 몬스터가 있다.}');
            continue;
          }
          D.px = nx; D.py = ny; moved = true;
          if (await this.pass(1, 1) === 'dead') return 'dead';
        } else if (v === 'rest') {
          const s = St();
          UI.clearLog();
          await UI.type('당신은 지친 몸을 눕히고 휴식하기로 했습니다. ▶▷▶▷▶', { speed: 40, cls: 'c-blue' });
          const got = heal(Math.ceil(s.hpMax * DUNGEON_REST_HEAL), Math.ceil(s.mpMax * DUNGEON_REST_HEAL));
          msgs.push(`휴식했다. {r:HP +${got.hp}} {b:MP +${got.mp}}, 피로가 풀렸다.`);
          if (await this.pass(6, -6) === 'dead') return 'dead';
        } else if (v === 'search') {
          msgs.push('탐색 결과: ' + this.search());
          if (await this.pass(3, 3) === 'dead') return 'dead';
        }

        if (G.hp <= 0) return 'dead';
        if (D.timeLeft <= 0) {
          UI.scene({ img: 'dungeonentry', title: '붕괴', mode: 'dungeon' });
          await UI.type(`{r:${D.floor}층이 무너지기 시작한다!} 정신없이 달려 간신히 던전 밖으로 빠져나왔다.`);
          await UI.pause('마을로');
          return 'collapse';
        }
        // 포탈: 다음 층으로 내려가거나 이 층에 머무름
        // (의도된 설계: 스스로 던전을 나갈 수는 없고, 붕괴할 때까지 버텨야 마을로 돌아옴)
        if (moved && this.isPortal(D.px, D.py)) {
          const next = D.floor + 1;
          const bonus = 200 * next * next;
          this.render(msgs); // 포탈 위에 선 모습을 먼저 보여줌
          msgs = [];
          UI.say(`{b:포탈}이 빛나고 있다. 더 깊이 내려가면 {y:${bonus.toLocaleString()} G}의 탐사 보상을 받는다.`
            + (next === MAX_FLOOR ? ' {r:아래는 던전의 최하층이다.}' : ''));
          const c = await UI.choose([
            { label: `${next}층으로 내려가기`, value: 'down', cls: 'danger', hint: next === MAX_FLOOR ? '최하층' : `맵 ${this.size(next)}×${this.size(next)}` },
            { label: '이 층에 머무르기', value: 'stay', key: '0' },
          ]);
          if (c === 'down') {
            // 원본: 남은 '일' 수를 두 배로
            D.timeLeft += 24 * Math.ceil(D.timeLeft / 24);
            D.floor = next;
            G.gold += bonus;
            this.enterFloor();
            msgs.push(`포탈을 통과해 {b:${next}층}에 도착했다. 탐사 보상 {y:${bonus.toLocaleString()} G}를 받았다.`);
            if (next === MAX_FLOOR) msgs.push('{r:던전의 최하층이다. 더 내려갈 포탈은 없다. 붕괴할 때까지 버텨라.}');
          }
        }
      }
    } finally {
      D = null;
    }
  },
};
