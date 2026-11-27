// Вкладка «Обзор»: обзорная статья по всей истории. Всё считается из данных при каждом открытии,
// поэтому статья обновляется сама, когда охрана вносит новые дни. Выводы — наблюдения по цифрам и календарю:
// совпадение по времени не доказывает причину, поэтому гипотезы помечены отдельно.
import { h, fmt, percent, date, shortDate, WD, WD_FULL, monthName, weekdayChart, compactEventTitle } from './charts.js';
const T = globalThis.Traffic;

const MONTH_PREP = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'];
const monthWord = m => { const s = monthName(m); return s[0].toUpperCase() + s.slice(1); };
const monthPlain = m => monthName(m).replace(/\s*\d{4}$/, '');
const monthIn = m => 'в ' + MONTH_PREP[+m.slice(5, 7) - 1];
const monthShort = m => new Date(m + '-01T12:00:00Z').toLocaleDateString('ru-RU', { month: 'short', timeZone: 'UTC' }).replace('.', '');
const ratio = (a, b) => a && b ? a / b : null;
const sign = n => n > 0 ? 'up' : n < 0 ? 'down' : '';
const p1 = n => fmt(n, 1);

export function analysisHTML({ records, events, note = null }) {
  if (!records.length) return '<div class="panel"><p class="empty">В базе пока нет данных.</p></div>';
  const first = records[0].date, last = records.at(-1).date, all = T.summary(records, first, last);
  const months = T.monthly(records), full = months.filter(m => m.count === m.expected);
  const sections = [];

  // ---------- 1. Главное ----------
  const recentEnd = last, recentStart = T.add(last, -27), recent = T.summary(records, recentStart, recentEnd);
  const spring = full.filter(m => m.month.slice(5) >= '04' && m.month.slice(5) <= '06' && m.month.startsWith(first.slice(0, 4)));
  const springAvg = spring.length ? T.mean(spring.map(m => m.avg)) : null;
  const sorted = [...records].sort((a, b) => b.total - a.total), top = sorted[0];
  const lead = [];
  lead.push(`С ${date(first)} по ${date(last)} счётчики зафиксировали ${fmt(all.total)} посещений — в среднем ${fmt(all.avg)} в день.`);
  lead.push(`Последние четыре недели средний день — ${fmt(recent.avg)}` + (springAvg ? `, это в ${p1(recent.avg / springAvg)} раза больше, чем весной (апрель–июнь, ${fmt(springAvg)} в день).` : '.'));
  lead.push(`Рекорд — ${date(top.date)}, ${WD_FULL[T.weekday(top.date)]}: ${fmt(top.total)} посещений.`);
  sections.push(section('Главное', lead.map(t => `<p>${h(t)}</p>`).join('') + kpis(all, recent, springAvg, top)));

  // ---------- 2. Что изменило уровень ----------
  const shifts = events.filter(e => e.levelShift && e.date && e.date >= first && e.date <= last);
  if (shifts.length) {
    let body = '';
    shifts.forEach(e => {
      const b = T.summary(records, T.add(e.date, -28), T.add(e.date, -1)), a = T.summary(records, e.date, T.add(e.date, 27));
      if (b.count < 21 || a.count < 14) return;
      body += `<p><b>${h(e.title)}</b> (${date(e.date)}${e.status !== 'confirmed' ? ', дата по сообщению в канале' : ''}). Средний день за 4 недели до — ${fmt(b.avg)}, за 4 недели после — ${fmt(a.avg)} (<b class="${sign(T.pct(a.avg, b.avg))}">${percent(T.pct(a.avg, b.avg))}</b>). `
        + `Будни: ${fmt(b.workdayAvg)} → ${fmt(a.workdayAvg)} (${percent(T.pct(a.workdayAvg, b.workdayAvg))}), выходные: ${fmt(b.weekendAvg)} → ${fmt(a.weekendAvg)} (${percent(T.pct(a.weekendAvg, b.weekendAvg))}).</p>`;
      const after = full.filter(m => m.month > e.date.slice(0, 7));
      if (after.length) body += `<p>После этого месяцы держались на уровне ${after.map(m => `${monthPlain(m.month)} — ${fmt(m.avg)}`).join(', ')}. ` + (after.at(-1).avg > b.avg * 1.2 ? 'Прирост не ушёл: новый уровень сохраняется.' : 'Прирост постепенно сошёл на нет.') + '</p>';
    });
    if (body) sections.push(section('Что изменило уровень', body + '<p class="small-note">Крупные открытия отмечаются в карточке события галочкой «Крупное открытие». После них «обычный уровень» для сравнения считается заново.</p>'));
  }

  // ---------- 3. Месяц за месяцем ----------
  const rows = months.map(m => {
    const p = T.period('month', m.month), s = T.summary(records, p.start, p.end), r = ratio(s.weekendAvg, s.workdayAvg);
    return { ...m, wd: s.workdayAvg, we: s.weekendAvg, r, passage: s.count ? s.passage / s.count : null };
  });
  const withR = rows.filter(x => x.r && x.count >= 14), minR = withR.length ? withR.reduce((a, b) => b.r < a.r ? b : a) : null, maxR = withR.length ? withR.reduce((a, b) => b.r > a.r ? b : a) : null;
  let mtext = '';
  if (minR && maxR && maxR.r - minR.r >= 0.15) mtext += `<p>Разница между выходными и буднями меняется по сезону: меньше всего ${monthIn(minR.month)} (выходной день в ${p1(minR.r)} раза выше буднего), больше всего — ${monthIn(maxR.month)} (в ${p1(maxR.r)} раза). Летом будни подтягиваются к выходным, осенью и весной люди чаще приезжают в выходные.</p>`;
  mtext += `<div class="table-shell"><table class="analysis-table"><thead><tr><th>Месяц</th><th>Средний день</th><th>К прошлому</th><th>Будни</th><th>Выходные</th><th>Вых. / будни</th><th>Переход в день</th></tr></thead><tbody>${rows.map(x => `<tr${x.count < x.expected ? ' class="partial"' : ''}><td>${h(monthWord(x.month))}${x.count < x.expected ? ` <small class="muted">${x.count}/${x.expected} дн.</small>` : ''}</td><td><b>${fmt(x.avg)}</b></td><td class="${sign(x.change)}">${x.change === null ? '—' : percent(x.change) + (x.sameDays ? '*' : '')}</td><td>${fmt(x.wd)}</td><td>${fmt(x.we)}</td><td>${x.r ? p1(x.r) : '—'}</td><td>${fmt(x.passage)}</td></tr>`).join('')}</tbody></table></div><p class="small-note">* неполный месяц — к тем же числам прошлого месяца. Переход — отдельный счётчик, в посещения не входит.</p>`;
  sections.push(section('Месяц за месяцем', mtext));

  // ---------- 4. Входы ----------
  const shareRows = rows.filter(x => x.count >= 14).map(x => { const p = T.period('month', x.month), s = T.summary(records, p.start, p.end); return { month: x.month, sh: T.shares(s) }; });
  if (shareRows.length >= 2) {
    const a = shareRows[0], b = shareRows.at(-1), moves = [0, 1, 2].map(i => ({ i, d: b.sh[i] - a.sh[i] })).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
    let etext = `<p>Доли входов в посещениях, ${h(monthName(a.month))} → ${h(monthName(b.month))}: ` + [0, 1, 2].map(i => `вход ${i + 1} — ${p1(a.sh[i])}% → ${p1(b.sh[i])}%`).join('; ') + '.</p>';
    const big = moves[0];
    if (Math.abs(big.d) >= 3) {
      // Месяц, когда сдвиг был самым резким
      let jump = null; for (let k = 1; k < shareRows.length; k++) { const d = shareRows[k].sh[big.i] - shareRows[k - 1].sh[big.i]; if (!jump || Math.abs(d) > Math.abs(jump.d)) jump = { month: shareRows[k].month, d }; }
      const startK = shareRows.findIndex(r => r.month === jump.month) - 1, path = shareRows.slice(Math.max(0, startK));
      const near = events.filter(e => e.type === 'opening' && (e.status === 'confirmed' || e.levelShift) && e.date && e.date >= path[0].month + '-01' && e.date <= last);
      etext += `<p>Сильнее всего изменилась доля входа ${big.i + 1}: ${big.d > 0 ? '+' : '−'}${p1(Math.abs(big.d))} п.п. Сдвиг начался ${monthIn(jump.month)} и идёт месяц за месяцем: ${path.map(r => `${monthPlain(r.month)} ${p1(r.sh[big.i])}%`).join(' → ')}.`
        + (near.length ? ` За это время открылись: ${h(near.map(e => compactEventTitle(e.title).replace(/\s*\([^)]*\)/, '') + ' (' + shortDate(e.date) + (e.status !== 'confirmed' ? ', дата по сообщению' : '') + ')').join(', '))}.` : '') + '</p>';
      etext += `<p class="hypothesis"><b>Гипотеза.</b> Посетители новых арендаторов заходят через ближайший к ним вход. Чтобы проверить, нужно знать, какой вход ведёт к каким шоурумам.</p>`;
    }
    etext += `<div class="share-chart">${shareRows.map(r => `<div class="share-row"><span>${h(monthShort(r.month))}</span><div class="share-bar">${r.sh.map((v, i) => `<i class="e${i + 1}" style="width:${v}%" title="Вход ${i + 1}: ${p1(v)}%"></i>`).join('')}</div></div>`).join('')}<div class="share-legend"><span><i class="e1"></i>Вход 1</span><span><i class="e2"></i>Вход 2</span><span><i class="e3"></i>Вход 3</span></div></div>`;
    sections.push(section('Входы: куда смещается поток', etext));
  }

  // ---------- 5. Дни недели ----------
  const lastShift = [...shifts].sort((a, b) => b.date.localeCompare(a.date))[0];
  const profFrom = lastShift ? lastShift.date : first, prof = T.weekdayProfile(records, profFrom, last), valid = prof.filter(x => x.avg !== null);
  if (valid.length === 7) {
    const best = valid.reduce((a, b) => b.avg > a.avg ? b : a), worst = valid.reduce((a, b) => b.avg < a.avg ? b : a);
    const wdays = valid.filter(x => ![0, 6].includes(x.weekday)), bestWd = wdays.reduce((a, b) => b.avg > a.avg ? b : a), worstWd = wdays.reduce((a, b) => b.avg < a.avg ? b : a);
    const wdAvg = T.mean(wdays.map(x => x.avg)), weAvg = T.mean(valid.filter(x => [0, 6].includes(x.weekday)).map(x => x.avg));
    const dtext = `<p>${lastShift ? `С ${date(lastShift.date)} (после «${h(compactEventTitle(lastShift.title))}»)` : 'За всё время'} средний выходной день — ${fmt(weAvg)}, средний будний — ${fmt(wdAvg)}: выходные сильнее на ${percent(T.pct(weAvg, wdAvg)).replace('+', '')}. Самый посещаемый день — ${WD_FULL[best.weekday]} (${fmt(best.avg)}). Среди будней лучше всего ${WD_FULL[bestWd.weekday]} (${fmt(bestWd.avg)}), слабее всего ${WD_FULL[worstWd.weekday]} (${fmt(worstWd.avg)}).</p>`
      + `<div class="chart-small">${weekdayChart(prof, null)}</div><p class="small-note">Праздники не учитываются.</p>`;
    sections.push(section('Дни недели', dtext));
  }

  // ---------- 6. События ----------
  const short = e => T.days(e.date, e.end || e.date).length <= 3;
  const calc = events.filter(e => e.status === 'confirmed' && e.date && (e.end || e.date) <= last && short(e)).map(e => ({ e, a: T.eventAnalysis(records, e, events) })).filter(x => !x.a.unconfirmed && x.a.change !== null).sort((x, y) => y.a.change - x.a.change);
  // Обычный разброс: насколько обычные дни (без событий и праздников) отличаются от своей базы
  const evDays = new Set(events.filter(e => e.date).flatMap(e => T.days(e.date, e.end || e.date).length <= 3 ? T.days(e.date, e.end || e.date) : []));
  const noise = records.filter(r => !evDays.has(r.date) && !T.holidayName(r.date)).map(r => { const b = T.baseline(records, r.date, events); return b.median ? Math.abs(T.pct(r.total, b.median)) : null; }).filter(v => v !== null).sort((a, b) => a - b);
  const typical = noise.length >= 30 ? noise[Math.floor(noise.length * 0.8)] : null;
  if (calc.length) {
    const lo = calc.at(-1), hi = calc[0];
    let vtext = `<p>Влияние посчитано для ${calc.length} событий длиной до трёх дней с точной датой: посещения в дни события сравниваются с обычным уровнем таких же дней недели. Разброс — от ${percent(lo.a.change)} до ${percent(hi.a.change)}.`
      + (typical ? ` Для сравнения: обычный день без всяких событий отклоняется от своей нормы до ±${fmt(typical)}% (так ведут себя 4 дня из 5).` : '') + '</p>';
    const strong = calc.filter(x => Math.abs(x.a.change) > (typical || 15));
    vtext += strong.length
      ? `<p>Сильнее обычных колебаний поток изменили: ${h(strong.map(x => `${compactEventTitle(x.e.title)} (${shortDate(x.e.date)}, ${percent(x.a.change)})`).join('; '))}. Остальные события — в пределах обычных колебаний: мастер-классы и акции полезны как сервис и повод для публикаций, но заметно на общий поток ТЦ не влияют.</p>`
      : `<p>Ни одно событие не вышло за пределы обычных колебаний. Мастер-классы, концерты и акции полезны как сервис и повод для публикаций, но заметно на общий поток ТЦ не влияют.</p>`;
    const pick = [...calc.slice(0, 5), ...calc.slice(-5)].filter((x, i, arr) => arr.indexOf(x) === i);
    vtext += `<div class="table-shell"><table class="analysis-table"><thead><tr><th>Дата</th><th>Событие</th><th>Посещений в день</th><th>Обычно</th><th>Отклонение</th></tr></thead><tbody>${pick.map(x => `<tr><td>${shortDate(x.e.date)}</td><td>${h(x.e.title)}</td><td>${fmt(x.a.actual.avg)}</td><td>${fmt(x.a.expected / x.a.actual.count)}</td><td class="${sign(x.a.change)}"><b>${percent(x.a.change)}</b></td></tr>`).join('')}</tbody></table></div><p class="small-note">5 событий с самым большим плюсом и 5 с самым большим минусом. Длинные акции (весь месяц) здесь не считаются: за месяц на поток влияет слишком многое. Полный список — во вкладке «События». Если в один день было несколько событий, отклонение у них общее.</p>`;
    sections.push(section('События и поток', vtext));
  }

  // ---------- 7. Праздники ----------
  const hol = records.filter(r => T.holidayName(r.date)).map(r => { const b = T.baseline(records, r.date, events); return { r, name: T.holidayName(r.date), base: b.median, ch: b.median ? T.pct(r.total, b.median) : null }; }).filter(x => x.ch !== null);
  if (hol.length) {
    const plus = hol.filter(x => x.ch >= 15), minus = hol.filter(x => x.ch <= -5), d = x => `${shortDate(x.r.date)} (${WD[T.weekday(x.r.date)]}, ${percent(x.ch)})`;
    let htext = '<p>Праздничный день сравнивается с обычными такими же днями недели.';
    if (plus.length) htext += ` Заметно больше обычного — ${h(plus.map(d).join(', '))}: выходной посреди рабочей недели люди, похоже, используют для поездок за покупками.`;
    if (minus.length) htext += ` Меньше обычного — ${h(minus.map(d).join(', '))}.`;
    if (!plus.length && !minus.length) htext += ' Праздники почти не меняют поток.';
    htext += '</p>';
    htext += `<ul class="plain-list">${hol.map(x => `<li>${date(x.r.date)}, ${WD[T.weekday(x.r.date)]} — ${h(x.name)}: ${fmt(x.r.total)} (обычно ≈${fmt(x.base)}), <b class="${sign(x.ch)}">${percent(x.ch)}</b></li>`).join('')}</ul>`;
    sections.push(section('Праздники', htext));
  }

  // ---------- 8. Необычные дни ----------
  const an = T.anomalies(records, events, first, last), unexplained = an.filter(a => !a.holiday && !a.events.length);
  let atext = `<p>Дней, которые отличаются от обычных таких же дней недели на 30% и больше: ${an.length}. ${an.length ? 'Из них объясняются праздником или событием: ' + (an.length - unexplained.length) + '.' : ''}</p>`;
  if (unexplained.length) atext += `<p>Без объяснения: ${h(unexplained.map(a => `${date(a.date)} (${WD[T.weekday(a.date)]}, ${fmt(a.total)}, ${percent(a.change)})`).join('; '))}. Стоит уточнить у охраны и арендаторов: это могла быть опечатка при вводе, акция арендатора, погода или мероприятие, которого нет в базе.</p>`;
  const top5 = sorted.slice(0, 5);
  atext += `<p>Пять самых посещаемых дней: ${h(top5.map(r => `${shortDate(r.date)} ${WD[T.weekday(r.date)]} — ${fmt(r.total)}`).join(', '))}.</p>`;
  sections.push(section('Рекорды и необычные дни', atext));

  // ---------- 9. Комментарий ----------
  if (note?.text) sections.push(section('Комментарий администратора', `<p>${h(note.text).replace(/\n/g, '<br>')}</p><p class="small-note">${h(note.updatedBy || '')}${note.updatedAt ? ' · ' + new Date(note.updatedAt).toLocaleDateString('ru-RU') : ''} · комментарий к последнему месяцу из отчёта</p>`));

  // ---------- 10. Как читать ----------
  sections.push(section('Как читать этот обзор', `<ul class="plain-list"><li>Счётчики считают проходы через входы, а не людей и не покупки. Один человек может пройти несколько раз.</li><li>Совпадение по времени не доказывает причину. Выводы «почему» — наблюдения и гипотезы.</li><li>Точнее объяснить рост и спады помогут данные, которых в программе нет: чеки или выручка шоурумов, расходы на рекламу, погода, схема входов.</li><li>Обзор пересчитывается сам при каждом открытии — по всем внесённым дням.</li></ul>`));

  return `<div class="analysis">${sections.join('')}</div>`;
}

function section(title, body) { return `<article class="panel analysis-section"><h2>${h(title)}</h2>${body}</article>`; }
function kpis(all, recent, springAvg, top) {
  const k = (label, value, note, main) => `<div class="kpi${main ? ' main' : ''}"><label>${label}</label><strong>${value}</strong><small>${note}</small></div>`;
  return `<div class="kpis">${k('Средний день сейчас', fmt(recent.avg), 'последние 4 недели', true)}${k('Весной', springAvg ? fmt(springAvg) : '—', 'апрель–июнь')}${k('Всего посещений', fmt(all.total), all.count + ' дн. с данными')}${k('Рекорд дня', fmt(top.total), shortDate(top.date) + ', ' + WD[T.weekday(top.date)])}</div>`;
}
