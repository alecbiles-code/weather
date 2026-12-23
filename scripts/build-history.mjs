// Adds one snapshot to data/forecast-history.json: each trend model's daily snow at every location, as forecast now.
// The site compares its live forecast with the snapshot from about 24 hours earlier to say whether the models are
// trending up or down. Open-Meteo's own "previous_day1" values cannot do this: past 24 hours ahead they repeat the
// current run (checked 2026-12-23). Run by .github/workflows/data.yml every 6 hours. By hand: node scripts/build-history.mjs
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {HOUR, TZ, localDate, shiftDate, normalizeModels, modelDays, request} from '../core.js';
import {LOCS, TREND_MODELS} from '../locations.js';

// Output directory: first argument, or data/ next to the site for local runs.
const OUT = process.argv[2] ? pathToFileURL(process.argv[2].replace(/\/?$/, '/')) : new URL('../data/', import.meta.url);
const FILE = new URL('forecast-history.json', OUT);
const DAYS = 10;          // enough for the 5-day window, seen from a day earlier
const KEEP_MS = 54 * HOUR; // the site looks back at most 32 hours; the rest covers skipped runs
const CHUNK = 16;

async function fetchChunk(locs) {
  const point = l => l.sample || [l.lat, l.lon]; // the same point the site reads (app.js forecastPoint)
  const p = new URLSearchParams({latitude: locs.map(l => point(l)[0]).join(','), longitude: locs.map(l => point(l)[1]).join(','),
    hourly: 'snowfall_water_equivalent', models: TREND_MODELS.join(','), forecast_days: String(DAYS + 1), timezone: TZ, timeformat: 'unixtime', precipitation_unit: 'mm'});
  const raw = await request(`https://api.open-meteo.com/v1/forecast?${p}`, {timeout: 60000, retries: 3, baseMs: 20000});
  const list = Array.isArray(raw) ? raw : [raw];
  if (list.length !== locs.length) throw new Error('Location count does not match the response');
  return list;
}
/** Earlier snapshots; an absent file is a first run, but an unreadable one stops the job rather than being overwritten. */
async function earlierRuns() {
  try { return JSON.parse(await readFile(FILE, 'utf8')).runs; }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
}

const now = Date.now(), start = localDate(now), dates = Array.from({length: DAYS}, (_, i) => shiftDate(start, i)), locations = {};
for (let i = 0; i < LOCS.length; i += CHUNK) {
  const group = LOCS.slice(i, i + CHUNK), list = await fetchChunk(group);
  group.forEach((l, k) => { locations[l.id] = modelDays(normalizeModels(list[k], TREND_MODELS), dates); });
}
const runs = [...(await earlierRuns()).filter(r => now - Date.parse(r.at) < KEEP_MS), {at: new Date(now).toISOString(), start, locations}];
await mkdir(OUT, {recursive: true});
await writeFile(FILE, JSON.stringify({generatedAt: new Date(now).toISOString(), units: 'cm of snow (model snow water at 10:1) per calendar day in America/Denver, from each run\'s start date', runs}));
console.log(`forecast-history.json: ${runs.length} snapshots, latest ${runs.at(-1).at}`);
