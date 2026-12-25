'use strict';
// 일정 데이터는 이 공개 저장소가 아니라 아래의 비공개 저장소에 저장됩니다.
const REPO = 'noeyseo05/planner-data', FILE = 'data.json';
const API = 'https://api.github.com/repos/' + REPO;
const K_ITEMS = 'planner.items', K_TOKEN = 'planner.token', K_DAYS = 'planner.alertDays', K_FOLD = 'planner.folded';
const $ = id => document.getElementById(id);

/* ---------- 테마 ---------- */
const K_THEME = 'planner.theme';
function applyTheme(t) {
  const name = t === 'sage' ? 'sage' : 'sea';
  document.documentElement.dataset.theme = name;
  document.querySelectorAll('[data-theme-pick]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themePick === name)));
}
applyTheme(localStorage.getItem(K_THEME));
function showView(id) { for (const v of ['moreRoot', 'themeView', 'homeView']) $(v).hidden = v !== id; }
function showMore(open) { showView('moreRoot'); $('morePanel').hidden = !open; $('moreBtn').setAttribute('aria-expanded', String(open)); }
$('moreBtn').addEventListener('click', () => showMore($('morePanel').hidden));
document.querySelectorAll('[data-theme-pick]').forEach(b => b.addEventListener('click', () => { localStorage.setItem(K_THEME, b.dataset.themePick); applyTheme(b.dataset.themePick); }));
$('moreTheme').addEventListener('click', () => { showView('themeView'); $('themeBack').focus(); });
$('themeBack').addEventListener('click', () => { showView('moreRoot'); $('moreTheme').focus(); });
$('moreSync').addEventListener('click', () => { showMore(false); openSettings(); });
// 홈 화면에 추가: 브라우저가 지원하면 설치 창을 바로 띄우고, 아니면 기기에 맞는 방법을 안내
let installer = null;
const asApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function homeGuide() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return {
    steps: ['Safari로 이 페이지를 엽니다.', '공유 버튼(위쪽 화살표가 있는 네모)을 누릅니다. 안 보이면 ⋯ 버튼 안에 있습니다.', "'홈 화면에 추가'를 누릅니다."],
    note: '홈 화면에서 처음 열면 GitHub 연결을 한 번 더 해야 합니다.' };
  if (/Android/.test(ua)) return { steps: ['Chrome으로 이 페이지를 엽니다.', '오른쪽 위 ⋮ 버튼을 누릅니다.', "'홈 화면에 추가'를 누릅니다."] };
  return { steps: ['Chrome이나 Edge로 이 페이지를 엽니다.', '주소창 오른쪽의 설치 아이콘을 누릅니다.', "'설치'를 누릅니다."], note: '폰에서는 폰으로 이 페이지를 열어 추가하세요.' };
}
$('moreHome').hidden = asApp();
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; });
addEventListener('appinstalled', () => { installer = null; $('moreHome').hidden = true; showMore(false); toast('홈 화면에 추가했습니다.'); });
$('moreHome').addEventListener('click', () => {
  if (installer) { const p = installer; installer = null; showMore(false); p.prompt(); return; } // 설치 창은 한 번만 띄울 수 있음
  const g = homeGuide();
  $('homeSteps').replaceChildren(...g.steps.map(s => h('li', {}, s)));
  $('homeNote').textContent = g.note || ''; $('homeNote').hidden = !g.note;
  showView('homeView'); $('homeBack').focus();
});
$('homeBack').addEventListener('click', () => { showView('moreRoot'); $('moreHome').focus(); });
document.addEventListener('pointerdown', e => { if (!$('more').contains(e.target)) showMore(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('morePanel').hidden) { showMore(false); $('moreBtn').focus(); } });

/* ---------- 날짜 ---------- */
const DOW = ['월', '화', '수', '목', '금', '토', '일'];
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const today = () => parse(iso(new Date()));
const monday = d => plus(d, -((d.getDay() + 6) % 7));
const dow = d => DOW[(d.getDay() + 6) % 7];
const until = s => Math.round((parse(s) - today()) / 864e5);
const md = d => `${d.getMonth() + 1}월 ${d.getDate()}일`;
const keyOf = (span, d) => span === 'year' ? String(d.getFullYear()) : span === 'month' ? iso(d).slice(0, 7) : iso(monday(d));
const shift = (span, d, n) => span === 'year' ? new Date(d.getFullYear() + n, 0, 1) : span === 'month' ? new Date(d.getFullYear(), d.getMonth() + n, 1) : plus(d, 7 * n);

/* ---------- 데이터 ---------- */
const validLead = n => Number.isInteger(n) && n >= 0 && n <= 365;
const validDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && iso(parse(s)) === s;
function clean(raw) {
  const out = {};
  for (const [id, v] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
    if (!/^[\w-]{1,64}$/.test(id) || !v || !Number.isFinite(v.at)) continue;
    if (v.gone) { out[id] = { gone: true, at: v.at }; continue; }
    if (typeof v.title !== 'string' || typeof v.type !== 'string') continue;
    const base = { title: v.title, done: !!v.done, at: v.at, made: Number(v.made) || 0 };
    if (v.type === 'task') out[id] = { type: 'task', ...base, due: validDate(v.due) ? v.due : '', imp: !!v.imp, quiet: !!v.quiet, lead: validLead(v.lead) ? v.lead : null, note: String(v.note || ''), doneAt: Number(v.doneAt) || 0 };
    else if (v.type === 'goal' && ['year', 'month', 'week'].includes(v.span)) out[id] = { type: 'goal', ...base, span: v.span, key: String(v.key) };
    else if (v.type === 'memo') out[id] = { type: 'memo', ...base, note: String(v.note || '') };
    else if (!['task', 'goal'].includes(v.type)) out[id] = v; // 더 새로운 버전이 만든 항목은 지우지 않고 보존
  }
  return out;
}
function merge(a, b) {
  const out = { ...a };
  for (const id in b) {
    const x = out[id], y = b[id];
    // 같은 시각이면 어느 기기에서나 같은 쪽을 고르도록 내용으로 비교
    if (!x || y.at > x.at || (y.at === x.at && JSON.stringify(y) > JSON.stringify(x))) out[id] = y;
  }
  return out;
}
const canon = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]]));
function load() { try { return clean(JSON.parse(localStorage.getItem(K_ITEMS) || '{}')); } catch { return {}; } }

let items = load(), rev = 0;
let view = 'today', cursor = today(), filter = 'open';
let openMonth = '', adding = false; // 연별 화면에서 펼친 달

function store() {
  try { localStorage.setItem(K_ITEMS, JSON.stringify(items)); }
  catch { toast('이 브라우저에 저장하지 못했습니다. 저장 공간을 확인하세요.'); }
}
function put(id, patch) {
  const old = items[id] || {};
  const at = Math.max(Date.now(), (old.at || 0) + 1);
  items[id] = clean({ [id]: patch.gone ? { gone: true, at } : { ...old, ...patch, at } })[id];
  rev++; store(); render(); syncSoon();
}
const newId = () => crypto.randomUUID();
const all = type => Object.entries(items).filter(([, v]) => v.type === type).map(([id, v]) => ({ id, ...v }));
const byDue = (a, b) => a.done - b.done || (a.due || '9').localeCompare(b.due || '9') || b.imp - a.imp || a.made - b.made;
const tasks = () => all('task').sort(byDue);
const goals = (span, key) => all('goal').filter(g => g.span === span && g.key === key).sort((a, b) => a.made - b.made);
function remove(id) {
  const old = items[id];
  put(id, { gone: true });
  toast('삭제했습니다.', '되돌리기', () => { const { at, ...rest } = old; put(id, { ...rest, gone: undefined }); });
}

/* ---------- 화면 도우미 (모든 글자는 textContent로만 삽입) ---------- */
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'checked' || k === 'value' || k === 'max') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter(x => x != null && x !== false));
  return e;
}
let toastTimer;
function toast(msg, label, fn) {
  const t = $('toast');
  t.replaceChildren(h('span', {}, msg), ...(label ? [h('button', { type: 'button', onclick: () => { t.hidden = true; fn(); } }, label)] : []));
  t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 6000);
}
// '표시 안 함'(quiet)을 고른 일은 날짜만 남고 알림·마감 임박·D-day에서 빠짐
// lead: 이 할 일만의 '마감 임박' 시작일(며칠 전). null이면 종 버튼의 기본값을 따름
const leadOf = t => t.lead ?? alertDays;
const leadName = n => n === 0 ? '당일' : `${n}일 전`;
const hasDue = t => !!t.due && !t.quiet;
function tone(t) { if (t.done || !hasDue(t)) return ''; const n = until(t.due); return n <= 0 ? 'late' : n <= leadOf(t) ? 'soon' : ''; }
function dday(t) { const n = until(t.due); return n < 0 ? `${-n}일 지남` : n === 0 ? '오늘' : `D-${n}`; }

function row(x, showDate = true, ns = '') {
  const task = x.type === 'task';
  return h('li', { class: 'item' + (x.done ? ' done' : '') },
    h('input', { type: 'checkbox', checked: x.done, 'aria-label': `${x.title} 완료`, 'data-f': ns + 'c' + x.id,
      onchange: e => {
        put(x.id, { done: e.target.checked, ...(task ? { doneAt: e.target.checked ? Date.now() : 0 } : {}) });
        if (ns) toast('완료했습니다.', '되돌리기', () => put(x.id, { done: false, doneAt: 0 }));
      } }),
    h('button', { type: 'button', 'data-f': ns + 'b' + x.id, onclick: () => openEdit(x.id) }, x.title, x.note ? h('small', {}, x.note.split('\n')[0]) : null),
    x.imp && !x.done ? h('span', { class: 'star' }, '중요') : null,
    task && x.done && x.doneAt && view === 'tasks' ? h('span', { class: 'tag', title: x.due ? `마감 ${x.due}` : null }, `${md(new Date(x.doneAt))} 완료`) :
    task && showDate && x.due ? h('span', { class: 'tag ' + tone(x), title: x.due }, x.done || x.quiet ? md(parse(x.due)) : dday(x)) : null);
}
const list = (xs, empty, showDate) => xs.length ? h('ul', {}, xs.map(x => row(x, showDate))) : h('p', { class: 'empty' }, empty);

function addForm(span, key, title, f) {
  return h('form', { class: 'add', onsubmit: e => {
    e.preventDefault(); const inp = e.target.elements[0], v = inp.value.trim(); if (!v) return;
    inp.value = ''; put(newId(), { type: 'goal', span, key, title: v, done: false, made: Date.now() });
  } }, h('input', { type: 'text', maxlength: 200, placeholder: '계획 추가', 'aria-label': `${title} 추가`, 'data-f': f }), h('button', { type: 'submit' }, '추가'));
}
function goalCard(span, d, title) {
  const key = keyOf(span, d), gs = goals(span, key), done = gs.filter(g => g.done).length;
  const prev = goals(span, keyOf(span, shift(span, d, -1))).filter(g => !g.done);
  const current = key === keyOf(span, today());
  return h('section', { class: 'card goal ' + span },
    h('div', { class: 'cardh' }, h('h2', {}, title), h('span', { class: 'meta' }, gs.length ? `${done}/${gs.length} 완료` : '')),
    gs.length ? h('progress', { max: gs.length, value: done, 'aria-label': `${title} 진행률` }) : null,
    list(gs, '아직 적은 계획이 없습니다.'),
    addForm(span, key, title, 'g' + span),
    current && prev.length ? h('button', { type: 'button', class: 'carry', onclick: () => prev.forEach(g => put(g.id, { key })) }, `지난달 못 끝낸 계획 ${prev.length}개 가져오기`) : null);
}
const pickDay = s => openAdd(s);
function headNav(span, title, sub) {
  const [prev, now, next] = { year: ['지난해', '올해', '다음 해'], month: ['지난달', '이번 달', '다음 달'], week: ['지난주', '이번 주', '다음 주'] }[span];
  const go = n => { cursor = n ? shift(span, cursor, n) : today(); render(); };
  const step = (f, name, n) => h('button', { type: 'button', class: 'step ' + f, 'data-f': f, title: name, 'aria-label': name, onclick: () => go(n) }, h('i', { 'aria-hidden': 'true' }));
  return h('div', { class: 'head h-' + span }, h('h1', {}, title), sub ? h('span', { class: 'meta' }, sub) : null,
    h('div', { class: 'steps' }, step('prev', prev, -1), step('now', now, 0), step('next', next, 1)));
}

// 캘린더 탭: 마지막에 고른 보기(주별/월별)를 기억
const K_CAL = 'planner.calendar';
let calMode = localStorage.getItem(K_CAL) === 'week' ? 'week' : 'month';
function calSwitch() {
  return h('div', { class: 'seg cal-switch', role: 'group', 'aria-label': '캘린더 보기' }, [['week', '주별로 보기'], ['month', '월별로 보기']].map(([k, n]) =>
    h('button', { type: 'button', 'aria-pressed': String(view === k), 'data-f': 'c' + k, onclick: () => {
      if (view === k) return;
      if (keyOf('month', cursor) === keyOf('month', today()) && view === 'month') cursor = today();
      location.hash = k;
    } }, n)));
}

// 완료한 일: 끝낸 시기별로 묶고, 지난달 이전은 접어 둠
const doneOpen = {}; // 직접 펼치거나 접은 묶음
function doneGroups(xs) {
  if (!xs.length) return [h('p', { class: 'empty' }, '아직 완료한 일이 없습니다.')];
  const t = today(), week = iso(monday(t)), month = keyOf('month', t), map = new Map();
  for (const x of xs.sort((a, b) => b.doneAt - a.doneAt)) {
    const d = new Date(x.doneAt), s = iso(d);
    const [k, name] = !x.doneAt ? ['none', '완료 날짜 없음'] : s === iso(t) ? ['today', '오늘 완료'] : s >= week ? ['week', '이번 주'] : s.startsWith(month) ? ['month', '이번 달'] : [s.slice(0, 7), `${d.getFullYear()}년 ${d.getMonth() + 1}월`];
    if (!map.has(k)) map.set(k, { name, xs: [] });
    map.get(k).xs.push(x);
  }
  return [...map].map(([k, g]) => {
    const recent = ['today', 'week', 'month'].includes(k);
    const el = h('details', { class: 'card group done-group' },
      h('summary', { 'data-f': 'd' + k }, h('h2', {}, g.name), h('span', { class: 'meta' }, `${g.xs.length}개`)), list(g.xs));
    el.open = doneOpen[k] ?? recent;
    el.addEventListener('toggle', () => { doneOpen[k] = el.open; });
    return el;
  });
}

/* ---------- 보기 ---------- */
const views = {
  today() {
    const t = today(), open = tasks().filter(x => !x.done);
    const key = open.filter(isNews), late = open.filter(x => hasDue(x) && until(x.due) < 0).length, now = open.filter(x => x.due === iso(t)).length;
    const days = Array.from({ length: 14 }, (_, i) => plus(t, i));
    return [
      h('div', { class: 'head' }, h('h1', {}, `${md(t)} ${dow(t)}요일`),
        h('span', { class: 'meta' }, `오늘 할 일 ${now}개${late ? `, 기한 지남 ${late}개` : ''}, 남은 할 일 ${open.length}개`)),
      h('section', { class: 'card' },
        h('div', { class: 'cardh' }, h('h2', {}, '앞으로 2주 할 일'), h('div', { class: 'key' }, h('span', {}, h('i', { class: 'dot imp' }), '중요'), h('span', {}, h('i', { class: 'dot' }), '일반'))),
        h('div', { class: 'flow' }, days.map((d, i) => {
          const s = iso(d), xs = open.filter(x => x.due === s).sort((a, b) => a.imp - b.imp);
          return h('button', { type: 'button', class: i ? '' : 'now', title: xs.map(x => x.title).join('\n') || '할 일 없음', 'aria-label': `${md(d)} 할 일 ${xs.length}개, 이 날짜로 할 일 추가`, onclick: () => pickDay(s) },
            xs.length > 4 ? h('span', {}, `+${xs.length - 4}`) : null, xs.slice(-4).map(x => h('i', { class: 'dot' + (x.imp ? ' imp' : '') })), h('b', {}, String(d.getDate())), dow(d));
        }))),
      h('div', { class: 'two' },
        h('section', { class: 'card' }, h('div', { class: 'cardh' }, h('h2', {}, '할 일'), h('span', { class: 'meta' }, `${open.length}개`)), list(open, '할 일을 모두 완료했어요')),
        h('div', { class: 'stack' },
          h('section', { class: 'card' }, h('div', { class: 'cardh' }, h('h2', {}, '중요한 일 & 마감 임박'), h('span', { class: 'meta' }, `${key.length}개`)), list(key, '중요하거나 마감이 임박한 일이 없습니다.')),
          memoCard()))];
  },
  tasks() {
    const seg = [['open', '진행 중'], ['imp', '중요'], ['done', '완료']];
    const xs = tasks().filter(x => filter === 'done' ? x.done : !x.done && (filter !== 'imp' || x.imp));
    const out = [h('div', { class: 'head' }, h('h1', {}, '할 일'), h('div', { class: 'seg' }, seg.map(([k, n]) => h('button', { type: 'button', 'aria-pressed': String(filter === k), 'data-f': 's' + k, onclick: () => { filter = k; render(); } }, n))))];
    if (filter === 'done') return [...out, ...doneGroups(xs)];
    const g = [['기한 지남', n => n < 0], ['오늘', n => n === 0], ['7일 이내', n => n > 0 && n <= 7], ['2주 이내', n => n > 7 && n <= 14], ['2주 이상', n => n > 14], ['마감일 없음', n => n === null]];
    return [...out, ...g.map(([name, ok]) => [name, xs.filter(x => ok(x.due ? until(x.due) : null))])
      .map(([name, a]) => h('section', { class: 'card group' }, h('div', { class: 'cardh' }, h('h2', {}, name), h('span', { class: 'meta' }, `${a.length}개`)), list(a, filter === 'imp' ? '중요한 일을 모두 완료했어요' : '할 일을 모두 완료했어요')))];
  },
  week() {
    const m = monday(cursor), ts = tasks();
    return [calSwitch(), headNav('week', `${md(m)} – ${md(plus(m, 6))}`),
      h('div', { class: 'week' }, DOW.map((n, i) => {
        const d = plus(m, i), s = iso(d);
        return h('section', { class: 'card day' + (s === iso(today()) ? ' now' : '') },
          h('button', { type: 'button', title: '이 날짜로 할 일 추가', onclick: () => pickDay(s) }, h('b', {}, String(d.getDate())), n), list(ts.filter(x => x.due === s), '마감 없음'));
      }))];
  },
  month() {
    const y = cursor.getFullYear(), m = cursor.getMonth(), start = monday(new Date(y, m, 1)), ts = tasks();
    const rows = Math.ceil((Math.round((new Date(y, m, 1) - start) / 864e5) + new Date(y, m + 1, 0).getDate()) / 7);
    return [calSwitch(), headNav('month', `${y}년 ${m + 1}월`), h('div', { class: 'side' },
      h('div', { class: 'cal' }, DOW.map(n => h('div', { class: 'dow' }, n)), Array.from({ length: rows * 7 }, (_, i) => {
        const d = plus(start, i), s = iso(d);
        return h('div', { class: 'cell' + (d.getMonth() !== m ? ' out' : '') + (s === iso(today()) ? ' now' : '') },
          h('button', { type: 'button', class: 'num', 'aria-label': `${md(d)}에 할 일 추가`, onclick: () => pickDay(s) }, String(d.getDate())),
          ts.filter(x => x.due === s).map(x => h('button', { type: 'button', title: x.title, class: `pill ${tone(x)}${x.done ? ' done' : ''}${x.imp ? ' imp' : ''}`, onclick: () => openEdit(x.id) }, x.title)));
      })), goalCard('month', cursor, '월간 계획'))];
  },
  year() {
    const y = cursor.getFullYear(), ts = tasks(), nowKey = keyOf('month', today());
    return [headNav('year', `${y}년`),
      h('div', { class: 'months' }, Array.from({ length: 12 }, (_, i) => {
        const d = new Date(y, i, 1), key = keyOf('month', d), gs = goals('month', key), done = gs.filter(g => g.done).length, due = ts.filter(x => !x.done && x.due.startsWith(key)).length;
        const open = key === openMonth;
        const toggle = () => { openMonth = open ? '' : key; adding = false; render(); };
        return h('section', { class: 'card' + (key === nowKey ? ' now' : '') + (open ? ' open' : ''), onclick: e => { if (!e.target.closest('button, input, form, li') || (!open && !e.target.closest('button'))) toggle(); } },
          h('div', { class: 'cardh' }, h('h2', {}, h('button', { type: 'button', class: 'mname', 'aria-expanded': String(open), 'data-f': 'm' + key, onclick: toggle }, `${i + 1}월`)), h('span', { class: 'meta' }, due ? `마감 ${due}개` : '')),
          gs.length ? h('progress', { max: gs.length, value: done, 'aria-label': `${i + 1}월 계획 ${gs.length}개 중 ${done}개 완료` }) : null,
          open && gs.length ? list(gs) : gs.length ? h('ul', {}, gs.slice(0, 4).map(g => h('li', { class: g.done ? 'done' : '', title: g.title }, g.title)), gs.length > 4 ? h('li', { class: 'meta' }, `외 ${gs.length - 4}개`) : null) : h('p', { class: 'empty' }, '계획 없음'),
          open && adding ? addForm('month', key, `${i + 1}월 계획`, 'gm' + key) : null,
          open && !adding ? h('div', { class: 'row wrap acts' },
            h('button', { type: 'button', class: 'primary', onclick: () => { adding = true; render(); const n = document.querySelector('.months .add input'); if (n) n.focus(); } }, '+ 계획 추가'),
            h('button', { type: 'button', onclick: () => { cursor = d; location.hash = 'month'; } }, '달력 보기')) : null);
      }))];
  }
};
const memos = () => all('memo').sort((a, b) => b.at - a.at);
function memoCard() { // 메인 화면: 최근 메모 몇 개만, 나머지는 전체 보기로
  const ms = memos();
  return h('section', { class: 'card memo-card' },
    h('div', { class: 'cardh' }, h('h2', {}, '메모'), h('a', { class: 'more-link', href: '#memo', 'data-f': 'allmemo' }, ms.length ? `전체 보기 ${ms.length}` : '전체 보기')),
    ms.length ? h('ul', { class: 'memo-list' }, ms.slice(0, 3).map(m => {
      const lines = m.note.split('\n').map(l => l.trim()).filter(Boolean), name = m.title || lines.shift() || '메모';
      return h('li', {}, h('button', { type: 'button', 'data-f': 'm' + m.id, onclick: () => openMemo(m.id) }, h('strong', {}, name), lines.length ? h('span', { class: 'meta' }, lines.join(' · ')) : null));
    })) : h('p', { class: 'empty' }, '아직 메모가 없습니다.'),
    h('button', { type: 'button', class: 'memo-add', 'data-f': 'addmemo', onclick: () => openMemo(null) }, '+ 메모 추가'));
}
views.memo = () => {
  const ms = memos();
  return [h('div', { class: 'head' }, h('div', { class: 'row' }, h('a', { class: 'back-link', href: '#today', 'data-f': 'back' }, '‹ 메인'), h('h1', {}, '메모')), ms.length ? h('span', { class: 'meta' }, `${ms.length}개, 최근 수정 순`) : null),
    ms.length ? h('div', { class: 'memos' }, ms.map(m => {
      const d = new Date(m.at);
      return h('button', { type: 'button', class: 'card memo', 'data-f': 'o' + m.id, onclick: () => openMemo(m.id) },
        m.title ? h('strong', {}, m.title) : null, m.note ? h('span', { class: 'body' }, m.note) : null, h('span', { class: 'meta' }, `${d.getFullYear() === today().getFullYear() ? '' : d.getFullYear() + '년 '}${md(d)}`));
    })) : h('p', { class: 'empty' }, '아직 메모가 없습니다. 오른쪽 아래 버튼으로 첫 메모를 적어 보세요.')];
};
const NAMES = { today: '메인', tasks: '할 일', calendar: '캘린더', year: '연별' }; // 메모는 메인에서 전체 보기로 들어감
function render() {
  const main = $('main'), f = document.activeElement && document.activeElement.dataset.f;
  const drafts = [...main.querySelectorAll('.add input')].filter(i => i.value).map(i => [i.dataset.f, i.value]);
  const tab = { memo: 'today', week: 'calendar', month: 'calendar' }[view] || view;
  $('nav').replaceChildren(...Object.entries(NAMES).map(([k, n]) => h('a', { href: '#' + k, 'aria-current': k === tab ? 'page' : null, 'data-f': 'n' + k }, n)));
  main.replaceChildren(...views[view]());
  $('addLabel').textContent = view === 'memo' ? '메모 추가' : '할 일 추가';
  renderAlerts();
  const at = k => [...document.querySelectorAll('[data-f]')].find(e => e.dataset.f === k);
  for (const [k, v] of drafts) { const i = at(k); if (i) i.value = v; }
  if (f) { const e = at(f); if (e) e.focus({ preventScroll: true }); }
}
// 한글 조합 중에는 입력창을 다시 그리지 않음
let composing = false, renderLater = false;
document.addEventListener('compositionstart', () => { composing = true; });
document.addEventListener('compositionend', () => { composing = false; if (renderLater) { renderLater = false; setTimeout(render); } });
const renderRemote = () => { if (composing) renderLater = true; else render(); };

function route() {
  const v = location.hash.slice(1), next = v === 'calendar' ? calMode : views[v] ? v : 'today';
  if (next === 'week' || next === 'month') { calMode = next; localStorage.setItem(K_CAL, next); }
  view = next; openMonth = ''; adding = false; render(); window.scrollTo(0, 0);
}

/* ---------- 마감 알림 ---------- */
// 접어 두어도 새 알림이 생기거나 날짜가 바뀌면 다시 펼쳐짐
let alertDays = [0, 1, 3, 7].includes(Number(localStorage.getItem(K_DAYS) ?? 3)) ? Number(localStorage.getItem(K_DAYS) ?? 3) : 3;
let folded = { day: '', ids: [] }, opened = ''; // '' | 'auto' | 'manual'
try { const f = JSON.parse(localStorage.getItem(K_FOLD)); if (f && Array.isArray(f.ids)) folded = f; } catch { /* 저장된 값이 없으면 펼침 */ }
const alerts = () => tasks().filter(x => !x.done && isUrgent(x));
function renderAlerts() {
  const xs = alerts(), n = xs.length;
  if (opened === 'auto' && !n) opened = '';
  if (!opened && n && (folded.day !== iso(today()) || xs.some(x => !folded.ids.includes(x.id)))) opened = 'auto';
  const open = !!opened;
  $('alerts').hidden = !open; $('bell').setAttribute('aria-expanded', String(open));
  $('bell').setAttribute('aria-label', n ? `마감 알림 ${n}개` : '마감 알림');
  $('badge').hidden = !n; $('badge').textContent = n > 99 ? '99+' : n;
  $('alertsH').textContent = n ? `마감 알림 ${n}개` : '마감 알림';
  $('alertList').replaceChildren(...xs.map(x => row(x, true, 'a'))); $('alertNone').hidden = n > 0;
  document.title = n ? `(${n}) 플래너` : '플래너';
  renderTicker();
}
function fold() {
  opened = ''; folded = { day: iso(today()), ids: alerts().map(x => x.id) };
  localStorage.setItem(K_FOLD, JSON.stringify(folded)); renderAlerts();
}
$('bell').addEventListener('click', () => { if ($('alerts').hidden) { opened = 'manual'; renderAlerts(); window.scrollTo(0, 0); } else fold(); });
$('fold').addEventListener('click', () => { fold(); $('bell').focus(); });
$('alertDays').value = String(alertDays);
$('alertDays').addEventListener('change', e => { opened = 'manual'; alertDays = Number(e.target.value); localStorage.setItem(K_DAYS, e.target.value); render(); });

/* ---------- 헤드라인 띠: 한 건씩 보여주고, 글자가 넘치면 왼쪽으로 흘려 끝까지 보여줌 ---------- */
let news = [], newsId = '', newsSig = '', flow = null, held = false;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
function headline(x) {
  if (!hasDue(x)) return ' 중요한 일로 표시했습니다';
  const n = until(x.due);
  return n < 0 ? ` 마감이 ${-n}일 지났습니다` : n === 0 ? ' 오늘이 마감입니다' : n <= 14 ? ` 마감까지 ${n}일 남았습니다` : ` ${md(parse(x.due))} 마감입니다`;
}
const isUrgent = x => hasDue(x) && until(x.due) <= leadOf(x);
const isNews = x => !x.done && (x.imp || isUrgent(x)); // 뉴스바, 목록, 메인 카드가 같은 기준을 씀
const newsTag = x => !isUrgent(x) ? '중요' : until(x.due) < 0 ? '기한 지남' : '마감 임박';
// 뉴스바 화살표로 여는 목록: 날짜 · 라벨 · 내용이 이어지는 타임라인
function renderLog() {
  const late = news.filter(isUrgent).length;
  $('logSub').textContent = `마감 ${late}개, 중요 ${news.filter(x => x.imp).length}개`;
  $('logNone').hidden = news.length > 0;
  $('logList').replaceChildren(...news.map(x => h('li', { class: isUrgent(x) ? 'urgent' : '' },
    h('time', {}, x.due ? `${x.due.replaceAll('-', '.')} ${dow(parse(x.due))}` : '마감일 없음'),
    h('button', { type: 'button', title: '눌러서 수정', onclick: () => { $('log').close(); openEdit(x.id); } },
      h('span', { class: 'tk-tag' + (isUrgent(x) ? ' urgent' : '') }, newsTag(x)), x.imp && isUrgent(x) ? h('span', { class: 'tk-tag' }, '중요') : null,
      h('span', { class: 'log-text' }, h('b', {}, x.title), headline(x))))));
}
function renderTicker() {
  news = tasks().filter(isNews);
  if ($('log').open) renderLog();
  $('ticker').hidden = !news.length;
  const sig = JSON.stringify(news.map(x => [x.id, x.title, headline(x), x.imp]));
  if (sig === newsSig) return; // 내용이 같으면 흐르던 글자를 끊지 않음
  newsSig = sig;
  if (news.length) showNews(Math.max(0, news.findIndex(x => x.id === newsId))); else if (flow) flow.cancel();
}
function showNews(i) {
  const x = news[i]; newsId = x.id;
  const tail = headline(x);
  $('tkTag').textContent = newsTag(x);
  $('tkTag').classList.toggle('urgent', isUrgent(x));
  $('tkText').replaceChildren(h('b', {}, x.title), tail);
  $('tkCount').textContent = news.length > 1 ? `${i + 1}/${news.length}` : '';
  if (flow) flow.cancel();
  const over = calm.matches ? 0 : Math.max(0, $('tkText').scrollWidth - $('tkBox').clientWidth);
  $('tkBox').classList.toggle('over', over > 0);
  const move = over ? over + 24 : 0, wait = over ? 1800 : 5000, run = move / 50 * 1000, total = wait * 2 + run;
  const from = 'translateX(0)', to = `translateX(${-move}px)`;
  flow = $('tkText').animate([{ transform: from }, { transform: from, offset: wait / total }, { transform: to, offset: (wait + run) / total }, { transform: to }], { duration: total, fill: 'forwards' });
  flow.onfinish = () => { if (news.length) showNews((news.findIndex(n => n.id === newsId) + 1) % news.length); };
  if (held) flow.pause();
}
const hold = on => { held = on; if (flow) { if (on) flow.pause(); else flow.play(); } };
$('ticker').addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hold(true); });
$('ticker').addEventListener('pointerleave', () => { if (held) hold(false); });
$('tkMore').addEventListener('focus', () => { if ($('tkMore').matches(':focus-visible')) hold(true); });
$('tkMore').addEventListener('blur', () => { if (held) hold(false); });
$('tkMore').addEventListener('click', () => { renderLog(); $('log').showModal(); $('log').scrollTop = 0; });
$('log').addEventListener('click', e => { if (e.target === $('log')) $('log').close(); }); // 바깥을 눌러 닫기
const refit = () => { const i = news.findIndex(x => x.id === newsId); if (i >= 0) showNews(i); };
let tkWidth = 0;
new ResizeObserver(() => { const n = $('tkBox').clientWidth; if (n && Math.abs(n - tkWidth) > 4) { tkWidth = n; refit(); } }).observe($('ticker'));
document.fonts.ready.then(refit);
const stick = () => $('ticker').classList.toggle('stuck', window.scrollY > 4);
addEventListener('scroll', stick, { passive: true }); stick();

/* ---------- 펼침 메뉴 ---------- */
function setMenu(open) {
  const inside = $('nav').contains(document.activeElement);
  $('menu').classList.toggle('open', open);
  $('menuBtn').setAttribute('aria-expanded', String(open));
  if (!open && inside) $('menuBtn').focus({ preventScroll: true });
  $('nav').inert = !open;
}
const menuOpen = () => $('menu').classList.contains('open');
$('menuBtn').addEventListener('click', () => setMenu(!menuOpen()));
$('nav').addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
document.addEventListener('pointerdown', e => { if (menuOpen() && !$('menu').contains(e.target)) setMenu(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && menuOpen()) { setMenu(false); $('menuBtn').focus(); } });

/* ---------- 추가·수정 창 ---------- */
let editing = null;
function showForm(id, x) {
  const t = x.type === 'task';
  editing = id;
  $('editH').textContent = !id ? '할 일 추가' : t ? '할 일 수정' : '계획 수정';
  $('eTitleL').textContent = id ? '제목' : '무엇을 해야 하나요?';
  $('eSave').textContent = id ? '저장' : '추가';
  $('eDel').hidden = !id;
  for (const r of ['eDueRow', 'eNoteRow', 'eMarks']) $(r).hidden = !t;
  $('eTitle').value = x.title; $('eDue').value = x.due || ''; $('eNote').value = x.note || ''; $('eImp').checked = !!x.imp; setLead(x);
  drawChips(); $('edit').showModal(); if (!id) $('eTitle').focus();
}
function openEdit(id) { const x = items[id]; if (x && !x.gone) showForm(id, x); }
function openAdd(due = '') { showForm(null, { type: 'task', title: '', due }); }
// 마감 임박 표시: '' 기본, 숫자 며칠 전, 'custom' 직접 입력, 'off' 표시 안 함
const LEADS = [0, 1, 3, 7, 14];
let lead = '';
function setLead(x) {
  lead = x.quiet ? 'off' : x.lead == null ? '' : LEADS.includes(x.lead) ? x.lead : 'custom';
  $('eDays').value = lead === 'custom' ? x.lead : '';
}
function drawLeads() {
  const on = !$('eDueRow').hidden && !!$('eDue').value; // 마감일이 있을 때만 고를 수 있음
  $('eLeadRow').hidden = !on;
  $('eDaysRow').hidden = $('eDays').disabled = !on || lead !== 'custom';
  const opts = [['', `기본(${leadName(alertDays)})`], ...LEADS.map(n => [n, leadName(n)]), ['custom', '직접 입력'], ['off', '표시 안 함']];
  $('leads').replaceChildren(...opts.map(([v, n]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(lead === v), onclick: () => {
    lead = v; drawLeads(); if (v === 'custom') $('eDays').focus(); else $('leads').querySelector('[aria-pressed=true]').focus();
  } }, n)));
}
function leadFields() {
  if (!$('eDue').value) return { quiet: false, lead: null };
  const n = lead === 'custom' ? ($('eDays').value === '' ? null : Number($('eDays').value)) : lead;
  return { quiet: lead === 'off', lead: validLead(n) ? n : null };
}
function drawChips() {
  drawLeads();
  const t = today(), opts = [['오늘', iso(t)], ['내일', iso(plus(t, 1))], ['일주일 뒤', iso(plus(t, 7))], ['날짜 없음', '']];
  $('chips').replaceChildren(...opts.map(([n, v]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String($('eDue').value === v), onclick: () => { $('eDue').value = v; drawChips(); } }, n)));
}
$('eDue').addEventListener('input', drawChips);
$('addBtn').addEventListener('click', () => view === 'memo' ? openMemo(null) : openAdd());
$('editForm').addEventListener('submit', e => {
  e.preventDefault(); const title = $('eTitle').value.trim(); if (!title) return;
  const fields = { title, due: $('eDue').value, note: $('eNote').value.trim(), imp: $('eImp').checked, ...leadFields() };
  $('edit').close();
  if (!editing) { put(newId(), { type: 'task', ...fields, done: false, doneAt: 0, made: Date.now() }); return toast('할 일을 추가했습니다.'); }
  const x = items[editing];
  if (!x || x.gone) return toast('다른 기기에서 삭제된 항목입니다.');
  put(editing, x.type === 'task' ? fields : { title });
});
$('eDel').addEventListener('click', () => { $('edit').close(); if (items[editing] && !items[editing].gone) remove(editing); });
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));


/* ---------- 메모 창: 어떤 방법으로 닫아도 저장 ---------- */
let memoId = null, memoDrop = false;
function openMemo(id) {
  const m = id ? items[id] : { title: '', note: '' }; if (!m || m.gone) return;
  memoId = id; memoDrop = false;
  $('memoH').textContent = id ? '메모' : '새 메모'; $('mDel').hidden = !id;
  $('mTitle').value = m.title; $('mNote').value = m.note;
  $('memo').showModal(); $('mNote').focus(); $('mNote').setSelectionRange(m.note.length, m.note.length);
}
$('memo').addEventListener('close', () => {
  if (memoDrop) { if (items[memoId] && !items[memoId].gone) remove(memoId); return; }
  const title = $('mTitle').value.trim(), note = $('mNote').value.trimEnd(), old = memoId && items[memoId];
  if (!title && !note) { if (old && !old.gone) remove(memoId); return; }
  if (old && !old.gone && old.title === title && old.note === note) return;
  put(old && !old.gone ? memoId : newId(), { type: 'memo', title, note, done: false, made: old && old.made || Date.now() });
  toast('메모를 저장했습니다.');
});
$('memoForm').addEventListener('submit', e => { e.preventDefault(); $('memo').close(); });
$('mDel').addEventListener('click', () => { memoDrop = true; $('memo').close(); });

/* ---------- GitHub 동기화 ---------- */
let token = localStorage.getItem(K_TOKEN) || '', status = '', bad = false, busy = null, timer;
function setStatus(s, isBad = false) {
  status = s; bad = isBad; const b = $('syncBtn');
  b.textContent = token ? s || '동기화 대기' : 'GitHub 연결'; b.classList.toggle('bad', bad);
  $('setState').textContent = token ? s : '아직 연결되지 않았습니다. 지금 적은 내용은 이 브라우저에만 저장됩니다.';
  $('tokenForm').hidden = !!token; $('linked').hidden = !token;
}
class SyncError extends Error {}
async function call(path, opt = {}, tok = token) {
  let r;
  try { r = await fetch(API + path, { ...opt, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + tok, 'X-GitHub-Api-Version': '2022-11-28' } }); }
  catch { throw new SyncError('오프라인입니다. 연결되면 다시 저장합니다.'); }
  if (r.status === 401) throw new SyncError('토큰이 만료됐거나 올바르지 않습니다.');
  if (r.status === 403 || r.status === 429) throw new SyncError('토큰 권한이 부족하거나 요청 한도를 넘었습니다.');
  return r;
}
const enc = s => { let b = ''; for (const c of new TextEncoder().encode(s)) b += String.fromCharCode(c); return btoa(b); };
const dec = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));

async function checkRepo(tok) {
  const r = await call('', {}, tok);
  if (!r.ok) throw new SyncError('planner-data 저장소를 찾을 수 없습니다. 토큰에 이 저장소를 선택했는지 확인하세요.');
  if ((await r.json()).private !== true) throw new SyncError('planner-data 저장소가 공개 상태라 저장을 멈췄습니다. 비공개로 바꿔 주세요.');
}
async function syncOnce() {
  await checkRepo(token);
  for (let tries = 0; tries < 4; tries++) {
    const r = await call('/contents/' + FILE);
    let remote = {}, sha;
    if (r.ok) {
      const j = await r.json(); sha = j.sha;
      try { remote = JSON.parse(dec(j.content)).items; } catch { throw new SyncError('저장된 data.json을 읽을 수 없어 덮어쓰지 않고 멈췄습니다.'); }
      if (!remote || typeof remote !== 'object') throw new SyncError('저장된 data.json 형식이 달라 덮어쓰지 않고 멈췄습니다.');
      remote = clean(remote);
    } else if (r.status !== 404) throw new SyncError(`GitHub 오류 (${r.status})`);
    const merged = merge(items, remote);
    if (canon(merged) !== canon(items)) { items = merged; store(); renderRemote(); }
    if (sha && canon(items) === canon(remote)) return;
    const sent = rev;
    const w = await call('/contents/' + FILE, { method: 'PUT', body: JSON.stringify({ message: '플래너 업데이트', content: enc(JSON.stringify({ version: 1, items }, null, 1)), sha }) });
    if (w.ok) { if (rev === sent) return; continue; }
    if (w.status === 404) throw new SyncError('토큰에 Contents 쓰기 권한이 없습니다.');
    if (w.status !== 409 && w.status !== 422) throw new SyncError(`GitHub 저장 오류 (${w.status})`);
    await new Promise(ok => setTimeout(ok, 400 * (tries + 1)));
  }
  syncSoon();
}
function sync() {
  if (!token) return Promise.resolve();
  if (busy) return busy;
  clearTimeout(timer); setStatus('동기화 중…');
  const start = rev;
  busy = syncOnce().then(() => { const n = new Date(); setStatus(`${pad(n.getHours())}:${pad(n.getMinutes())} 동기화됨`); })
    .catch(e => setStatus(e instanceof SyncError ? e.message : '동기화하지 못했습니다.', true))
    .finally(() => { busy = null; if (rev !== start && !bad) syncSoon(); });
  return busy;
}
function syncSoon() { if (!token) return; clearTimeout(timer); timer = setTimeout(sync, 1500); }

function openSettings() { setStatus(status, bad); $('settings').showModal(); }
$('syncBtn').addEventListener('click', openSettings);
$('tokenForm').addEventListener('submit', async e => {
  e.preventDefault(); const t = $('token').value.trim(), btn = e.submitter; if (!t) return;
  $('tokenErr').textContent = ''; if (btn) btn.disabled = true;
  try { await checkRepo(t); token = t; localStorage.setItem(K_TOKEN, t); $('token').value = ''; await sync(); if (!bad) $('settings').close(); }
  catch (x) { $('tokenErr').textContent = x instanceof SyncError ? x.message : '연결하지 못했습니다. 토큰을 다시 확인하세요.'; }
  finally { if (btn) btn.disabled = false; }
});
$('syncNow').addEventListener('click', sync);
function unlink() { clearTimeout(timer); token = ''; localStorage.removeItem(K_TOKEN); setStatus(''); }
$('unlink').addEventListener('click', unlink);
$('wipe').addEventListener('click', async () => {
  if (!confirm('이 브라우저의 일정과 토큰을 지웁니다. 동기화하지 않은 내용은 복구할 수 없습니다. 계속할까요?')) return;
  if (busy) await busy;
  unlink(); items = {}; localStorage.removeItem(K_ITEMS); localStorage.removeItem(K_FOLD); render(); $('settings').close();
});
$('export').addEventListener('click', () => {
  const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ version: 1, items }, null, 1)], { type: 'application/json' })), download: `planner-${iso(today())}.json` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('import').addEventListener('click', () => $('importFile').click());
$('importFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const raw = JSON.parse(await f.text()).items; if (!raw) throw 0;
    items = merge(items, clean(raw)); rev++; store(); render(); syncSoon(); $('settings').close(); toast('백업을 가져왔습니다.');
  } catch { $('settings').close(); toast('플래너 백업 파일이 아닙니다.'); }
});

/* ---------- 시작 ---------- */
addEventListener('hashchange', route);
addEventListener('online', sync);
addEventListener('storage', e => {
  if (e.key === K_ITEMS && e.newValue) { items = merge(items, load()); renderRemote(); }
  if (e.key === K_THEME) applyTheme(e.newValue);
  if (e.key === K_TOKEN) { token = e.newValue || ''; setStatus(''); }
});
let shownDay = iso(today());
function wake() {
  if (document.visibilityState !== 'visible') return;
  if (iso(today()) !== shownDay) { shownDay = iso(today()); cursor = today(); renderRemote(); }
  sync();
}
document.addEventListener('visibilitychange', wake);
setInterval(wake, 5 * 60e3);
setStatus(''); route(); sync();
