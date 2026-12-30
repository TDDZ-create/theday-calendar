// Theday 本地状态持久化、倒数进度/生日/纪念日计算、旧日纸匣、本地备份与 Android 原生桥接

import { addDays, diffDays, getDateInfo, parseDateKey, toDateKey } from './lunar.js';
import { getQuoteForDate } from './quotes.js';

const STORAGE_KEY = 'theday_state_v1';

function uid() {
  return 'ev_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
}

export function getTodayKey() {
  return toDateKey(new Date());
}

function makeSafeDate(yr, mo, da) {
  const maxDay = new Date(yr, mo, 0).getDate();
  return toDateKey(new Date(yr, mo - 1, Math.min(da, maxDay)));
}

function createDefaultState() {
  const today = getTodayKey();
  const yesterday = addDays(today, -1);
  const nextYear = new Date().getFullYear() + 1;
  return {
    theme: 'ivory',
    soundOn: true,
    hapticsOn: true,
    reminderOn: false,
    reminderTime: '08:00',
    realCurrentDate: yesterday,
    tornHistory: [],
    notes: {},
    events: [
      {
        id: 'ev_newyear',
        title: `${nextYear} 新年`,
        date: `${nextYear}-01-01`,
        startDate: `${nextYear - 1}-01-01`,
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

// 计算某事件在指定展示日期（viewDateKey）的显示文案、数值、进度条与仪式触发标记
export function computeEventForDate(ev, viewDateKey) {
  if (!ev || !ev.date) return null;
  const viewDt = parseDateKey(viewDateKey);

  // 1. 纪念日（正数）
  if (ev.kind === 'anniversary') {
    const delta = diffDays(ev.date, viewDateKey);
    if (delta >= 0) {
      const nthDay = delta + 1;
      const nextHundred = Math.ceil(nthDay / 100) * 100;
      const toNextHundred = nextHundred === nthDay ? 100 : (nextHundred - nthDay);
      const [sy, sm, sd] = ev.date.split('-').map(Number);
      const isSameMonthDay = (viewDt.getMonth() + 1 === sm) && (viewDt.getDate() === sd);
      const fullYears = isSameMonthDay ? (viewDt.getFullYear() - sy) : 0;
      const isHundred = nthDay >= 100 && nthDay % 100 === 0;
      const isAnniversaryDay = delta === 0 || fullYears >= 1 || isHundred;

      let milestoneLabel = '';
      if (fullYears >= 1) milestoneLabel = `${fullYears} 周年`;
      else if (isHundred) milestoneLabel = `第 ${nthDay} 天`;
      else if (delta === 0) milestoneLabel = '起始纪念日';

      return {
        id: ev.id,
        kind: 'anniversary',
        title: ev.title,
        prefix: `${ev.title} · 第`,
        num: String(nthDay),
        unit: '天',
        shortTitle: ev.title.slice(0, 5),
        shortVal: `${nthDay}天`,
        subHint: fullYears >= 1
          ? `今天满 ${fullYears} 周年！`
          : `距第 ${nextHundred} 天还有 ${toNextHundred} 天`,
        progress: null,
        progressPct: null,
        isToday: delta === 0,
        isMilestone: isAnniversaryDay,
        milestoneLabel,
        years: fullYears,
        nthDay,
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
      progress: null,
      progressPct: null,
      isToday: false,
      isMilestone: false,
      milestoneLabel: '',
      years: 0,
      nthDay: 0,
    };
  }

  // 2. 生日（自动每年循环 + 进度条 + 年龄/序数）
  if (ev.kind === 'birthday') {
    const [by, bm, bd] = ev.date.split('-').map(Number);
    let targetYear = viewDt.getFullYear();
    let targetKey = makeSafeDate(targetYear, bm, bd);
    if (diffDays(viewDateKey, targetKey) < 0) {
      targetYear += 1;
      targetKey = makeSafeDate(targetYear, bm, bd);
    }
    const prevKey = makeSafeDate(targetYear - 1, bm, bd);
    const totalSpan = Math.max(1, diffDays(prevKey, targetKey));
    const rem = diffDays(viewDateKey, targetKey);
    const elapsed = Math.max(0, totalSpan - rem);
    const progress = rem === 0 ? 1 : Math.max(0, Math.min(1, elapsed / totalSpan));
    const pct = Math.round(progress * 100);
    const age = targetYear > by ? (targetYear - by) : 0;

    if (rem === 0) {
      return {
        id: ev.id,
        kind: 'birthday',
        title: ev.title,
        prefix: ev.title,
        num: '今天',
        unit: '🎂',
        shortTitle: ev.title.slice(0, 5),
        shortVal: '生日',
        subHint: age > 0 ? `今天满 ${age} 岁，生辰快乐！` : '生辰快乐！',
        progress: 1,
        progressPct: 100,
        isToday: true,
        isMilestone: true,
        age,
      };
    }
    return {
      id: ev.id,
      kind: 'birthday',
      title: ev.title,
      prefix: `距离 ${ev.title}`,
      num: String(rem),
      unit: '天',
      shortTitle: `距${ev.title}`.slice(0, 5),
      shortVal: `${rem}天`,
      subHint: `${targetKey} · 年度进度 ${pct}%`,
      progress,
      progressPct: pct,
      isToday: false,
      isMilestone: false,
      age,
    };
  }

  // 3. 倒数日（支持每年循环 + 2px 极细进度条）
  let targetKey = ev.date;
  let startKey = ev.startDate || toDateKey(new Date(ev.createdAt || Date.now()));
  if (ev.repeatYearly) {
    const [, mm, dd] = ev.date.split('-').map(Number);
    let candidateYear = viewDt.getFullYear();
    let cand = makeSafeDate(candidateYear, mm, dd);
    if (diffDays(viewDateKey, cand) < 0) {
      candidateYear += 1;
      cand = makeSafeDate(candidateYear, mm, dd);
    }
    targetKey = cand;
    startKey = makeSafeDate(candidateYear - 1, mm, dd);
  }

  const rem = diffDays(viewDateKey, targetKey);
  const totalSpan = diffDays(startKey, targetKey);
  let progress = null;
  let progressPct = null;
  if (totalSpan > 0) {
    const elapsed = diffDays(startKey, viewDateKey);
    progress = rem <= 0 ? 1 : Math.max(0.02, Math.min(1, elapsed / totalSpan));
    progressPct = Math.round(progress * 100);
  }

  if (rem > 0) {
    const pctText = progressPct !== null ? ` · 已走过 ${progressPct}%` : '';
    return {
      id: ev.id,
      kind: 'countdown',
      title: ev.title,
      prefix: `距离 ${ev.title}`,
      num: String(rem),
      unit: '天',
      shortTitle: `距${ev.title}`.slice(0, 5),
      shortVal: `${rem}天`,
      subHint: (ev.repeatYearly ? `每年重复 · ${targetKey}` : `目标日 ${targetKey}`) + pctText,
      progress,
      progressPct,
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
      progress: 1,
      progressPct: 100,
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
    progress: 1,
    progressPct: 100,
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
  const kind = payload.kind || 'countdown';
  const defaultStart = payload.startDate || getTodayKey();
  if (payload.id) {
    const idx = events.findIndex(e => e.id === payload.id);
    if (idx >= 0) {
      events[idx] = {
        ...events[idx],
        ...payload,
        kind,
        repeatYearly: kind === 'birthday' ? true : (kind === 'countdown' ? Boolean(payload.repeatYearly) : false),
        startDate: payload.startDate || events[idx].startDate || defaultStart,
      };
    }
  } else {
    events.unshift({
      id: uid(),
      title: payload.title.trim(),
      date: payload.date,
      startDate: defaultStart,
      kind,
      repeatYearly: kind === 'birthday' ? true : (kind === 'countdown' ? Boolean(payload.repeatYearly) : false),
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

// 本地 JSON 备份导出与恢复校验
export function buildBackupJson(state) {
  const payload = {
    app: 'Theday',
    schema: 1,
    exportedAt: new Date().toISOString(),
    data: {
      theme: state.theme,
      soundOn: state.soundOn,
      hapticsOn: state.hapticsOn,
      reminderOn: Boolean(state.reminderOn),
      reminderTime: state.reminderTime || '08:00',
      realCurrentDate: state.realCurrentDate,
      tornHistory: state.tornHistory,
      notes: state.notes,
      events: state.events,
      customMirrorPrefix: state.customMirrorPrefix || '',
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function applyBackupJson(state, jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(String(jsonText || '').trim());
  } catch (_) {
    return { ok: false, error: '备份内容不是有效的 JSON 格式' };
  }
  const src = (parsed && parsed.app === 'Theday' && parsed.data) ? parsed.data : parsed;
  if (!src || !Array.isArray(src.events) || typeof src.notes !== 'object') {
    return { ok: false, error: '未识别到有效的 Theday 备份数据' };
  }
  if (['ivory', 'mist', 'charcoal'].includes(src.theme)) state.theme = src.theme;
  if (typeof src.soundOn === 'boolean') state.soundOn = src.soundOn;
  if (typeof src.hapticsOn === 'boolean') state.hapticsOn = src.hapticsOn;
  if (typeof src.reminderOn === 'boolean') state.reminderOn = src.reminderOn;
  if (typeof src.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(src.reminderTime)) {
    state.reminderTime = src.reminderTime;
  }
  if (typeof src.realCurrentDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(src.realCurrentDate)) {
    state.realCurrentDate = src.realCurrentDate;
  }
  state.events = src.events;
  state.notes = src.notes || {};
  state.tornHistory = Array.isArray(src.tornHistory) ? src.tornHistory : [];
  if (typeof src.customMirrorPrefix === 'string') state.customMirrorPrefix = src.customMirrorPrefix;

  saveState(state);
  return {
    ok: true,
    summary: `已恢复 ${state.events.length} 个事件、${state.tornHistory.length} 页纸匣记录与 ${Object.keys(state.notes).length} 条小记`,
  };
}

// 同步当前数据至 Android 原生桌面小组件（原生层实时计算今天日期、农历、倒数日与待撕页数）
export function syncAndroidWidget(state, activeEventId) {
  try {
    const cap = window.Capacitor;
    const plugin = cap && cap.Plugins && cap.Plugins.ThedayWidget;
    if (!plugin || typeof plugin.syncWidget !== 'function') return;

    const todayKey = getTodayKey();
    const quote = getQuoteForDate(todayKey);
    const evObj = state.events.find(e => e.id === activeEventId) || getPinnedEvent(state);

    plugin.syncWidget({
      theme: state.theme || 'ivory',
      realCurrentDate: state.realCurrentDate || todayKey,
      pinnedTitle: evObj ? evObj.title : '',
      pinnedDate: evObj ? evObj.date : '',
      pinnedKind: evObj ? (evObj.kind || 'countdown') : 'countdown',
      pinnedRepeatYearly: Boolean(evObj && (evObj.repeatYearly || evObj.kind === 'birthday')),
      quote: `「${quote.text}」— ${quote.author}`,
    });
  } catch (_) {}
}

// 同步每日轻提醒到 Android 原生 AlarmManager
export async function syncAndroidReminder(state) {
  try {
    const cap = window.Capacitor;
    const plugin = cap && cap.Plugins && cap.Plugins.DailyReminder;
    if (!plugin || typeof plugin.configure !== 'function') {
      return { ok: true, native: false };
    }
    const [hh, mm] = String(state.reminderTime || '08:00').split(':').map(n => parseInt(n, 10) || 0);
    const res = await plugin.configure({
      enabled: Boolean(state.reminderOn),
      hour: hh,
      minute: mm,
    });
    return { ok: true, native: true, result: res };
  } catch (err) {
    return { ok: false, native: true, error: err && err.message ? err.message : String(err) };
  }
}
