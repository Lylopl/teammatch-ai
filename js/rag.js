// ============================================================
// RAG: локальный поиск BM25 по материалам курса + (опционально) LLM
// База лекций зашифрована (AES-256-GCM, ключ из пароля через PBKDF2) и
// расшифровывается только в памяти вкладки после ввода пароля.
// Ключ LLM живёт только в памяти вкладки: не пишется в код, файлы и localStorage
// ============================================================
(function () {
  const STOP = new Set(('и в во не что он на я с со как а то все она так его но да ты к у же вы за бы по только ее мне было вот от меня еще нет о из ему теперь когда даже ну вдруг ли если уже или ни быть был него до вас нибудь опять уж вам ведь там потом себя ничего ей может они тут где есть надо ней для мы тебя их чем была сам чтоб без будто чего раз тоже себе под будет ж тогда кто этот того потому этого какой совсем ним здесь этом один почти мой тем чтобы нее сейчас были куда зачем всех никогда можно при наконец два об другой хоть после над больше тот через эти нас про всего них какая много разве три эту моя впрочем хорошо свою этой перед иногда лучше чуть том нельзя такой им более всегда конечно всю между это как the of and to in for is are').split(' '));
  const ENDINGS = ['иями','ями','ами','ией','ого','его','ому','ему','ыми','ими','ость','ости','ние','ния','нии','ний','ать','ять','ить','еть','ует','ают','ают','ая','яя','ое','ее','ые','ие','ый','ий','ой','ов','ев','ей','ам','ям','ах','ях','ом','ем','ую','юю','ы','и','а','я','о','е','у','ю','ь'];
  function stem(w) {
    if (w.length <= 4) return w;
    for (const e of ENDINGS) if (w.endsWith(e) && w.length - e.length >= 4) { w = w.slice(0, -e.length); break; }
    return w.slice(0, 8);
  }
  const tokenize = t => (String(t).toLowerCase().replace(/ё/g, 'е').match(/[a-zа-я0-9]+/g) || [])
    .filter(w => w.length > 1 && !STOP.has(w)).map(stem);

  let index = null, chunks = null;
  const isUnlocked = () => !!index;
  const chunkCount = () => (chunks ? chunks.length : (window.TM_RAG_ENC || {}).count || 0);
  const docCount = () => (chunks ? new Set(chunks.map(c => c.doc)).size : null);

  // Расшифровка базы паролем: PBKDF2-SHA256 -> ключ AES-256-GCM -> JSON фрагментов
  async function unlock(password) {
    const E = window.TM_RAG_ENC;
    if (!E) throw new Error('NO_DATA');
    if (!window.crypto || !crypto.subtle) throw new Error('NO_CRYPTO');
    const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(E.salt), iterations: E.iter, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    let plain;
    try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(E.iv) }, key, b64(E.ct)); }
    catch (e) { throw new Error('WRONG_PASSWORD'); }   // GCM-тег не сошёлся = неверный пароль
    build(JSON.parse(new TextDecoder().decode(plain)));
  }

  function build(list) {
    chunks = list;
    const docs = list.map(c => { const toks = tokenize(c.doc + ' ' + c.text); const tf = {}; toks.forEach(t => tf[t] = (tf[t] || 0) + 1); return { c, tf, len: toks.length }; });
    const df = {}; docs.forEach(d => Object.keys(d.tf).forEach(t => df[t] = (df[t] || 0) + 1));
    const avgdl = docs.reduce((a, d) => a + d.len, 0) / docs.length;
    index = { docs, df, N: docs.length, avgdl };
  }

  // BM25: k1 = 1.5, b = 0.75
  function search(query, k = TM_CONFIG.rag.topK) {
    if (!index) return { hits: [], terms: [], locked: true };
    const q = [...new Set(tokenize(query))]; const { docs, df, N, avgdl } = index; const k1 = 1.5, b = 0.75;
    const scored = docs.map(d => {
      let s = 0;
      q.forEach(t => { const f = d.tf[t]; if (!f) return; const idf = Math.log(1 + (N - df[t] + 0.5) / (df[t] + 0.5)); s += idf * f * (k1 + 1) / (f + k1 * (1 - b + b * d.len / avgdl)); });
      return { ...d.c, score: s };
    }).filter(d => d.score > 0).sort((a, b) => b.score - a.score);
    const out = [], perDoc = {};
    for (const d of scored) { perDoc[d.doc] = (perDoc[d.doc] || 0) + 1; if (perDoc[d.doc] <= 2) out.push(d); if (out.length >= k) break; }
    return { hits: out, terms: q };
  }

  // Ответ без LLM: самые релевантные предложения из найденных фрагментов со ссылкой [n]
  function extractive(query, hits, maxSent = 5) {
    const q = new Set(tokenize(query)); const sents = [];
    hits.forEach((h, i) => h.text.replace(/\s*\n\s*/g, ' ').split(/(?<=[.!?;])\s+|\s+[•◦●]\s*/).forEach(s => {
      s = s.trim(); if (s.length < 40 || s.length > 400) return;
      const t = tokenize(s); const overlap = t.filter(x => q.has(x)).length;
      if (overlap) sents.push({ s, ref: i + 1, score: overlap / Math.sqrt(t.length) + (hits.length - i) * 0.05 });
    }));
    const seen = new Set();
    return sents.sort((a, b) => b.score - a.score).filter(x => !seen.has(x.s) && seen.add(x.s)).slice(0, maxSent);
  }

  let apiKey = '';
  const setKey = k => { apiKey = (k || '').trim(); };
  const hasKey = () => !!apiKey;

  async function askLLM(query, hits) {
    const ctx = hits.map((h, i) => `[${i + 1}] ${h.doc}, ${h.loc}:\n${h.text}`).join('\n\n');
    const body = {
      model: TM_CONFIG.llm.model, temperature: 0.3,
      messages: [
        { role: 'system', content: 'Ты HR-консультант по формированию проектных команд в ИТ-компании. Отвечай по-русски, кратко и практично, опираясь ТОЛЬКО на фрагменты материалов курса УЧР. После каждого утверждения ставь ссылку [n] на фрагмент. Если в фрагментах нет ответа, так и скажи. Решение о назначении всегда принимает человек.' },
        { role: 'user', content: `Фрагменты материалов курса:\n${ctx}\n\nВопрос HR: ${query}` }
      ]
    };
    const r = await fetch(TM_CONFIG.llm.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('LLM ответила ' + r.status);
    const j = await r.json(); return j.choices[0].message.content;
  }

  window.TM_RAG_ENGINE = { tokenize, search, extractive, setKey, hasKey, askLLM, unlock, isUnlocked, chunkCount, docCount };
})();
