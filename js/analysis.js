// Вкладка «Обзор»: аналитическая статья по всей истории — выводы и долгие тенденции.
// Не повторяет вкладку «Аналитика» (отчёт за период: графики по дням, «Что происходило», события и необычные дни периода):
// здесь только то, что видно на всей истории, — причины роста, сезонность, смещение по входам, сила событий.
// Всё пересчитывается при каждом открытии. Совпадение по времени не доказывает причину: гипотезы помечены отдельно.
import { h, fmt, percent, date, shortDate, WD_FULL, monthName, compactEventTitle } from './charts.js';
const T = globalThis.Traffic;

const MONTH_PREP = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'];
const monthWord = m => { const s = monthName(m); return s[0].toUpperCase() + s.slice(1); };
const monthPlain = m => monthName(m).replace(/\s*\d{4}$/, '');
const monthIn = m => 'в ' + MONTH_PREP[+m.slice(5, 7) - 1];
const monthShort = m => new Date(m + '-01T12:00:00Z').toLocaleDateString('ru-RU', { month: 'short', timeZone: 'UTC' }).replace('.', '');
const ratio = (a, b) => a && b ? a / b : null;
const sign = n => n > 0 ? 'up' : n < 0 ? 'down' : '';
const p1 = n => fmt(n, 1);
const plain = s => s.replace(/<[^>]+>/g, '');
// «Техническое открытие DNS» → «DNS»: для фраз «открытие DNS», «после открытия DNS»
const opened = e => compactEventTitle(e.title).replace(/^.*открытие\s+/i, '').replace(/\s*\([^)]*\)/, '');

export function analysisHTML({ records, events }) {
  if (!records.length) return '<div class="panel"><p class="empty">В базе пока нет данных.</p></div>';
  const first = records[0].date, last = records.at(-1).date;
  const months = T.monthly(records), full = months.filter(m => m.count === m.expected);
  const sections = [], findings = [];

  // ---------- Уровень сейчас ----------
  const recent = T.summary(records, T.add(last, -27), last);
  const spring = full.filter(m => m.month.slice(5) >= '04' && m.month.slice(5) <= '06' && m.month.startsWith(first.slice(0, 4)));
  const springAvg = spring.length ? T.mean(spring.map(m => m.avg)) : null;
  if (springAvg) findings.push(`Сейчас ТЦ посещают в ${p1(recent.avg / springAvg)} раза чаще, чем весной: ${fmt(recent.avg)} в день за последние 4 недели против ${fmt(springAvg)} в апреле–июне.`);

  // ---------- Что изменило уровень ----------
  const shifts = events.filter(e => e.levelShift && e.date && e.date >= first && e.date <= last);
  let shiftBody = '';
  shifts.forEach(e => {
    const b = T.summary(records, T.add(e.date, -28), T.add(e.date, -1)), a = T.summary(records, e.date, T.add(e.date, 27));
    if (b.count < 21 || a.count < 14) return;
    const ch = T.pct(a.avg, b.avg), after = full.filter(m => m.month > e.date.slice(0, 7)), kept = after.length ? after.at(-1).avg > b.avg * 1.2 : null;
    shiftBody += `<p><b>${h(e.title)}</b> (${date(e.date)}${e.status !== 'confirmed' ? ', дата по сообщению в канале' : ''}). Средний день за 4 недели до — ${fmt(b.avg)}, за 4 недели после — ${fmt(a.avg)} (<b class="${sign(ch)}">${percent(ch)}</b>). `
      + `Будни: ${fmt(b.workdayAvg)} → ${fmt(a.workdayAvg)} (${percent(T.pct(a.workdayAvg, b.workdayAvg))}), выходные: ${fmt(b.weekendAvg)} → ${fmt(a.weekendAvg)} (${percent(T.pct(a.weekendAvg, b.weekendAvg))}).</p>`;
    if (after.length) shiftBody += `<p>Дальше месяцы держались на уровне ${after.map(m => `${monthPlain(m.month)} — ${fmt(m.avg)}`).join(', ')}. ` + (kept ? 'Прирост не ушёл: новый уровень сохраняется.' : 'Прирост постепенно сошёл на нет.') + '</p>';
    findings.push(`Главная причина роста — ${/открыти/i.test(e.title) ? 'открытие ' + opened(e) : compactEventTitle(e.title)} (${shortDate(e.date)}): ${percent(ch)} к среднему дню${kept ? ', и новый уровень держится' : ''}. Сильнее выросли выходные, чем будни.`);
  });
  if (shiftBody) sections.push(section('Что изменило уровень', shiftBody + '<p class="small-note">Крупные открытия отмечаются в карточке события галочкой «Крупное открытие». После них «обычный уровень» для сравнения считается заново.</p>'));

  // ---------- Будни и выходные по месяцам ----------
  const rows = months.map(m => {
    const p = T.period('month', m.month), s = T.summary(records, p.start, p.end);
    return { ...m, s, wd: s.workdayAvg, we: s.weekendAvg, r: ratio(s.weekendAvg, s.workdayAvg), passage: s.count ? s.passage / s.count : null };
  });
  const withR = rows.filter(x => x.r && x.count >= 14);
  let mtext = '';
  if (withR.length >= 3) {
    const minR = withR.reduce((a, b) => b.r < a.r ? b : a), maxR = withR.reduce((a, b) => b.r > a.r ? b : a);
    if (maxR.r - minR.r >= 0.15) {
      mtext += `<p>Разница между выходными и буднями меняется по сезону: меньше всего ${monthIn(minR.month)} (выходной день в ${p1(minR.r)} раза выше буднего), больше всего — ${monthIn(maxR.month)} (в ${p1(maxR.r)} раза).</p>`;
      findings.push(`Сезонность: ${monthIn(minR.month)} будни почти догоняют выходные (разница в ${p1(minR.r)} раза), ${monthIn(maxR.month)} выходные сильнее в ${p1(maxR.r)} раза.`);
    }
  }
  mtext += `<div class="table-shell"><table class="analysis-table"><thead><tr><th>Месяц</th><th>Средний день</th><th>Будни</th><th>Выходные</th><th>Вых. / будни</th><th>Переход в день</th></tr></thead><tbody>${rows.map(x => `<tr${x.count < x.expected ? ' class="partial"' : ''}><td>${h(monthWord(x.month))}${x.count < x.expected ? ` <small class="muted">${x.count}/${x.expected} дн.</small>` : ''}</td><td><b>${fmt(x.avg)}</b></td><td>${fmt(x.wd)}</td><td>${fmt(x.we)}</td><td>${x.r ? p1(x.r) : '—'}</td><td>${fmt(x.passage)}</td></tr>`).join('')}</tbody></table></div><p class="small-note">Изменение месяца к месяцу — на графике «Месяц к месяцу» во вкладке «Аналитика». Переход — отдельный счётчик, в посещения не входит.</p>`;
  sections.push(section('Будни и выходные по месяцам', mtext));

  // ---------- Входы ----------
  const shareRows = rows.filter(x => x.count >= 14).map(x => ({ month: x.month, sh: T.shares(x.s) }));
  if (shareRows.length >= 2) {
    const a = shareRows[0], b = shareRows.at(-1), big = [0, 1, 2].map(i => ({ i, d: b.sh[i] - a.sh[i] })).sort((x, y) => Math.abs(y.d) - Math.abs(x.d))[0];
    let etext = `<p>Доли входов в посещениях, ${h(monthName(a.month))} → ${h(monthName(b.month))}: ` + [0, 1, 2].map(i => `вход ${i + 1} — ${p1(a.sh[i])}% → ${p1(b.sh[i])}%`).join('; ') + '.</p>';
    if (Math.abs(big.d) >= 3) {
      let jump = null; for (let k = 1; k < shareRows.length; k++) { const d = shareRows[k].sh[big.i] - shareRows[k - 1].sh[big.i]; if (!jump || Math.abs(d) > Math.abs(jump.d)) jump = { month: shareRows[k].month, d }; }
      const path = shareRows.slice(Math.max(0, shareRows.findIndex(r => r.month === jump.month) - 1));
      const near = events.filter(e => e.type === 'opening' && (e.status === 'confirmed' || e.levelShift) && e.date && e.date >= path[0].month + '-01' && e.date <= last);
      const names = near.map(e => compactEventTitle(e.title).replace(/\s*\([^)]*\)/, '').replace(/^(Тех\. )?открытие /i, '').replace(/^Открытие /, ''));
      etext += `<p>Сильнее всего изменилась доля входа ${big.i + 1}: ${big.d > 0 ? '+' : '−'}${p1(Math.abs(big.d))} п.п. Сдвиг начался ${monthIn(jump.month)} и идёт месяц за месяцем: ${path.map(r => `${monthPlain(r.month)} ${p1(r.sh[big.i])}%`).join(' → ')}.`
        + (near.length ? ` За это время открылись: ${h(near.map((e, i) => names[i] + ' (' + shortDate(e.date) + (e.status !== 'confirmed' ? ', дата по сообщению' : '') + ')').join(', '))}.` : '') + '</p>';
      etext += `<p class="hypothesis"><b>Гипотеза.</b> Посетители новых арендаторов заходят через ближайший к ним вход. Чтобы проверить, нужно знать, какой вход ведёт к каким шоурумам.</p>`;
      findings.push(`Поток смещается ко входу ${big.i + 1}: его доля выросла с ${p1(a.sh[big.i])}% до ${p1(b.sh[big.i])}%${near.length ? ` — по времени это совпало с открытием ${[...new Set(names)].join(', ')}` : ''}.`);
    }
    etext += `<div class="share-chart">${shareRows.map(r => `<div class="share-row"><span>${h(monthShort(r.month))}</span><div class="share-bar">${r.sh.map((v, i) => `<i class="e${i + 1}" style="width:${v}%" title="Вход ${i + 1}: ${p1(v)}%"></i>`).join('')}</div></div>`).join('')}<div class="share-legend"><span><i class="e1"></i>Вход 1</span><span><i class="e2"></i>Вход 2</span><span><i class="e3"></i>Вход 3</span></div></div>`;
    sections.push(section('Входы: куда смещается поток', etext));
  }

  // ---------- Неделя после последнего крупного открытия (без графика: он есть в «Аналитике») ----------
  const lastShift = [...shifts].sort((a, b) => b.date.localeCompare(a.date))[0];
  const prof = T.weekdayProfile(records, lastShift ? lastShift.date : first, last), valid = prof.filter(x => x.avg !== null);
  if (valid.length === 7) {
    const wdays = valid.filter(x => ![0, 6].includes(x.weekday)), bestWd = wdays.reduce((a, b) => b.avg > a.avg ? b : a), worstWd = wdays.reduce((a, b) => b.avg < a.avg ? b : a);
    const wdAvg = T.mean(wdays.map(x => x.avg)), weAvg = T.mean(valid.filter(x => [0, 6].includes(x.weekday)).map(x => x.avg));
    findings.push(`${lastShift ? (/открыти/i.test(lastShift.title) ? `После открытия ${opened(lastShift)}` : `С ${shortDate(lastShift.date)}`) : 'За всё время'} выходной день в среднем на ${percent(T.pct(weAvg, wdAvg)).replace('+', '')} сильнее буднего (${fmt(weAvg)} и ${fmt(wdAvg)}). Среди будней лучше всего ${WD_FULL[bestWd.weekday]}, слабее всего ${WD_FULL[worstWd.weekday]} (${fmt(bestWd.avg)} и ${fmt(worstWd.avg)}).`);
  }

  // ---------- Сила событий ----------
  const short = e => T.days(e.date, e.end || e.date).length <= 3;
  const calc = events.filter(e => e.status === 'confirmed' && e.date && (e.end || e.date) <= last && short(e)).map(e => ({ e, a: T.eventAnalysis(records, e, events) })).filter(x => !x.a.unconfirmed && x.a.change !== null).sort((x, y) => y.a.change - x.a.change);
  // Обычный разброс: насколько дни без событий и праздников отличаются от своей нормы (4 дня из 5 — в этих пределах)
  const evDays = new Set(events.filter(e => e.date && short(e)).flatMap(e => T.days(e.date, e.end || e.date)));
  const noise = records.filter(r => !evDays.has(r.date) && !T.holidayName(r.date)).map(r => { const b = T.baseline(records, r.date, events); return b.median ? Math.abs(T.pct(r.total, b.median)) : null; }).filter(v => v !== null).sort((a, b) => a - b);
  const typical = noise.length >= 30 ? noise[Math.floor(noise.length * 0.8)] : null;
  if (calc.length) {
    const lim = typical || 15, strong = calc.filter(x => Math.abs(x.a.change) > lim), top = calc.slice(0, 3).filter(x => x.a.change > 0);
    let vtext = `<p>Влияние посчитано для ${calc.length} событий длиной до трёх дней с точной датой. Разброс — от ${percent(calc.at(-1).a.change)} до ${percent(calc[0].a.change)}.`
      + (typical ? ` Для сравнения: обычный день без всяких событий отклоняется от своей нормы до ±${fmt(typical)}% (так ведут себя 4 дня из 5).` : '') + '</p>';
    if (top.length) vtext += `<p>Больше всего добавили: ${h(top.map(x => `${compactEventTitle(x.e.title)} (${shortDate(x.e.date)}, ${percent(x.a.change)})`).join('; '))}.</p>`;
    vtext += strong.length
      ? `<p>За пределы обычных колебаний вышли только: ${h(strong.map(x => `${compactEventTitle(x.e.title)} (${shortDate(x.e.date)}, ${percent(x.a.change)})`).join('; '))}.</p>`
      : '<p>Ни одно событие не вышло за пределы обычных колебаний.</p>';
    vtext += '<p>Вывод: мастер-классы и акции полезны как сервис и повод для публикаций, но заметно на общий поток ТЦ не влияют. Поток определяют крупные арендаторы, день недели и сезон.</p><p class="small-note">Отклонение каждого события — во вкладке «События». Длинные акции (весь месяц) не считаются: за месяц на поток влияет слишком многое.</p>';
    sections.push(section('Сила событий', vtext));
    const mk = calc.filter(x => ['workshop', 'sale'].includes(x.e.type));
    if (mk.length) findings.push(`Мастер-классы и акции заметно на поток не влияют: их эффект — от ${percent(mk.at(-1).a.change)} до ${percent(mk[0].a.change)}${typical ? `, а обычный день и без событий колеблется до ±${fmt(typical)}%` : ''}.`);
  }

  // ---------- Праздники: только вывод (список по датам — в «Аналитике», «Что происходило») ----------
  const hol = records.filter(r => T.holidayName(r.date)).map(r => { const b = T.baseline(records, r.date, events); return { r, ch: b.median ? T.pct(r.total, b.median) : null }; }).filter(x => x.ch !== null);
  const plus = hol.filter(x => x.ch >= 15 && ![0, 6].includes(T.weekday(x.r.date)));
  if (plus.length) findings.push(`Выходной посреди рабочей недели работает лучше обычного будня: ${plus.map(x => `${shortDate(x.r.date)} ${percent(x.ch)}`).join(', ')}.`);

  // ---------- Что проверить ----------
  const unexplained = T.anomalies(records, events, first, last).filter(a => !a.holiday && !a.events.length);
  const checks = [];
  if (unexplained.length) checks.push(`Необъяснённые всплески и провалы: ${unexplained.map(a => shortDate(a.date)).join(', ')}. Уточнить у охраны и арендаторов: опечатка, акция арендатора, погода или мероприятие, которого нет в базе.`);
  if (shareRows.length >= 2) checks.push('Схема входов: какой вход ведёт к каким шоурумам — без неё нельзя проверить, почему смещается поток.');
  checks.push('Для объяснения причин, кроме посещаемости, пригодились бы выручка или чеки шоурумов, расходы на рекламу и погода.');
  sections.push(section('Что проверить', `<ul class="plain-list">${checks.map(c => `<li>${h(c)}</li>`).join('')}</ul>`));

  // ---------- Коротко (в начало) ----------
  const lead = `<p class="muted">По данным с ${date(first)} по ${date(last)}. Это наблюдения: совпадение по времени не доказывает причину. Счётчики считают проходы, а не людей.</p><ul class="findings">${findings.map(f => `<li>${h(plain(f))}</li>`).join('')}</ul>`;
  sections.unshift(section('Коротко', lead));
  return `<div class="analysis">${sections.join('')}</div>`;
}

function section(title, body) { return `<article class="panel analysis-section"><h2>${h(title)}</h2>${body}</article>`; }
