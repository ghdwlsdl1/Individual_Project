'use strict';
// ───────────── 온라인 점수판 (Firebase Firestore REST API) ─────────────
// 빌드 도구 없이 동작하도록 SDK 대신 fetch로 REST API를 직접 호출.
// apiKey는 웹에 공개되는 식별용 값이며, 읽기/쓰기 권한은 Firestore 보안 규칙이 결정함
// (누구나 읽기 가능, 형식에 맞는 새 기록만 추가 가능, 수정·삭제 불가).

const FIREBASE = {
  apiKey: 'AIzaSyA2TPPhAIV6Z8uMCSj2y-kBo6ziqZXPqaI',
  projectId: 'dungeon-sparta',
};

const Online = (() => {
  const DOCS = `projects/${FIREBASE.projectId}/databases/(default)/documents`;
  const API = 'https://firestore.googleapis.com/v1/';
  const MY_IDS = 'dns_online_ids'; // 내가 올린 기록 id (점수판에서 강조)
  let cache = null, cacheAt = 0;

  async function call(path, body, ms = 7000) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    try {
      const res = await fetch(`${API}${path}?key=${FIREBASE.apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally { clearTimeout(timer); }
  }

  const int = (n) => ({ integerValue: String(Math.max(0, Math.floor(Number(n) || 0))) });
  const str = (s) => ({ stringValue: String(s ?? '') });
  const val = (v) => (!v ? null : v.integerValue != null ? Number(v.integerValue) : v.timestampValue ? Date.parse(v.timestampValue) : v.stringValue ?? null);

  function newId() {
    const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let s = '';
    for (let i = 0; i < 20; i++) s += c[Math.floor(Math.random() * c.length)];
    return s;
  }

  function myIds() { return Store.get(MY_IDS, []); }

  // 기록 올리기. 성공하면 문서 id, 실패하면 null
  async function submit(rec) {
    const id = newId();
    try {
      await call(`${DOCS}:commit`, {
        writes: [{
          update: {
            name: `${DOCS}/scores/${id}`,
            fields: {
              name: str(String(rec.name).slice(0, 10)), job: str(rec.job), cause: str(rec.cause),
              day: int(rec.day), floor: int(rec.floor), level: int(Math.max(1, rec.level)),
              kills: int(rec.kills), elites: int(rec.elites), bosses: int(rec.bosses),
            },
          },
          // 서버 시간으로 기록 (규칙에서 at == request.time 검사)
          updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: { exists: false },
        }],
      });
      Store.set(MY_IDS, [...myIds(), id].slice(-50));
      cache = null;
      return id;
    } catch { return null; }
  }

  // 상위 기록. 실패하면 null
  // 복합 색인 없이 쓰려고 생존 일수로만 넉넉히 가져온 뒤, 동점 처리(최고 층 → 레벨)는 브라우저에서 정렬
  async function top(limit = RANK_SIZE) {
    if (cache && Date.now() - cacheAt < 15000) return cache.slice(0, limit);
    try {
      const rows = await call(`${DOCS}:runQuery`, {
        structuredQuery: {
          from: [{ collectionId: 'scores' }],
          orderBy: [{ field: { fieldPath: 'day' }, direction: 'DESCENDING' }],
          limit: 60,
        },
      });
      const mine = new Set(myIds());
      const list = rows.filter((r) => r.document).map((r) => {
        const f = r.document.fields || {};
        const id = r.document.name.split('/').pop();
        const o = { id, mine: mine.has(id) };
        for (const k of ['name', 'job', 'cause', 'day', 'floor', 'level', 'kills', 'elites', 'bosses', 'at']) o[k] = val(f[k]);
        return o;
      }).sort(rankCompare);
      cache = list;
      cacheAt = Date.now();
      return list.slice(0, limit);
    } catch { return null; }
  }

  return { submit, top };
})();
