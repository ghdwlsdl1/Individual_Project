'use strict';
// ───────────── 화면, 타자기 텍스트, 선택지, 사운드 ─────────────

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 받침에 따라 조사 선택: josa('오크', '이', '가') → '오크가'
function josa(word, withBatchim, without) {
  const c = word.charCodeAt(word.length - 1);
  if (c < 0xac00 || c > 0xd7a3) return `${word}${withBatchim}(${without})`;
  return word + ((c - 0xac00) % 28 ? withBatchim : without);
}

function h(tag, attrs, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}

// "{y:노란 글씨}" 형태의 간단한 색 마크업 → [{cls, text}]
const COLOR = { y: 'c-gold', r: 'c-red', b: 'c-blue', g: 'c-green', m: 'c-mute' };
function parseRich(text) {
  const out = [];
  const re = /\{([yrbgm]):([^}]*)\}/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ cls: '', text: text.slice(last, m.index) });
    out.push({ cls: COLOR[m[1]], text: m[2] });
    last = re.lastIndex;
  }
  if (last < text.length) out.push({ cls: '', text: text.slice(last) });
  return out;
}
function rich(text) { return parseRich(text).map((s) => (s.cls ? h('span', { class: s.cls }, s.text) : s.text)); }

const Sound = (() => {
  const tracks = { town: 'assets/audio/town.mp3', dungeon: 'assets/audio/dungeon.mp3' };
  let cur = null, curName = null, unlocked = false;
  let muted = Store.get('dns_muted', false);
  function play(name) {
    if (curName === name) return;
    curName = name;
    if (cur) cur.pause();
    cur = new Audio(tracks[name]);
    cur.loop = true;
    cur.volume = 0.25;
    cur.muted = muted;
    if (unlocked) cur.play().catch(() => {});
  }
  function unlock() {
    if (unlocked) return;
    unlocked = true;
    if (cur) cur.play().catch(() => {});
  }
  function toggle() {
    muted = !muted;
    Store.set('dns_muted', muted);
    if (cur) cur.muted = muted;
    return muted;
  }
  return { play, unlock, toggle, isMuted: () => muted };
})();

const UI = (() => {
  const $ = (s) => document.querySelector(s);
  let typing = false, skip = false, current = null;
  // 패널 안 버튼(아이템, 퀘스트 등)에 붙는 글자 단축키. 숫자키는 아래 선택지가 씀
  const LETTERS = 'qwertyuiopasdfghjklzxcvbnm';
  let actions = [];

  // 패널용 버튼: 다음 글자 단축키를 받아 표시하고, 누르면 현재 선택을 value로 끝냄
  function act(label, value, { cls = '', disabled = false } = {}) {
    const key = LETTERS[actions.length];
    if (key) actions.push({ key, value, disabled });
    return h('button', { class: 'mini ' + cls, type: 'button', disabled, onclick: () => fire(value) },
      key ? h('kbd', null, key.toUpperCase()) : null, label);
  }

  function scene({ img, title, sub, mode } = {}) {
    const art = $('#art');
    if (img) {
      art.hidden = false;
      const im = $('#art img');
      const src = `assets/img/${img}.jpg`;
      if (!im.src.endsWith(src)) { im.classList.remove('in'); im.src = src; }
    } else art.hidden = true;
    $('#stage').dataset.mode = mode || '';
    actions = [];
    $('#title').textContent = title || '';
    $('#sub').textContent = sub || '';
    $('#sub').hidden = !sub;
    $('#panel').innerHTML = '';
    $('#aside').innerHTML = '';
    $('#log').innerHTML = '';
    $('#choices').innerHTML = '';
    $('#main').scrollTop = 0;
    hud();
  }

  function setSub(text) { $('#sub').textContent = text; $('#sub').hidden = !text; }
  function panel(...nodes) { const p = $('#panel'); p.innerHTML = ''; p.append(...nodes.flat().filter(Boolean)); return p; }
  // 왼쪽 그림 아래 영역 (던전 방향 패드)
  function aside(...nodes) { const a = $('#aside'); a.innerHTML = ''; a.append(...nodes.flat().filter(Boolean)); return a; }
  function clearLog() { $('#log').innerHTML = ''; }

  function say(text, cls = '') {
    const p = h('p', { class: 'line ' + cls }, rich(text));
    $('#log').append(p);
    return p;
  }

  async function type(text, { speed = 28, cls = '' } = {}) {
    const p = h('p', { class: 'line ' + cls });
    $('#log').append(p);
    typing = true;
    for (const seg of parseRich(text)) {
      const span = h('span', { class: seg.cls });
      p.append(span);
      for (const ch of seg.text) {
        span.textContent += ch;
        if (!skip && ch.trim()) await sleep(speed);
      }
    }
    typing = false;
    return p;
  }

  function keyLabel(k) {
    return { Enter: '↵', Escape: 'Esc', ' ': '␣' }[k] ?? k;
  }

  // options: [{label, value, key?, alt?, hint?, disabled?, cls?}]
  // opts.keys: {키: 값} 버튼 없이 키보드로만 고르는 값 (방향키 이동 등)
  // opts.box: 선택지를 그릴 요소 (기본 #choices. 던전은 맵 옆에 그림)
  function choose(options, opts = {}) {
    return new Promise((resolve) => {
      const box = opts.box || $('#choices');
      box.innerHTML = '';
      box.className = 'choices' + (opts.cols ? ' cols-' + opts.cols : '') + (opts.cls ? ' ' + opts.cls : '');
      const map = new Map();
      let n = 0;
      const done = (v) => {
        document.removeEventListener('keydown', onKey);
        current = null;
        box.innerHTML = '';
        skip = false;
        Sound.unlock();
        resolve(v);
      };
      current = done;
      for (const o of options) {
        if (!o) continue;
        n++;
        const key = o.key ?? String(n % 10);
        const pick = () => { if (!o.disabled) done(o.value); };
        box.append(h('button', {
          class: 'choice ' + (o.cls || ''), type: 'button', disabled: !!o.disabled, onclick: pick,
        }, h('kbd', null, keyLabel(key)), h('span', { class: 'label' }, o.label), o.hint ? h('small', null, o.hint) : null));
        for (const k of [key, ...(o.alt || []), ...(key === '0' ? ['Escape'] : [])]) map.set(k.toLowerCase(), pick);
      }
      for (const [k, v] of Object.entries(opts.keys || {})) map.set(k.toLowerCase(), () => done(v));
      for (const a of actions) if (!map.has(a.key)) map.set(a.key, () => { if (!a.disabled) done(a.value); });
      function onKey(e) {
        if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.target instanceof HTMLInputElement) return;
        const fn = map.get(e.key.toLowerCase());
        if (fn) { e.preventDefault(); fn(); }
      }
      document.addEventListener('keydown', onKey);
      hud();
      // 이전 화면의 버튼 포커스가 남아 Enter가 다음 화면 버튼까지 누르지 않도록
      if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    });
  }

  // 패널 안의 버튼 등에서 현재 선택을 값으로 끝냄
  function fire(v) { if (current) current(v); }

  function pause(label = '계속하기') {
    return choose([{ label, value: true, key: 'Enter', alt: [' '] }]);
  }

  function input({ placeholder = '', max = 10, validate } = {}) {
    return new Promise((resolve) => {
      const box = $('#choices');
      box.innerHTML = '';
      box.className = 'choices';
      const err = h('p', { class: 'line c-red', hidden: true });
      const inp = h('input', { class: 'text-input', maxlength: String(max), placeholder, autocomplete: 'off', enterkeyhint: 'done' });
      const submit = () => {
        const v = inp.value.trim();
        const msg = validate ? validate(v) : null;
        if (msg) { err.textContent = msg; err.hidden = false; inp.focus(); return; }
        box.innerHTML = '';
        Sound.unlock();
        resolve(v);
      };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) submit(); });
      box.append(h('div', { class: 'input-row' }, inp, h('button', { class: 'choice primary', type: 'button', onclick: submit }, h('span', { class: 'label' }, '확인'))), err);
      inp.focus();
    });
  }

  function bar(cur, max, cls) {
    cur = Math.max(0, cur);
    const pct = max > 0 ? Math.min(100, (cur / max) * 100) : 0;
    return h('div', { class: 'bar ' + cls }, h('i', { style: `width:${pct}%` }), h('span', null, `${cur} / ${max}`));
  }

  function hud() {
    const el = $('#hud');
    if (!G || !G.job) { el.hidden = true; return; }
    el.hidden = false;
    const s = St();
    el.innerHTML = '';
    el.append(
      h('div', { class: 'who' }, h('b', null, G.name || '???'), h('span', null, ` Lv.${G.level} ${JOBS[G.job].name}`)),
      h('div', { class: 'day' }, D ? `던전 ${D.floor}층` : `Day ${G.day}`),
      h('div', { class: 'vitals' }, bar(G.hp, s.hpMax, 'hp'), bar(G.mp, s.mpMax, 'mp')),
      h('div', { class: 'gold' }, `${G.gold.toLocaleString()} G`),
    );
  }

  let toastTimer = null;
  function toast(text, cls = '') {
    const t = $('#toast');
    t.className = 'toast show ' + cls;
    t.replaceChildren(...rich(text));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  function init() {
    // 타자기 출력 중 클릭 / Space / Enter → 즉시 전부 출력
    $('#stage').addEventListener('pointerdown', () => { if (typing) skip = true; });
    document.addEventListener('keydown', (e) => {
      if (typing && (e.key === ' ' || e.key === 'Enter')) { skip = true; e.preventDefault(); }
    });
    $('#art img').addEventListener('load', (e) => e.target.classList.add('in'));
    const mute = $('#mute');
    const paint = () => { mute.textContent = Sound.isMuted() ? '🔇' : '🔊'; mute.title = Sound.isMuted() ? '소리 켜기' : '소리 끄기'; };
    mute.addEventListener('click', () => { Sound.unlock(); Sound.toggle(); paint(); });
    paint();
  }

  return { scene, act, setSub, panel, aside, clearLog, say, type, choose, fire, pause, input, bar, hud, toast, init };
})();
