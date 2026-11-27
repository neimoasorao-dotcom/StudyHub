import { store } from './store.js';
import {
  getLocalDateString,
  addDaysToDateString,
  formatShortDate,
  generateAssignmentICS,
  downloadICS,
  escapeHtml
} from './logic.js';

export function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 2800);
}

export function closeModal() {
  const backdrop = document.getElementById('modal-backdrop');
  const content = document.getElementById('modal-content');
  if (backdrop) backdrop.classList.add('hidden');
  if (content) content.innerHTML = '';
}

function getActiveSubjects(state) {
  return [...state.subjects]
    .filter((s) => !s.archived)
    .sort((a, b) => (a.order || 0) - (b.order || 0));
}

function getMaterialsForSubject(state, subjectId) {
  return [...state.materials]
    .filter((m) => !m.archived && m.subjectId === subjectId)
    .sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0));
}

// Builds the 3-tap Study Log Form inside any container (both Modal & PC 2-Pane)
export function renderInlineStudyForm(container, options = {}) {
  const state = store.getState();
  const subjects = getActiveSubjects(state);
  const last = store.getLastSelection();

  let selectedSubjectId =
    options.subjectId ||
    (subjects.some((s) => s.id === last.subjectId) ? last.subjectId : subjects[0]?.id || '');
  let selectedMaterialId = options.materialId ?? (last.subjectId === selectedSubjectId ? last.materialId || '' : '');
  let durationMin = options.durationMin || 30;
  let memoVal = options.memo ?? '';
  let createReview = options.createReview ?? true;
  let dateStr = options.dateStr || getLocalDateString();

  const renderForm = () => {
    const materials = getMaterialsForSubject(store.getState(), selectedSubjectId);
    if (selectedMaterialId && !materials.some((m) => m.id === selectedMaterialId)) {
      selectedMaterialId = '';
    }
    const nextReviewPreview = formatShortDate(addDaysToDateString(dateStr, 1));
    const memoPlaceholder = last.memo ? `前回: ${last.memo}` : '例: 青チャート 例題45-50 / p.32-35';

    container.innerHTML = `
      <form class="study-log-form" novalidate>
        ${options.titleBanner ? `<div class="form-group"><span class="tag-badge">${escapeHtml(options.titleBanner)}</span></div>` : ''}

        <div class="form-group">
          <label class="form-label">科目</label>
          <div class="chip-scroll" data-role="subject-chips">
            ${subjects
              .map(
                (s) => `
              <button type="button" class="chip ${s.id === selectedSubjectId ? 'selected' : ''}" data-subject-id="${escapeHtml(s.id)}">
                <span class="chip-dot" style="background:${escapeHtml(s.color)}"></span>
                ${escapeHtml(s.name)}
              </button>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">教材（任意・最近使った順）</label>
          <div class="chip-scroll" data-role="material-chips">
            <button type="button" class="chip ${selectedMaterialId === '' ? 'selected' : ''}" data-material-id="">指定なし</button>
            ${materials
              .map(
                (m) => `
              <button type="button" class="chip ${m.id === selectedMaterialId ? 'selected' : ''}" data-material-id="${escapeHtml(m.id)}">
                ${escapeHtml(m.name)}
              </button>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">勉強時間（分）</label>
          <div class="chip-row" style="margin-bottom:8px;">
            ${[15, 30, 45, 60]
              .map(
                (min) => `
              <button type="button" class="chip ${Number(durationMin) === min ? 'selected' : ''}" data-preset-min="${min}">${min}分</button>
            `
              )
              .join('')}
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <input type="number" class="input" data-role="duration-input" min="1" max="600" value="${Number(durationMin)}" style="max-width:120px;">
            <span style="font-size:13px;color:var(--text-muted);">分</span>
            <input type="date" class="input" data-role="date-input" value="${escapeHtml(dateStr)}" style="margin-left:auto;max-width:165px;">
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">範囲・メモ（任意）</label>
          <input type="text" class="input" data-role="memo-input" value="${escapeHtml(memoVal)}" placeholder="${escapeHtml(memoPlaceholder)}">
        </div>

        <div class="toggle-row">
          <div>
            <div class="toggle-label">復習リストに追加（固定プリセット）</div>
            <div class="toggle-sub">初回: ${escapeHtml(nextReviewPreview)}（+1日 → +3日 → +7日 → +14日）</div>
          </div>
          <label class="switch">
            <input type="checkbox" data-role="review-toggle" ${createReview ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        </div>

        <button type="submit" class="btn btn-primary btn-block">記録する</button>
      </form>
    `;

    const form = container.querySelector('.study-log-form');
    form.querySelectorAll('[data-subject-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedSubjectId = btn.dataset.subjectId;
        selectedMaterialId = '';
        renderForm();
      });
    });

    form.querySelectorAll('[data-material-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedMaterialId = btn.dataset.materialId;
        renderForm();
      });
    });

    form.querySelectorAll('[data-preset-min]').forEach((btn) => {
      btn.addEventListener('click', () => {
        durationMin = Number(btn.dataset.presetMin);
        renderForm();
      });
    });

    const durInput = form.querySelector('[data-role="duration-input"]');
    durInput.addEventListener('input', (e) => {
      durationMin = Number(e.target.value) || 0;
    });

    const dateInput = form.querySelector('[data-role="date-input"]');
    dateInput.addEventListener('change', (e) => {
      dateStr = e.target.value || getLocalDateString();
      renderForm();
    });

    const memoInput = form.querySelector('[data-role="memo-input"]');
    memoInput.addEventListener('input', (e) => {
      memoVal = e.target.value;
    });

    const revToggle = form.querySelector('[data-role="review-toggle"]');
    revToggle.addEventListener('change', (e) => {
      createReview = e.target.checked;
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!selectedSubjectId) {
        showToast('科目を選択してください');
        return;
      }
      if (!durationMin || durationMin <= 0) {
        showToast('1分以上の勉強時間を入力してください');
        return;
      }

      const matObj = store.getState().materials.find((m) => m.id === selectedMaterialId);
      const finalMemo = memoVal.trim() || (matObj ? matObj.name : '');

      const { createdReview } = await store.addStudyLog({
        subjectId: selectedSubjectId,
        materialId: selectedMaterialId,
        durationMin,
        memo: finalMemo,
        dateStr,
        originType: options.originType || 'normal',
        originId: options.originId || '',
        createReview
      });

      if (options.onAssignmentStatusUpdate && options.originId) {
        await options.onAssignmentStatusUpdate();
      }

      const toastMsg = createdReview
        ? `記録しました（${formatShortDate(createdReview.nextReviewDate)}に復習予定）`
        : '勉強を記録しました';
      showToast(toastMsg);

      if (typeof options.onSaved === 'function') {
        options.onSaved();
      } else {
        memoVal = '';
        renderForm();
      }
    });
  };

  renderForm();
}

function renderAssignmentForm(container, onSaved) {
  const state = store.getState();
  const subjects = getActiveSubjects(state);
  let title = '';
  let selectedSubjectId = subjects[0]?.id || '';
  let source = '学校';
  let dueDate = addDaysToDateString(getLocalDateString(), 1);
  let dueTime = '08:30';
  let memo = '';

  const render = () => {
    const today = getLocalDateString();
    const d1 = addDaysToDateString(today, 1);
    const d3 = addDaysToDateString(today, 3);
    const d7 = addDaysToDateString(today, 7);

    container.innerHTML = `
      <form class="assignment-form" novalidate>
        <div class="form-group">
          <label class="form-label">課題タイトル（必須）</label>
          <input type="text" class="input" data-role="asg-title" value="${escapeHtml(title)}" placeholder="例: 化学リードα p.20-25 提出" required>
        </div>

        <div class="form-group">
          <label class="form-label">科目</label>
          <div class="chip-scroll">
            ${subjects
              .map(
                (s) => `
              <button type="button" class="chip ${s.id === selectedSubjectId ? 'selected' : ''}" data-asg-sub="${escapeHtml(s.id)}">
                <span class="chip-dot" style="background:${escapeHtml(s.color)}"></span>
                ${escapeHtml(s.name)}
              </button>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">発生元</label>
          <div class="chip-row">
            ${['学校', '塾', 'その他']
              .map(
                (src) => `
              <button type="button" class="chip ${source === src ? 'selected' : ''}" data-asg-src="${src}">${src}</button>
            `
              )
              .join('')}
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">締切日時</label>
          <div class="chip-row" style="margin-bottom:8px;">
            <button type="button" class="chip ${dueDate === d1 ? 'selected' : ''}" data-due-preset="${d1}">明日</button>
            <button type="button" class="chip ${dueDate === d3 ? 'selected' : ''}" data-due-preset="${d3}">3日後</button>
            <button type="button" class="chip ${dueDate === d7 ? 'selected' : ''}" data-due-preset="${d7}">1週間後</button>
          </div>
          <div style="display:flex;gap:8px;">
            <input type="date" class="input" data-role="due-date" value="${escapeHtml(dueDate)}">
            <input type="time" class="input" data-role="due-time" value="${escapeHtml(dueTime)}" style="max-width:130px;">
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">メモ（提出方法など・任意）</label>
          <input type="text" class="input" data-role="asg-memo" value="${escapeHtml(memo)}" placeholder="例: 朝HRで紙回収 / Classroom提出">
        </div>

        <button type="submit" class="btn btn-primary btn-block">提出物を保存する</button>
      </form>
    `;

    const form = container.querySelector('.assignment-form');
    form.querySelector('[data-role="asg-title"]').addEventListener('input', (e) => {
      title = e.target.value;
    });
    form.querySelector('[data-role="asg-memo"]').addEventListener('input', (e) => {
      memo = e.target.value;
    });
    form.querySelector('[data-role="due-date"]').addEventListener('change', (e) => {
      dueDate = e.target.value;
      render();
    });
    form.querySelector('[data-role="due-time"]').addEventListener('change', (e) => {
      dueTime = e.target.value;
    });
    form.querySelectorAll('[data-asg-sub]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedSubjectId = b.dataset.asgSub;
        render();
      });
    });
    form.querySelectorAll('[data-asg-src]').forEach((b) => {
      b.addEventListener('click', () => {
        source = b.dataset.asgSrc;
        render();
      });
    });
    form.querySelectorAll('[data-due-preset]').forEach((b) => {
      b.addEventListener('click', () => {
        dueDate = b.dataset.duePreset;
        render();
      });
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!title.trim()) {
        showToast('課題タイトルを入力してください');
        return;
      }
      const dueDateTime = dueTime ? `${dueDate}T${dueTime}` : `${dueDate}T23:59`;
      const created = await store.addAssignment({
        title,
        subjectId: selectedSubjectId,
        source,
        dueDateTime,
        memo
      });
      showToast('提出物を登録しました');
      onSaved(created);
    });
  };

  render();
}

function renderAssignmentPostSaveSheet(container, assignment) {
  const sub = store.getState().subjects.find((s) => s.id === assignment.subjectId);
  container.innerHTML = `
    <div style="text-align:center;padding:8px 4px;">
      <div style="font-size:32px;margin-bottom:6px;">📅</div>
      <h3 style="margin:0 0 6px;font-size:17px;">提出物を登録しました</h3>
      <p style="margin:0 0 16px;font-size:13px;color:var(--text-muted);">
        「${escapeHtml(assignment.title)}」の締切通知（前日21:00・当日7:00）をiOS / OS標準カレンダーに登録できます。
      </p>
      <div style="display:flex;flex-direction:column;gap:10px;">
        <button type="button" class="btn btn-primary btn-block" id="btn-export-ics-now">
          📅 そのままカレンダーに通知登録（.ics）
        </button>
        <button type="button" class="btn btn-secondary btn-block" id="btn-close-post-save">
          あとで登録する（閉じる）
        </button>
      </div>
    </div>
  `;

  container.querySelector('#btn-export-ics-now').addEventListener('click', async () => {
    const ics = generateAssignmentICS(assignment, sub ? sub.name : '');
    downloadICS(ics, `${assignment.title.slice(0, 20)}.ics`);
    await store.markAssignmentCalendarExported(assignment.id);
    showToast('カレンダーファイル（.ics）を生成しました');
    closeModal();
  });

  container.querySelector('#btn-close-post-save').addEventListener('click', closeModal);
}

export function openQuickModal(initialTab = 'study') {
  const backdrop = document.getElementById('modal-backdrop');
  const content = document.getElementById('modal-content');
  if (!backdrop || !content) return;

  let activeTab = initialTab;

  const renderModal = () => {
    content.innerHTML = `
      <div class="modal-header">
        <div class="segment-control">
          <button type="button" class="segment-btn ${activeTab === 'study' ? 'active' : ''}" data-modal-tab="study">勉強を記録</button>
          <button type="button" class="segment-btn ${activeTab === 'assignment' ? 'active' : ''}" data-modal-tab="assignment">提出物を追加</button>
        </div>
        <button type="button" class="icon-btn" id="modal-close-btn" aria-label="閉じる">✕</button>
      </div>
      <div id="modal-body-slot"></div>
    `;

    content.querySelector('#modal-close-btn').addEventListener('click', closeModal);
    content.querySelectorAll('[data-modal-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.modalTab;
        renderModal();
      });
    });

    const slot = content.querySelector('#modal-body-slot');
    if (activeTab === 'study') {
      renderInlineStudyForm(slot, { onSaved: closeModal });
    } else {
      renderAssignmentForm(slot, (created) => {
        renderAssignmentPostSaveSheet(slot, created);
      });
    }
  };

  renderModal();
  backdrop.classList.remove('hidden');
}

export function openAssignmentWorkModal(assignment) {
  const backdrop = document.getElementById('modal-backdrop');
  const content = document.getElementById('modal-content');
  if (!backdrop || !content) return;

  let markSubmittedAfter = false;

  content.innerHTML = `
    <div class="modal-header">
      <h3 style="margin:0;font-size:16px;">提出物の作業を記録</h3>
      <button type="button" class="icon-btn" id="modal-close-btn" aria-label="閉じる">✕</button>
    </div>
    <div class="toggle-row" style="background:var(--success-soft);margin-bottom:12px;">
      <div>
        <div class="toggle-label" style="color:var(--success);">この記録と同時に「提出済み」にする</div>
      </div>
      <label class="switch">
        <input type="checkbox" id="work-mark-submitted">
        <span class="slider"></span>
      </label>
    </div>
    <div id="modal-work-slot"></div>
  `;

  content.querySelector('#modal-close-btn').addEventListener('click', closeModal);
  content.querySelector('#work-mark-submitted').addEventListener('change', (e) => {
    markSubmittedAfter = e.target.checked;
  });

  renderInlineStudyForm(content.querySelector('#modal-work-slot'), {
    subjectId: assignment.subjectId,
    memo: assignment.title,
    createReview: false,
    originType: 'assignment',
    originId: assignment.id,
    titleBanner: `課題: ${assignment.title}`,
    onAssignmentStatusUpdate: async () => {
      const nextStatus = markSubmittedAfter ? 'submitted' : 'in_progress';
      await store.updateAssignment(assignment.id, { status: nextStatus });
    },
    onSaved: closeModal
  });

  backdrop.classList.remove('hidden');
}

export function openEditLogModal(log) {
  const backdrop = document.getElementById('modal-backdrop');
  const content = document.getElementById('modal-content');
  if (!backdrop || !content) return;

  const state = store.getState();
  const subjects = state.subjects;

  content.innerHTML = `
    <div class="modal-header">
      <h3 style="margin:0;font-size:16px;">勉強記録を編集</h3>
      <button type="button" class="icon-btn" id="modal-close-btn" aria-label="閉じる">✕</button>
    </div>
    <form id="edit-log-form">
      <div class="form-group">
        <label class="form-label">科目</label>
        <select class="select" id="edit-log-subject">
          ${subjects
            .map(
              (s) => `<option value="${escapeHtml(s.id)}" ${s.id === log.subjectId ? 'selected' : ''}>${escapeHtml(s.name)}</option>`
            )
            .join('')}
        </select>
      </div>
      <div class="form-group">
        <label class="form-label">日付</label>
        <input type="date" class="input" id="edit-log-date" value="${escapeHtml(log.date)}">
      </div>
      <div class="form-group">
        <label class="form-label">勉強時間（分）</label>
        <input type="number" class="input" id="edit-log-duration" min="1" max="600" value="${Number(log.durationMin)}">
      </div>
      <div class="form-group">
        <label class="form-label">範囲・メモ</label>
        <input type="text" class="input" id="edit-log-memo" value="${escapeHtml(log.memo || '')}">
      </div>
      <div style="display:flex;gap:8px;">
        <button type="submit" class="btn btn-primary" style="flex:1;">変更を保存</button>
        <button type="button" class="btn btn-danger-ghost" id="edit-log-delete">削除</button>
      </div>
    </form>
  `;

  content.querySelector('#modal-close-btn').addEventListener('click', closeModal);
  content.querySelector('#edit-log-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const durationMin = Number(content.querySelector('#edit-log-duration').value) || 0;
    if (durationMin <= 0) {
      showToast('1分以上を入力してください');
      return;
    }
    await store.updateStudyLog(log.id, {
      subjectId: content.querySelector('#edit-log-subject').value,
      date: content.querySelector('#edit-log-date').value,
      durationMin,
      memo: content.querySelector('#edit-log-memo').value.trim()
    });
    showToast('記録を更新しました');
    closeModal();
  });

  content.querySelector('#edit-log-delete').addEventListener('click', async () => {
    if (confirm('この勉強記録を削除しますか？')) {
      await store.deleteStudyLog(log.id);
      showToast('記録を削除しました');
      closeModal();
    }
  });

  backdrop.classList.remove('hidden');
}
