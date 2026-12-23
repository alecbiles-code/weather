// Modern Mode: a second presentation of the same data. It fetches nothing and computes no forecast of its own;
// app.js hands over its state and helpers (the kit), and the long tables and station panels are the classic ones, restyled.
import {finite, HOUR, TZ, localDate, shiftDate, zonedEpoch, rangeTotals, integrate, spreadStats, sumComplete} from './core.js';
import {LOCS, MODELS} from './locations.js';
import {esc, skierHTML, factHTML, guestbookHTML} from './retro.js';

let k = null; // the kit from app.js
export function initModern(kit) { k = kit; }

const SHORT = {'Breckenridge': 'Breck', 'Arapahoe Basin': 'A-Basin', 'Copper Mountain': 'Copper', 'Monarch Mountain': 'Monarch', 'Silverton Mountain': 'Silverton', 'Sunlight Mountain': 'Sunlight', 'Aspen Snowmass': 'Aspen'};
const cap = s => s[0].toUpperCase() + s.slice(1);
const RANGE_KEYS = ['next5', 'days5to10', 'days10to15'], RANGE_NAMES = ['Next 5 days', 'Days 5–10', 'Days 10–15'];
const range = () => k.app.modernRange;
const day = (date, opts) => k.fmt(date, opts);
const longDay = date => day(date, {weekday: 'short', month: 'short', day: 'numeric'});
const card = (title, body, {sub = '', cls = '', tools = ''} = {}) => `<section class="m-card ${cls}"><header class="m-card-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${tools}</header>${body}</section>`;
const more = (id, label, body) => `<details class="m-more" id="${id}"><summary id="${id}-sum">${label}</summary>${body}</details>`;
const seg = (label, attr, items, on) => `<div class="segmented" role="group" aria-label="${label}">${items.map(([v, text]) => `<button type="button" data-${attr}="${v}" aria-pressed="${String(v) === String(on)}">${text}</button>`).join('')}</div>`;
const rangeSwitch = () => seg('Forecast range', 'range', RANGE_NAMES.map((n, i) => [i, n]), range());
const big = cm => finite(cm) ? `${k.snow(cm, false)}<small>${k.snowUnit()}</small>` : '–';

/** Lowest, median and highest model total for forecast range i, from the daily totals already loaded for the trend. */
function modelSpread(d, i) {
  if (!d?.byModel) return null;
  const today = localDate(), offset = Math.round((Date.parse(today) - Date.parse(d.byModel.start)) / 86400000);
  const s = spreadStats(Object.values(d.byModel.models).map(v => sumComplete(Array.from({length: k.RANGES[i + 1] - k.RANGES[i]}, (_, j) => v[offset + k.RANGES[i] + j] ?? null))));
  return s.n >= 2 ? s : null;
}
const spreadText = s => s ? `${k.snow(s.min, false)} to ${k.snow(s.max)}` : '–';
function trendChip(loc, long = false) {
  const t = k.trendFor(loc);
  if (t.none) return long ? `<p class="m-trend none">${esc(t.none)}</p>` : `<span class="m-chip none" data-tip="${esc(t.none)}">–<span class="sr-only">${esc(t.none)}</span></span>`;
  const [mark, words] = k.TREND_WORDS[t.dir], change = `${t.delta >= 0 ? '+' : '−'}${k.snow(Math.abs(t.delta))}`;
  return long ? `<p class="m-trend ${t.dir}"><b class="m-chip ${t.dir}"><span aria-hidden="true">${mark}</span>${words}</b><span>${k.trendDetail(t)}</span></p>`
    : `<span class="m-chip ${t.dir}" data-tip="${esc(`${words}. ${k.trendDetail(t)}`)}"><span aria-hidden="true">${mark}</span>${t.dir === 'steady' ? 'Steady' : change}<span class="sr-only">${words}</span></span>`;
}
/** A round axis step giving about 3 or 4 gridlines, in the display unit. */
function axis(maxCm) {
  const f = k.imperial() ? 2.54 : 1, top = maxCm / f, step = [0.5, 1, 2, 3, 5, 10, 20, 50, 100].find(s => top / s <= 4) ?? 200, n = Math.max(1, Math.ceil(top / step - 1e-9));
  return {max: n * step * f, ticks: Array.from({length: n + 1}, (_, i) => ({label: String(i * step), pct: i / n * 100}))};
}
const gridlines = a => a.ticks.map(t => `<i class="m-grid" style="bottom:${t.pct}%"><span>${t.label}</span></i>`).join('');

/* ============================== HOME ============================== */
/** Peaks behind the columns: each location's real summit (or pass) elevation, in the same north-to-south slots. */
function ridge(rows) {
  const n = rows.length, y = ft => 100 - (ft - 7500) / 6500 * 92, step = 1000 / n;
  const line = (shift, drop) => rows.map(({loc}, i) => { const x = (i + 0.5 + shift) * step, h = y(loc.top ?? loc.elev) + drop; return `L${x.toFixed(1)},${h.toFixed(1)} L${(x + step * 0.5).toFixed(1)},${Math.min(98, h + 20 + (i * 7) % 11).toFixed(1)}`; }).join(' ');
  return `<svg class="m-ridge" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path class="far" d="M0,60 ${line(0.45, 8)} L1000,60 L1000,100 L0,100Z"/><path class="near" d="M0,75 ${line(0, 0)} L1000,100 L0,100Z"/></svg>`;
}
function heroColumns(rows) {
  const key = RANGE_KEYS[range()], ordered = [...rows].sort((a, b) => b.loc.lat - a.loc.lat);
  const max = Math.max(k.imperial() ? 5.08 : 5, ...rows.map(r => r.t[key]).filter(finite));
  return `<div class="m-range ${rows.length > 22 ? 'dense' : ''}" style="--n:${rows.length}">${ridge(ordered)}<div class="m-cols">${ordered.map(({loc, d, t}) => {
    const v = t[key], s = modelSpread(d, range());
    const tip = `${loc.name}: ${finite(v) ? k.snow(v) : 'no data'}${s ? `. ${s.n} models, ${spreadText(s)}` : ''}`;
    return `<a class="m-col" href="#/resort/${loc.id}" data-tip="${esc(tip)}" aria-label="${esc(tip)}"><span class="m-col-plot"><b>${finite(v) ? k.cellSnow(v) || '0' : '–'}</b><i class="${finite(v) ? '' : 'missing'}" style="height:${finite(v) ? Math.max(0.6, v / max * 82) : 3}%"></i></span><span class="m-col-name">${esc(SHORT[loc.name] || loc.name)}</span></a>`;
  }).join('')}</div><div class="m-axis"><span>North</span><span>Model forecast, ${k.imperial() ? 'inches' : 'centimeters'}. Peaks show summit elevation.</span><span>South</span></div></div>`;
}
function headline(rows, facts) {
  const key = RANGE_KEYS[range()], lead = rows.filter(r => finite(r.t[key])).sort((a, b) => b.t[key] - a.t[key])[0], when = `${RANGE_NAMES[range()]}, ${k.rangeDates(range())}`;
  if (!lead) return `<h2 class="m-headline">${k.app.busy ? 'Loading the forecast' : 'No forecast to show'}</h2><p class="m-lede">${k.app.busy ? 'Reading the models for every resort.' : 'The forecast could not load. Nothing has been substituted.'}</p>`;
  const next = facts.next ? `Next widespread snow is ${facts.next.c.today ? 'today' : esc(day(facts.next.c.date, {weekday: 'long', month: 'long', day: 'numeric'}))}, with ${facts.next.n} of ${facts.next.total} resorts at ${k.oneInch()} or more.` : 'No widespread snow in the next 15 days.';
  return lead.t[key] < 0.127 ? `<h2 class="m-headline">Dry across the board</h2><p class="m-lede">${when}. ${next}</p>`
    : `<h2 class="m-headline"><a href="#/resort/${lead.loc.id}">${esc(lead.loc.name)}</a> leads with <span class="m-figure">${k.snow(lead.t[key])}</span></h2><p class="m-lede">${when}. ${next}</p>`;
}
/** Fifteen small columns, today onward, on one scale for the whole list. */
function strip(r, cols, max) {
  const [from, to] = [k.RANGES[range()], k.RANGES[range() + 1]];
  return `<span class="m-strip" role="img" aria-label="Daily snow for 15 days, in the table on the resort page">${cols.map((c, i) => { const v = r.t.daily[c.date]; return `<i class="${i >= from && i < to ? 'on' : ''} ${finite(v) ? '' : 'missing'}" data-tip="${esc(`${r.loc.name}, ${longDay(c.date)}: ${finite(v) ? k.snow(v) : 'no data'}`)}"><u style="height:${finite(v) ? Math.max(v > 0 ? 6 : 2, v / max * 100) : 12}%"></u></i>`; }).join('')}</span>`;
}
function listHead(key, label, cls = '') {
  const {sort} = k.app, on = sort.key === key;
  return `<th scope="col" class="${cls}"${on ? ` aria-sort="${sort.dir < 0 ? 'descending' : 'ascending'}"` : ''}><button type="button" data-sort="${key}">${label}${on ? `<span aria-hidden="true">${sort.dir < 0 ? ' ↓' : ' ↑'}</span>` : ''}</button></th>`;
}
function resortList(rows, cols) {
  const future = cols.filter(c => !c.past), key = RANGE_KEYS[range()], max = Math.max(5.08, ...rows.flatMap(r => future.map(c => r.t.daily[c.date])).filter(finite));
  if (!rows.length) return `<p class="notice">No locations match. ${k.app.show === 'fav' && !k.prefs.favs.length ? 'Star a location to add it to Favorites.' : 'Try a different filter.'} <button type="button" class="btn" data-action="show-all">Show all resorts</button></p>`;
  const body = rows.map(r => {
    const {loc, d, t, q} = r, fav = k.prefs.favs.includes(loc.id), old = d && !k.fresh(d) ? '<span class="pill warn">Stale</span>' : !d && k.app.errors[loc.id] ? '<span class="pill warn">Unavailable</span>' : '';
    return `<tr><th scope="row"><button type="button" class="star ${fav ? 'on' : ''}" data-fav="${loc.id}" aria-pressed="${fav}" aria-label="${fav ? 'Remove' : 'Add'} ${esc(loc.name)} ${fav ? 'from' : 'to'} favorites">${k.icon('star')}</button><a href="#/resort/${loc.id}"><b>${esc(loc.name)}</b><small>${esc(loc.region)}${loc.kind === 'bc' ? ' pass' : ''}${old}</small></a></th>
      <td class="m-c-strip">${strip(r, future, max)}</td><td class="m-c-total">${big(t[key])}</td><td class="m-c-spread">${spreadText(modelSpread(d, range()))}</td><td class="m-c-trend">${trendChip(loc)}</td><td class="m-c-qual">${q ? k.qual(q.label) : '–'}</td><td class="m-c-past">${finite(t.past10) ? k.snow(t.past10) : '–'}</td></tr>`;
  }).join('');
  const first = future[0].date, last = future.at(-1).date;
  return `<table class="m-list"><caption class="sr-only">Forecast snow by location, ${RANGE_NAMES[range()]}</caption><thead><tr>${listHead('name', 'Location')}<th scope="col" class="m-c-strip"><span class="m-strip-head"><span>${day(first, {month: 'short', day: 'numeric'})}</span><span>${day(last, {month: 'short', day: 'numeric'})}</span></span></th>${listHead(key, RANGE_NAMES[range()], 'm-c-total')}<th scope="col" class="m-c-spread">Models range</th><th scope="col" class="m-c-trend">Trend, 24 h</th>${listHead('quality', 'Quality', 'm-c-qual')}${listHead('past10', 'Past 10 days', 'm-c-past')}</tr></thead><tbody>${body}</tbody></table>`;
}
export function modernHome(view) {
  const cols = k.columns(), rows = k.sortRows(k.homeRows(cols)), facts = k.stormFacts(cols), noTrend = rows.map(r => k.trendFor(r.loc)).find(t => t.none)?.none;
  k.setHTML(view, `<div class="m-hero"><div class="m-wrap">
      ${headline(rows, facts)}
      <div class="m-filters">${rangeSwitch()}${seg('Locations to show', 'show', [['resort', 'Resorts'], ['bc', 'Backcountry'], ['all', 'All'], ['fav', 'Favorites']], k.app.show)}
        <label class="search"><span class="sr-only">Filter by name or region</span>${k.icon('search', 'icon-sm')}<input type="search" id="homeSearch" name="q" placeholder="Find a resort" autocomplete="off" value="${esc(k.app.query)}"></label></div>
      ${rows.length ? k.safe('The snowfall chart', () => heroColumns(rows)) : ''}</div></div>
    <div class="m-wrap m-stack">
      <section class="m-list-wrap" aria-label="All locations">${k.safe('The resort list', () => resortList(rows, cols))}
        <p class="note">Forecast: ${esc(k.BEST_MATCH_ABOUT)} Snow water at 10:1, Colorado calendar days. Models range is the lowest and highest single model, not odds. ${noTrend ? esc(noTrend) + ' ' : 'Trend is how several models’ average for the next 5 days changed in about 24 hours. '}Past 10 days is the ${esc(k.PAST_NAMES[k.pastSource()])}. A dash means missing, never zero. <a href="#/about">How it works</a></p></section>
      <div class="m-three">${card('Storm watch', k.safe('Storm Watch', () => k.stormWatchHTML(facts)))}${card('Season leaders', k.safe('Season leaders', k.seasonHTML))}
        ${card('Today’s extras', `<div class="m-extras"><h3>Skier of the day</h3>${k.safe('Skier of the Day', () => skierHTML(k.app.lists.skiers))}<h3>Fun fact</h3>${k.safe('Fun fact', () => factHTML(k.app.lists.facts))}</div>`)}</div>
      ${card('Snowpack rankings', k.safe('Snowpack rankings', k.powerHTML))}
      ${k.app.guestbook ? k.safe('Guestbook', guestbookHTML) : ''}</div>`);
}

/* ============================== RESORT ============================== */
/** Past days, then forecast days with a thin line from the lowest to the highest model. */
function dailyChart(loc, d, cols) {
  const daily = k.dailyFor(loc, d, cols), today = localDate(), start = d?.byModel?.start;
  const ranges = cols.map(c => c.past || !start ? null : (s => s.n >= 2 ? s : null)(spreadStats(Object.values(d.byModel.models).map(v => v[Math.round((Date.parse(c.date) - Date.parse(start)) / 86400000)]))));
  const a = axis(Math.max(k.imperial() ? 5.08 : 5, ...cols.map(c => daily[c.date]).filter(finite), ...ranges.map(s => s?.max).filter(finite)));
  const bars = cols.map((c, i) => {
    const v = daily[c.date], s = ranges[i], pct = x => x / a.max * 100;
    const tip = `${longDay(c.date)}: ${finite(v) ? k.snow(v) : 'no data'}${c.past ? ` (${k.PAST_NAMES[k.pastSource()]})` : s ? `. ${s.n} models, ${spreadText(s)}` : ''}`;
    return `<div class="m-day ${c.past ? 'past' : ''} ${c.date === today ? 'today' : ''}" data-tip="${esc(tip)}"><div class="m-day-plot">${finite(v) ? `<i style="height:${pct(v)}%"></i>` : '<i class="missing"></i>'}${s && s.max > s.min ? `<u style="bottom:${pct(s.min)}%;height:${pct(s.max - s.min)}%"></u>` : ''}</div><span>${c.date === today ? '<em>Today</em>' : day(c.date, {weekday: 'narrow'})}</span><small>${day(c.date, {day: 'numeric'})}</small><b class="${v >= 2.54 ? '' : 'slight'}">${finite(v) ? k.cellSnow(v) || '0' : '–'}</b></div>`;
  }).join('');
  return `<div class="m-chart" role="img" aria-label="Daily snowfall, 10 past days and 15 forecast days. The day-by-day table lists every value."><div class="m-plot">${gridlines(a)}</div><div class="m-days">${bars}</div></div>
    <p class="m-key"><span><i class="sw past"></i>${esc(cap(k.PAST_NAMES[k.pastSource()]))}</span><span><i class="sw"></i>Forecast</span>${start ? '<span><i class="sw line"></i>Lowest to highest model</span>' : ''}<span>In ${k.imperial() ? 'inches' : 'centimeters'}</span></p>`;
}
/** Snow, temperature and gusts for 48 hours: three small charts on one time axis, never two scales on one plot. */
function hourlyChart(d) {
  const start = Math.floor(Date.now() / HOUR) * HOUR, byT = new Map(d.hours.map(h => [h.t, h])), hrs = Array.from({length: 48}, (_, i) => ({t: start + (i + 1) * HOUR, ...byT.get(start + (i + 1) * HOUR)}));
  const clock = (t, o) => new Intl.DateTimeFormat('en-US', {timeZone: TZ, ...o}).format(new Date(t)), snowMax = Math.max(k.imperial() ? 1.27 : 1, ...hrs.map(h => h.snow).filter(finite));
  const line = (key, format) => {
    const v = hrs.map(h => h[key]), ok = v.filter(finite); if (ok.length < 2) return '<p class="muted">No data</p>';
    const lo = Math.min(...ok), hi = Math.max(...ok), y = x => 92 - (x - lo) / (hi - lo || 1) * 84;
    let pen = 'M'; const path = v.map((x, i) => { if (!finite(x)) { pen = 'M'; return ''; } const p = `${pen}${(i + 0.5).toFixed(1)},${y(x).toFixed(1)}`; pen = 'L'; return p; }).join('');
    return `<div class="m-line"><svg viewBox="0 0 48 100" preserveAspectRatio="none" aria-hidden="true"><path d="${path}"/></svg><span class="hi">${format(hi)}</span><span class="lo">${format(lo)}</span></div>`;
  };
  const row = (name, body) => `<div class="m-hrow"><span class="m-hname">${name}</span>${body}</div>`;
  const total = (a, b) => integrate(d.hours, start + a * HOUR, start + b * HOUR).value;
  const hits = hrs.map(h => `<i data-tip="${esc(`${clock(h.t - HOUR, {weekday: 'short', hour: 'numeric'})}: ${finite(h.snow) ? k.snow(h.snow) : 'no data'}, ${k.temp(h.temp)}, gusts ${k.speed(h.gust)}`)}"></i>`).join('');
  const ticks = hrs.map((h, i) => { const hour = +clock(h.t - HOUR, {hour: 'numeric', hourCycle: 'h23'}); return hour % 12 === 0 ? `<span style="left:${i / 48 * 100}%">${hour ? 'Noon' : clock(h.t - HOUR, {weekday: 'short'})}</span>` : ''; }).join('');
  return `<dl class="m-48"><div><dt>Next 24 hours</dt><dd>${big(total(0, 24))}</dd></div><div><dt>24 to 48 hours</dt><dd>${big(total(24, 48))}</dd></div></dl>
    <div class="m-hours" role="img" aria-label="Hourly snow, temperature and wind gusts for the next 48 hours">
      ${row('Snow', `<div class="m-hbars">${hrs.map(h => `<i class="${finite(h.snow) ? '' : 'missing'}" style="height:${finite(h.snow) ? Math.max(1.5, h.snow / snowMax * 100) : 8}%"></i>`).join('')}</div>`)}
      ${row('Temperature', line('temp', k.temp))}${row('Gusts', line('gust', k.speed))}
      <div class="m-hits">${hits}</div><div class="m-hticks">${ticks}</div></div>
    ${more('m-six', 'Amounts in 6-hour blocks', k.sixHourBlocks(d, start).blocks)}`;
}
/** One row per model for the chosen range; the dashed line is the site's own number. */
function modelRows(loc) {
  const m = k.app.models[loc.id], d = k.app.data[loc.id];
  if (!m?.series) return m?.error ? `<p class="notice">The model comparison could not load (${esc(m.error)}). No values are substituted.</p>` : '<div class="skeleton" style="height:320px"></div>';
  const total = hours => rangeTotals(hours, localDate(), k.RANGES)[range()], rows = MODELS.map(def => ({def, v: total(m.series[def.id])})).sort((a, b) => (b.v ?? -1) - (a.v ?? -1));
  const have = rows.filter(r => finite(r.v)), none = rows.filter(r => !finite(r.v)), own = total(d?.hours), max = Math.max(2.54, ...have.map(r => r.v), finite(own) ? own : 0);
  return `<div class="m-models" style="--own:${finite(own) ? own / max : 0}">${have.map(({def, v}) => `<div class="m-model" data-tip="${esc(`${def.name} (${def.org}, ${def.km} km): ${k.snow(v)}`)}"><span>${esc(def.name)}</span><div><i style="width:${Math.max(0.4, v / max * 100)}%"></i></div><b>${k.snow(v, false)}</b></div>`).join('')}
    ${finite(own) ? `<div class="m-own"><span></span><div><em>Site forecast ${k.snow(own)}</em></div><b></b></div>` : ''}</div>${none.length ? `<p class="note">These days are past the range of: ${none.map(r => esc(r.def.name)).join(', ')}.</p>` : ''}`;
}
export function modernResort(view, {loc, band, bands, det, d, cols, t, q5, depth, spread}) {
  const {app, prefs, icon, safe} = k, fav = prefs.favs.includes(loc.id), key = RANGE_KEYS[range()], s = spread[range()]?.n >= 2 ? spread[range()] : modelSpread(d, range());
  const width = Math.min(1150, (view.querySelector('.chart-slot')?.clientWidth || Math.min(window.innerWidth - 80, 1100)));
  const waiting = h => det?.error ? `<p class="notice">Details could not load: ${esc(det.error)}. Nothing is substituted.</p>` : `<div class="skeleton" style="height:${h}px"></div>`;
  const past = seg('Source for past days', 'past', [['measured', 'Station'], ['analysis', 'NOAA'], ['modeled', 'Modeled']], prefs.past);
  k.setHTML(view, `<div class="m-hero m-hero-resort"><div class="m-wrap">
      <a class="back" href="#/">${icon('back', 'icon-sm')}All locations</a>
      <div class="m-title"><div><h2 id="resortTitle">${esc(loc.name)}</h2><p>${esc(loc.region)} Colorado, ${loc.base ? `${k.ft(loc.base)} to ${k.ft(loc.top)}` : `${k.ft(loc.elev)} pass. Weather only, not a safety rating`}</p></div>
        <div class="actions"><button type="button" class="btn ${fav ? 'on' : ''}" data-fav="${loc.id}" aria-pressed="${fav}">${icon('star', 'icon-sm')}${fav ? 'Favorite' : 'Add favorite'}</button>${loc.webcam ? `<a class="btn" href="${esc(loc.webcam)}" target="_blank" rel="noopener noreferrer">${icon('cam', 'icon-sm')}Webcams</a>` : ''}<a class="btn" href="#/map?focus=${loc.id}">${icon('map', 'icon-sm')}Map</a><button type="button" class="btn" data-action="share">${icon('link', 'icon-sm')}Copy link</button>${loc.url ? k.external(loc.url, 'Official site', 'btn') : ''}</div></div>
      <div class="m-filters">${rangeSwitch()}${bands.length ? seg('Forecast elevation', 'band', bands, band) : ''}</div>
      <div class="m-now"><div class="m-now-main"><span class="m-now-label">${RANGE_NAMES[range()]}, ${esc(k.rangeDates(range()))}</span><strong>${big(t[key])}</strong><span>${s ? `${s.n} models, ${spreadText(s)}. Median ${k.snow(s.median)}.` : d ? 'The model comparison is not available.' : 'Loading.'}</span></div>
        <dl><div><dt>Snow quality, next 5 days</dt><dd>${q5 ? k.qual(q5.label) : '–'}</dd><span>${q5 ? `About ${Math.round(q5.ratio)}:1, estimate` : 'Not enough snow to estimate'}</span></div>
          <div><dt>Past 10 days</dt><dd>${finite(t.past10) ? k.snow(t.past10) : '–'}</dd><span>${esc(cap(k.PAST_NAMES[k.pastSource()]))}</span></div>
          <div><dt>Snow depth now</dt><dd>${depth ? k.snow(depth.value * 2.54) : '–'}</dd><span>Nearest SNOTEL station</span></div></dl></div>
      ${safe('The trend', () => trendChip(loc, true))}</div></div>
    <div class="m-wrap m-stack">
      ${card('Daily snowfall', safe('Daily snowfall', () => d ? dailyChart(loc, d, cols) + (det?.data ? more('m-daytable', 'Day-by-day table', k.dayTable(loc, det.data, cols)) : '') : waiting(260)), {tools: past})}
      ${card('Next 48 hours', safe('Next 48 hours', () => det?.data ? hourlyChart(det.data) : waiting(260)))}
      ${card('What each model says', safe('The model comparison', () => `${modelRows(loc)}<h3>Running total, next 10 days</h3><div class="chart-slot">${k.modelChart(loc, width)}</div>${more('m-modeltable', 'Every model, day by day', k.modelTable(loc))}${more('m-score', 'Which model to trust', k.scoreboardHTML())}`), {sub: `${RANGE_NAMES[range()]}, ${esc(k.rangeDates(range()))}, in ${k.imperial() ? 'inches' : 'centimeters'}. When they agree, trust the number more.`})}
      <div class="m-two">${card('Snowpack', safe('The station panel', () => k.stationHTML(loc)))}${card('Avalanche bulletin', safe('The avalanche panel', () => k.avalancheHTML(loc)))}</div>
      ${card('Nearest snow board', safe('The snow-board panel', () => k.boardHTML(loc)))}</div>`);
}
