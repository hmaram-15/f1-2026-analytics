'use strict';

const MODEL_API = 'https://f1-2026-ml.onrender.com';
const LAST_ROUND = SEASON.rounds.length;
const RACE_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const SPRINT_POINTS = [8, 7, 6, 5, 4, 3, 2, 1];

const $ = id => document.getElementById(id);
const fullName = code => `${SEASON.drivers[code].first} ${SEASON.drivers[code].last}`;
const teamOf = (code, round) => SEASON.teamChanges[code]?.[round] || SEASON.drivers[code].team;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
function ordinal(n) {
  const suffix = n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
  return n + suffix;
}
function count(n, word) { return `${n} ${word}${n === 1 ? '' : 's'}`; }

/* Expand 'RUS/1/58/1:23:06.801, ...' into [{ code, grid, laps, time, pos, points }] */
const expand = (text, points) => text.split(', ').map((entry, i) => {
  const [code, grid, laps, time] = entry.split('/');
  return { code, grid: Number(grid), laps: Number(laps), time, pos: i + 1, points: points[i] || 0 };
});
const races = SEASON.rounds.map(r => expand(r.results, RACE_POINTS));
const sprints = SEASON.rounds.map(r => r.sprint ? expand(r.sprint, SPRINT_POINTS) : null);

/* Points after a round. Equal points are split by countback: most wins, then most seconds... */
function standingsAfter(round, by) {
  const table = new Map();
  const entry = key => {
    if (!table.has(key)) table.set(key, { key, points: 0, finishes: Array(22).fill(0) });
    return table.get(key);
  };
  for (let r = 1; r <= round; r++) {
    const keyFor = code => by === 'teams' ? teamOf(code, r) : code;
    for (const res of races[r - 1]) {
      const e = entry(keyFor(res.code));
      e.points += res.points;
      e.finishes[res.pos - 1]++;
    }
    for (const res of sprints[r - 1] || []) entry(keyFor(res.code)).points += res.points;
  }
  return [...table.values()].sort((a, b) => {
    if (a.points !== b.points) return b.points - a.points;
    const i = a.finishes.findIndex((n, pos) => n !== b.finishes[pos]);
    return i < 0 ? 0 : b.finishes[i] - a.finishes[i];
  });
}
const finalStandings = standingsAfter(LAST_ROUND, 'drivers');

const state = { driver: finalStandings[0].key, round: LAST_ROUND, session: 'race', champ: 'drivers' };

/* ---------- Season chart ---------- */
function buildChart() {
  const head = el('tr', {}, el('th', {}, el('span', { className: 'sr', textContent: 'Position' })));
  SEASON.rounds.forEach(r => {
    const button = el('button', { type: 'button', textContent: r.abbr, title: r.name });
    button.dataset.round = r.round;
    button.setAttribute('aria-label', `Round ${r.round}, ${r.name}. Open result`);
    head.append(el('th', { scope: 'col' }, button));
  });
  $('chart').tHead.append(head);

  for (let pos = 1; pos <= 22; pos++) {
    const row = el('tr', {}, el('th', { scope: 'row', textContent: pos }));
    races.forEach((race, i) => {
      const { code, points } = race[pos - 1];
      const cell = el('td', { title: `${fullName(code)}, ${ordinal(pos)} in ${SEASON.rounds[i].short}` },
        el('span', { textContent: code }));
      cell.dataset.code = code;
      cell.dataset.round = i + 1;
      if (points) cell.classList.add('pts');
      row.append(cell);
    });
    $('chart').tBodies[0].append(row);
  }

  finalStandings.forEach(({ key }) => $('trace').append(el('option', { value: key, textContent: fullName(key) })));
}

function describeDriver(code) {
  const place = finalStandings.findIndex(s => s.key === code) + 1;
  const { points, finishes } = finalStandings[place - 1];
  const starts = races.filter(race => race.some(r => r.code === code)).length;
  const wins = finishes[0];
  const podiums = wins + finishes[1] + finishes[2];
  const best = finishes.findIndex(n => n > 0) + 1;
  const teams = [...new Set(races.flatMap((race, i) => race.some(r => r.code === code) ? [teamOf(code, i + 1)] : []))]
    .map(t => SEASON.teams[t].name).join(' and ');
  const record = wins ? `${count(wins, 'win')} and ${count(podiums, 'podium')}`
    : podiums ? `${count(podiums, 'podium')}, best finish ${ordinal(best)}` : `Best finish ${ordinal(best)}`;
  const title = place === 1 ? 'World champion' : `${ordinal(place)} in the championship`;
  return `${title} for ${teams} with ${count(points, 'point')}. ${record} from ${count(starts, 'race')}.`;
}

/* Joins the traced driver's cells. Rounds they missed are simply skipped. */
function drawTrace(animate) {
  const box = $('traceLine').getBoundingClientRect();
  const cells = [...document.querySelectorAll('.chart td.on')].sort((a, b) => a.dataset.round - b.dataset.round);
  const points = cells.map(cell => {
    const r = cell.getBoundingClientRect();
    return `${r.left - box.left + r.width / 2},${r.top - box.top + r.height / 2}`;
  });
  const line = $('traceLine').firstElementChild;
  line.setAttribute('points', points.join(' '));
  if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const length = line.getTotalLength();
    line.animate([{ strokeDasharray: length, strokeDashoffset: length }, { strokeDasharray: length, strokeDashoffset: 0 }],
      { duration: 600, easing: 'ease-out' });
  }
}

function traceDriver(code, animate = true) {
  state.driver = code;
  $('trace').value = code;
  $('traceText').textContent = describeDriver(code);
  document.querySelectorAll('.chart td').forEach(td => td.classList.toggle('on', td.dataset.code === code));
  document.querySelectorAll('[data-driver]').forEach(n => n.classList.toggle('traced', n.dataset.driver === code));
  drawTrace(animate);
}

/* ---------- One race ---------- */
function renderRows(rows) {
  $('resultBody').replaceChildren(...rows.map(r => {
    const team = SEASON.teams[teamOf(r.code, state.round)];
    const key = el('span', { className: 'key' });
    key.style.background = team.color;
    const row = el('tr', { className: r.points ? '' : 'zero' },
      el('td', { textContent: r.pos }),
      el('td', {}, key, fullName(r.code)),
      el('td', { className: 'wide', textContent: team.name }),
      el('td', { className: 'num', textContent: r.grid }),
      el('td', { className: 'num wide', textContent: r.laps }),
      el('td', { className: 'num', textContent: r.time }),
      el('td', { className: 'num', textContent: r.points }));
    row.dataset.driver = r.code;
    row.classList.toggle('traced', r.code === state.driver);
    return row;
  }));
}

function raceStory(round) {
  const [winner, second, third] = races[round - 1];
  const from = winner.grid === 1 ? 'from pole' : `from ${ordinal(winner.grid)} on the grid`;
  const last = code => SEASON.drivers[code].last;
  return `${fullName(winner.code)} won ${from}, ahead of ${last(second.code)} and ${last(third.code)}.`;
}

function renderStandings() {
  const rows = standingsAfter(state.round, state.champ);
  $('stand-h').textContent = state.round === LAST_ROUND ? 'Final championship'
    : `Championship after ${SEASON.rounds[state.round - 1].short}`;
  $('standings').replaceChildren(...rows.map((s, i) => {
    const isTeam = state.champ === 'teams';
    let name;
    if (isTeam) {
      const key = el('span', { className: 'key' });
      key.style.background = SEASON.teams[s.key].color;
      name = el('span', {}, key, SEASON.teams[s.key].name);
    } else {
      name = el('button', { type: 'button', textContent: fullName(s.key), title: 'Trace on the season chart' });
      name.addEventListener('click', () => traceDriver(s.key));
    }
    const li = el('li', {}, el('span', { textContent: i + 1 }), name, el('span', { textContent: s.points }));
    if (!isTeam) {
      li.dataset.driver = s.key;
      li.classList.toggle('traced', s.key === state.driver);
    }
    return li;
  }));
}

function renderResult() {
  const { round, session } = state;
  $('resultCaption').textContent = `${SEASON.rounds[round - 1].name}, ${session} classification`;
  renderRows((session === 'sprint' ? sprints : races)[round - 1]);
}

function openRace(round, { updateUrl = true } = {}) {
  const meta = SEASON.rounds[round - 1];
  state.round = round;
  state.session = 'race';
  document.querySelector('[name="session"][value="race"]').checked = true;
  $('sessionPick').hidden = !meta.sprint;
  $('race-h').textContent = meta.name;
  $('raceWhere').textContent = `Round ${round}, ${meta.date}. ${meta.circuit}, ${meta.city}`;
  $('raceStory').textContent = raceStory(round);
  $('prevRace').disabled = round === 1;
  $('nextRace').disabled = round === LAST_ROUND;

  const winner = races[round - 1][0].code;
  const photo = $('winnerPhoto');
  photo.hidden = false;
  photo.alt = `${fullName(winner)}, race winner`;
  if (photo.src !== SEASON.photos[winner]) photo.src = SEASON.photos[winner];

  document.querySelectorAll('.chart td').forEach(td => td.classList.toggle('sel', Number(td.dataset.round) === round));
  document.querySelectorAll('.chart thead button').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.round) === round));
  renderStandings();
  renderResult();

  if (updateUrl) {
    const url = new URL(location.href);
    url.searchParams.set('race', round);
    url.hash = '';
    try { history.replaceState(null, '', url); } catch { /* not allowed on file:// previews */ }
  }
}

/* ---------- Model API ---------- */
/* The API sleeps when idle on its free host, so slow replies get an explanation */
async function callModel(path, options, onSlow) {
  const slow = setTimeout(onSlow, 4000);
  try {
    const res = await fetch(MODEL_API + path, { ...options, signal: AbortSignal.timeout(75000) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) {
      const error = new Error(data.error || `The prediction server returned an error (${res.status}).`);
      error.fromServer = true;
      throw error;
    }
    return data;
  } finally {
    clearTimeout(slow);
  }
}
const SLOW = 'Waking the prediction server. The first request can take up to a minute.';
const failure = error => error.fromServer ? error.message
  : 'The prediction server did not answer. Wait 30 seconds and try again.';

function numberFrom(input) {
  const ok = input.value !== '' && input.checkValidity();
  input.setAttribute('aria-invalid', !ok);
  return ok ? Number(input.value) : null;
}

async function predictPodium(event) {
  event.preventDefault();
  const out = $('podiumOut');
  const grid = numberFrom($('pGrid')), gap = numberFrom($('pGap')), champ = numberFrom($('pChamp'));
  if (grid === null || gap === null || champ === null) {
    out.textContent = 'Check the outlined numbers. Grid runs 1 to 22, the gap 0 to 10 seconds, championship place 1 to 25.';
    document.querySelector('#podiumForm [aria-invalid="true"]').focus();
    return;
  }
  const team = $('pTeam');
  const button = event.target.querySelector('button');
  button.disabled = true;
  out.textContent = 'Predicting';
  try {
    const query = new URLSearchParams({ grid, gap, champ, constructor: team.value });
    const data = await callModel(`/predict?${query}`, {}, () => { out.textContent = SLOW; });
    const percent = Math.round(data.probability * 100);
    out.replaceChildren(el('strong', { textContent: `${percent}%` }),
      `chance of a podium for the ${team.selectedOptions[0].textContent}. The model ${data.podium === 1 ? 'calls this a podium' : 'does not call this a podium'}.`);
  } catch (error) {
    out.textContent = failure(error);
  } finally {
    button.disabled = false;
  }
}

/* ---------- Tyre model ---------- */
const TYRE_COLOURS = { SOFT: '#E8002D', MEDIUM: '#F2C500', HARD: '#FFFFFF' };
const compoundName = c => c[0] + c.slice(1).toLowerCase();
const chosenCompound = () => document.querySelector('[name="compound"]:checked').value;

function updateTyreAge() {
  const limit = TYRE_LIMITS[$('tRace').value][chosenCompound()];
  $('tLife').max = limit;
  $('tLifeOut').textContent = `${count(Number($('tLife').value), 'lap')} (model covers up to ${limit})`;
}
function updateCompounds() {
  const previous = document.querySelector('[name="compound"]:checked')?.value;
  const options = ['SOFT', 'MEDIUM', 'HARD'].filter(c => TYRE_LIMITS[$('tRace').value][c]);
  $('tCompounds').replaceChildren(...options.map(c => {
    const input = el('input', { type: 'radio', name: 'compound', value: c, checked: c === (options.includes(previous) ? previous : options[0]) });
    input.style.setProperty('--tyre', TYRE_COLOURS[c]);
    return el('label', {}, input, compoundName(c));
  }));
  updateTyreAge();
}

async function predictTyre(event) {
  event.preventDefault();
  const status = $('tyreStatus');
  const button = event.target.querySelector('button');
  const race = $('tRace').value, compound = chosenCompound(), life = Number($('tLife').value), stint = $('tStint').value;
  button.disabled = true;
  status.textContent = 'Predicting';
  try {
    const query = new URLSearchParams({ tyre_life: life, compound, race, stint });
    const data = await callModel(`/predict_tire?${query}`, {}, () => { status.textContent = SLOW; });
    const gap = Number(data.predicted_delta_seconds);
    $('tyreLog').querySelector('.empty')?.remove();
    $('tyreLog').prepend(el('tr', {},
      el('td', { textContent: race.replace(' Grand Prix', '') }),
      el('td', { textContent: `${compoundName(compound)}, ${count(life, 'lap')} old, stint ${stint}` }),
      el('td', { className: 'num', textContent: `${gap < 0 ? '−' : '+'}${Math.abs(gap).toFixed(2)} s` })));
    status.textContent = `Predicted ${gap.toFixed(2)} seconds off the fastest lap. Added to your predictions.`;
  } catch (error) {
    status.textContent = failure(error);
  } finally {
    button.disabled = false;
  }
}

/* ---------- Ask ---------- */
const chatSession = crypto.randomUUID?.() || String(Math.random()).slice(2);

/* Gemini replies in light Markdown. Bold is the only mark kept; everything is inserted as text. */
function formatAnswer(text) {
  return text.split(/\n+/).filter(line => line.trim()).map(line => {
    const p = el('p');
    line.replace(/^#+\s*/, '').replace(/^\s*[*-]\s+/, '• ').split(/\*\*(.+?)\*\*/).forEach((part, i) =>
      p.append(i % 2 ? el('b', { textContent: part }) : part));
    return p;
  });
}

async function ask(event) {
  event.preventDefault();
  const input = $('askInput');
  const question = input.value.trim();
  if (!question) return;
  const button = $('askForm').querySelector('button');
  const answer = el('div', { className: 'a wait', textContent: 'Writing an answer' });
  $('talk').append(el('p', { className: 'q', textContent: question }), answer);
  $('talk').scrollTop = $('talk').scrollHeight;
  input.value = '';
  button.disabled = true;
  try {
    const data = await callModel('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: question, session_id: chatSession }),
    }, () => { answer.textContent = SLOW; });
    answer.replaceChildren(...formatAnswer(data.response || 'The model returned an empty answer. Try rephrasing the question.'));
  } catch (error) {
    answer.textContent = failure(error);
    input.value = question;
  } finally {
    answer.classList.remove('wait');
    button.disabled = false;
    answer.previousElementSibling.scrollIntoView({ block: 'nearest' });
  }
}

/* ---------- Wiring ---------- */
buildChart();
[...finalTeams()].forEach(id => $('pTeam').append(el('option', { value: id, textContent: SEASON.teams[id].name })));
Object.keys(TYRE_LIMITS).forEach(name => $('tRace').append(el('option', { value: name, textContent: name })));
updateCompounds();

function finalTeams() { return standingsAfter(LAST_ROUND, 'teams').map(s => s.key); }

$('trace').addEventListener('change', e => traceDriver(e.target.value));
$('chart').addEventListener('click', e => {
  const cell = e.target.closest('td');
  if (cell) return traceDriver(cell.dataset.code);
  const button = e.target.closest('thead button');
  if (button) {
    openRace(Number(button.dataset.round));
    $('race').scrollIntoView();
    $('race-h').focus({ preventScroll: true });
  }
});
$('chart').tHead.addEventListener('keydown', e => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!step || !e.target.dataset.round) return;
  const next = $('chart').querySelector(`thead [data-round="${Number(e.target.dataset.round) + step}"]`);
  if (next) { e.preventDefault(); next.focus(); }
});
$('prevRace').addEventListener('click', () => openRace(state.round - 1));
$('nextRace').addEventListener('click', () => openRace(state.round + 1));
$('copyLink').addEventListener('click', async () => {
  const url = new URL(location.href);
  url.searchParams.set('race', state.round);
  url.hash = 'race';
  try {
    await navigator.clipboard.writeText(url);
    $('copyLink').textContent = 'Link copied';
  } catch {
    $('copyLink').textContent = 'Copy blocked by browser';
  }
  setTimeout(() => { $('copyLink').textContent = 'Copy link'; }, 2000);
});
$('winnerPhoto').addEventListener('error', e => { e.target.hidden = true; });
document.querySelectorAll('[name="session"]').forEach(i => i.addEventListener('change', () => { state.session = i.value; renderResult(); }));
document.querySelectorAll('[name="champ"]').forEach(i => i.addEventListener('change', () => { state.champ = i.value; renderStandings(); }));
$('podiumForm').addEventListener('submit', predictPodium);
$('tRace').addEventListener('change', updateCompounds);
$('tCompounds').addEventListener('change', updateTyreAge);
$('tLife').addEventListener('input', updateTyreAge);
$('tyreForm').addEventListener('submit', predictTyre);
$('askForm').addEventListener('submit', ask);
$('starters').addEventListener('click', e => {
  if (e.target.tagName !== 'BUTTON') return;
  $('askInput').value = e.target.textContent;
  $('askInput').focus();
});

/* Wake the API before it is needed, once the reader gets near a section that uses it */
const waker = new IntersectionObserver(entries => {
  if (!entries.some(e => e.isIntersecting)) return;
  waker.disconnect();
  fetch(`${MODEL_API}/compounds`).catch(() => {});
}, { rootMargin: '200px' });
waker.observe($('predict'));
waker.observe($('ask'));

/* Mark the section being read in the header */
const spy = new IntersectionObserver(entries => entries.forEach(e => {
  const link = document.querySelector(`.top nav a[href="#${e.target.id}"]`);
  if (e.isIntersecting) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
}), { rootMargin: '-45% 0px -54% 0px' });
document.querySelectorAll('main > section').forEach(s => spy.observe(s));

const asked = Number(new URLSearchParams(location.search).get('race'));
const linked = Number.isInteger(asked) && asked >= 1 && asked <= LAST_ROUND;
openRace(linked ? asked : LAST_ROUND, { updateUrl: false });
traceDriver(state.driver, false);
if (linked) $('race').scrollIntoView({ behavior: 'instant' });
new ResizeObserver(() => drawTrace(false)).observe($('chart'));
document.fonts.ready.then(() => drawTrace(false));
