import { store } from './store.js';
import { exportBackupJSON, validateBackupData, escapeHtml } from './logic.js';
import { showToast } from './ui-modal.js';
import { refreshPcQuickPanel } from './ui-today.js';

export function renderSettingsView(state) {
  const container = document.getElementById('view-settings');
  if (!container) return;

  const user = store.getUser();
  const cloudAvailable = store.isCloudAvailable();
  const subjects = [...state.subjects].sort((a, b) => (a.order || 0) - (b.order || 0));
  const activeSubjects = subjects.filter((s) => !s.archived);
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  container.innerHTML = `
    <!-- Cloud Sync Card -->
    <div class="section-block">
      <div class="card">
        <h2 class="section-title" style="margin-bottom:8px;">☁️ スマホ・PC リアルタイム同期（Firebase）</h2>
        ${
          !cloudAvailable
            ? `
          <p style="margin:0;font-size:13px;color:var(--text-muted);">
            現在は<strong>ローカル保存モード</strong>で動作中です。iPhoneとPCでリアルタイム同期するには、<code>js/firebase-config.js</code> にFirebaseプロジェクトの設定値を貼り付けてください（手順は同梱の <code>README.md</code> を参照）。
          </p>
        `
            : user
              ? `
          <p style="margin:0 0 10px;font-size:13px;color:var(--text-muted);">
            連携中アカウント: <strong>${escapeHtml(user.email || user.displayName || 'Googleユーザー')}</strong><br>
            オフライン時の入力もローカルに保持され、電波復帰時に自動で同期されます。
          </p>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-google-signout">連携を解除（ログアウト）</button>
        `
              : `
          <p style="margin:0 0 10px;font-size:13px;color:var(--text-muted);">
            iPhoneとPCで同じGoogleアカウントを1回だけ連携すると、以降はログイン不要でリアルタイム同期されます。
          </p>
          <button type="button" class="btn btn-primary btn-sm" id="btn-google-signin">Googleで1タップ連携する</button>
        `
        }
      </div>
    </div>

    <!-- Subject Master -->
    <div class="section-block">
      <div class="card">
        <h2 class="section-title" style="margin-bottom:8px;">🎨 科目マスタ管理</h2>
        <div>
          ${subjects
            .map(
              (s) => `
            <div class="master-row">
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="chip-dot" style="width:12px;height:12px;background:${escapeHtml(s.color)}"></span>
                <span style="${s.archived ? 'text-decoration:line-through;color:var(--text-muted);' : 'font-weight:600;'}">${escapeHtml(s.name)}</span>
              </div>
              <button type="button" class="btn btn-ghost btn-sm" data-archive-sub="${escapeHtml(s.id)}">
                ${s.archived ? '復元' : '非表示'}
              </button>
            </div>
          `
            )
            .join('')}
        </div>
        <form id="add-subject-form" class="inline-form">
          <input type="color" id="new-sub-color" class="color-input" value="#e11d48" aria-label="科目カラー">
          <input type="text" id="new-sub-name" class="input" placeholder="新しい科目名" style="flex:1;min-width:140px;" required>
          <button type="submit" class="btn btn-primary btn-sm">追加</button>
        </form>
      </div>
    </div>

    <!-- Material Master -->
    <div class="section-block">
      <div class="card">
        <h2 class="section-title" style="margin-bottom:8px;">📚 教材・参考書マスタ</h2>
        ${
          state.materials.length === 0
            ? '<p style="margin:0 0 10px;font-size:13px;color:var(--text-muted);">よく使う参考書や問題集を登録しておくと、記録時に1タップで選べます。</p>'
            : `
          <div>
            ${state.materials
              .map((m) => {
                const sub = subjectMap.get(m.subjectId);
                return `
                <div class="master-row">
                  <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                    <span class="subject-badge" style="background:${escapeHtml(sub?.color || '#64748b')}">${escapeHtml(sub?.name || '未分類')}</span>
                    <span style="${m.archived ? 'text-decoration:line-through;color:var(--text-muted);' : 'font-weight:600;'}">${escapeHtml(m.name)}</span>
                  </div>
                  <button type="button" class="btn btn-ghost btn-sm" data-archive-mat="${escapeHtml(m.id)}">
                    ${m.archived ? '復元' : '完了'}
                  </button>
                </div>
              `;
              })
              .join('')}
          </div>
        `
        }
        <form id="add-material-form" class="inline-form">
          <select id="new-mat-sub" class="select" style="width:auto;min-width:110px;">
            ${activeSubjects.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('')}
          </select>
          <input type="text" id="new-mat-name" class="input" placeholder="例: 青チャート数学II+B" style="flex:1;min-width:150px;" required>
          <button type="submit" class="btn btn-primary btn-sm">追加</button>
        </form>
      </div>
    </div>

    <!-- Backup & PWA Update -->
    <div class="section-block">
      <div class="card">
        <h2 class="section-title" style="margin-bottom:10px;">💾 データバックアップ・アプリ更新</h2>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-export-json">JSONバックアップ保存</button>
          <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
            JSONから復元
            <input type="file" id="input-import-json" accept="application/json,.json" class="hidden">
          </label>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-update-app">アプリを最新に更新</button>
        </div>
      </div>
    </div>

    <!-- iOS Shortcuts Automation Guide -->
    <div class="section-block">
      <div class="card">
        <details class="guide-details">
          <summary>📱 iPhoneで毎朝自動で復習リストを開く設定ガイド</summary>
          <ol>
            <li>iPhone標準の<strong>「ショートカット」</strong>アプリを開き、下部タブの<strong>「オートメーション」</strong>から「＋」をタップ。</li>
            <li><strong>「時刻」</strong>を選び、毎朝チェックしたい時刻（例：7:30）と「毎日」「すぐに実行」を選択。</li>
            <li>アクションに<strong>「URLを開く」</strong>を追加し、このStudyHubのURLを設定すれば、通知代わりに毎朝自動で「今日」タブが開きます。</li>
          </ol>
        </details>
      </div>
    </div>
  `;

  // Google Sign-in / Sign-out
  const signInBtn = container.querySelector('#btn-google-signin');
  if (signInBtn) {
    signInBtn.addEventListener('click', async () => {
      try {
        await store.signInWithGoogle();
        showToast('Googleアカウントと連携しました');
      } catch (err) {
        showToast(err.message || 'ログインに失敗しました');
      }
    });
  }

  const signOutBtn = container.querySelector('#btn-google-signout');
  if (signOutBtn) {
    signOutBtn.addEventListener('click', async () => {
      await store.signOutGoogle();
      showToast('Google連携を解除しました');
    });
  }

  // Subject CRUD
  container.querySelector('#add-subject-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = container.querySelector('#new-sub-name').value.trim();
    const color = container.querySelector('#new-sub-color').value;
    if (!name) return;
    await store.addSubject({ name, color });
    refreshPcQuickPanel();
    showToast(`科目「${name}」を追加しました`);
  });

  container.querySelectorAll('[data-archive-sub]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await store.toggleArchiveSubject(btn.dataset.archiveSub);
      refreshPcQuickPanel();
    });
  });

  // Material CRUD
  container.querySelector('#add-material-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const subjectId = container.querySelector('#new-mat-sub').value;
    const name = container.querySelector('#new-mat-name').value.trim();
    if (!name || !subjectId) return;
    await store.addMaterial({ subjectId, name });
    refreshPcQuickPanel();
    showToast(`教材「${name}」を追加しました`);
  });

  container.querySelectorAll('[data-archive-mat]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await store.toggleArchiveMaterial(btn.dataset.archiveMat);
      refreshPcQuickPanel();
    });
  });

  // Backup Export / Import
  container.querySelector('#btn-export-json').addEventListener('click', () => {
    exportBackupJSON(store.getState());
    showToast('バックアップJSONを保存しました');
  });

  container.querySelector('#input-import-json').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const check = validateBackupData(parsed);
      if (!check.valid) {
        showToast(check.error);
        return;
      }
      if (!confirm('現在のデータをバックアップの内容で上書き復元しますか？')) return;
      await store.importFullBackup(check.data);
      refreshPcQuickPanel();
      showToast('バックアップからデータを復元しました');
    } catch (_) {
      showToast('JSONファイルの読み込みに失敗しました');
    } finally {
      e.target.value = '';
    }
  });

  // Service Worker Update
  container.querySelector('#btn-update-app').addEventListener('click', async () => {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
    }
    window.location.reload();
  });
}
