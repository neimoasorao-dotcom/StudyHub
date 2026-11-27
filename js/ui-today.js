import { store } from './store.js';
import {
  REVIEW_STAGE_LABELS,
  getLocalDateString,
  diffDays,
  formatDuration,
  formatShortDate,
  getAssignmentUrgency,
  formatRemainingTime,
  escapeHtml
} from './logic.js';
import { renderInlineStudyForm, showToast } from './ui-modal.js';

let expandedReviewId = null;
let selectedReviewMinutes = 15;

export function renderTodayView(state) {
  const mainCol = document.getElementById('today-main-col');
  const quickPanel = document.getElementById('today-quick-panel');
  if (!mainCol) return;

  const todayStr = getLocalDateString();
  const now = new Date();
  const subjectMap = new Map(state.subjects.map((s) => [s.id, s]));
  const materialMap = new Map(state.materials.map((m) => [m.id, m]));

  // 1. Urgent Assignments (overdue or <= 48h, not submitted)
  const urgentAssignments = state.assignments
    .filter((a) => a.status !== 'submitted')
    .map((a) => ({ ...a, urgency: getAssignmentUrgency(a.dueDateTime, now) }))
    .filter((a) => a.urgency.level !== 'normal')
    .sort((a, b) => a.urgency.hoursLeft - b.urgency.hoursLeft)
    .slice(0, 3);

  const hasOverdueAsg = urgentAssignments.some((a) => a.urgency.level === 'overdue');
  const hasUrgentAsg = urgentAssignments.some((a) => a.urgency.level === 'urgent');
  const alertClass = hasOverdueAsg
    ? 'alert-panel'
    : hasUrgentAsg
      ? 'alert-panel alert-warning-only'
      : 'alert-panel alert-caution-only';

  // 2. Today's study total
  const todayMinutes = state.studyLogs
    .filter((l) => l.date === todayStr)
    .reduce((sum, l) => sum + (Number(l.durationMin) || 0), 0);

  // 3. Today's Reviews (due today or overdue, active)
  const dueReviews = state.reviewItems
    .filter((r) => r.status === 'active' && r.nextReviewDate <= todayStr)
    .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));

  const overdueReviewCount = dueReviews.filter((r) => r.nextReviewDate < todayStr).length;

  mainCol.innerHTML = `
    ${
      urgentAssignments.length > 0
        ? `
      <div class="section-block">
        <div class="${alertClass}">
          <div class="section-header" style="margin-bottom:8px;">
            <h2 class="section-title">⚠️ 締切が近い提出物</h2>
            <span class="count-pill">${urgentAssignments.length}件</span>
          </div>
          <div class="alert-list">
            ${urgentAssignments
              .map((a) => {
                const sub = subjectMap.get(a.subjectId);
                const rem = formatRemainingTime(a.dueDateTime, now);
                const tagCls =
                  a.urgency.level === 'overdue'
                    ? 'tag-overdue'
                    : a.urgency.level === 'urgent'
                      ? 'tag-urgent'
                      : 'tag-soon';
                return `
                <div class="alert-row">
                  <div class="alert-row-main">
                    <div class="alert-row-title">${escapeHtml(a.title)}</div>
                    <div class="alert-row-meta">
                      <span class="subject-badge" style="background:${escapeHtml(sub?.color || '#64748b')}">${escapeHtml(sub?.name || '未分類')}</span>
                      <span class="tag-badge ${tagCls}">${escapeHtml(rem)}</span>
                    </div>
                  </div>
                  <button type="button" class="btn btn-secondary btn-sm" data-quick-submit-asg="${escapeHtml(a.id)}">提出済</button>
                </div>
              `;
              })
              .join('')}
          </div>
        </div>
      </div>
    `
        : ''
    }

    <div class="section-block">
      <div class="summary-strip">
        <div class="summary-tile">
          <div class="summary-label">今日の勉強時間</div>
          <div class="summary-value">${escapeHtml(formatDuration(todayMinutes))}</div>
        </div>
        <div class="summary-tile">
          <div class="summary-label">今日の残り復習</div>
          <div class="summary-value">${dueReviews.length}件</div>
        </div>
      </div>
    </div>

    <div class="section-block">
      <div class="section-header">
        <h2 class="section-title">
          今日の復習
          <span class="count-pill">${dueReviews.length}</span>
        </h2>
        ${
          overdueReviewCount >= 3
            ? `<button type="button" class="btn btn-secondary btn-sm" id="btn-slide-overdue">遅延分(${overdueReviewCount})を明日へ</button>`
            : ''
        }
      </div>

      ${
        dueReviews.length === 0
          ? `<div class="empty-state">今日予定されている復習はありません。<br>勉強を記録すると自動で明日の復習が予約されます。</div>`
          : `
        <div class="card-stack">
          ${dueReviews
            .map((r) => {
              const sub = subjectMap.get(r.subjectId);
              const mat = materialMap.get(r.materialId);
              const delayDays = diffDays(r.nextReviewDate, todayStr);
              const stageLabel = REVIEW_STAGE_LABELS[r.stage] || `第${(r.stage || 0) + 1}回`;
              const isExpanded = expandedReviewId === r.id;

              return `
              <div class="review-card" style="border-left-color:${escapeHtml(sub?.color || '#2563eb')}">
                <div class="review-card-top">
                  <div class="review-card-info">
                    <div class="review-card-meta">
                      <span class="subject-badge" style="background:${escapeHtml(sub?.color || '#64748b')}">${escapeHtml(sub?.name || '未分類')}</span>
                      <span class="tag-badge">${escapeHtml(stageLabel)}</span>
                      ${delayDays > 0 ? `<span class="tag-badge tag-overdue">遅延 ${delayDays}日</span>` : ''}
                    </div>
                    <div class="review-card-title">${escapeHtml(r.title)}</div>
                    ${mat ? `<div class="review-card-sub">教材: ${escapeHtml(mat.name)}</div>` : ''}
                  </div>
                  <button
                    type="button"
                    class="check-circle-btn ${isExpanded ? 'active' : ''}"
                    data-expand-review="${escapeHtml(r.id)}"
                    aria-label="復習を完了する"
                  >✓</button>
                </div>

                ${
                  isExpanded
                    ? `
                  <div class="review-inline-drawer">
                    <div class="review-inline-row">
                      <span style="font-size:12px;font-weight:700;color:var(--text-muted);">復習にかかった時間（勉強記録に自動加算）</span>
                      <div class="chip-row">
                        ${[5, 15, 30, 45]
                          .map(
                            (min) => `
                          <button type="button" class="chip ${selectedReviewMinutes === min ? 'selected' : ''}" data-rev-min="${min}">${min}分</button>
                        `
                          )
                          .join('')}
                      </div>
                    </div>
                    <div class="review-inline-row">
                      <button type="button" class="btn btn-danger-ghost btn-sm" data-delete-review="${escapeHtml(r.id)}">リストから削除</button>
                      <button type="button" class="btn btn-success btn-sm" data-confirm-review="${escapeHtml(r.id)}">完了して記録（${selectedReviewMinutes}分）</button>
                    </div>
                  </div>
                `
                    : ''
                }
              </div>
            `;
            })
            .join('')}
        </div>
      `
      }
    </div>
  `;

  // Bind alert quick submit
  mainCol.querySelectorAll('[data-quick-submit-asg]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await store.toggleAssignmentSubmitted(btn.dataset.quickSubmitAsg);
      showToast('提出済みにしました');
    });
  });

  // Bind slide overdue
  const slideBtn = mainCol.querySelector('#btn-slide-overdue');
  if (slideBtn) {
    slideBtn.addEventListener('click', async () => {
      const count = await store.slideOverdueReviewsToTomorrow();
      showToast(`遅延していた${count}件を明日にスライドしました`);
    });
  }

  // Bind review expand/complete/delete
  mainCol.querySelectorAll('[data-expand-review]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.expandReview;
      expandedReviewId = expandedReviewId === id ? null : id;
      selectedReviewMinutes = 15;
      renderTodayView(store.getState());
    });
  });

  mainCol.querySelectorAll('[data-rev-min]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedReviewMinutes = Number(btn.dataset.revMin);
      renderTodayView(store.getState());
    });
  });

  mainCol.querySelectorAll('[data-confirm-review]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const updated = await store.completeReviewItem(
        btn.dataset.confirmReview,
        selectedReviewMinutes
      );
      expandedReviewId = null;
      if (updated?.status === 'mastered') {
        showToast(`全4回の復習を習得完了！（${selectedReviewMinutes}分を記録）`);
      } else if (updated) {
        showToast(
          `復習完了！次回は ${formatShortDate(updated.nextReviewDate)}（${selectedReviewMinutes}分を記録）`
        );
      }
    });
  });

  mainCol.querySelectorAll('[data-delete-review]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (confirm('この復習アイテムを削除しますか？')) {
        await store.deleteReviewItem(btn.dataset.deleteReview);
        expandedReviewId = null;
        showToast('復習アイテムを削除しました');
      }
    });
  });

  // PC 2-pane Quick Study Panel (rendered only if empty or subjects changed)
  if (quickPanel && !quickPanel.dataset.initialized) {
    quickPanel.dataset.initialized = 'true';
    quickPanel.innerHTML = `
      <div class="card">
        <div class="section-header" style="margin-bottom:12px;">
          <h2 class="section-title">⚡ クイック勉強記録</h2>
        </div>
        <div id="pc-quick-study-slot"></div>
      </div>
    `;
    renderInlineStudyForm(quickPanel.querySelector('#pc-quick-study-slot'));
  }
}

export function refreshPcQuickPanel() {
  const quickPanel = document.getElementById('today-quick-panel');
  if (!quickPanel) return;
  const slot = quickPanel.querySelector('#pc-quick-study-slot');
  if (slot) {
    renderInlineStudyForm(slot);
  }
}
