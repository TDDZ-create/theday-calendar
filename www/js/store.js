// Theday 本地状态持久化、倒数/纪念日计算、旧日纸匣与原生桌面小组件同步

import { addDays, diffDays, getDateInfo, parseDateKey, toDateKey } from './lunar.js';
import { getQuoteForDate } from './quotes.js';

const STORAGE_KEY = 'theday_state_v1';

function uid() {
  return 'ev_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
}

export function getTodayKey() {
  return toDateKey(new Date());
}

function createDefaultState() {
  const today = getTodayKey();
  const yesterday = addDays(today, -1);
  const nextYear = new Date().getFullYear() + 1;
  return {
    theme: 'ivory', // ivory | mist | charcoal
    soundOn: true,
    hapticsOn: true,
    // 真实时间仪式感：首次打开停在昨天，第一下就能真实撕下昨天进入今天！
    realCurrentDate: yesterday,
    tornHistory: [], // [{ date, tornAt }]
    notes: {},       // { 'YYYY-MM-DD': '一句当日小记' }
    events: [
      {
        id: 'ev_newyear',
        title: `${nextYear} 新年`,
        date: `${nextYear}-01-01`,
        kind: 'countdown',
        repeatYearly: true,
        pinned: true,
        createdAt: Date.now(),
      },
      {
        id: 'ev_start',
        title: '开始用 Theday',
        date: today,
        kind: 'anniversary',
        repeatYearly: false,
        pinned: false,
        createdAt: Date.now() + 1,
      },
    ],
    customMirrorPrefix: '',
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const def = createDefaultState();
      saveState(def);
      return def;
    }
    const parsed = JSON.parse(raw);
    const def = createDefaultState();
    const state = {
      ...def,
      ...parsed,
      notes: parsed.notes || {},
      tornHistory: Array.isArray(parsed.tornHistory) ? parsed.tornHistory : [],
      events: Array.isArray(parsed.events) ? parsed.events : def.events,
    };
    // 防止系统时钟大幅回拨导致 realCurrentDate 跑到遥远未来
    const today = getTodayKey();
    if (diffDays(today, state.realCurrentDate) > 0) {
      state.realCurrentDate = today;
    }
    return state;
  } catch (_) {
    return createDefaultState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (_) {}
}

export function getPendingTearCount(state) {
  const today = getTodayKey();
  return Math.max(0, diffDays(state.realCurrentDate, today));
}

// 计算某事件在指定展示日期（viewDateKey）的显示文案与数值
export function computeEventForDate(ev, viewDateKey) {
  if (!ev || !ev.date) return null;
  const viewDt = parseDateKey(viewDateKey);

  if (ev.kind === 'anniversary') {
    const delta = diffDays(ev.date, viewDateKey);
    if (delta >= 0) {
      const nthDay = delta + 1;
      const nextHundred = Math.ceil(nthDay / 100) * 100;
      const toNextHundred = nextHundred === nthDay ? 100 : (nextHundred - nthDay);
      return {
        id: ev.id,
        kind: 'anniversary',
        title: ev.title,
        prefix: `${ev.title} · 第`,
        num: String(nthDay),
        unit: '天',
        shortTitle: ev.title.slice(0, 5),
        shortVal: `${nthDay}天`,
        subHint: `距第 ${nextHundred} 天还有 ${toNextHundred} 天`,
        isToday: delta === 0,
        isMilestone: nthDay > 1 && (nthDay % 100 === 0 || nthDay % 365 === 0),
      };
    }
    const rem = -delta;
    return {
      id: ev.id,
      kind: 'anniversary',
      title: ev.title,
      prefix: `距离 ${ev.title}`,
      num: String(rem),
      unit: '天',
      shortTitle: ev.title.slice(0, 5),
      shortVal: `${rem}天`,
      subHint: `起始日 ${ev.date}`,
      isToday: false,
      isMilestone: false,
    };
  }

  // countdown 模式（支持每年重复）
  let targetKey = ev.date;
  if (ev.repeatYearly) {
    const [, mm, dd] = ev.date.split('-').map(Number);
    let candidateYear = viewDt.getFullYear();
    const makeSafeDate = (yr, mo, da) => {
      const maxDay = new Date(yr, mo, 0).getDate();
      return toDateKey(new Date(yr, mo - 1, Math.min(da, maxDay)));
    };
    let cand = makeSafeDate(candidateYear, mm, dd);
    if (diffDays(viewDateKey, cand) < 0) {
      cand = makeSafeDate(candidateYear + 1, mm, dd);
    }
    targetKey = cand;
  }

  const rem = diffDays(viewDateKey, targetKey);
  if (rem > 0) {
    return {
      id: ev.id,
      kind: 'countdown',
      title: ev.title,
      prefix: `距离 ${ev.title}`,
      num: String(rem),
      unit: '天',
      shortTitle: `距${ev.title}`.slice(0, 5),
      shortVal: `${rem}天`,
      subHint: ev.repeatYearly ? `每年重复 · 目标 ${targetKey}` : `目标日 ${targetKey}`,
      isToday: false,
      isMilestone: false,
    };
  }
  if (rem === 0) {
    return {
      id: ev.id,
      kind: 'countdown',
      title: ev.title,
      prefix: ev.title,
      num: '今天',
      unit: '✦',
      shortTitle: ev.title.slice(0, 5),
      shortVal: '今天',
      subHint: '就是今天！',
      isToday: true,
      isMilestone: true,
    };
  }
  const passed = -rem;
  return {
    id: ev.id,
    kind: 'countdown',
    title: ev.title,
    prefix: `${ev.title} 已过`,
    num: String(passed),
    unit: '天',
    shortTitle: ev.title.slice(0, 5),
    shortVal: `+${passed}天`,
    subHint: `目标日 ${targetKey}`,
    isToday: false,
    isMilestone: false,
  };
}

export function getPinnedEvent(state) {
  if (!state.events || state.events.length === 0) return null;
  return state.events.find(e => e.pinned) || state.events[0];
}

export function addOrUpdateEvent(state, payload) {
  const events = [...state.events];
  if (payload.pinned) {
    for (const e of events) e.pinned = false;
  }
  if (payload.id) {
    const idx = events.findIndex(e => e.id === payload.id);
    if (idx >= 0) {
      events[idx] = { ...events[idx], ...payload };
    }
  } else {
    events.unshift({
      id: uid(),
      title: payload.title.trim(),
      date: payload.date,
      kind: payload.kind || 'countdown',
      repeatYearly: Boolean(payload.repeatYearly),
      pinned: payload.pinned ?? (events.length === 0),
      createdAt: Date.now(),
    });
  }
  if (events.length > 0 && !events.some(e => e.pinned)) {
    events[0].pinned = true;
  }
  state.events = events;
  saveState(state);
}

export function deleteEvent(state, id) {
  state.events = state.events.filter(e => e.id !== id);
  if (state.events.length > 0 && !state.events.some(e => e.pinned)) {
    state.events[0].pinned = true;
  }
  saveState(state);
}

export function pinEvent(state, id) {
  for (const e of state.events) {
    e.pinned = (e.id === id);
  }
  saveState(state);
}

export function recordTornPage(state, dateKey) {
  const exists = state.tornHistory.some(item => item.date === dateKey);
  if (!exists) {
    state.tornHistory.unshift({ date: dateKey, tornAt: Date.now() });
    if (state.tornHistory.length > 400) {
      state.tornHistory = state.tornHistory.slice(0, 400);
    }
  }
  state.realCurrentDate = addDays(dateKey, 1);
  saveState(state);
}

export function saveNote(state, dateKey, text) {
  const clean = (text || '').trim();
  if (clean) {
    state.notes[dateKey] = clean;
  } else {
    delete state.notes[dateKey];
  }
  saveState(state);
}

// 同步当前展示数据至 Android 原生桌面小组件（2×2 与 4×2）
export function syncAndroidWidget(state, activeEventId) {
  try {
    const cap = window.Capacitor;
    const plugin = cap && cap.Plugins && cap.Plugins.ThedayWidget;
    if (!plugin || typeof plugin.syncWidget !== 'function') return;

    const todayKey = getTodayKey();
    const displayKey = state.realCurrentDate || todayKey;
    const info = getDateInfo(displayKey);
    const quote = getQuoteForDate(displayKey);
    const pending = getPendingTearCount(state);

    let evObj = state.events.find(e => e.id === activeEventId) || getPinnedEvent(state);
    const ev = evObj ? computeEventForDate(evObj, displayKey) : null;

    plugin.syncWidget({
      theme: state.theme || 'ivory',
      dateKey: displayKey,
      year: String(info.year),
      month: `${info.month}月`,
      monthEn: info.monthEn,
      day: info.dayStr,
      weekday: info.weekdayShort,
      weekdayFull: info.weekdayFull,
      lunar: info.lunarFull || '',
      festival: info.festival || '',
      pendingCount: pending,
      eventPrefix: ev ? ev.prefix : '点击添加倒数日',
      eventNum: ev ? ev.num : '',
      eventUnit: ev ? ev.unit : '',
      eventShortTitle: ev ? ev.shortTitle : 'Theday',
      eventShortVal: ev ? ev.shortVal : (pending > 0 ? '待撕' : '今日'),
      quote: `「${quote.text}」— ${quote.author}`,
    });
  } catch (_) {}
}
