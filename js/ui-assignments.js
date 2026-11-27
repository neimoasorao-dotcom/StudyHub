import { store } from './store.js';
import {
  getAssignmentUrgency,
  formatRemainingTime,
  formatDueDisplay,
  generateAssignmentICS,
  downloadICS,
  escapeHtml
} from './logic.js';
import { openQuickModal, openAssignmentWorkModal, showToast } from './ui-modal.js';

let filterStatus = 'pending'; // 'pending' | 'submitted'
let filterSource = 'all';

export function renderAssignmentsView(state) {
  const container = document.getElementById('view-assignments');
  if (!container) return;

  const now = new Date();
  const subjectMap = new Map(state.subjects.map((s) => [s.id, s]));

  const pendingCount = state.assignments.filter((a) => a.status !== 'submitted').length;
  const submittedCount = state.assignments.filter((a) => a.status === 'submitted').length;

  const filtered = state.assignments
    .filter((a) => (filterStatus === 'pending' ? a.status !== 'submitted' : a.status === 'submitted'))
    .filter((a) => (filterSource === 'all' ? true : a.source === filterSource))
    .sort((a, b) => (a.dueDateTime || '').localeCompare(b.dueDateTime || ''));

  container.innerHTML = `
    <div class="section-block">
      <div class="section-header" style="flex-wrap:wrap;gap:10px;">
        <div class="segment-control">
          <button type="button" class="segment-btn ${filterStatus === 'pending' ? 'active' : ''}" data-asg-tab="pending">未完了 (${pendingCount})</button>
          <button type="button" class="segment-btn ${filterStatus === 'submitted' ? 'active' : ''}" data-asg-tab="submitted">提出済み (${submittedCount})</button>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-open-new-assignment">＋ 提出物を追加</button>
      </div>

      <div class="chip-scroll" style="margin-top:10px;">
        ${['all', '学校', '塾', 'その他']
          .map(
            (src) => `
          <button type="button" class="chip ${filterSource === src ? 'selected' : ''}" data-filter-src="${src}">
            ${src === 'all' ? 'すべて' : src}
          </button>
        `
          )
          .join('')}
      </div>
    </div>

    ${
      filtered.length === 0
        ? `<div class="empty-state">${filterStatus === 'pending' ? '未完了の提出物はありません。' : '提出済みの履歴はまだありません。'}</div>`
        : `
      <div class="card-stack">
        ${filtered
          .map((a) => {
            const sub = subjectMap.get(a.subjectId);
            const urgency = getAssignmentUrgency(a.dueDateTime, now);
            const rem = formatRemainingTime(a.dueDateTime, now);
            const isSubmitted = a.status === 'submitted';
            const remClass = isSubmitted
              ? 'tag-done'
              : urgency.level === 'overdue'
                ? 'tag-overdue'
                : urgency.level === 'urgent'
                  ? 'tag-urgent'
                  : urgency.level === 'soon'
                    ? 'tag-soon'
                    : '';

            return `
            <div class="assignment-card ${isSubmitted ? 'is-submitted' : ''}" style="border-left-color:${escapeHtml(sub?.color || '#2563eb')}">
              <div class="assignment-head">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <span class="subject-badge" style="background:${escapeHtml(sub?.color || '#64748b')}">${escapeHtml(sub?.name || '未分類')}</span>
                  <span class="tag-badge">${escapeHtml(a.source || '学校')}</span>
                  ${a.status === 'in_progress' ? '<span class="tag-badge" style="background:var(--primary-soft);color:var(--primary);">進行中</span>' : ''}
                </div>
                <span class="tag-badge ${remClass}">${isSubmitted ? '提出済み' : escapeHtml(rem)}</span>
              </div>

              <div class="assignment-title">${escapeHtml(a.title)}</div>
              <div style="font-size:12px;color:var(--text-muted);margin-bottom:4px;">締切: ${escapeHtml(formatDueDisplay(a.dueDateTime))}</div>
              ${a.memo ? `<div class="assignment-memo">${escapeHtml(a.memo)}</div>` : ''}

              <div class="assignment-actions">
                ${
                  !isSubmitted
                    ? `<button type="button" class="btn btn-secondary btn-sm" data-work-asg="${escapeHtml(a.id)}">⏱ 作業を記録</button>`
                    : ''
                }
                <button type="button" class="btn ${a.calendarExported ? 'btn-secondary' : 'btn-primary'} btn-sm" data-ics-asg="${escapeHtml(a.id)}">
                  ${a.calendarExported ? '📅 通知登録済（再出力）' : '📅 カレンダー通知 (.ics)'}
                </button>
                <button type="button" class="btn btn-secondary btn-sm" data-toggle-asg="${escapeHtml(a.id)}">
                  ${isSubmitted ? '未完了に戻す' : '✓ 提出済みにする'}
                </button>
                <button type="button" class="btn btn-danger-ghost btn-sm" data-delete-asg="${escapeHtml(a.id)}">削除</button>
              </div>
            </div>
          `;
          })
          .join('')}
      </div>
    `
    }
  `;

  container.querySelector('#btn-open-new-assignment').addEventListener('click', () => {
    openQuickModal('assignment');
  });

  container.querySelectorAll('[data-asg-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filterStatus = btn.dataset.asgTab;
      renderAssignmentsView(store.getState());
    });
  });

  container.querySelectorAll('[data-filter-src]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filterSource = btn.dataset.filterSrc;
      renderAssignmentsView(store.getState());
    });
  });

  container.querySelectorAll('[data-work-asg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = store.getState().assignments.find((x) => x.id === btn.dataset.workAsg);
      if (target) openAssignmentWorkModal(target);
    });
  });

  container.querySelectorAll('[data-ics-asg]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = store.getState().assignments.find((x) => x.id === btn.dataset.icsAsg);
      if (!target) return;
      const sub = subjectMap.get(target.subjectId);
      const ics = generateAssignmentICS(target, sub ? sub.name : '');
      downloadICS(ics, `${target.title.slice(0, 20)}.ics`);
      await store.markAssignmentCalendarExported(target.id);
      showToast('カレンダーファイル（.ics）を生成しました');
    });
  });

  container.querySelectorAll('[data-toggle-asg]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await store.toggleAssignmentSubmitted(btn.dataset.toggleAsg);
      showToast('提出物ステータスを更新しました');
    });
  });

  container.querySelectorAll('[data-delete-asg]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (confirm('この提出物を削除しますか？')) {
        await store.deleteAssignment(btn.dataset.deleteAsg);
        showToast('提出物を削除しました');
      }
    });
  });
}
