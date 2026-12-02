'use strict';
// ───────────── 퀘스트 (원본 Quest.cs) ─────────────
// state: open(수락 가능) → active(진행중) → done(완료 가능) → rewarded(완료됨)

const Quests = {
  mkKill(target, required, reward) {
    return { id: ++G.qid, type: 'kill', target, required, current: 0, reward, state: 'open',
      title: `${target} ${required}마리 처치`, desc: `던전에 있는 ${josa(target, '을', '를')} 처치하자!` };
  },
  mkFloor(floor, reward) {
    return { id: ++G.qid, type: 'floor', target: floor, required: 1, current: 0, reward, state: 'open',
      title: `던전 ${floor}층 도달`, desc: `던전 ${floor}층까지 가보자!` };
  },
  init() {
    G.quests = [this.mkKill('고블린', 1, 100), this.mkFloor(1, 100)];
  },
  goalText(q) {
    return q.type === 'kill' ? `${q.target} ${q.required}마리 처치 (${q.current}/${q.required})`
      : `던전 ${q.target}층 도달 (${q.current ? '도달 완료' : '미도달'})`;
  },
  complete(q) {
    q.state = 'done';
    UI.toast(`퀘스트 달성! {y:${q.title}} - 마을에서 보상을 받으세요`, 'good');
  },
  reportKill(name) {
    for (const q of G.quests) {
      if (q.state !== 'active' || q.type !== 'kill' || q.target !== name) continue;
      q.current++;
      if (q.current >= q.required) this.complete(q);
    }
  },
  reportFloor(floor) {
    for (const q of G.quests) {
      if (q.state !== 'active' || q.type !== 'floor' || floor < q.target) continue;
      q.current = 1;
      this.complete(q);
    }
  },
  accept(q) {
    q.state = 'active';
    // 이미 도달한 층이라면 바로 완료 (원본은 다시 내려가야 했음)
    if (q.type === 'floor' && G.maxFloor >= q.target) { q.current = 1; q.state = 'done'; }
  },
  claim(q) {
    G.gold += q.reward;
    q.state = 'rewarded';
    let next;
    if (q.type === 'floor') {
      const f = q.target + 1;
      next = this.mkFloor(f, 150 * f); // 원본 보상(10+5n)은 첫 퀘스트(100G)보다도 적었음
    } else {
      const n = q.required + 1;
      next = this.mkKill(MONSTERS[rnd(0, MONSTERS.length)].name, n, 100 + n * 100);
    }
    G.quests.push(next);
    return next;
  },

  async screen() {
    let msg = '';
    while (true) {
      UI.scene({ img: 'quest', title: '퀘스트 게시판', sub: '모험가 연합에 걸린 의뢰들' });
      const live = G.quests.filter((q) => q.state !== 'rewarded');
      const doneCount = G.quests.length - live.length;
      const label = { open: '수락 가능', active: '진행중', done: '완료 가능' };
      UI.panel(h('div', { class: 'cards' }, live.map((q) => h('div', { class: 'card quest q-' + q.state },
        h('div', { class: 'row' }, h('b', null, q.title), h('span', { class: 'badge b-' + q.state }, label[q.state])),
        h('p', { class: 'muted' }, q.desc),
        h('p', null, '목표: ', this.goalText(q)),
        h('div', { class: 'row' }, h('span', { class: 'c-gold' }, `보상 ${q.reward.toLocaleString()} G`),
          q.state === 'open' ? h('button', { class: 'mini', onclick: () => UI.fire({ act: 'accept', id: q.id }) }, '수락') : null,
          q.state === 'done' ? h('button', { class: 'mini primary', onclick: () => UI.fire({ act: 'claim', id: q.id }) }, '보상 받기') : null),
      ))), doneCount ? h('p', { class: 'muted small' }, `완료한 퀘스트 ${doneCount}개`) : null);
      if (msg) UI.say(msg);
      msg = '';
      const opts = [];
      for (const q of live) {
        if (q.state === 'open') opts.push({ label: `수락: ${q.title}`, value: { act: 'accept', id: q.id } });
        if (q.state === 'done') opts.push({ label: `보상: ${q.title}`, value: { act: 'claim', id: q.id }, cls: 'primary' });
      }
      opts.push({ label: '마을로 돌아가기', value: 'back', key: '0' });
      const v = await UI.choose(opts);
      if (v === 'back') return;
      const q = G.quests.find((x) => x.id === v.id);
      if (!q) continue;
      if (v.act === 'accept' && q.state === 'open') {
        this.accept(q);
        msg = q.state === 'done' ? `{y:${q.title}} 수락. 이미 달성한 목표입니다!` : `{y:${josa(q.title, '을', '를')}} 수락했습니다.`;
      } else if (v.act === 'claim' && q.state === 'done') {
        const next = this.claim(q);
        msg = `보상으로 {y:${q.reward.toLocaleString()} G}를 받았습니다! 새 퀘스트: {b:${next.title}}`;
      }
      saveGame();
    }
  },
};
