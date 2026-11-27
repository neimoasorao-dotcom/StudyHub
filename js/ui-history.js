import { store } from './store.js';
import {
  getWeekStartDateString,
  formatDisplayDate,
  formatDuration,
  escapeHtml
} from './logic.js';
import { openEditLogModal, showToast } from './ui-modal.js';

export function renderHistoryView(state) {
  const container = document.getElementById('view-history');
  if (!container) return;

  const subjectMap = new Map(state.subjects.map((s) => [s.id, s]));
  const materialMap = new Map(state.materials.map((m) => [m.id, m]));

  // Weekly Summary (Monday to today)
  const weekStart = getWeekStartDateString();
  const weeklyLogs = state.studyLogs.filter((l) => l.date >= weekStart);
  const weeklyTotal = weeklyLogs.reduce((sum, l) => sum + (Number(l.durationMin) || 0), 0);

  const bySubject = new Map();
  for (const l of weeklyLogs) {
    bySubject.set(l.subjectId, (bySubject.get(l.subjectId) || 0) + (Number(l.durationMin) || 0));
  }
  const subjectBreakdown = [...bySubject.entries()]
    .map(([subId, mins]) => ({
      sub: subjectMap.get(subId) || { name: '未分類', color: '#64748b' },
      mins,
      pct: weeklyTotal > 0 ? (mins / weeklyTotal) * 100 : 0
    }))
    .sort((a, b) => b.mins - a.mins);

  // Group all logs by date desc
  const grouped = new Map();
  const sortedLogs = [...state.studyLogs].sort(
    (a, b) => b.date.localeCompare(a.date) || (b.loggedAt || 0) - (a.loggedAt || 0)
  );
  for (const log of sortedLogs) {
    if (!grouped.has(log.date)) grouped.set(log.date, []);
    grouped.get(log.date).push(log);
  }

  const originLabel = (type) => {
    if (type === 'review') return '<span class="tag-badge tag-done">復習消化</span>';
    if (type === 'assignment') return '<span class="tag-badge" style="background:var(--primary-soft);color:var(--primary);">提出物</span>';
    return '';
  };

  container.innerHTML = `
    <div class="section-block">
      <div class="card">
        <div class="section-header" style="margin-bottom:4px;">
          <h2 class="section-title">今週の勉強時間（月曜〜）</h2>
          <strong style="font-size:18px;color:var(--primary);">${escapeHtml(formatDuration(weeklyTotal))}</strong>
        </div>
        <div class="weekly-bar-track">
          ${subjectBreakdown
            .map(
              (item) =>
                `<div class="weekly-bar-seg" style="width:${item.pct.toFixed(1)}%;background:${escapeHtml(item.sub.color)}" title="${escapeHtml(item.sub.name)}: ${escapeHtml(formatDuration(item.mins))}"></div>`
            )
            .join('')}
        </div>
        ${
          subjectBreakdown.length > 0
            ? `
          <div class="weekly-legend">
            ${subjectBreakdown
              .map(
                (item) => `
              <span class="legend-item">
                <span class="legend-dot" style="background:${escapeHtml(item.sub.color)}"></span>
                ${escapeHtml(item.sub.name)} ${escapeHtml(formatDuration(item.mins))}
              </span>
            `
              )
              .join('')}
          </div>
        `
            : '<div style="font-size:12px;color:var(--text-muted);">今週の勉強記録はまだありません。</div>'
        }
      </div>
    </div>

    <div class="section-block">
      ${
        sortedLogs.length === 0
          ? '<div class="empty-state">まだ勉強記録がありません。右下の「＋」から最初の記録をつけてみましょう。</div>'
          : [...grouped.entries()]
              .map(([dateStr, logs]) => {
                const dayTotal = logs.reduce((s, l) => s + (Number(l.durationMin) || 0), 0);
                return `
              <div class="day-group">
                <div class="day-group-header">
                  <span>${escapeHtml(formatDisplayDate(dateStr))}</span>
                  <span>合計 ${escapeHtml(formatDuration(dayTotal))}</span>
                </div>
                <div class="card-stack">
                  ${logs
                    .map((l) => {
                      const sub = subjectMap.get(l.subjectId);
                      const mat = materialMap.get(l.materialId);
                      return `
                      <div class="log-card" style="border-left-color:${escapeHtml(sub?.color || '#2563eb')}">
                        <div class="log-card-main">
                          <div class="log-card-meta">
                            <span class="subject-badge" style="background:${escapeHtml(sub?.color || '#64748b')}">${escapeHtml(sub?.name || '未分類')}</span>
                            ${mat ? `<span class="tag-badge">${escapeHtml(mat.name)}</span>` : ''}
                            ${originLabel(l.originType)}
                          </div>
                          <div class="log-card-title">${escapeHtml(l.memo || mat?.name || '学習記録')}</div>
                          <div class="log-card-actions">
                            <button type="button" class="btn btn-ghost btn-sm" data-edit-log="${escapeHtml(l.id)}">編集</button>
                            <button type="button" class="btn btn-ghost btn-sm" data-requeue-log="${escapeHtml(l.id)}">＋復習に追加</button>
                          </div>
                        </div>
                        <div class="log-card-duration">${escapeHtml(formatDuration(l.durationMin))}</div>
                      </div>
                    `;
                    })
                    .join('')}
                </div>
              </div>
            `;
              })
              .join('')
      }
    </div>
  `;

  container.querySelectorAll('[data-edit-log]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = store.getState().studyLogs.find((x) => x.id === btn.dataset.editLog);
      if (target) openEditLogModal(target);
    });
  });

  container.querySelectorAll('[data-requeue-log]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = store.getState().studyLogs.find((x) => x.id === btn.dataset.requeueLog);
      if (!target) return;
      await store.addReviewFromLog(target);
      showToast('明日の復習リストに追加しました');
    });
  });
}
