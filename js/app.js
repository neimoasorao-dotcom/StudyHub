import { store } from './store.js';
import { getLocalDateString, formatDisplayDate, getAssignmentUrgency } from './logic.js';
import { renderTodayView } from './ui-today.js';
import { renderAssignmentsView } from './ui-assignments.js';
import { renderHistoryView } from './ui-history.js';
import { renderSettingsView } from './ui-settings.js';
import { openQuickModal, closeModal } from './ui-modal.js';

const TAB_TITLES = {
  today: '今日',
  assignments: '提出物',
  history: '記録・履歴',
  settings: '設定・データ'
};

let currentTab = 'today';

function updateSyncBadges() {
  const status = store.getSyncStatus();
  const labelMap = {
    synced: { text: '同期済み', cls: 'sync-synced' },
    syncing: { text: '同期中…', cls: 'sync-syncing' },
    offline: { text: 'オフライン保存済', cls: 'sync-offline' },
    local: { text: 'ローカル保存', cls: 'sync-local' }
  };
  const info = labelMap[status] || labelMap.local;
  for (const id of ['header-sync-badge', 'sidebar-sync-badge']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.textContent = info.text;
    el.className = `sync-badge ${info.cls}`;
  }
}

function updateAssignmentBadges(state) {
  const now = new Date();
  const urgentCount = state.assignments.filter(
    (a) => a.status !== 'submitted' && getAssignmentUrgency(a.dueDateTime, now).level !== 'normal'
  ).length;

  const sideBadge = document.getElementById('sidebar-badge-assignments');
  const mobDot = document.getElementById('mobile-badge-assignments');

  if (sideBadge) {
    sideBadge.textContent = String(urgentCount);
    sideBadge.classList.toggle('hidden', urgentCount === 0);
  }
  if (mobDot) {
    mobDot.classList.toggle('hidden', urgentCount === 0);
  }
}

function renderActiveView(state) {
  updateSyncBadges();
  updateAssignmentBadges(state);

  if (currentTab === 'today') renderTodayView(state);
  else if (currentTab === 'assignments') renderAssignmentsView(state);
  else if (currentTab === 'history') renderHistoryView(state);
  else if (currentTab === 'settings') renderSettingsView(state);
}

function switchTab(tabName) {
  if (!TAB_TITLES[tabName]) return;
  currentTab = tabName;

  document.getElementById('header-title').textContent = TAB_TITLES[tabName];

  document.querySelectorAll('.tab-view').forEach((sec) => {
    sec.classList.toggle('active', sec.id === `view-${tabName}`);
  });

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });

  renderActiveView(store.getState());
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function setupIosInstallBanner() {
  const banner = document.getElementById('ios-install-banner');
  const closeBtn = document.getElementById('ios-banner-close');
  if (!banner || !closeBtn) return;

  const isIos = /iP(hone|ad|od)/.test(navigator.userAgent);
  const isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  const dismissed = localStorage.getItem('studyhub_ios_banner_dismissed') === '1';

  if (isIos && !isStandalone && !dismissed) {
    banner.classList.remove('hidden');
  }

  closeBtn.addEventListener('click', () => {
    banner.classList.add('hidden');
    localStorage.setItem('studyhub_ios_banner_dismissed', '1');
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('Service Worker registration skipped:', err);
      });
    });
  }
}

async function bootstrap() {
  // Set today's date in header
  const dateEl = document.getElementById('header-date');
  if (dateEl) {
    dateEl.textContent = formatDisplayDate(getLocalDateString());
  }

  // Tab navigation listeners
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // FAB & Sidebar quick buttons
  const fab = document.getElementById('fab-add');
  if (fab) {
    fab.addEventListener('click', () => openQuickModal('study'));
  }

  const sideAddAsg = document.getElementById('sidebar-add-assignment-btn');
  if (sideAddAsg) {
    sideAddAsg.addEventListener('click', () => openQuickModal('assignment'));
  }

  // Modal backdrop click-outside to close
  const backdrop = document.getElementById('modal-backdrop');
  if (backdrop) {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
  }

  // ESC key closes modal
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });

  setupIosInstallBanner();
  registerServiceWorker();

  store.subscribe((state) => {
    renderActiveView(state);
  });

  await store.init();
}

bootstrap();
