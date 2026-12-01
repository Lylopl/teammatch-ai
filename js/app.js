// ============================================================
// ИНТЕРФЕЙС TeamMatch AI: экраны, формы, отрисовка
// ============================================================
(function () {
  const S = TM_SCORING, R = TM_RAG_ENGINE;
  const $ = (q, el = document) => el.querySelector(q);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = x => Math.round(x * 100);
  const initials = n => n.split(' ').map(x => x[0]).join('').slice(0, 2);
  const DEFAULT_CONFIG = JSON.parse(JSON.stringify(TM_CONFIG));

  // ---------- состояние ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const savedCfg = store.get('tm_config', null);
  if (savedCfg) Object.assign(TM_CONFIG, savedCfg, { llm: TM_CONFIG.llm, rag: TM_CONFIG.rag });
  let employees = store.get('tm_employees', null) || TM_EMPLOYEES;
  let project = JSON.parse(JSON.stringify(TM_PROJECTS[0]));
  let team = null;

  const ROLES = [...new Set(TM_EMPLOYEES.map(e => e.role))].sort();
  const DOMAINS = ['5G и сети', 'Биллинг и BSS', 'Data/AI', 'Облачная миграция', 'Интеграции и API', 'Цифровой клиентский опыт', 'Кибербезопасность'];

  function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
  function modal(html) { $('#modalBody').innerHTML = html; $('#modal').hidden = false; }
  $('#modalClose').onclick = () => $('#modal').hidden = true;
  $('#modal').onclick = e => { if (e.target.id === 'modal') $('#modal').hidden = true; };
  $('#burger').onclick = () => $('#nav').classList.toggle('open');
  function download(name, text, type = 'text/csv;charset=utf-8') {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type })); a.download = name; a.click();
  }
  const riskChip = e => { const r = S.burnoutRisk(e); return r >= 0.6 ? '<span class="chip bad">риск выгорания</span>' : r >= 0.3 ? '<span class="chip warn">умеренный риск</span>' : '<span class="chip ok">в норме</span>'; };
  const hbar = (label, v, max, txt) => `<div class="r"><span>${esc(label)}</span><div class="bar"><i style="width:${max ? Math.round(v / max * 100) : 0}%"></i></div><b>${txt ?? v}</b></div>`;

  // ---------- профиль сотрудника ----------
  function showProfile(id) {
    const e = employees.find(x => x.id === id); if (!e) return;
    const skills = Object.entries(e.skills).sort((a, b) => b[1] - a[1]);
    modal(`<div class="row" style="align-items:center"><div class="avatar" style="flex:0 0 46px">${esc(initials(e.name))}</div><div><h2 style="margin:0">${esc(e.name)}</h2><div class="muted">${esc(e.role)} · ${esc(e.grade)} · ${esc(e.city)}</div></div></div>
      <div class="grid g2 mt">
        <div><h3>Компетенции (0–5)</h3><div class="hbars">${skills.map(([s, l]) => hbar(s, l, 5, l)).join('')}</div>
          <p class="small muted">${e.skillsConfirmed ? '✔ уровни подтверждены руководителем' : '⚠ уровни требуют подтверждения'}</p></div>
        <div><h3>Доступность</h3><p>Загрузка: <b>${e.load}%</b>, свободно ${Math.max(0, 100 - e.load)}%<br>Доступен с: <b>${esc(e.availableFrom)}</b></p>
          <h3>Интересы</h3><p>${e.interests.map(i => `<span class="chip">${esc(i)}</span>`).join('')}</p>
          <h3>Командный профиль</h3><p class="small">Белбин: <b>${esc(e.belbin)}</b><br>Адизес (PAEI): <b>${esc(e.paei)}</b><br>Метапрограмма: <b>${esc(e.meta)}</b></p>
          <h3>HR-показатели (hr.xlsx, 1–4)</h3><p class="small">Эффективность ${e.performance} · вовлечённость ${e.involvement} · удовлетворённость ${e.satisfaction} · баланс ${e.wlb} · переработки ${e.overtime ? 'да' : 'нет'}<br>Стаж ${e.years} л., в компании ${e.yearsCompany} л.</p>
          ${riskChip(e)}</div></div>`);
  }

  // ======================= ДАШБОРД =======================
  function viewDashboard() {
    const n = employees.length;
    const avgLoad = Math.round(employees.reduce((a, e) => a + e.load, 0) / n);
    const fte = (employees.reduce((a, e) => a + Math.max(0, 100 - e.load), 0) / 100).toFixed(1);
    const risk = employees.filter(e => S.burnoutRisk(e) >= 0.6).length;
    const unconf = employees.filter(e => !e.skillsConfirmed).length;
    const byRole = {}; employees.forEach(e => { byRole[e.role] = byRole[e.role] || { n: 0, free: 0 }; byRole[e.role].n++; byRole[e.role].free += Math.max(0, 100 - e.load) / 100; });
    const roles = Object.entries(byRole).sort((a, b) => b[1].n - a[1].n);
    const maxN = Math.max(...roles.map(r => r[1].n));
    const buckets = [['до 50%', e => e.load < 50], ['50–79%', e => e.load >= 50 && e.load < 80], ['80–99%', e => e.load >= 80 && e.load < 100], ['100% и выше', e => e.load >= 100]].map(([l, f]) => [l, employees.filter(f).length]);
    const paei = ['P', 'A', 'E', 'I'].map(p => [p, employees.filter(e => e.paei === p).length]);
    const belbin = {}; employees.forEach(e => belbin[e.belbin] = (belbin[e.belbin] || 0) + 1);
    const skillCount = {}; employees.forEach(e => Object.entries(e.skills).forEach(([s, l]) => { if (l >= 4) skillCount[s] = (skillCount[s] || 0) + 1; }));
    const topSkills = Object.entries(skillCount).sort((a, b) => b[1] - a[1]).slice(0, 9).map(x => x[0]);
    const heatColor = v => v ? `background:rgba(1,124,40,${(v / 5 * 0.85).toFixed(2)});color:${v >= 4 ? '#fff' : '#1F1F1F'}` : 'color:#5C5C5C';
    const heat = roles.map(([r]) => { const m = employees.filter(e => e.role === r); return `<tr><th>${esc(r)}</th>${topSkills.map(s => { const have = m.filter(e => e.skills[s]); const v = have.length ? have.reduce((a, e) => a + e.skills[s], 0) / have.length : 0; return `<td style="${heatColor(v)}">${v ? v.toFixed(1) : '–'}</td>`; }).join('')}</tr>`; }).join('');
    $('#app').innerHTML = `
      <h1>Дашборд ресурсов R&D</h1><p class="lead">Карта компетенций, загрузка и командные роли сотрудников — основа для подбора в проектные команды.</p>
      <div class="grid g4">
        <div class="card kpi"><div class="v">${n}</div><div class="l">сотрудников в базе</div></div>
        <div class="card kpi"><div class="v">${avgLoad}%</div><div class="l">средняя загрузка</div></div>
        <div class="card kpi"><div class="v">${fte}</div><div class="l">свободная ёмкость, FTE</div></div>
        <div class="card kpi"><div class="v" style="color:var(--bad)">${risk}</div><div class="l">с риском выгорания · ${unconf} без подтверждённых навыков</div></div>
      </div>
      <div class="grid g2 mt">
        <div class="card"><h2>Специалисты и свободная ёмкость по ролям</h2><div class="hbars">${roles.map(([r, v]) => hbar(r, v.n, maxN, `${v.n}`)).join('')}</div>
          <p class="legend">Свободно: ${roles.map(([r, v]) => `${esc(r.split(' ')[0])} ${v.free.toFixed(1)} FTE`).join(' · ')}</p></div>
        <div class="card"><h2>Распределение загрузки</h2><div class="hbars">${buckets.map(([l, v]) => hbar(l, v, n, v)).join('')}</div>
          <h2 class="mt">Роли по Адизесу (PAEI)</h2><div class="hbars">${paei.map(([l, v]) => hbar({ P: 'P — производитель', A: 'A — администратор', E: 'E — предприниматель', I: 'I — интегратор' }[l], v, n, v)).join('')}</div></div>
      </div>
      <div class="card mt"><h2>Карта компетенций: средний уровень по ролям</h2><div class="table-wrap"><table class="heat"><tr><th></th>${topSkills.map(s => `<th>${esc(s)}</th>`).join('')}</tr>${heat}</table></div>
        <p class="legend">Столбцы — навыки, которыми на уровне 4–5 владеет больше всего сотрудников. Чем темнее, тем выше уровень.</p></div>
      <div class="grid g2 mt">
        <div class="card"><h2>Командные роли по Белбину</h2><div>${Object.entries(belbin).sort((a, b) => b[1] - a[1]).map(([b, v]) => `<span class="chip">${esc(b)} · ${v}</span>`).join('')}</div>
          <p class="small muted mt">Разнообразие ролей Белбина и баланс PAEI учитываются в оценке совместимости команды (Лекция 6 «Команда», упражнение по Адизесу).</p></div>
        <div class="card"><h2>${team ? 'Последний подбор' : 'Начните подбор'}</h2>${team ? `<p><b>${esc(team.project.name)}</b><br>Итоговый балл команды: <b>${team.total}</b> · заполнено ${team.filled}/${team.needed} мест</p>` : '<p class="muted">Выберите сценарий проекта, задайте роли, навыки и загрузку — TeamMatch предложит объяснимую команду.</p>'}
          <a class="btn" href="#match">Перейти к подбору →</a></div>
      </div>`;
  }

  // ======================= ПОДБОР =======================
  function slotHTML(s, i) {
    return `<div class="slot" data-i="${i}"><div class="row">
      <div style="flex:2"><label>Роль</label><select data-f="role">${ROLES.map(r => `<option ${r === s.role ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></div>
      <div><label>Кол-во</label><input type="number" min="1" max="5" data-f="count" value="${s.count}"></div>
      <div><label>Загрузка, %</label><input type="number" min="10" max="100" step="10" data-f="load" value="${s.load}"></div>
      <div style="flex:0 0 auto"><button class="btn ghost sm" data-del="${i}" title="Удалить роль">✕</button></div></div>
      <div class="mt" style="margin-top:8px"><label>Навыки и уровень 1–5 («!» — критичный)</label><input data-f="skills" value="${esc(s.skills)}"></div>
      <div class="small" style="margin-top:6px">${S.parseSkills(s.skills).map(r => `<span class="chip ${r.critical ? 'warn' : ''}">${esc(r.skill)} ≥ ${r.level}${r.critical ? ' !' : ''}</span>`).join('')}</div></div>`;
  }
  function readForm() {
    project.name = $('#pName').value; project.domain = $('#pDomain').value; project.start = $('#pStart').value; project.months = +$('#pMonths').value;
    document.querySelectorAll('.slot').forEach(el => { const s = project.slots[+el.dataset.i]; el.querySelectorAll('[data-f]').forEach(inp => { s[inp.dataset.f] = inp.type === 'number' ? +inp.value : inp.value; }); });
  }
  function viewMatch() {
    $('#app').innerHTML = `
      <h1>Подбор проектной команды</h1><p class="lead">PM задаёт потребность проекта → TeamMatch строит объяснимый рейтинг → руководитель проверяет и согласует.</p>
      <div class="card no-print"><div class="tabs">${TM_PROJECTS.map(p => `<button class="btn ${p.id === project.id ? '' : 'ghost'} sm" data-preset="${p.id}">${esc(p.name)}</button>`).join('')}</div>
        <div class="row"><div style="flex:3"><label>Название проекта</label><input id="pName" value="${esc(project.name)}"></div>
          <div style="flex:2"><label>Направление</label><select id="pDomain">${DOMAINS.map(d => `<option ${d === project.domain ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
          <div><label>Старт</label><input type="date" id="pStart" value="${esc(project.start)}"></div>
          <div><label>Срок, мес.</label><input type="number" id="pMonths" min="1" max="24" value="${project.months}"></div></div>
        <h3 class="mt">Роли в команде</h3><div id="slots">${project.slots.map(slotHTML).join('')}</div>
        <div class="row" style="justify-content:space-between"><button class="btn ghost" id="addSlot" style="flex:0 0 auto">+ Добавить роль</button>
          <button class="btn big accent" id="run" style="flex:0 0 auto">Подобрать команду</button></div></div>
      <div id="result"></div>`;
    document.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => { project = JSON.parse(JSON.stringify(TM_PROJECTS.find(p => p.id === b.dataset.preset))); team = null; viewMatch(); });
    $('#slots').addEventListener('change', () => { readForm(); $('#slots').innerHTML = project.slots.map(slotHTML).join(''); });
    $('#slots').addEventListener('click', e => { const d = e.target.dataset.del; if (d !== undefined) { readForm(); project.slots.splice(+d, 1); $('#slots').innerHTML = project.slots.map(slotHTML).join(''); } });
    $('#addSlot').onclick = () => { readForm(); project.slots.push({ role: ROLES[0], count: 1, load: 50, skills: 'Java:3' }); $('#slots').innerHTML = project.slots.map(slotHTML).join(''); };
    $('#run').onclick = () => { readForm(); team = S.buildTeam(project, employees); renderResult(); $('#result').scrollIntoView({ behavior: 'smooth' }); };
    if (team) renderResult();
  }

  function recompute() {
    const picks = team.slots.map(s => s.pick).filter(Boolean);
    team.members = picks.map(p => p.emp); team.compat = S.compatibility(team.members); team.filled = picks.length;
    team.avgFit = Math.round(picks.reduce((a, p) => a + p.score, 0) / (picks.length || 1));
    team.total = Math.round((1 - TM_CONFIG.teamWeight) * picks.reduce((a, p) => a + p.score, 0) / team.needed + TM_CONFIG.teamWeight * 100 * team.compat.value);
  }

  function ragTips() {
    const qs = [['Как распределить роли в проектной команде', 'роли команды Белбин эффективная команда'], ['Стили управления и баланс PAEI', 'Адизес PAEI производитель администратор предприниматель интегратор']];
    if (team.slots.some(s => s.pick && s.pick.gaps.length)) qs.push(['Как закрыть дефицит навыков', 'план обучения развитие персонала наставник']);
    if (team.members.some(e => S.burnoutRisk(e) >= 0.6)) qs.push(['Риск выгорания у участников', 'стресс выгорание профилактика']);
    qs.push(['Конфликты в новой команде', 'конфликт команда способы разрешения']);
    if (!R.isUnlocked()) {
      const NEUTRAL = {
        'Как распределить роли в проектной команде': 'Проверьте, что в команде есть координатор, генератор идей и доводчик; обсудите роли на старте проекта.',
        'Стили управления и баланс PAEI': 'Сочетайте производителя (P), администратора (A), предпринимателя (E) и интегратора (I), чтобы команда и делала, и упорядочивала, и меняла, и объединяла.',
        'Как закрыть дефицит навыков': 'Назначьте наставника, составьте короткий план обучения или привлеките эксперта на частичную загрузку.',
        'Риск выгорания у участников': 'Обсудите загрузку с сотрудником и руководителем до назначения, предусмотрите частичное участие.',
        'Конфликты в новой команде': 'Договоритесь о правилах взаимодействия на старте и проводите ретроспективы по этапам.'
      };
      return qs.map(([title]) => `<div class="tip"><span>💡</span><div><b>${esc(title)}</b><div class="small">${esc(NEUTRAL[title] || '')}</div><div class="small muted">🔒 Цитаты из лекций курса — после ввода пароля во вкладке <a href="#assistant">ИИ-помощник HR</a></div></div></div>`).join('');
    }
    return qs.map(([title, q]) => { const h = R.search(q, 1).hits[0]; return h ? `<div class="tip"><span>💡</span><div><b>${esc(title)}</b><div class="small">${esc(h.text.replace(/\s+/g, ' ').slice(0, 170))}…</div><div class="small muted">Источник: ${esc(h.doc)}, ${esc(h.loc)} · <a href="#assistant" data-q="${esc(q)}">спросить помощника</a></div></div></div>` : ''; }).join('');
  }

  function renderResult() {
    const t = team, c = t.compat;
    const compLabels = { paei: 'Баланс PAEI (Адизес)', belbin: 'Разнообразие ролей Белбина', keyRoles: 'Есть координатор и доводчик', experience: 'Опытные специалисты', meta: 'Баланс «процесс — результат»' };
    const members = t.slots.map((s, si) => {
      if (!s.pick) return `<div class="member empty"><div class="avatar" style="background:#e2445c">?</div><div><b>${esc(s.role)}</b> — подходящий кандидат не найден<ul>${s.excluded.map(x => `<li class="w">${esc(x.emp.name)}: ${esc(x.reason)}</li>`).join('') || '<li>нет сотрудников с такой ролью и навыками</li>'}</ul><p class="small">Рекомендация: внешний подбор, обучение или снижение требований.</p></div></div>`;
      const p = s.pick, e = p.emp, ex = S.explain(p, t);
      return `<div class="member"><div class="avatar">${esc(initials(e.name))}</div><div>
        <div><b><a href="javascript:void 0" data-prof="${e.id}">${esc(e.name)}</a></b> · ${esc(e.role)}, ${esc(e.grade)} <span class="chip gray">место: ${esc(s.role)} · ${s.load}%</span> ${riskChip(e)}</div>
        <ul>${ex.pros.map(x => `<li>✔ ${esc(x)}</li>`).join('')}${ex.warn.map(x => `<li class="w">⚠ ${esc(x)}</li>`).join('')}</ul>
        <div class="breakdown">${Object.entries({ skills: 'Навыки', availability: 'Доступность', interest: 'Интерес', performance: 'Эффективность', wellbeing: 'Благополучие' }).map(([k, l]) => `<div>${l} ${pct(p.parts[k])}%<div class="bar"><i style="width:${pct(p.parts[k])}%"></i></div></div>`).join('')}</div>
        ${s.alternatives.length ? `<details class="small mt" style="margin-top:8px"><summary>Альтернативы (${s.alternatives.length})</summary>${s.alternatives.map((a, ai) => `<div class="row" style="align-items:center;margin-top:6px"><span style="flex:3">${esc(a.emp.name)} · ${esc(a.emp.role)} · <b>${a.score}</b> · свободно ${a.free}%${a.gaps.length ? ' · дефицит: ' + a.gaps.map(g => esc(g.skill)).join(', ') : ''}</span><button class="btn ghost sm" style="flex:0 0 auto" data-swap="${si}:${ai}">Заменить</button></div>`).join('')}</details>` : ''}
      </div><div class="score">${p.score}<small>соответствие</small></div></div>`;
    }).join('');
    $('#result').innerHTML = `
      <div class="grid g2 mt">
        <div class="card" style="text-align:center"><h2>Итоговый балл команды</h2><div class="ring" style="--p:${t.total}"><b>${t.total}</b></div>
          <p class="small muted">= ${(1 - TM_CONFIG.teamWeight).toFixed(2)} × среднее соответствие (${t.avgFit}) + ${TM_CONFIG.teamWeight.toFixed(2)} × совместимость (${pct(c.value)})</p>
          <p>Заполнено мест: <b>${t.filled}/${t.needed}</b></p></div>
        <div class="card"><h2>Командная совместимость: ${pct(c.value)}%</h2><div class="hbars">${Object.entries(c.parts).map(([k, v]) => hbar(compLabels[k], v, 1, pct(v) + '%')).join('')}</div>
          <p class="small muted">PAEI в команде: ${['P', 'A', 'E', 'I'].map(x => `<span class="chip ${t.members.some(m => m.paei === x) ? 'ok' : 'bad'}">${x}</span>`).join('')}</p></div>
      </div>
      <div class="card mt"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="flex:3;margin:0">Рекомендуемая команда: ${esc(t.project.name)}</h2>
        <div class="no-print" style="flex:0 0 auto;display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost sm" id="csv">Скачать CSV</button><button class="btn ghost sm" id="copy">Копировать для руководителя</button><button class="btn ghost sm" onclick="print()">Печать / PDF</button></div></div>
        <p class="small muted">Это рекомендация, а не кадровое решение: руководитель проверяет ограничения и согласует участие. Кнопка «Заменить» позволяет выбрать альтернативу вручную.</p>
        ${members}</div>
      <div class="card mt"><h2>Подсказки HR из материалов курса (RAG)</h2><div class="grid g2">${ragTips()}</div></div>`;
    $('#result').querySelectorAll('[data-prof]').forEach(a => a.onclick = () => showProfile(a.dataset.prof));
    $('#result').querySelectorAll('[data-swap]').forEach(b => b.onclick = () => {
      const [si, ai] = b.dataset.swap.split(':').map(Number); const s = team.slots[si]; const alt = s.alternatives[ai];
      const other = team.slots.find(x => x !== s && x.pick && x.pick.emp.id === alt.emp.id);
      if (other) { toast(`${alt.emp.name} уже в команде на другой роли`); return; }
      s.alternatives[ai] = s.pick; s.pick = alt; recompute(); renderResult(); toast('Замена учтена, баллы пересчитаны');
    });
    $('#result').querySelectorAll('[data-q]').forEach(a => a.onclick = () => { sessionStorage.setItem('tm_q', a.dataset.q); });
    $('#csv').onclick = () => download('teammatch_команда.csv', ['Роль;Сотрудник;Грейд;Соответствие;Свободно %;Дефициты;Белбин;PAEI'].concat(t.slots.map(s => s.pick ? [s.role, s.pick.emp.name, s.pick.emp.grade, s.pick.score, s.pick.free, s.pick.gaps.map(g => g.skill).join(', '), s.pick.emp.belbin, s.pick.emp.paei].join(';') : `${s.role};не найден`)).join('\n'));
    $('#copy').onclick = () => { const txt = `Проект «${t.project.name}» (${t.project.domain}), старт ${t.project.start}.\nПредлагаемая команда (балл ${t.total}):\n` + t.slots.map(s => `• ${s.role}, ${s.load}%: ${s.pick ? `${s.pick.emp.name} (соответствие ${s.pick.score})` : 'не найден'}`).join('\n') + '\nПрошу согласовать участие сотрудников.'; navigator.clipboard?.writeText(txt).then(() => toast('Текст скопирован'), () => modal(`<pre style="white-space:pre-wrap">${esc(txt)}</pre>`)); };
  }

  // ======================= СОТРУДНИКИ =======================
  const CSV_COLS = ['id', 'name', 'role', 'grade', 'years', 'yearsCompany', 'city', 'load', 'availableFrom', 'belbin', 'paei', 'meta', 'performance', 'satisfaction', 'wlb', 'involvement', 'overtime', 'skillsConfirmed', 'interests', 'skills'];
  const toCSV = list => [CSV_COLS.join(';')].concat(list.map(e => CSV_COLS.map(c => c === 'skills' ? Object.entries(e.skills).map(([s, l]) => `${s}:${l}`).join('|') : c === 'interests' ? e.interests.join('|') : e[c]).join(';'))).join('\n');
  function fromCSV(text) {
    const lines = text.replace(/^\ufeff/, '').split(/\r?\n/).filter(l => l.trim()); const head = lines.shift().split(';').map(s => s.trim());
    return lines.map((l, i) => { const v = l.split(';'); const o = {}; head.forEach((h, j) => o[h] = (v[j] || '').trim());
      const num = (x, d) => isNaN(+x) || x === '' ? d : +x;
      return { id: o.id || `U${i + 1}`, name: o.name, role: o.role, grade: o.grade || 'Middle', years: num(o.years, 3), yearsCompany: num(o.yearsCompany, 1), city: o.city || '', load: num(o.load, 50), availableFrom: o.availableFrom || '2026-12-01', belbin: o.belbin || 'Командный работник', paei: o.paei || 'P', meta: o.meta || 'Результат', performance: num(o.performance, 3), satisfaction: num(o.satisfaction, 3), wlb: num(o.wlb, 3), involvement: num(o.involvement, 3), overtime: /^(true|да|yes|1)$/i.test(o.overtime), skillsConfirmed: !/^(false|нет|no|0)$/i.test(o.skillsConfirmed), interests: (o.interests || '').split('|').filter(Boolean), skills: Object.fromEntries((o.skills || '').split('|').filter(Boolean).map(p => { const [s, l] = p.split(':'); return [s.trim(), num(l, 3)]; })) };
    }).filter(e => e.name && e.role);
  }
  function viewPeople() {
    $('#app').innerHTML = `<h1>База сотрудников</h1><p class="lead">Профили компетенций (0–5), загрузка, интересы и командные роли. ${employees === TM_EMPLOYEES ? 'Сейчас загружены демо-данные.' : 'Сейчас загружены ваши данные из CSV (только в этом браузере).'}</p>
      <div class="card"><div class="row"><div style="flex:3"><label>Поиск по имени или навыку</label><input id="q" placeholder="например, Kafka или Мария"></div>
        <div style="flex:2"><label>Роль</label><select id="fr"><option value="">Все роли</option>${ROLES.map(r => `<option>${esc(r)}</option>`).join('')}</select></div>
        <div><label>Загрузка не выше</label><select id="fl"><option value="200">любая</option><option>50</option><option>70</option><option>90</option></select></div></div>
        <div class="row no-print" style="margin-top:12px;justify-content:flex-start"><button class="btn ghost sm" style="flex:0 0 auto" id="exp">Экспорт CSV / шаблон</button>
          <label class="btn ghost sm" style="flex:0 0 auto;margin:0;color:var(--brand)">Импорт CSV<input type="file" id="imp" accept=".csv,text/csv" hidden></label>
          <button class="btn ghost sm" style="flex:0 0 auto" id="reset">Вернуть демо-данные</button></div></div>
      <div class="card mt table-wrap"><table><thead><tr><th>Сотрудник</th><th>Ключевые навыки</th><th>Загрузка</th><th>Доступен с</th><th>Белбин / PAEI</th><th>Состояние</th></tr></thead><tbody id="tb"></tbody></table></div>`;
    const draw = () => { const q = $('#q').value.toLowerCase(), fr = $('#fr').value, fl = +$('#fl').value;
      const list = employees.filter(e => (!fr || e.role === fr) && e.load <= fl && (!q || e.name.toLowerCase().includes(q) || Object.keys(e.skills).some(s => s.toLowerCase().includes(q))));
      $('#tb').innerHTML = list.map(e => `<tr class="click" data-id="${esc(e.id)}"><td><b>${esc(e.name)}</b><div class="small muted">${esc(e.role)} · ${esc(e.grade)}</div></td>
        <td>${Object.entries(e.skills).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([s, l]) => `<span class="chip">${esc(s)} ${l}</span>`).join('')}</td>
        <td style="min-width:110px">${e.load}%<div class="bar load"><i style="width:${Math.min(100, e.load)}%"></i></div></td><td>${esc(e.availableFrom)}</td><td class="small">${esc(e.belbin)} / ${esc(e.paei)}</td><td>${riskChip(e)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Никого не нашлось</td></tr>';
      $('#tb').querySelectorAll('tr[data-id]').forEach(tr => tr.onclick = () => showProfile(tr.dataset.id)); };
    ['q', 'fr', 'fl'].forEach(id => $('#' + id).oninput = draw); draw();
    $('#exp').onclick = () => download('teammatch_сотрудники.csv', toCSV(employees));
    $('#imp').onchange = ev => { const f = ev.target.files[0]; if (!f) return; f.text().then(t => { const list = fromCSV(t); if (!list.length) return toast('Не удалось прочитать CSV: проверьте заголовки'); employees = list; store.set('tm_employees', list); team = null; toast(`Загружено сотрудников: ${list.length}`); viewPeople(); }); };
    $('#reset').onclick = () => { localStorage.removeItem('tm_employees'); employees = TM_EMPLOYEES; team = null; viewPeople(); toast('Демо-данные восстановлены'); };
  }

  // ======================= ИИ-ПОМОЩНИК =======================
  function viewLock() {
    $('#app').innerHTML = `<h1>ИИ-помощник HR</h1><p class="lead">Помощник отвечает цитатами из материалов курса УЧР (${R.chunkCount()} фрагментов). Материалы защищены паролем: он есть у команды проекта и преподавателя.</p>
      <div class="card" style="max-width:560px"><h2>🔒 Доступ к материалам курса</h2>
        <p class="small muted">База лекций хранится в зашифрованном виде (AES-256-GCM) и расшифровывается только в вашем браузере. Пароль никуда не отправляется и не сохраняется.</p>
        <form id="unlockForm" class="row" autocomplete="off"><div style="flex:4"><label for="pw">Пароль</label><input id="pw" type="password" autocomplete="off" placeholder="Введите пароль"></div>
          <button class="btn" id="unlock" type="submit" style="flex:0 0 auto">Открыть</button></form>
        <p id="lockMsg" class="small" role="alert" style="min-height:20px;margin-top:10px"></p></div>`;
    $('#pw').focus();
    $('#unlockForm').onsubmit = async ev => {
      ev.preventDefault(); const pw = $('#pw').value; const msg = $('#lockMsg');
      if (!pw) { msg.style.color = 'var(--bad)'; msg.textContent = 'Введите пароль.'; return; }
      $('#unlock').disabled = true; msg.style.color = 'var(--muted)'; msg.textContent = 'Проверяю пароль и расшифровываю материалы…';
      try { await R.unlock(pw); $('#pw').value = ''; toast('Материалы курса открыты до перезагрузки страницы'); viewAssistant(); }
      catch (e) {
        msg.style.color = 'var(--bad)';
        msg.textContent = e.message === 'WRONG_PASSWORD' ? 'Неверный пароль. Проверьте регистр букв, дефисы и раскладку клавиатуры.' :
          e.message === 'NO_CRYPTO' ? 'Браузер не поддерживает шифрование WebCrypto: откройте сайт по https или в современном браузере.' : 'Не удалось открыть материалы: ' + e.message;
        $('#unlock').disabled = false; $('#pw').select();
      }
    };
  }

  function viewAssistant() {
    if (!R.isUnlocked()) return viewLock();
    const quick = ['Как сформировать эффективную команду?', 'Какие роли в команде по Белбину?', 'Как учитывать стили PAEI по Адизесу?', 'Как адаптировать нового участника проекта?', 'Как предотвратить конфликт в команде?', 'Какие метрики HR-аналитики использовать?', 'Риски ИИ в HR и этика'];
    $('#app').innerHTML = `<h1>ИИ-помощник HR</h1><p class="lead">Ответы строятся по материалам курса УЧР (${R.chunkCount()} фрагментов из ${R.docCount()} лекций и раздаток) с указанием источника. Поиск работает прямо в браузере (BM25).</p>
      <div class="card"><div class="row"><div style="flex:5"><label>Вопрос</label><input id="ask" placeholder="Например: как распределить роли в новой проектной команде?"></div><button class="btn big" id="go" style="flex:0 0 auto">Найти ответ</button></div>
        <div style="margin-top:10px">${quick.map(q => `<button class="chip" style="border:0;cursor:pointer" data-qq="${esc(q)}">${esc(q)}</button>`).join('')}</div>
        <details class="mt"><summary class="small">Подключить языковую модель (необязательно)</summary>
          <p class="small muted">Ключ OpenAI-совместимого API хранится только в памяти этой вкладки и исчезает после обновления страницы. В код и на сервер он не попадает; запрос идёт напрямую из вашего браузера к ${esc(TM_CONFIG.llm.endpoint)}. Без ключа помощник собирает ответ из цитат.</p>
          <div class="row"><div style="flex:4"><input id="key" type="password" autocomplete="off" placeholder="sk-…"></div><button class="btn ghost" id="setKey" style="flex:0 0 auto">${R.hasKey() ? 'Ключ задан ✔' : 'Использовать ключ'}</button></div></details></div>
      <div id="ans"></div>`;
    const run = async () => {
      const q = $('#ask').value.trim(); if (!q) return;
      const { hits } = R.search(q);
      if (!hits.length) { $('#ans').innerHTML = '<div class="card mt">В материалах курса ничего не нашлось. Попробуйте другие слова.</div>'; return; }
      const srcs = hits.map((h, i) => `<details class="src" ${i === 0 ? 'open' : ''}><summary class="h">[${i + 1}] ${esc(h.doc)} · ${esc(h.loc)}</summary>${esc(h.text)}</details>`).join('');
      const sents = R.extractive(q, hits);
      $('#ans').innerHTML = `<div class="card mt"><h2>Ответ по материалам курса</h2><div class="answer" id="answerBody"><ul>${sents.map(s => `<li>${esc(s.s)} <b class="chip">[${s.ref}]</b></li>`).join('') || '<li>Подходящие фрагменты ниже.</li>'}</ul></div>
        <h3 class="mt">Источники</h3>${srcs}<p class="small muted">Цитаты подобраны автоматически; сверяйтесь с источником.</p></div>`;
      if (R.hasKey()) { $('#answerBody').insertAdjacentHTML('afterbegin', '<p class="muted small" id="llmWait">Языковая модель формулирует ответ…</p>');
        try { const txt = await R.askLLM(q, hits); $('#llmWait').outerHTML = `<div class="tip"><span>🤖</span><div style="white-space:pre-wrap">${esc(txt)}</div></div><p class="small muted">Ниже — исходные цитаты.</p>`; }
        catch (e) { $('#llmWait').textContent = 'LLM недоступна (' + e.message + '), показан ответ из цитат.'; } }
    };
    $('#go').onclick = run; $('#ask').onkeydown = e => { if (e.key === 'Enter') run(); };
    document.querySelectorAll('[data-qq]').forEach(b => b.onclick = () => { $('#ask').value = b.dataset.qq; run(); });
    $('#setKey').onclick = () => { R.setKey($('#key').value); $('#key').value = ''; $('#setKey').textContent = R.hasKey() ? 'Ключ задан ✔' : 'Использовать ключ'; toast(R.hasKey() ? 'Ключ задан на эту сессию' : 'Ключ удалён'); };
    const pending = sessionStorage.getItem('tm_q'); if (pending) { sessionStorage.removeItem('tm_q'); $('#ask').value = pending; run(); }
  }

  // ======================= НАСТРОЙКИ =======================
  function viewSettings() {
    const W = TM_CONFIG.weights;
    const names = { skills: 'Навыки', availability: 'Доступность', interest: 'Интерес к направлению', performance: 'Эффективность', wellbeing: 'Благополучие (нет выгорания)' };
    const sl = (id, label, v, min, max, step) => `<div class="slider"><label for="${id}">${label}</label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"><b id="${id}_v">${v}</b></div>`;
    $('#app').innerHTML = `<h1>Настройки скоринга</h1><p class="lead">Веса и пороги формулы. Те же значения лежат в файле <code>js/config.js</code> — их можно показать на защите.</p>
      <div class="grid g2"><div class="card"><h2>Веса личного соответствия</h2>${Object.keys(W).map(k => sl('w_' + k, names[k], W[k], 0, 1, 0.05)).join('')}
        <h2 class="mt">Команда и пороги</h2>${sl('lambda', 'λ — доля совместимости команды', TM_CONFIG.teamWeight, 0, 0.6, 0.05)}${sl('crit', 'Порог критичного навыка', TM_CONFIG.criticalSkillMin, 0.3, 1, 0.05)}${sl('cap', 'Мин. доля свободной ёмкости', TM_CONFIG.minCapacityShare, 0.2, 1, 0.05)}
        <div class="row mt"><button class="btn" id="save" style="flex:0 0 auto">Сохранить и пересчитать</button><button class="btn ghost" id="def" style="flex:0 0 auto">Сбросить</button></div></div>
        <div class="card"><h2>Формула сейчас</h2><div class="formula" id="formula"></div>
          <p class="small muted mt">Веса нормализуются: важна их пропорция. Например, если поднять «Благополучие», система реже предлагает людей с переработками.</p></div></div>`;
    const read = () => { Object.keys(W).forEach(k => W[k] = +$('#w_' + k).value); TM_CONFIG.teamWeight = +$('#lambda').value; TM_CONFIG.criticalSkillMin = +$('#crit').value; TM_CONFIG.minCapacityShare = +$('#cap').value; };
    const show = () => { read(); document.querySelectorAll('.slider input').forEach(i => $('#' + i.id + '_v').textContent = (+i.value).toFixed(2)); const sum = Object.values(W).reduce((a, b) => a + b, 0) || 1;
      $('#formula').textContent = `Соответствие (0–100) =\n` + Object.keys(W).map(k => `  ${(W[k] / sum).toFixed(2)} × ${names[k]}`).join('\n+') + `\n\nБалл команды = ${(1 - TM_CONFIG.teamWeight).toFixed(2)} × среднее соответствие\n            + ${TM_CONFIG.teamWeight.toFixed(2)} × совместимость × 100\n\nСовместимость = 0.30·PAEI + 0.25·Белбин + 0.15·ключевые роли\n              + 0.15·опыт + 0.15·«процесс—результат»\n\nИсключить, если: свободно < ${pct(TM_CONFIG.minCapacityShare)}% нужной загрузки\n или критичный навык < ${pct(TM_CONFIG.criticalSkillMin)}% требуемого уровня`; };
    document.querySelectorAll('.slider input').forEach(i => i.oninput = show); show();
    $('#save').onclick = () => { read(); store.set('tm_config', { weights: W, teamWeight: TM_CONFIG.teamWeight, criticalSkillMin: TM_CONFIG.criticalSkillMin, minCapacityShare: TM_CONFIG.minCapacityShare }); if (team) team = S.buildTeam(project, employees); toast('Настройки сохранены в браузере'); };
    $('#def').onclick = () => { localStorage.removeItem('tm_config'); Object.assign(TM_CONFIG, JSON.parse(JSON.stringify(DEFAULT_CONFIG))); viewSettings(); toast('Вернули значения из config.js'); };
  }

  // ======================= МЕТОДИКА =======================
  function viewMethod() {
    const fb = store.get('tm_feedback', []);
    $('#app').innerHTML = `<h1>Методика</h1><p class="lead">Как устроен подбор, на что опирается и как проверить пользу на пилоте.</p>
      <div class="grid g2"><div class="card"><h2>Как работает подбор</h2><ol class="small">
        <li><b>Профили компетенций</b>: навыки 0–5, роль, грейд, интересы, загрузка; HR-показатели из учебного датасета hr.xlsx.</li>
        <li><b>Потребность проекта</b>: роли, навыки с уровнем, критичные навыки (!), загрузка и дата старта.</li>
        <li><b>Объяснимый рейтинг</b>: 5 критериев с весами, фильтры по ёмкости и критичным навыкам.</li>
        <li><b>Совместимость команды</b>: роли Белбина, баланс PAEI по Адизесу, метапрограмма «процесс — результат», наличие опытных (Лекции 3, 6, 12).</li>
        <li><b>Решение руководителя</b>: человек проверяет, заменяет кандидатов и согласует назначение.</li></ol>
        <h3>Этика и данные</h3><p class="small">Пол, возраст и семейное положение в скоринге не используются. Показатель «Attrition» (увольнение) из hr.xlsx не применяется, чтобы не дискриминировать. Автоматических кадровых решений нет; для промышленной версии нужны согласие сотрудников, разграничение доступа и интеграция с HRM-системой только после согласования.</p></div>
      <div class="card"><h2>Сравнение подходов</h2><div class="table-wrap"><table class="small"><tr><th>Критерий</th><th>Ручной подбор</th><th>ТРИЗ / РТВ</th><th>TeamMatch AI</th></tr>
        <tr><td>Время до короткого списка</td><td>часы–дни, запросы руководителям</td><td>сессия команды</td><td>секунды + проверка PM</td></tr>
        <tr><td>Прозрачность</td><td>зависит от PM</td><td>высокая, но качественная</td><td>формула и разбор по критериям</td></tr>
        <tr><td>Учёт совместимости</td><td>интуитивно</td><td>через противоречия и ресурсы</td><td>Белбин, PAEI, метапрограммы</td></tr>
        <tr><td>Новые идеи</td><td>низко</td><td>высоко: ищет нестандартные решения</td><td>средне: альтернативы и дефициты</td></tr>
        <tr><td>Риски</td><td>субъективность</td><td>трудоёмко</td><td>качество данных, нужна проверка человеком</td></tr></table></div>
        <p class="small muted">Вывод: TeamMatch ускоряет рутину, а ТРИЗ полезен, когда людей не хватает (противоречие «нужен эксперт — эксперт занят»: частичная занятость, наставничество, обучение).</p>
        <h3>Метрики пилота (A/B: ручной подбор vs TeamMatch)</h3><p class="small">Время до короткого списка · доля принятых рекомендаций · оценка удобства PM (1–10) · 3 кейса × 20–40 профилей.</p></div></div>
      <div class="card mt"><h2>Обратная связь по пилоту</h2>
        <div class="row"><div><label>Кто оценивает</label><select id="fRole"><option>Заказчик</option><option>PM</option><option>HR</option><option>Команда проекта</option><option>Преподаватель</option></select></div>
          <div><label>Оценка 1–10</label><input type="number" id="fScore" min="1" max="10" value="8"></div>
          <div><label>Ручной подбор, мин</label><input type="number" id="fManual" min="0" value="60"></div>
          <div><label>С TeamMatch, мин</label><input type="number" id="fTool" min="0" value="10"></div></div>
        <div style="margin-top:10px"><label>Комментарий: что полезно, что доработать</label><textarea id="fText" rows="3"></textarea></div>
        <div class="row" style="margin-top:10px;justify-content:flex-start"><button class="btn" id="fSave" style="flex:0 0 auto">Сохранить отзыв</button><button class="btn ghost" id="fExp" style="flex:0 0 auto">Экспорт отзывов (CSV)</button></div>
        <p class="small muted">Отзывы хранятся только в этом браузере. Сохранено: ${fb.length}${fb.length ? ` · средняя оценка ${(fb.reduce((a, f) => a + f.score, 0) / fb.length).toFixed(1)} · экономия времени ${Math.round(fb.reduce((a, f) => a + (f.manual - f.tool), 0) / fb.length)} мин на подбор` : ''}</p>
        ${fb.length ? `<div class="table-wrap"><table class="small"><tr><th>Дата</th><th>Кто</th><th>Оценка</th><th>Время, мин</th><th>Комментарий</th></tr>${fb.map(f => `<tr><td>${esc(f.date)}</td><td>${esc(f.role)}</td><td>${f.score}</td><td>${f.manual} → ${f.tool}</td><td>${esc(f.text)}</td></tr>`).join('')}</table></div>` : ''}</div>`;
    $('#fSave').onclick = () => { fb.push({ date: new Date().toLocaleDateString('ru-RU'), role: $('#fRole').value, score: Math.max(1, Math.min(10, +$('#fScore').value)), manual: +$('#fManual').value, tool: +$('#fTool').value, text: $('#fText').value }); store.set('tm_feedback', fb); toast('Спасибо! Отзыв сохранён'); viewMethod(); };
    $('#fExp').onclick = () => download('teammatch_отзывы.csv', ['Дата;Кто;Оценка;Ручной, мин;TeamMatch, мин;Комментарий'].concat(fb.map(f => [f.date, f.role, f.score, f.manual, f.tool, (f.text || '').replace(/[;\n]/g, ' ')].join(';'))).join('\n'));
  }

  // ---------- роутер ----------
  const VIEWS = { dashboard: viewDashboard, match: viewMatch, people: viewPeople, assistant: viewAssistant, settings: viewSettings, method: viewMethod };
  function route() {
    const v = (location.hash || '#dashboard').slice(1); const fn = VIEWS[v] || viewDashboard;
    document.querySelectorAll('nav a').forEach(a => a.classList.toggle('active', a.dataset.view === v));
    $('#nav').classList.remove('open'); fn(); window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route); route();
  window.TM_APP = { getTeam: () => team, getEmployees: () => employees };
})();
