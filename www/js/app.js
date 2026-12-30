// Theday 主应用逻辑：真·连续物理手撕引擎 + 2A 真实日期仪式感 + 倒数/纪念日 + 旧日纸匣 + 镜像直连更新

import { addDays, diffDays, getDateInfo } from './lunar.js';
import { getQuoteForDate } from './quotes.js';
import {
  addOrUpdateEvent,
  computeEventForDate,
  deleteEvent,
  getPendingTearCount,
  getPinnedEvent,
  getTodayKey,
  loadState,
  pinEvent,
  recordTornPage,
  saveNote,
  saveState,
  syncAndroidWidget,
} from './store.js';
import { soundEngine } from './audio.js';
import { checkMirrorUpdate, getAppVersion, startInAppMirrorInstall } from './updater.js';

const THEME_META_COLOR = {
  ivory: '#ECE7DE',
  mist: '#E2E6EC',
  charcoal: '#0E0F12',
};

const state = loadState();
let freeTearMode = false;
let viewDateKey = state.realCurrentDate;
let activeEventIndex = 0;
let pendingUpdateInfo = null;

// =========================================================
// 工具函数
// =========================================================
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

// =========================================================
// 轻量级礼花粒子（仅在跨年 / 倒数日当天 / 整百纪念日点亮仪式感）
// =========================================================
const confettiCanvas = document.getElementById('confettiCanvas');
const confettiCtx = confettiCanvas.getContext('2d');
let confettiParticles = [];
let confettiRaf = 0;

function launchConfetti() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  confettiCanvas.width = window.innerWidth * dpr;
  confettiCanvas.height = window.innerHeight * dpr;
  confettiCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = ['#C2412D', '#D97706', '#2563EB', '#10B981', '#E07A5F', '#F59E0B'];
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight * 0.34;
  confettiParticles = [];
  for (let i = 0; i < 42; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
    const speed = 220 + Math.random() * 340;
    confettiParticles.push({
      x: cx + (Math.random() - 0.5) * 40,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 80,
      size: 5 + Math.random() * 5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 10,
      color: colors[i % colors.length],
      life: 1,
    });
  }
  if (!confettiRaf) {
    let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.034, (now - last) / 1000);
      last = now;
      confettiCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      let alive = false;
      for (const p of confettiParticles) {
        if (p.life <= 0) continue;
        alive = true;
        p.vy += 880 * dt;
        p.vx *= Math.pow(0.5, dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        p.life -= dt * 0.72;
        confettiCtx.save();
        confettiCtx.globalAlpha = Math.max(0, p.life);
        confettiCtx.translate(p.x, p.y);
        confettiCtx.rotate(p.rot);
        confettiCtx.fillStyle = p.color;
        confettiCtx.fillRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
        confettiCtx.restore();
      }
      if (alive) {
        confettiRaf = requestAnimationFrame(tick);
      } else {
        confettiRaf = 0;
        confettiCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    };
    confettiRaf = requestAnimationFrame(tick);
  }
}

// =========================================================
// 主题与日历纸页渲染
// =========================================================
function getActiveEventObj() {
  if (!state.events || state.events.length === 0) return null;
  if (activeEventIndex >= state.events.length) activeEventIndex = 0;
  return state.events[activeEventIndex];
}

function selectPinnedEventIndex() {
  const pinned = getPinnedEvent(state);
  if (!pinned) {
    activeEventIndex = 0;
    return;
  }
  const idx = state.events.findIndex(e => e.id === pinned.id);
  activeEventIndex = idx >= 0 ? idx : 0;
}

function applyTheme(themeKey) {
  const valid = ['ivory', 'mist', 'charcoal'].includes(themeKey) ? themeKey : 'ivory';
  state.theme = valid;
  document.documentElement.setAttribute('data-theme', valid);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', THEME_META_COLOR[valid]);

  // 更新设置中的苹果分段滑块
  const idx = ['ivory', 'mist', 'charcoal'].indexOf(valid);
  const thumb = document.getElementById('themeThumb');
  if (thumb) thumb.style.transform = `translateX(${idx * 100}%)`;
  document.querySelectorAll('#themeSeg .seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.paperTheme === valid);
  });
}

function buildSheetHTML(dateKey, isTop) {
  const info = getDateInfo(dateKey);
  const quote = getQuoteForDate(dateKey);
  const userNote = state.notes[dateKey] || '';
  const evObj = getActiveEventObj();
  const ev = evObj ? computeEventForDate(evObj, dateKey) : null;
  const todayKey = getTodayKey();
  const isRealToday = dateKey === todayKey;

  const badgeHtml = info.festival
    ? `<span class="day-badge">${esc(info.festival)}</span>`
    : (isRealToday
      ? `<span class="day-badge">今日</span>`
      : `<span class="day-serial tabular-nums">NO.${String(info.dayOfYear).padStart(3, '0')} / ${info.totalDaysInYear}</span>`);

  const eventHtml = ev
    ? `
      <button type="button" class="event-card" data-role="cycle-event">
        <div class="event-left">
          <span class="event-dot"></span>
          <span class="event-prefix">${esc(ev.prefix)}</span>
        </div>
        <div class="event-right">
          <span class="event-num tabular-nums">${esc(ev.num)}</span>
          <span class="event-unit">${esc(ev.unit)}</span>
        </div>
      </button>
    `
    : `
      <button type="button" class="event-card" data-role="open-events">
        <div class="event-left">
          <span class="event-dot"></span>
          <span class="event-prefix">点击添加一个倒数日或纪念日</span>
        </div>
        <div class="event-right">
          <span class="event-unit">+ 新建</span>
        </div>
      </button>
    `;

  const quoteMain = userNote ? userNote : `「${quote.text}」`;
  const quoteAuthor = userNote ? '当日小记 · 点此编辑' : `— ${quote.author}`;

  return `
    <div>
      <div class="perf-track">
        <div class="perf-dots"></div>
        ${isTop ? '<div id="ripGapBar" class="rip-gap-bar"></div>' : ''}
      </div>
      <div class="sheet-meta-row">
        <span class="sheet-ym tabular-nums">${info.year} · ${info.monthEn}</span>
        <span class="sheet-lunar">${info.weekdayFull} · ${info.lunarFull}</span>
      </div>
    </div>

    <div class="sheet-hero">
      <div class="day-number tabular-nums ${info.isWeekend ? 'weekend' : ''}">${info.dayStr}</div>
      <div class="day-sub-row">
        ${badgeHtml}
      </div>
    </div>

    <div class="sheet-bottom">
      ${eventHtml}
      <div class="quote-block" data-role="open-note">
        <p class="quote-text">${esc(quoteMain)}</p>
        <div class="quote-footer">
          <span class="${userNote ? 'note-indicator' : ''}">${userNote ? '✦ 私人小记' : '点此写一句当日小记'}</span>
          <span>${esc(quoteAuthor)}</span>
        </div>
      </div>
    </div>
    <div class="corner-curl"></div>
  `;
}

function renderAll() {
  const activeEl = document.getElementById('activeSheet');
  const nextEl = document.getElementById('nextSheet');
  const nextDateKey = addDays(viewDateKey, 1);

  activeEl.innerHTML = buildSheetHTML(viewDateKey, true);
  nextEl.innerHTML = buildSheetHTML(nextDateKey, false);

  // 纸页内交互（不触发撕页拖拽）
  const evBtn = activeEl.querySelector('[data-role="cycle-event"]');
  if (evBtn) {
    evBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    evBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      soundEngine.playUiTick();
      if (state.events.length > 1) {
        activeEventIndex = (activeEventIndex + 1) % state.events.length;
        renderAll();
      } else {
        openModal('eventsModal');
      }
    });
  }
  const openEvBtn = activeEl.querySelector('[data-role="open-events"]');
  if (openEvBtn) {
    openEvBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    openEvBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      soundEngine.playUiTick();
      openModal('eventsModal');
    });
  }
  const noteBlock = activeEl.querySelector('[data-role="open-note"]');
  if (noteBlock) {
    noteBlock.addEventListener('pointerdown', (e) => e.stopPropagation());
    noteBlock.addEventListener('click', (e) => {
      e.stopPropagation();
      soundEngine.playUiTick();
      openNoteEditor(viewDateKey);
    });
  }

  // 顶部与底部状态同步
  const pending = getPendingTearCount(state);
  const statusDot = document.getElementById('statusDot');
  const pendingChip = document.getElementById('pendingChip');
  const freeBtn = document.getElementById('freeModeBtn');
  const freeText = document.getElementById('freeModeText');
  const tearBtn = document.getElementById('tearBtn');
  const tearBtnText = document.getElementById('tearBtnText');

  statusDot.classList.toggle('free', freeTearMode);
  freeBtn.classList.toggle('active-mode', freeTearMode);
  freeText.textContent = freeTearMode ? '试撕中' : '试撕';

  if (freeTearMode) {
    pendingChip.classList.add('hidden');
    tearBtn.classList.remove('settled');
    tearBtnText.textContent = '撕下一页';
  } else if (pending > 0) {
    pendingChip.classList.remove('hidden');
    pendingChip.textContent = `待撕 ${pending}`;
    tearBtn.classList.remove('settled');
    tearBtnText.textContent = pending === 1 ? '撕下进入今日' : `撕下这一页 (${pending})`;
  } else {
    pendingChip.classList.add('hidden');
    tearBtn.classList.add('settled');
    tearBtnText.textContent = '今日已就绪';
  }

  document.getElementById('tornCountBadge').textContent = String(state.tornHistory.length);
  syncAndroidWidget(state, getActiveEventObj()?.id);
}

// =========================================================
// 真·连续物理手撕引擎（拖拽实时撕裂锯齿 -> 脱离1:1跟手 -> 无缝惯性飘落）
// =========================================================
const activeEl = document.getElementById('activeSheet');
const underShadow = document.getElementById('underShadow');
const ripMeter = document.getElementById('ripMeter');

const phys = {
  state: 'idle', // idle | dragging | springBack | autoRip | falling
  tx: 0, ty: 0, rot: 0, skewX: 0, opacity: 1,
  vx: 0, vy: 0, vrot: 0,
  rip: 0,
  lastTickRip: 0,
  detached: false,
  pointerId: null,
  startX: 0, startY: 0,
  lastX: 0, lastY: 0, lastTime: 0,
  detachOffsetX: 0, detachOffsetY: 0,
  moved: false,
  flutterPhase: 0,
};

let rafId = 0;
let lastFrameTs = 0;

function applySheetTransform() {
  activeEl.style.transform = `translate3d(${phys.tx.toFixed(1)}px, ${phys.ty.toFixed(1)}px, 0) rotate(${phys.rot.toFixed(2)}deg) skewX(${phys.skewX.toFixed(2)}deg)`;
  activeEl.style.opacity = phys.opacity.toFixed(3);
  const reveal = Math.min(1, Math.max(phys.rip, Math.hypot(phys.tx, phys.ty) / 260));
  underShadow.style.opacity = String(Math.max(0, 0.55 * (1 - reveal * 0.95)));

  const gapBar = document.getElementById('ripGapBar');
  if (gapBar) gapBar.style.width = (Math.min(1, phys.rip) * 100).toFixed(1) + '%';

  if (phys.state === 'dragging' && !phys.detached && phys.rip > 0.04) {
    ripMeter.textContent = `${Math.round(phys.rip * 100)}%`;
  } else if (phys.state === 'dragging' && phys.detached) {
    ripMeter.textContent = '已撕断';
  } else {
    ripMeter.textContent = '';
  }
}

function resetPhysicsToIdle() {
  phys.state = 'idle';
  phys.tx = 0; phys.ty = 0; phys.rot = 0; phys.skewX = 0; phys.opacity = 1;
  phys.vx = 0; phys.vy = 0; phys.vrot = 0;
  phys.rip = 0; phys.lastTickRip = 0; phys.detached = false;
  phys.pointerId = null; phys.moved = false;
  applySheetTransform();
}

function canTearCurrentPage() {
  if (freeTearMode) return true;
  if (getPendingTearCount(state) > 0) return true;

  // 已在真实今日：温润轻抖提醒，不误撕明天
  soundEngine.playUiTick();
  showToast('已经撕到今天啦，点右上角「试撕」可随心预看未来');
  phys.state = 'springBack';
  phys.ty = -8;
  phys.rot = -1.4;
  ensureLoop();
  return false;
}

function completeTearAdvance() {
  const prevDate = viewDateKey;
  const nextDate = addDays(prevDate, 1);

  if (!freeTearMode) {
    recordTornPage(state, prevDate);
    viewDateKey = state.realCurrentDate;
  } else {
    viewDateKey = nextDate;
  }

  resetPhysicsToIdle();
  renderAll();

  // 仪式感彩蛋：跨年、抵达真实今日的倒数目标日/里程碑
  const nextInfo = getDateInfo(viewDateKey);
  const prevInfo = getDateInfo(prevDate);
  const evObj = getActiveEventObj();
  const ev = evObj ? computeEventForDate(evObj, viewDateKey) : null;

  if (nextInfo.year > prevInfo.year) {
    openNewYearCeremony(prevInfo.year, nextInfo.year);
  } else if (ev && (ev.isToday || ev.isMilestone)) {
    soundEngine.playMilestoneChime();
    launchConfetti();
    showToast(ev.isToday ? `今天是「${ev.title}」!` : `「${ev.title}」达成第 ${ev.num} 天里程碑！`);
  } else if (!freeTearMode && viewDateKey === getTodayKey()) {
    showToast('已撕至今日，祝今天一切顺利');
  }
}

function ensureLoop() {
  if (!rafId) {
    lastFrameTs = performance.now();
    rafId = requestAnimationFrame(stepPhysics);
  }
}

function stepPhysics(ts) {
  const dt = Math.min(0.034, Math.max(0.004, (ts - lastFrameTs) / 1000));
  lastFrameTs = ts;

  if (phys.state === 'springBack') {
    const k = 225;
    const damp = 18;
    phys.vx += (-k * phys.tx - damp * phys.vx) * dt;
    phys.vy += (-k * phys.ty - damp * phys.vy) * dt;
    phys.vrot += (-k * phys.rot - damp * phys.vrot) * dt;
    phys.tx += phys.vx * dt;
    phys.ty += phys.vy * dt;
    phys.rot += phys.vrot * dt;
    phys.skewX *= Math.pow(0.04, dt);
    phys.rip = Math.max(0, phys.rip - dt * 2.8);
    applySheetTransform();

    if (Math.hypot(phys.tx, phys.ty) < 0.4 && Math.hypot(phys.vx, phys.vy) < 4 && Math.abs(phys.rot) < 0.15) {
      resetPhysicsToIdle();
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(stepPhysics);
    return;
  }

  if (phys.state === 'autoRip') {
    const prevRip = phys.rip;
    phys.rip = Math.min(1, phys.rip + dt * 4.5);
    if (phys.rip - phys.lastTickRip >= 0.16 && phys.rip < 0.96) {
      phys.lastTickRip = phys.rip;
      soundEngine.playPerforationSnap(phys.rip);
    }
    phys.tx += -46 * dt;
    phys.ty += 98 * dt;
    phys.rot += -28 * dt;
    phys.skewX = Math.max(-5, phys.skewX - 10 * dt);
    applySheetTransform();

    if (phys.rip >= 1 && prevRip < 1) {
      phys.detached = true;
      soundEngine.playPaperDetachRip(1);
      phys.vx = phys.vx * 0.4 - 56;
      phys.vy = Math.max(phys.vy, 170);
      phys.vrot = phys.vrot * 0.4 - 38;
      phys.flutterPhase = 0;
      phys.state = 'falling';
    }
    rafId = requestAnimationFrame(stepPhysics);
    return;
  }

  if (phys.state === 'falling') {
    phys.flutterPhase += dt * 7.5;
    const gravity = 1620;
    phys.vx = phys.vx * Math.pow(0.24, dt) + Math.sin(phys.flutterPhase) * 36 * dt;
    phys.vy = (phys.vy + gravity * dt) * Math.pow(0.88, dt);
    phys.vrot = phys.vrot * Math.pow(0.45, dt) + Math.cos(phys.flutterPhase) * 14 * dt;

    phys.tx += phys.vx * dt;
    phys.ty += phys.vy * dt;
    phys.rot += phys.vrot * dt;
    phys.skewX = Math.max(-8, Math.min(8, -phys.vx * 0.012));

    const dist = Math.hypot(phys.tx, phys.ty);
    if (dist > 280) {
      phys.opacity = Math.max(0, 1 - (dist - 280) / 300);
    }
    applySheetTransform();

    if (phys.ty > window.innerHeight * 0.72 || Math.abs(phys.tx) > window.innerWidth * 0.95 || phys.opacity <= 0.01) {
      rafId = 0;
      completeTearAdvance();
      return;
    }
    rafId = requestAnimationFrame(stepPhysics);
    return;
  }

  rafId = 0;
}

function triggerAutoTear() {
  if (phys.state !== 'idle') return;
  if (!canTearCurrentPage()) return;
  phys.state = 'autoRip';
  phys.rip = 0.05;
  phys.lastTickRip = 0;
  soundEngine.playPerforationSnap(0.1);
  ensureLoop();
}

activeEl.addEventListener('pointerdown', (e) => {
  if (phys.state !== 'idle') return;
  if (e.target.closest('.event-card') || e.target.closest('.quote-block')) return;
  phys.pointerId = e.pointerId;
  phys.startX = e.clientX;
  phys.startY = e.clientY;
  phys.lastX = e.clientX;
  phys.lastY = e.clientY;
  phys.lastTime = performance.now();
  phys.moved = false;
  phys.state = 'dragging';
  activeEl.setPointerCapture(e.pointerId);
});

activeEl.addEventListener('pointermove', (e) => {
  if (phys.state !== 'dragging' || e.pointerId !== phys.pointerId) return;
  const now = performance.now();
  const dt = Math.max(0.008, (now - phys.lastTime) / 1000);
  const dx = e.clientX - phys.startX;
  const dy = e.clientY - phys.startY;
  phys.vx = phys.vx * 0.55 + ((e.clientX - phys.lastX) / dt) * 0.45;
  phys.vy = phys.vy * 0.55 + ((e.clientY - phys.lastY) / dt) * 0.45;
  phys.lastX = e.clientX;
  phys.lastY = e.clientY;
  phys.lastTime = now;

  if (!phys.moved && Math.hypot(dx, dy) > 8) {
    if (!canTearCurrentPage()) {
      phys.pointerId = null;
      return;
    }
    phys.moved = true;
  }
  if (!phys.moved) return;

  if (!phys.detached) {
    const pullDown = Math.max(0, dy);
    const pullSide = Math.abs(dx) * 0.72;
    const tensionDist = Math.hypot(pullSide, pullDown);
    const ripThreshold = 158;
    const newRip = Math.min(1, tensionDist / ripThreshold);

    if (newRip > phys.rip) {
      phys.rip = newRip;
      if (phys.rip - phys.lastTickRip >= 0.12 && phys.rip < 0.98) {
        phys.lastTickRip = phys.rip;
        soundEngine.playPerforationSnap(phys.rip);
      }
    }

    const resistance = 0.52 + phys.rip * 0.38;
    phys.tx = dx * resistance;
    phys.ty = Math.max(-14, dy * resistance);
    phys.rot = Math.max(-28, Math.min(18, dx * 0.065 - pullDown * 0.085));
    phys.skewX = Math.max(-6, Math.min(6, -phys.rip * 4.2));

    if (phys.rip >= 1) {
      phys.detached = true;
      phys.detachOffsetX = dx - phys.tx;
      phys.detachOffsetY = dy - phys.ty;
      soundEngine.playPaperDetachRip(1.05);
    }
  } else {
    phys.tx = dx - phys.detachOffsetX;
    phys.ty = dy - phys.detachOffsetY;
    const targetRot = Math.max(-42, Math.min(36, phys.rot * 0.88 + (phys.vx * 0.015 - 10) * 0.12));
    phys.vrot = (targetRot - phys.rot) / dt;
    phys.rot = targetRot;
    phys.skewX = Math.max(-7, Math.min(7, -phys.vx * 0.008));
  }
  applySheetTransform();
});

function handlePointerEnd(e) {
  if (phys.state !== 'dragging' || e.pointerId !== phys.pointerId) return;
  phys.pointerId = null;

  if (!phys.moved) {
    phys.state = 'idle';
    triggerAutoTear();
    return;
  }

  if (phys.detached) {
    phys.vy = Math.max(phys.vy, 95);
    phys.vrot = Math.max(-95, Math.min(95, phys.vrot || (phys.vx < 0 ? -36 : 24)));
    phys.flutterPhase = 0;
    phys.state = 'falling';
    ensureLoop();
    return;
  }

  const speed = Math.hypot(phys.vx, phys.vy);
  if (phys.rip >= 0.48 || (phys.rip >= 0.22 && speed > 520)) {
    phys.state = 'autoRip';
    ensureLoop();
  } else {
    phys.state = 'springBack';
    ensureLoop();
  }
}

activeEl.addEventListener('pointerup', handlePointerEnd);
activeEl.addEventListener('pointercancel', handlePointerEnd);

// =========================================================
// 底部抽屉管理
// =========================================================
function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  if (id === 'eventsModal') renderEventsList();
  if (id === 'archiveModal') renderArchiveList();
  el.classList.add('open');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
}

document.querySelectorAll('.modal-backdrop').forEach(modal => {
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.remove('open');
  });
});
document.querySelectorAll('[data-close]').forEach(btn => {
  btn.addEventListener('click', () => {
    soundEngine.playUiTick();
    closeModal(btn.dataset.close);
  });
});

// =========================================================
// 倒数日 & 纪念日 CRUD
// =========================================================
let formKind = 'countdown';
let formRepeat = false;
let formPin = true;

function syncEventFormUI() {
  const thumb = document.getElementById('evKindThumb');
  thumb.style.transform = formKind === 'countdown' ? 'translateX(0%)' : 'translateX(100%)';
  document.querySelectorAll('#evKindSeg .seg-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.kind === formKind);
  });
  document.getElementById('repeatRow').style.display = formKind === 'countdown' ? 'flex' : 'none';
  document.getElementById('evRepeatSwitch').classList.toggle('on', formRepeat);
  document.getElementById('evPinSwitch').classList.toggle('on', formPin);
}

function resetEventForm() {
  document.getElementById('evEditId').value = '';
  document.getElementById('evTitleInput').value = '';
  document.getElementById('evDateInput').value = getTodayKey();
  formKind = 'countdown';
  formRepeat = false;
  formPin = true;
  document.getElementById('evSubmitBtn').textContent = '添加事件';
  document.getElementById('evCancelEditBtn').style.display = 'none';
  syncEventFormUI();
}

function renderEventsList() {
  const box = document.getElementById('eventsList');
  if (!state.events.length) {
    box.innerHTML = '<div class="empty-state">还没有倒数日或纪念日，在上方写一个吧。</div>';
    return;
  }
  const refDate = getTodayKey();
  box.innerHTML = state.events.map(ev => {
    const info = computeEventForDate(ev, refDate);
    return `
      <div class="panel-card event-list-item">
        <div class="row-between">
          <div>
            <div style="font-size:14px; font-weight:600; display:flex; align-items:center; gap:6px;">
              <span>${esc(ev.title)}</span>
              ${ev.pinned ? '<span class="day-badge" style="font-size:10px; padding:2px 7px;">首页置顶</span>' : ''}
            </div>
            <div class="event-list-meta" style="margin-top:3px;">${esc(info.subHint)}</div>
          </div>
          <div style="text-align:right;">
            <span class="event-num tabular-nums">${esc(info.num)}</span>
            <span class="event-unit">${esc(info.unit)}</span>
          </div>
        </div>
        <div style="display:flex; gap:8px; justify-content:flex-end;">
          ${!ev.pinned ? `<button type="button" class="btn-subtle" data-pin="${ev.id}">置顶</button>` : ''}
          <button type="button" class="btn-subtle" data-edit="${ev.id}">编辑</button>
          <button type="button" class="btn-subtle danger" data-del="${ev.id}">删除</button>
        </div>
      </div>
    `;
  }).join('');

  box.querySelectorAll('[data-pin]').forEach(btn => {
    btn.addEventListener('click', () => {
      soundEngine.playUiTick();
      pinEvent(state, btn.dataset.pin);
      selectPinnedEventIndex();
      renderEventsList();
      renderAll();
      showToast('已置顶到首页与桌面小组件');
    });
  });

  box.querySelectorAll('[data-edit]').forEach(btn => {
    btn.addEventListener('click', () => {
      soundEngine.playUiTick();
      const target = state.events.find(e => e.id === btn.dataset.edit);
      if (!target) return;
      document.getElementById('evEditId').value = target.id;
      document.getElementById('evTitleInput').value = target.title;
      document.getElementById('evDateInput').value = target.date;
      formKind = target.kind || 'countdown';
      formRepeat = Boolean(target.repeatYearly);
      formPin = Boolean(target.pinned);
      document.getElementById('evSubmitBtn').textContent = '保存修改';
      document.getElementById('evCancelEditBtn').style.display = 'inline-flex';
      syncEventFormUI();
    });
  });

  box.querySelectorAll('[data-del]').forEach(btn => {
    btn.addEventListener('click', () => {
      soundEngine.playUiTick();
      deleteEvent(state, btn.dataset.del);
      selectPinnedEventIndex();
      renderEventsList();
      renderAll();
      showToast('已删除事件');
    });
  });
}

document.querySelectorAll('#evKindSeg .seg-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    soundEngine.playUiTick();
    formKind = btn.dataset.kind;
    syncEventFormUI();
  });
});
document.getElementById('evRepeatSwitch').addEventListener('click', () => {
  soundEngine.playUiTick();
  formRepeat = !formRepeat;
  syncEventFormUI();
});
document.getElementById('evPinSwitch').addEventListener('click', () => {
  soundEngine.playUiTick();
  formPin = !formPin;
  syncEventFormUI();
});
document.getElementById('evCancelEditBtn').addEventListener('click', () => {
  soundEngine.playUiTick();
  resetEventForm();
});
document.getElementById('eventForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const title = document.getElementById('evTitleInput').value.trim();
  const date = document.getElementById('evDateInput').value;
  const editId = document.getElementById('evEditId').value;
  if (!title || !date) return;

  soundEngine.playUiTick();
  addOrUpdateEvent(state, {
    id: editId || undefined,
    title,
    date,
    kind: formKind,
    repeatYearly: formKind === 'countdown' ? formRepeat : false,
    pinned: formPin,
  });
  selectPinnedEventIndex();
  resetEventForm();
  renderEventsList();
  renderAll();
  showToast(editId ? '已更新事件' : '已添加并同步到日历');
});

// =========================================================
// 旧日纸匣 & 当日小记
// =========================================================
function openNoteEditor(dateKey) {
  const info = getDateInfo(dateKey);
  document.getElementById('noteModalTitle').textContent = `${info.year}年${info.month}月${info.day}日 · 小记`;
  document.getElementById('noteDateKey').value = dateKey;
  document.getElementById('noteTextarea').value = state.notes[dateKey] || '';
  openModal('noteModal');
}

document.getElementById('saveNoteBtn').addEventListener('click', () => {
  soundEngine.playUiTick();
  const key = document.getElementById('noteDateKey').value;
  const val = document.getElementById('noteTextarea').value;
  saveNote(state, key, val);
  closeModal('noteModal');
  renderAll();
  if (document.getElementById('archiveModal').classList.contains('open')) {
    renderArchiveList();
  }
  showToast(val.trim() ? '已保存当日小记' : '已清除小记');
});

function renderArchiveList() {
  const box = document.getElementById('archiveList');
  if (!state.tornHistory.length) {
    box.innerHTML = '<div class="empty-state">纸匣还是空的。<br/>撕下的每一页真实日期都会被轻轻收在这里。</div>';
    return;
  }
  box.innerHTML = state.tornHistory.map(item => {
    const info = getDateInfo(item.date);
    const quote = getQuoteForDate(item.date);
    const note = state.notes[item.date] || '';
    return `
      <div class="panel-card" style="display:flex; flex-direction:column; gap:8px;">
        <div class="row-between">
          <div style="display:flex; align-items:baseline; gap:8px;">
            <span style="font-size:24px; font-weight:300; letter-spacing:-0.04em;" class="tabular-nums">${info.dayStr}</span>
            <span style="font-size:12px; color:var(--muted);">${info.year}.${String(info.month).padStart(2, '0')} · ${info.weekdayShort} · ${info.lunarFull}</span>
          </div>
          <button type="button" class="btn-subtle" data-edit-note="${item.date}">${note ? '改小记' : '写小记'}</button>
        </div>
        <div style="font-size:12px; line-height:1.55; opacity:0.84;">
          ${note ? `<span style="color:var(--accent); font-weight:500;">小记：</span>${esc(note)}` : `「${esc(quote.text)}」— ${esc(quote.author)}`}
        </div>
      </div>
    `;
  }).join('');

  box.querySelectorAll('[data-edit-note]').forEach(btn => {
    btn.addEventListener('click', () => {
      soundEngine.playUiTick();
      openNoteEditor(btn.dataset.editNote);
    });
  });
}

// =========================================================
// 顶栏、底部坞与设置控制
// =========================================================
document.getElementById('tearBtn').addEventListener('click', () => {
  triggerAutoTear();
});

document.getElementById('freeModeBtn').addEventListener('click', () => {
  soundEngine.playUiTick();
  freeTearMode = !freeTearMode;
  if (!freeTearMode) {
    viewDateKey = state.realCurrentDate;
    showToast('已回到真实日期模式');
  } else {
    showToast('已开启自由试撕，可随心翻看未来');
  }
  renderAll();
});

document.getElementById('todayBtn').addEventListener('click', () => {
  soundEngine.playUiTick();
  freeTearMode = false;
  viewDateKey = state.realCurrentDate;
  resetPhysicsToIdle();
  renderAll();
  const pending = getPendingTearCount(state);
  showToast(pending > 0 ? `已定位当前待撕页（还有 ${pending} 页到今天）` : '已在今天');
});

document.getElementById('archiveBtn').addEventListener('click', () => {
  soundEngine.playUiTick();
  openModal('archiveModal');
});

document.getElementById('eventsBtn').addEventListener('click', () => {
  soundEngine.playUiTick();
  resetEventForm();
  openModal('eventsModal');
});

document.getElementById('settingsBtn').addEventListener('click', () => {
  soundEngine.playUiTick();
  openModal('settingsModal');
});

document.querySelectorAll('#themeSeg .seg-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    soundEngine.playUiTick();
    applyTheme(btn.dataset.paperTheme);
    saveState(state);
    syncAndroidWidget(state, getActiveEventObj()?.id);
  });
});

document.getElementById('soundSwitch').addEventListener('click', () => {
  state.soundOn = !state.soundOn;
  soundEngine.configure({ soundOn: state.soundOn });
  document.getElementById('soundSwitch').classList.toggle('on', state.soundOn);
  saveState(state);
  if (state.soundOn) soundEngine.playUiTick();
});

document.getElementById('hapticsSwitch').addEventListener('click', () => {
  state.hapticsOn = !state.hapticsOn;
  soundEngine.configure({ hapticsOn: state.hapticsOn });
  document.getElementById('hapticsSwitch').classList.toggle('on', state.hapticsOn);
  saveState(state);
  soundEngine.playUiTick();
});

// =========================================================
// 国内镜像直连应用内更新逻辑
// =========================================================
document.getElementById('versionBadge').textContent = `v${getAppVersion()}`;
document.getElementById('customMirrorInput').value = state.customMirrorPrefix || '';

document.getElementById('saveMirrorBtn').addEventListener('click', () => {
  soundEngine.playUiTick();
  state.customMirrorPrefix = document.getElementById('customMirrorInput').value.trim();
  saveState(state);
  showToast(state.customMirrorPrefix ? '已保存自定义镜像前缀' : '已恢复默认国内镜像池');
});

document.getElementById('checkUpdateBtn').addEventListener('click', async () => {
  soundEngine.playUiTick();
  const btn = document.getElementById('checkUpdateBtn');
  const installBtn = document.getElementById('installUpdateBtn');
  const statusEl = document.getElementById('updateStatusText');
  const progBox = document.getElementById('updateProgressBox');

  btn.disabled = true;
  btn.textContent = '正在测速检测镜像…';
  installBtn.style.display = 'none';
  progBox.style.display = 'none';

  const res = await checkMirrorUpdate(state.customMirrorPrefix);
  btn.disabled = false;
  btn.textContent = '重新检查';

  if (!res.ok) {
    statusEl.textContent = `检查失败（${res.error}），可稍后重试或填写自定义镜像前缀。`;
    return;
  }

  if (!res.hasUpdate) {
    statusEl.textContent = `当前 v${res.currentVersion} 已是最新版本（经由 ${res.sourceName} 核验）。`;
    return;
  }

  pendingUpdateInfo = res;
  const sizeMb = res.apkSize ? ` · ${(res.apkSize / 1048576).toFixed(1)} MB` : '';
  statusEl.textContent = `发现新版本 v${res.latestVersion}${sizeMb}（经由 ${res.sourceName}）：${res.notes}`;
  installBtn.style.display = 'block';
});

document.getElementById('installUpdateBtn').addEventListener('click', async () => {
  if (!pendingUpdateInfo) return;
  soundEngine.playUiTick();
  const installBtn = document.getElementById('installUpdateBtn');
  const statusEl = document.getElementById('updateStatusText');
  const progBox = document.getElementById('updateProgressBox');
  const progFill = document.getElementById('updateProgressFill');
  const progMeta = document.getElementById('updateProgressMeta');

  installBtn.disabled = true;
  installBtn.textContent = '镜像下载中…';
  progBox.style.display = 'block';
  progFill.style.width = '4%';
  progMeta.innerHTML = '<span>连接国内加速镜像…</span><span>0%</span>';

  const res = await startInAppMirrorInstall(pendingUpdateInfo, (ev) => {
    const pct = Math.max(0, Math.min(100, Number(ev.percent || 0)));
    progFill.style.width = `${pct}%`;
    const downloadedMb = ((ev.downloaded || 0) / 1048576).toFixed(1);
    const totalMb = ev.total > 0 ? `${(ev.total / 1048576).toFixed(1)} MB` : '';
    progMeta.innerHTML = `<span>${esc(ev.mirror || '国内镜像')}</span><span class="tabular-nums">${pct}% ${totalMb ? `(${downloadedMb}/${totalMb})` : ''}</span>`;
  });

  installBtn.disabled = false;
  if (res.ok) {
    progFill.style.width = '100%';
    installBtn.textContent = '重新拉起安装';
    statusEl.textContent = res.mode === 'native'
      ? '安装包已下载完成，请在弹出的系统窗口点击「安装」。'
      : '已在浏览器通过国内加速镜像发起下载。';
  } else {
    installBtn.textContent = '重试镜像下载';
    statusEl.textContent = `下载未完成：${res.error}`;
  }
});

// 跨午夜自动感知新的一天
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    renderAll();
  }
});

// =========================================================
// 方案 C+ 放慢版「锯齿拆封揭幕」开屏动画（仅冷启动播一次，轻点可跳过）
// =========================================================
function playColdStartSplash() {
  const root = document.getElementById('splashRoot');
  const cTop = document.getElementById('splashTop');
  const cBot = document.getElementById('splashBottom');
  const shell = document.getElementById('appShell');
  if (!root || !cTop || !cBot) return;

  const todayKey = getTodayKey();
  const info = getDateInfo(todayKey);
  const pinned = getPinnedEvent(state);
  const ev = pinned ? computeEventForDate(pinned, todayKey) : null;

  const dotCount = 23;
  const mid = Math.floor(dotCount / 2);
  const dotsHtml = Array.from({ length: dotCount }, (_, i) => {
    const delay = 0.2 + Math.abs(i - mid) * 0.03;
    return `<span class="splash-wave-dot" style="animation-delay:${delay.toFixed(3)}s;"></span>`;
  }).join('');

  cTop.innerHTML = `
    <div class="splash-edge-row tabular-nums">
      <span>${info.year} EDITION</span>
      <span>${info.monthEn} ${info.dayStr}</span>
    </div>
    <div class="splash-top-center">
      <div class="splash-brand-row">
        <span class="splash-brand">Theday</span>
        <span class="splash-accent-dot"></span>
      </div>
      <div class="splash-hairline"></div>
    </div>
  `;

  cBot.innerHTML = `
    <div class="splash-bottom-center">
      <div class="splash-perf-wave">${dotsHtml}</div>
      <div class="splash-date-row">
        <span class="splash-day-num tabular-nums">${info.dayStr}</span>
        <div class="splash-date-meta">
          <span class="splash-ym tabular-nums">${info.year} · ${info.monthEn}</span>
          <span class="splash-lunar">${info.weekdayFull} · ${info.lunarFull}</span>
        </div>
      </div>
      ${ev ? `
        <div class="splash-countdown-pill">
          <span class="event-dot"></span>
          <span>${esc(ev.prefix)}</span>
          <span class="splash-countdown-val tabular-nums">${esc(ev.num)} ${esc(ev.unit)}</span>
        </div>
      ` : ''}
    </div>
    <div class="splash-edge-row tabular-nums">
      <span>NO.${String(info.dayOfYear).padStart(3, '0')} / ${info.totalDaysInYear}</span>
      <span>轻点跳过</span>
    </div>
  `;

  root.classList.remove('unsealing');
  root.classList.add('active');

  let dismissed = false;
  let tUnseal = null;
  let tEnd = null;

  const dismissNow = () => {
    if (dismissed) return;
    dismissed = true;
    if (tUnseal) clearTimeout(tUnseal);
    if (tEnd) clearTimeout(tEnd);
    root.classList.remove('active', 'unsealing');
  };

  root.addEventListener('click', dismissNow, { once: true });

  // 放慢版节奏：1.48s 时沿锯齿线拆封双幕退场，2.30s 完成无缝卸载
  tUnseal = setTimeout(() => {
    if (dismissed) return;
    soundEngine.playUnsealWhisper();
    root.classList.add('unsealing');
    if (shell) {
      shell.classList.remove('splash-settle');
      void shell.offsetWidth;
      shell.classList.add('splash-settle');
    }
  }, 1480);

  tEnd = setTimeout(() => {
    dismissNow();
  }, 2320);
}

// =========================================================
// 跨年撕页仪式（年份机械滚轮 + 香槟金极简烟花 + Google Flow 纯音乐）
// =========================================================
let nyRaf = 0;
let nyParticles = [];
let nyAmbientDust = [];
let nyMusicMuted = false;

function startNewYearCanvas() {
  const canvas = document.getElementById('nyCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let W = window.innerWidth;
  let H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const palette = ['#F5DFAC', '#E8C67D', '#FAF6EE', '#E07A5F', '#F3C88B'];
  nyParticles = [];
  nyAmbientDust = Array.from({ length: 34 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    r: 1 + Math.random() * 1.8,
    vy: -12 - Math.random() * 20,
    vx: (Math.random() - 0.5) * 10,
    alpha: 0.18 + Math.random() * 0.45,
    phase: Math.random() * Math.PI * 2,
  }));

  const spawnBurst = (bx, by) => {
    const count = 34;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.16;
      const spd = 75 + Math.random() * 165;
      nyParticles.push({
        x: bx,
        y: by,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 1.8 + Math.random() * 2.2,
        color: palette[i % palette.length],
        life: 1,
        decay: 0.52 + Math.random() * 0.35,
      });
    }
  };

  // 首波克制香槟金绽放
  spawnBurst(W * 0.5, H * 0.28);
  let nextBurstTimer = 1.1;
  let last = performance.now();

  const tick = (now) => {
    const dt = Math.min(0.034, (now - last) / 1000);
    last = now;

    ctx.clearRect(0, 0, W, H);

    // 柔和上升星尘
    for (const d of nyAmbientDust) {
      d.phase += dt * 1.8;
      d.y += d.vy * dt;
      d.x += (d.vx + Math.sin(d.phase) * 8) * dt;
      if (d.y < -10) {
        d.y = H + 10;
        d.x = Math.random() * W;
      }
      ctx.globalAlpha = d.alpha * (0.65 + 0.35 * Math.sin(d.phase));
      ctx.fillStyle = '#F5DFAC';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 定时轻巧烟花
    nextBurstTimer -= dt;
    if (nextBurstTimer <= 0) {
      nextBurstTimer = 1.65 + Math.random() * 1.1;
      spawnBurst(W * (0.22 + Math.random() * 0.56), H * (0.18 + Math.random() * 0.28));
    }

    for (let i = nyParticles.length - 1; i >= 0; i--) {
      const p = nyParticles[i];
      p.vy += 120 * dt;
      p.vx *= Math.pow(0.28, dt);
      p.vy *= Math.pow(0.45, dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * p.decay;
      if (p.life <= 0) {
        nyParticles.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + p.life * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    nyRaf = requestAnimationFrame(tick);
  };

  if (nyRaf) cancelAnimationFrame(nyRaf);
  nyRaf = requestAnimationFrame(tick);
}

function stopNewYearCanvas() {
  if (nyRaf) {
    cancelAnimationFrame(nyRaf);
    nyRaf = 0;
  }
  const canvas = document.getElementById('nyCanvas');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
}

function openNewYearCeremony(fromYear, toYear) {
  const overlay = document.getElementById('nyOverlay');
  const odo = document.getElementById('nyOdometer');
  const closeBtn = document.getElementById('nyCloseBtn');
  const musicPill = document.getElementById('nyMusicToggle');
  const musicText = document.getElementById('nyMusicText');
  if (!overlay || !odo) return;

  const sFrom = String(fromYear);
  const sTo = String(toYear);
  let html = '';
  for (let i = 0; i < sTo.length; i++) {
    const a = sFrom[i] || '0';
    const b = sTo[i] || '0';
    if (a === b) {
      html += `<span class="ny-digit-slot">${esc(b)}</span>`;
    } else {
      html += `
        <span class="ny-digit-slot">
          <span class="ny-digit-strip" data-roll-delay="${(i * 120)}">
            <span>${esc(a)}</span>
            <span class="ny-new-digit">${esc(b)}</span>
          </span>
        </span>
      `;
    }
  }
  odo.innerHTML = html;
  closeBtn.textContent = `翻开 ${toYear} 第一页`;

  nyMusicMuted = !state.soundOn;
  musicPill.classList.toggle('muted', nyMusicMuted);
  musicText.textContent = nyMusicMuted ? '♪ 音乐已静音（点此开启）' : '♪ Midnight Glow · 跨年序曲';

  overlay.classList.add('open');
  startNewYearCanvas();

  if (!nyMusicMuted) {
    soundEngine.playNewYearMusic();
  }

  // 延迟 420ms 后触发年份数字滚轮平滑上翻
  setTimeout(() => {
    odo.querySelectorAll('.ny-digit-strip').forEach((strip) => {
      const delay = Number(strip.dataset.rollDelay || 0);
      setTimeout(() => strip.classList.add('rolled'), delay);
    });
  }, 420);
}

function closeNewYearCeremony() {
  const overlay = document.getElementById('nyOverlay');
  if (!overlay) return;
  overlay.classList.remove('open');
  soundEngine.stopNewYearMusic(false);
  setTimeout(stopNewYearCanvas, 620);
}

document.getElementById('nyCloseBtn')?.addEventListener('click', () => {
  soundEngine.playUiTick();
  closeNewYearCeremony();
});

document.getElementById('nyMusicToggle')?.addEventListener('click', () => {
  nyMusicMuted = !nyMusicMuted;
  const pill = document.getElementById('nyMusicToggle');
  const txt = document.getElementById('nyMusicText');
  pill.classList.toggle('muted', nyMusicMuted);
  if (nyMusicMuted) {
    soundEngine.stopNewYearMusic(false);
    txt.textContent = '♪ 音乐已静音（点此开启）';
  } else {
    const prevSound = soundEngine.soundOn;
    soundEngine.soundOn = true;
    soundEngine.playNewYearMusic();
    soundEngine.soundOn = prevSound;
    txt.textContent = '♪ Midnight Glow · 跨年序曲';
  }
});

document.getElementById('previewNewYearBtn')?.addEventListener('click', () => {
  soundEngine.playUiTick();
  closeModal('settingsModal');
  const curYear = new Date().getFullYear();
  openNewYearCeremony(curYear, curYear + 1);
});

// =========================================================
// 初始化启动
// =========================================================
soundEngine.configure({ soundOn: state.soundOn, hapticsOn: state.hapticsOn });
document.getElementById('soundSwitch').classList.toggle('on', state.soundOn);
document.getElementById('hapticsSwitch').classList.toggle('on', state.hapticsOn);
applyTheme(state.theme);
selectPinnedEventIndex();
resetEventForm();
renderAll();
playColdStartSplash();
