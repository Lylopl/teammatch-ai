// ============================================================
// СКОРИНГ И ПОДБОР КОМАНДЫ (чистые функции, без интерфейса)
// ============================================================
(function () {
  const clamp01 = x => Math.max(0, Math.min(1, x));

  // «Java:4!, SQL:3» -> [{skill:'Java', level:4, critical:true}, ...]
  function parseSkills(text) {
    return String(text || '').split(/[,;\n]/).map(s => s.trim()).filter(Boolean).map(s => {
      const critical = s.includes('!');
      const m = s.replace('!', '').match(/^(.+?)\s*[:=]\s*(\d)/);
      return m ? { skill: m[1].trim(), level: +m[2], critical } : { skill: s.replace('!', '').trim(), level: 3, critical };
    });
  }

  // 1. Навыки: доля покрытия требований, критичные навыки весят вдвое
  function skillScore(emp, reqs) {
    let sum = 0, wsum = 0; const matches = [], gaps = []; let criticalFail = null;
    reqs.forEach(r => {
      const have = emp.skills[r.skill] || 0;
      const ratio = clamp01(have / r.level);
      const w = r.critical ? 2 : 1;
      sum += w * ratio; wsum += w;
      if (have >= r.level) matches.push(`${r.skill} ${have}/${r.level}`);
      else gaps.push({ skill: r.skill, have, need: r.level, critical: r.critical });
      if (r.critical && ratio < TM_CONFIG.criticalSkillMin) criticalFail = r.skill;
    });
    return { value: wsum ? sum / wsum : 0, matches, gaps, criticalFail };
  }

  // 2. Доступность: свободная ёмкость относительно требуемой загрузки + дата выхода
  function availabilityScore(emp, slot, project) {
    const free = Math.max(0, 100 - emp.load);
    const capacity = clamp01(free / slot.load);
    const late = project.start && emp.availableFrom > project.start;
    return { value: capacity * (late ? 0.6 : 1), free, late, excluded: free < slot.load * TM_CONFIG.minCapacityShare };
  }

  // 3. Интерес к направлению проекта
  const interestScore = (emp, project) => (emp.interests.includes(project.domain) ? 1 : 0.4);

  // 4. Эффективность и вовлечённость (шкалы hr.xlsx 1–4)
  const performanceScore = emp => 0.6 * (emp.performance - 1) / 3 + 0.4 * (emp.involvement - 1) / 3;

  // 5. Благополучие: 1 − риск выгорания
  function burnoutRisk(emp) {
    return 0.4 * (emp.overtime ? 1 : 0) + 0.3 * (emp.wlb <= 2 ? 1 : 0) + 0.3 * (emp.satisfaction <= 2 ? 1 : 0);
  }

  // Итог личного соответствия (0–100) = Σ вес·критерий / Σ весов
  function fitScore(emp, slot, project) {
    const W = TM_CONFIG.weights;
    const reqs = slot.reqs || parseSkills(slot.skills);
    const s = skillScore(emp, reqs);
    const a = availabilityScore(emp, slot, project);
    const crossRole = emp.role !== slot.role;
    const parts = {
      skills: s.value * (crossRole ? TM_CONFIG.crossRolePenalty : 1),
      availability: a.value,
      interest: interestScore(emp, project),
      performance: performanceScore(emp),
      wellbeing: 1 - burnoutRisk(emp)
    };
    const wsum = Object.values(W).reduce((x, y) => x + y, 0) || 1;
    const total = Object.keys(W).reduce((acc, k) => acc + W[k] * parts[k], 0) / wsum;
    return {
      emp, score: Math.round(total * 100), parts, slotLoad: slot.load, crossRole,
      matches: s.matches, gaps: s.gaps, free: a.free, late: a.late,
      eligible: !a.excluded && !s.criticalFail,
      reason: a.excluded ? `свободно ${a.free}% < ${Math.round(slot.load * TM_CONFIG.minCapacityShare)}%` :
              s.criticalFail ? `критичный навык «${s.criticalFail}» ниже порога` : ''
    };
  }

  // Командная совместимость (0–1) по материалам курса
  function compatibility(members) {
    const C = TM_CONFIG.compat; const n = members.length;
    if (!n) return { value: 0, parts: {} };
    const paei = new Set(members.map(m => m.paei)).size / 4;                     // Адизес: P, A, E, I
    const belbin = new Set(members.map(m => m.belbin)).size / Math.min(n, 8);   // Белбин: разнообразие ролей
    const lead = members.some(m => ['Координатор', 'Формирователь'].includes(m.belbin));
    const finish = members.some(m => ['Доводчик', 'Аналитик-критик'].includes(m.belbin));
    const keyRoles = (lead + finish) / 2;
    const seniors = members.filter(m => ['Senior', 'Lead'].includes(m.grade)).length;
    const experience = n < 2 ? 1 : clamp01(seniors / Math.max(1, Math.round(n / 3)));  // ~1 опытный на 3 человек
    const proc = members.filter(m => m.meta === 'Процесс').length;
    const meta = n < 2 ? 1 : 1 - Math.abs(proc / n - 0.5) * 2;                         // баланс «процесс — результат»
    const parts = { paei, belbin, keyRoles, experience, meta };
    const wsum = Object.values(C).reduce((x, y) => x + y, 0);
    return { value: Object.keys(C).reduce((a, k) => a + C[k] * parts[k], 0) / wsum, parts, lead, finish };
  }

  // Подбор: жадно по «дефицитным» ролям + улучшение заменами
  function buildTeam(project, employees) {
    const lambda = TM_CONFIG.teamWeight;
    const slots = [];
    project.slots.forEach((s, i) => {
      const reqs = parseSkills(s.skills);
      for (let k = 0; k < (+s.count || 1); k++) slots.push({ ...s, reqs, key: `${i}-${k}`, idx: i });
    });
    // кандидаты на каждое место (подходящие по роли или по навыкам)
    slots.forEach(slot => {
      slot.ranked = employees.map(e => fitScore(e, slot, project))
        .filter(r => r.emp.role === slot.role || r.parts.skills >= 0.75)
        .sort((a, b) => b.score - a.score);
      slot.eligible = slot.ranked.filter(r => r.eligible);
    });
    const order = [...slots].sort((a, b) => a.eligible.length - b.eligible.length);
    const pick = {}; const used = new Set();
    const teamOf = () => Object.values(pick).filter(Boolean).map(r => r.emp);
    const teamScore = () => {
      const picked = Object.values(pick).filter(Boolean);
      if (!picked.length) return 0;
      const avg = picked.reduce((a, r) => a + r.score, 0) / slots.length; // пустое место = 0
      return (1 - lambda) * avg + lambda * 100 * compatibility(teamOf()).value;
    };
    order.forEach(slot => {
      let best = null, bestVal = -1;
      slot.eligible.filter(r => !used.has(r.emp.id)).slice(0, 12).forEach(r => {
        pick[slot.key] = r; const v = teamScore();
        if (v > bestVal) { bestVal = v; best = r; }
      });
      pick[slot.key] = best; if (best) used.add(best.emp.id);
    });
    // локальное улучшение: пробуем заменить каждого на свободного кандидата
    for (let pass = 0; pass < 2; pass++) {
      order.forEach(slot => {
        const cur = pick[slot.key]; let bestVal = teamScore(), best = cur;
        slot.eligible.filter(r => !used.has(r.emp.id)).slice(0, 8).forEach(r => {
          pick[slot.key] = r; const v = teamScore();
          if (v > bestVal + 0.01) { bestVal = v; best = r; }
        });
        pick[slot.key] = best;
        if (best !== cur) { if (cur) used.delete(cur.emp.id); used.add(best.emp.id); }
      });
    }
    const members = teamOf();
    const compat = compatibility(members);
    const filled = slots.filter(s => pick[s.key]);
    const avgFit = filled.length ? filled.reduce((a, s) => a + pick[s.key].score, 0) / filled.length : 0;
    return {
      project, slots: slots.map(s => ({
        ...s, pick: pick[s.key],
        alternatives: s.eligible.filter(r => !pick[s.key] || r.emp.id !== pick[s.key].emp.id).slice(0, TM_CONFIG.alternatives),
        excluded: s.ranked.filter(r => !r.eligible).slice(0, 3)
      })),
      members, compat, avgFit: Math.round(avgFit),
      total: Math.round(teamScore()), filled: filled.length, needed: slots.length
    };
  }

  // Объяснение выбора простыми словами
  function explain(r, team) {
    const e = r.emp, out = [];
    if (r.matches.length) out.push(`навыки на нужном уровне: ${r.matches.join(', ')}`);
    out.push(`свободно ${r.free}% при текущей загрузке ${e.load}%`);
    if (r.parts.interest === 1) out.push(`интересуется направлением «${team.project.domain}»`);
    if (e.performance >= 4) out.push('высокая оценка эффективности (4/4)');
    const others = team.members.filter(m => m.id !== e.id);
    if (!others.some(m => m.paei === e.paei)) out.push(`единственный носитель роли ${e.paei} по Адизесу`);
    if (!others.some(m => m.belbin === e.belbin)) out.push(`добавляет роль «${e.belbin}» по Белбину`);
    const warn = [];
    if (r.crossRole) warn.push(`кандидат из смежной роли (${e.role}): навыки подходят, но нужна проверка руководителем`);
    r.gaps.forEach(g => warn.push(`${g.critical ? 'критичный ' : ''}дефицит: ${g.skill} ${g.have}/${g.need}`));
    if (r.late) warn.push(`выходит на проект с ${e.availableFrom}`);
    if (burnoutRisk(e) >= 0.6) warn.push('риск выгорания: обсудить загрузку');
    if (!e.skillsConfirmed) warn.push('уровни навыков не подтверждены руководителем');
    if (e.load + r.slotLoad > TM_CONFIG.maxLoad) warn.push(`после назначения загрузка ${e.load + r.slotLoad}% — согласовать частичное участие`);
    return { pros: out, warn };
  }

  window.TM_SCORING = { parseSkills, skillScore, fitScore, burnoutRisk, compatibility, buildTeam, explain, performanceScore };
})();
