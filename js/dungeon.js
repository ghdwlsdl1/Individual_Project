'use strict';
// ───────────── 던전 (원본 Dungeon.cs: 맵, 이동, 조사, 몬스터) ─────────────

const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));

const Dungeon = {
  size(floor) { return 10 + (floor - 1) * 5; },
  hasTrait(id) { return !!D.trait && D.trait.id === id; },
  goldMult() { return this.hasTrait('rich') ? 2 : 1; },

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
    const trait = D.floor >= 2 && Math.random() < FLOOR_TRAIT_CHANCE ? FLOOR_TRAITS[rnd(0, FLOOR_TRAITS.length)] : null;
    Object.assign(D, {
      n, walls, px, py, cells, trait, monsters: [], events: [],
      portal: portal ? { x: portal.x, y: portal.y } : null,
      treasure: treasure ? { x: treasure.x, y: treasure.y } : null,
      floorKills: 0, bossUp: false, bossDone: false, seen: new Set(), tick: 0,
    });
    // 이벤트 칸: 보물 자리와 겹치지 않게
    const eCand = cells.filter((c) => c.d >= 2 && this.free(c.x, c.y) && !(D.treasure && c.x === D.treasure.x && c.y === D.treasure.y));
    for (let i = 0; i < 1 + Math.floor(D.floor / 3) && eCand.length; i++) {
      const [c] = eCand.splice(rnd(0, eCand.length), 1);
      D.events.push({ x: c.x, y: c.y, ...pickWeighted(EVENTS) });
    }
    this.placeMonsters(Math.round(D.floor * 2 * (this.hasTrait('rich') ? 1.5 : 1)));
  },

  isPortal(x, y) { return !!D.portal && x === D.portal.x && y === D.portal.y; },
  eventAt(x, y) { return D.events.findIndex((e) => e.x === x && e.y === y); },

  free(x, y) {
    return x >= 0 && y >= 0 && x < D.n && y < D.n && !D.walls[y][x]
      && !(x === D.px && y === D.py) && !this.isPortal(x, y)
      && !D.monsters.some((m) => m.x === x && m.y === y)
      && this.eventAt(x, y) < 0;
  },

  spotAway(minDist) {
    const spots = D.cells.filter((c) => this.free(c.x, c.y) && cheb(c.x, c.y, D.px, D.py) >= minDist);
    return spots.length ? spots[rnd(0, spots.length)] : null;
  },

  // 플레이어 바로 옆에는 생기지 않게 (원본은 전투 직후 옆에 리젠돼 연속 전투가 날 수 있었음)
  // 몬스터 종류는 맵에 놓일 때 정해짐 (맵 아이콘으로 미리 알 수 있게)
  placeMonsters(count) {
    const spots = D.cells.filter((c) => this.free(c.x, c.y) && cheb(c.x, c.y, D.px, D.py) >= 3);
    const ec = eliteChance(D.floor) * (this.hasTrait('chaos') ? 2 : 1);
    for (let i = 0; i < count && spots.length; i++) {
      const [c] = spots.splice(rnd(0, spots.length), 1);
      const elite = Math.random() < ec ? rnd(0, ELITE_TRAITS.length) : -1;
      D.monsters.push({ x: c.x, y: c.y, elite, type: rnd(0, MONSTERS.length) });
    }
  },

  // 보스 등장 조건: 보스 층에서 몬스터를 need마리 쓰러뜨림
  checkBoss() {
    const B = BOSSES[D.floor];
    if (!B || D.bossUp || D.floorKills < B.need) return;
    const c = this.spotAway(4);
    if (!c) return;
    D.monsters.push({ x: c.x, y: c.y, elite: -1, boss: true });
    D.bossUp = true;
    D.log.push(`{r:땅이 울린다... ${josa(B.name, '이', '가')} 모습을 드러냈다!} 맵의 {y:${MAP_ICONS.boss}}를 찾아라.`);
    UI.toast(`${MAP_ICONS.boss} 보스 등장: {r:${B.name}}`, 'bad');
  },

  moveMonsters() {
    D.tick++;
    if (this.hasTrait('calm') && D.tick % 2) return; // 고요: 두 시간에 한 번만 움직임
    for (const m of D.monsters) {
      if (m.boss) continue; // 보스는 제자리를 지킴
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

  // 어둠 층: 주변 몇 칸만 보이고, 본 적 있는 지형은 흐리게 기억
  visible(x, y) { return !this.hasTrait('dark') || cheb(x, y, D.px, D.py) <= DARK_SIGHT; },

  tile(x, y) {
    const k = y * D.n + x;
    const vis = this.visible(x, y);
    if (vis) D.seen.add(k);
    if (!vis) {
      if (!D.seen.has(k)) return h('div', { class: 'tile fog' });
      return h('div', { class: 'tile remembered' + (D.walls[y][x] ? ' wall' : '') });
    }
    if (D.walls[y][x]) return h('div', { class: 'tile wall' });
    // 글자 없이 색으로만 구분. 몬스터 종류는 싸우기 전까지 알 수 없음 (엘리트·보스만 테두리로 표시)
    if (x === D.px && y === D.py) return h('div', { class: 'tile player' });
    const mon = D.monsters.find((m) => m.x === x && m.y === y);
    if (mon?.boss) return h('div', { class: 'tile boss' });
    if (mon) return h('div', { class: 'tile monster' + (mon.elite >= 0 ? ' elite' : '') });
    if (this.isPortal(x, y)) return h('div', { class: 'tile portal' }, MAP_ICONS.portal);
    if (this.eventAt(x, y) >= 0) return h('div', { class: 'tile event' }, MAP_ICONS.event);
    return h('div', { class: 'tile' });
  },

  legend() {
    // 범례는 맵 칸과 같은 클래스를 그대로 써서 색이 항상 일치
    const item = (cls, label, ch = '') => h('span', { class: 'lg' }, h('i', { class: 'tile ' + cls }, ch), label);
    return h('div', { class: 'legend' },
      item('player', '나'),
      item('monster', '몬스터'),
      item('monster elite', '엘리트'),
      BOSSES[D.floor] ? item('boss', '보스') : null,
      item('portal', '포탈', MAP_ICONS.portal),
      item('event', '이벤트', MAP_ICONS.event),
      item('wall', '벽'));
  },

  render(msgs) {
    UI.scene({ img: 'dungeon', title: `던전 ${D.floor}층`, sub: `붕괴까지 ${this.timeText()}`, mode: 'dungeon' });
    // 넓은 층은 플레이어 중심의 카메라 시야만 그림 (10층 55×55를 한 화면에 그리면 칸이 너무 작음)
    const v = Math.min(D.n, MAP_VIEW);
    const clamp = (c) => Math.max(0, Math.min(D.n - v, c - Math.floor(v / 2)));
    const x0 = clamp(D.px), y0 = clamp(D.py);
    const grid = h('div', { class: 'map' + (this.hasTrait('dark') ? ' dark' : ''), style: `--n:${v}` });
    for (let y = y0; y < y0 + v; y++) for (let x = x0; x < x0 + v; x++) grid.append(this.tile(x, y));
    const pad = h('div', { class: 'dpad' },
      ...[['up', '▲'], ['left', '◀'], ['down', '▼'], ['right', '▶']].map(([d, s]) =>
        h('button', { class: 'pad-' + d, type: 'button', 'aria-label': d, onclick: () => UI.fire(d) }, s)));
    const t = D.tired;
    const B = BOSSES[D.floor];
    const normal = D.monsters.filter((m) => !m.boss);
    UI.panel(
      h('div', { class: 'dstat' },
        h('span', { class: t >= 20 ? 'c-red' : t >= 12 ? 'c-gold' : '' }, `피로 ${t}`),
        h('span', { class: D.ult >= ULT_COST ? 'c-gold' : '' }, `궁극기 ${Math.min(D.ult, ULT_COST)}/${ULT_COST}`),
        h('span', null, `몬스터 ${normal.length}`),
        normal.some((m) => m.elite >= 0) ? h('span', { class: 'c-elite' }, `★엘리트 ${normal.filter((m) => m.elite >= 0).length}`) : null,
        B ? h('span', { class: 'c-red' }, D.bossDone ? `${MAP_ICONS.boss} 보스 처치` : D.bossUp ? `${MAP_ICONS.boss} 보스 출현!` : `${MAP_ICONS.boss} 보스 ${D.floorKills}/${B.need}처치`) : null,
        v < D.n ? h('span', null, `맵 ${D.n}×${D.n}`) : null,
        D.portal ? null : h('span', { class: 'c-red' }, '최하층')),
      D.trait ? h('div', { class: 'trait ' + (D.trait.good ? 'good' : 'bad') }, h('b', null, `층 특성 · ${D.trait.name}`), ` ${D.trait.desc}`) : null,
      // 행동 버튼(1~4)은 맵 오른쪽(#dchoices), 방향 패드는 왼쪽 그림 아래
      h('div', { class: 'map-wrap' }, grid, h('div', { id: 'dchoices', class: 'choices dactions' })),
      this.legend(),
    );
    UI.aside(pad);
    // 원본은 12 조건을 먼저 검사해서 20 이상 경고가 절대 안 나왔음
    if (t >= 20) UI.say('극심한 피로로 인해 모든 행동에 제약이 생깁니다.', 'c-red');
    else if (t >= 12) UI.say('피로가 몰려오는 것이 느껴집니다.', 'c-gold');
    for (const m of msgs) UI.say(m);
  },

  // 시간 경과: 몬스터가 h칸씩 움직이고 붙으면 전투
  async pass(hours, tired) {
    D.timeLeft -= hours;
    D.ult += hours * (this.hasTrait('mana') ? 2 : 1);
    D.tired = Math.max(0, D.tired + tired);
    // 플레이어가 몬스터 옆으로 다가간 경우 몬스터가 먼저 도망가지 않도록, 이동 전에 먼저 접촉 검사
    for (let i = 0; i < hours && this.adjacentMonster() < 0; i++) {
      this.moveMonsters();
      if (this.adjacentMonster() >= 0) break;
    }
    let i;
    while ((i = this.adjacentMonster()) >= 0) {
      const mon = D.monsters[i];
      const result = await Battle.fight(mon);
      if (result === 'dead') return 'dead';
      D.timeLeft -= 2;
      if (mon.boss) {
        if (result === 'win') { D.monsters.splice(i, 1); D.bossDone = true; continue; }
        // 보스에게서 도망치면 보스가 다른 곳으로 은신처를 옮김
        const c = this.spotAway(4);
        if (c) { mon.x = c.x; mon.y = c.y; } else D.monsters.splice(i, 1);
        D.log.push('보스에게서 간신히 도망쳤다. 보스는 어둠 속으로 자리를 옮겼다.');
        continue;
      }
      D.monsters.splice(i, 1);
      this.placeMonsters(1);
      if (result === 'win') { D.floorKills++; this.checkBoss(); }
    }
    return 'ok';
  },

  search() {
    if (D.treasure && D.px === D.treasure.x && D.py === D.treasure.y) {
      const gold = d20() * D.floor * 70 * this.goldMult();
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

  // 이벤트·포탈 선택지도 맵 오른쪽에 그림. 이동 중이 아니므로 방향 패드는 숨김
  // (숨기지 않으면 패드 버튼 값('up' 등)이 선택지 값으로 들어가 제단 수락 등으로 처리됐음)
  sideChoose(options) {
    UI.aside();
    return UI.choose(options, { box: document.getElementById('dchoices'), cls: 'dactions' });
  },

  // ❓ 이벤트 칸. 결과 문구 반환
  async event(ev) {
    const f = D.floor;
    const s = St();
    switch (ev.id) {
      case 'merchant': {
        // 포션 3종을 30% 할인해서 판매 (각 1번씩)
        // 귀환 주문서는 제외 (비싼 탈출 수단이라는 설계 유지)
        const pool = byPrice(POTIONS).filter((i) => !POTIONS[i].recall).sort(() => Math.random() - 0.5).slice(0, 3);
        const sold = new Set();
        let note = '';
        while (true) {
          this.render([]);
          UI.say(`{y:${ev.name}}: 『이런 곳에서 손님이라니! 싸게 드리지.』`);
          if (note) UI.say(note);
          const v = await this.sideChoose([
            ...pool.map((i) => {
              const p = POTIONS[i], price = Math.round(p.price * 0.7);
              const block = sold.has(i) ? '판매 완료' : G.inv.potion[i] >= POTION_MAX ? '가득 참' : G.gold < price ? '골드 부족' : null;
              return { label: p.name, value: i, disabled: !!block, hint: block || `${price} G · ${itemDesc('potion', p)}` };
            }),
            { label: '떠나기', value: 0, key: '0' },
          ]);
          if (!Number.isInteger(v) || !v) return `${josa(ev.name, '은', '는')} 손을 흔들며 어둠 속으로 사라졌다.`;
          G.gold -= Math.round(POTIONS[v].price * 0.7);
          G.inv.potion[v]++;
          sold.add(v);
          note = `{y:${josa(POTIONS[v].name, '을', '를')}} 샀다.`;
        }
      }
      case 'altar': {
        this.render([]);
        UI.say(`{r:${josa(ev.name, '이', '가')}} 붉게 빛난다. 피를 바치면 힘을 준다고 속삭인다.`);
        const v = await this.sideChoose([
          { label: '피를 바친다', value: 1, cls: 'danger', hint: '현재 HP 절반 → 무작위 능력치 +1 (영구)' },
          { label: '지나간다', value: 0, key: '0' },
        ]);
        if (v !== 1) return '제단을 외면하고 지나갔다.';
        G.hp = Math.max(1, Math.floor(G.hp / 2));
        const k = Object.keys(STAT_NAMES)[rnd(0, 6)];
        G.base[k]++;
        return `피를 바치자 몸에 힘이 차오른다! {y:${STAT_NAMES[k]} +1} (영구)`;
      }
      case 'trap': {
        const roll = d20();
        if (roll + Math.floor(s.dex / 2) >= 10 + f) return `{m:🎲${roll}} 발밑에서 딸깍 소리! 재빨리 몸을 피해 {g:함정을 피했다.}`;
        const dmg = rnd(f * 2, f * 4) + 2;
        const before = G.hp;
        G.hp = Math.max(1, G.hp - dmg); // 함정으로는 죽지 않음
        return `{m:🎲${roll}} {r:함정이다!} 화살이 날아와 {r:${before - G.hp}}의 피해를 입었다.`;
      }
      case 'corpse': {
        const pot = rnd(1, 6);
        if (Math.random() < 0.4 && G.inv.potion[pot] < POTION_MAX) {
          G.inv.potion[pot]++;
          return `쓰러진 모험가의 가방에서 {y:${josa(POTIONS[pot].name, '을', '를')}} 찾았다.`;
        }
        const gold = d20() * f * 15 * this.goldMult();
        G.gold += gold;
        return `쓰러진 모험가의 주머니에서 {y:${gold.toLocaleString()} G}를 찾았다. 명복을 빈다.`;
      }
      case 'spring': {
        const got = heal(Math.ceil(s.hpMax * 0.4), Math.ceil(s.mpMax * 0.4));
        D.tired = Math.max(0, D.tired - 5);
        return `맑은 샘물을 마셨다. {r:HP +${got.hp}} {b:MP +${got.mp}}, 피로가 조금 풀렸다.`;
      }
    }
    return '';
  },

  enterFloor() {
    this.genFloor();
    G.maxFloor = Math.max(G.maxFloor, D.floor);
    Quests.reportFloor(D.floor);
    if (D.trait) D.log.push(`{${D.trait.good ? 'g' : 'r'}:층 특성 - ${D.trait.name}}: ${D.trait.desc}`);
    const B = BOSSES[D.floor];
    if (B) D.log.push(`{r:${MAP_ICONS.boss} 보스 층!} 이 층에서 몬스터를 {y:${B.need}마리} 쓰러뜨리면 {r:${josa(B.name, '이', '가')}} 나타난다.`);
  },

  // 반환: 'dead' | 'collapse' | 'recall'
  async run() {
    Sound.play('dungeon');
    UI.scene({ img: 'dungeonentry', title: '던전 입구' });
    await UI.type('던전으로 들어가는 중 ▶▷▶▷▶', { speed: 70, cls: 'c-blue' });
    D = { floor: 1, timeLeft: 72, tired: 0, ult: 0, log: [] };
    this.enterFloor();
    let msgs = [`차가운 공기가 감돈다. 어딘가에 {b:포탈(${MAP_ICONS.portal})}이 있을 것이다.`];
    try {
      while (true) {
        msgs.push(...D.log.splice(0));
        this.render(msgs);
        msgs = [];
        const v = await UI.choose([
          { label: '상태 보기', value: 'stat' },
          { label: '인벤토리', value: 'inv' },
          { label: '휴식하기', value: 'rest', hint: '6시간' },
          { label: '조사하기', value: 'search', hint: '3시간' },
        ], { box: document.getElementById('dchoices'), cls: 'dactions', keys: { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' } });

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
          if (this.hasTrait('poison') && G.hp > 1) G.hp--;
          const ei = this.eventAt(nx, ny);
          if (ei >= 0) {
            const [ev] = D.events.splice(ei, 1);
            msgs.push(`{y:${MAP_ICONS.event} ${ev.name}} ` + await this.event(ev));
          }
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
          msgs.push(...D.log.splice(0));
          this.render(msgs); // 포탈 위에 선 모습을 먼저 보여줌
          msgs = [];
          UI.say(`{b:포탈}이 빛나고 있다. 더 깊이 내려가면 {y:${bonus.toLocaleString()} G}의 탐사 보상을 받는다.`
            + (next === MAX_FLOOR ? ' {r:아래는 던전의 최하층이다.}' : '')
            + (BOSSES[next] ? ` {r:${MAP_ICONS.boss} 다음 층은 보스 층이다.}` : ''));
          const c = await this.sideChoose([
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
