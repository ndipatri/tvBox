// The time and weather strip: what it says, where it goes, and the weather
// and place lookups behind it (Open-Meteo, no key). The player draws it with
// mpv's OSD (osd-overlay, as ASS text); see player.js.
'use strict';

const WEATHER_KEEP_MS = 3 * 60 * 60 * 1000; // the last weather is shown this long after it was fetched
const FETCH_TIMEOUT_MS = 10 * 1000;

// The sky and its icon for a WMO weather code, as Open-Meteo gives it, or
// null for a code not in the list. Colours are #RRGGBB.
const YELLOW = '#FFD700';
const WHITE = '#FFFFFF';
const LIGHT_GREY = '#D0D0D0';
const GREY = '#A0A0A0';
const LIGHT_BLUE = '#7EC8FF';
const SKIES = [
  [[0], 'Clear', '☀', YELLOW],
  [[1], 'Mostly clear', '☀', YELLOW],
  [[2], 'Partly cloudy', '⛅', WHITE],
  [[3], 'Cloudy', '☁', LIGHT_GREY],
  [[45, 48], 'Fog', '☁', GREY],
  [range(51, 57), 'Drizzle', '☂', LIGHT_BLUE],
  [range(61, 67), 'Rain', '☂', LIGHT_BLUE],
  [range(71, 77), 'Snow', '❄', WHITE],
  [range(80, 82), 'Showers', '☂', LIGHT_BLUE],
  [[85, 86], 'Snow showers', '❄', WHITE],
  [range(95, 99), 'Thunderstorms', '⚡', YELLOW],
];

function range(from, to) {
  const out = [];
  for (let i = from; i <= to; i++) out.push(i);
  return out;
}

function skyFor(code) {
  const found = SKIES.find(([codes]) => codes.includes(code));
  return found ? { sky: found[1], icon: found[2], colour: found[3] } : null;
}

// 7:42 PM
function timeText(date) {
  const h = date.getHours();
  const m = String(date.getMinutes()).padStart(2, '0');
  return ((h + 11) % 12 + 1) + ':' + m + ' ' + (h < 12 ? 'AM' : 'PM');
}

const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const isNumber = (n) => typeof n === 'number' && Number.isFinite(n);

// The strip's lines at `now`: the time, then (when there is weather fetched
// in the last 3 hours) the icon, temperature, sky, and the day's high and
// low while it is still the day it was fetched. `weather` is
// { temp, code, high, low, fetchedAt (ms) } or null.
function stripLines(now, weather) {
  const lines = [timeText(now)];
  if (!weather || !isNumber(weather.temp) || now.getTime() - weather.fetchedAt > WEATHER_KEEP_MS) return lines;
  const sky = skyFor(weather.code);
  let line = (sky ? sky.icon + ' ' : '') + Math.round(weather.temp) + '°' + (sky ? ' ' + sky.sky : '');
  if (sameDay(now, new Date(weather.fetchedAt)) && isNumber(weather.high) && isNumber(weather.low)) {
    line += ' · H ' + Math.round(weather.high) + '° L ' + Math.round(weather.low) + '°';
  }
  lines.push(line);
  return lines;
}

// Where the strip goes on the screen (width x height, as people see it) so
// that it is at the bottom-left: x, y is the text's bottom-left corner. The
// text is a twenty-sixth of the width high, but no more than a twentieth of
// the shorter side.
function stripPlacement(width, height, margin = 24) {
  const size = Math.round(Math.min(width / 26, Math.min(width, height) / 20));
  return { x: margin, y: height - margin, size };
}

// ASS colours are &HBBGGRR&.
function assColour(hex) {
  const h = hex.replace('#', '');
  return '&H' + h.slice(4, 6) + h.slice(2, 4) + h.slice(0, 2) + '&';
}

// The ASS event mpv draws: the lines, the first icon on the weather line in
// its colour, never wrapped, the text, icon, outline and shadow all at 50%
// alpha (ASS &H80&), so the picture shows through them; no band behind.
function stripEvent(lines, placement) {
  const { x, y, size } = placement;
  const head = '{\\an1\\pos(' + x + ',' + y + ')\\q2\\fs' + size + '\\1a&H80&\\3a&H80&\\4a&H80&\\c&HFFFFFF&}';
  const shown = lines.map((line, i) => {
    if (i === 0) return line;
    const sky = SKIES.find(([, , icon]) => line.startsWith(icon + ' '));
    if (!sky) return line;
    return '{\\c' + assColour(sky[3]) + '}' + sky[2] + '{\\c&HFFFFFF&}' + line.slice(sky[2].length);
  });
  return head + shown.join('\\N');
}

// The same for a live page (in_page.js draws it): each line as the texts on it
// and their colours, and the outline mpv gives it: 1.65 on a screen 720 high.
const OUTLINE = 1.65 / 720;
function stripParts(lines) {
  return lines.map((line, i) => {
    const sky = i > 0 && SKIES.find(([, , icon]) => line.startsWith(icon + ' '));
    return sky ? [{ text: sky[2], colour: sky[3] }, { text: line.slice(sky[2].length), colour: WHITE }] : [{ text: line, colour: WHITE }];
  });
}

// ---------- Open-Meteo ----------

async function getJson(url, fetchFn) {
  const res = await fetchFn(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

// The weather now and today's high and low at a place, in °F.
async function fetchWeather(place, fetchFn = fetch) {
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + place.latitude + '&longitude=' + place.longitude +
    '&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min' +
    '&temperature_unit=fahrenheit&timezone=auto&forecast_days=1';
  const d = await getJson(url, fetchFn);
  const temp = d && d.current && d.current.temperature_2m;
  if (!isNumber(temp)) throw new Error('no temperature in the answer');
  const daily = d.daily || {};
  return {
    temp,
    code: d.current.weather_code,
    high: (daily.temperature_2m_max || [])[0],
    low: (daily.temperature_2m_min || [])[0],
  };
}

const STATES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
  RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
  VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
};

// What the person typed, split for the lookup: the town (or ZIP) to search
// for, and the state or country after a comma, if any.
function splitPlace(text) {
  const parts = String(text).split(',').map((p) => p.trim()).filter(Boolean);
  return { name: parts[0] || '', within: parts.slice(1).join(', ') };
}

// Of the lookup's matches, the first in the state or country named after
// the comma (a US state by name or two-letter code), or the first.
function pickPlace(results, within) {
  if (!results || !results.length) return null;
  let found = results[0];
  if (within) {
    const want = within.toLowerCase();
    const state = (STATES[within.toUpperCase()] || '').toLowerCase();
    found = results.find((r) => [r.admin1, r.country, r.country_code]
      .some((v) => v && (v.toLowerCase() === want || (state && v.toLowerCase() === state)))) || null;
  }
  if (!found) return null;
  return {
    name: found.name,
    region: found.admin1 || '',
    country: found.country || '',
    latitude: found.latitude,
    longitude: found.longitude,
  };
}

// Open-Meteo's place search: its matches (name, admin1, country,
// country_code, latitude, longitude). A five-digit ZIP is searched in the US.
async function geocode(name, fetchFn = fetch) {
  const url = 'https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(name) +
    '&count=10&language=en' + (/^\d{5}$/.test(name) ? '&countryCode=US' : '');
  const d = await getJson(url, fetchFn);
  return (d && d.results) || [];
}

// How a place is named on the page and in the log: Portland, Oregon.
function placeLabel(place) {
  return place ? place.name + (place.region ? ', ' + place.region : place.country ? ', ' + place.country : '') : null;
}

module.exports = {
  WEATHER_KEEP_MS, skyFor, timeText, stripLines, stripPlacement, stripEvent, stripParts, OUTLINE,
  fetchWeather, geocode, splitPlace, pickPlace, placeLabel,
};
