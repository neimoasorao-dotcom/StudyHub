import { isFirebaseConfigured, initFirebaseServices } from './firebase-config.js';
import {
  generateId,
  getLocalDateString,
  addDaysToDateString,
  createInitialReviewItem,
  advanceReviewItem
} from './logic.js';

const LOCAL_DATA_KEY = 'studyhub_local_data_v1';
const LAST_SELECTION_KEY = 'studyhub_last_selection_v1';

const DEFAULT_SUBJECTS = [
  { id: 'sub_math', name: '数学', color: '#2563eb', order: 1, archived: false, updatedAt: 1 },
  { id: 'sub_eng', name: '英語', color: '#7c3aed', order: 2, archived: false, updatedAt: 1 },
  { id: 'sub_phys', name: '物理', color: '#0891b2', order: 3, archived: false, updatedAt: 1 },
  { id: 'sub_chem', name: '化学', color: '#059669', order: 4, archived: false, updatedAt: 1 },
  { id: 'sub_jpn', name: '国語', color: '#d97706', order: 5, archived: false, updatedAt: 1 },
  { id: 'sub_soc', name: '社会・その他', color: '#64748b', order: 6, archived: false, updatedAt: 1 }
];

const COLLECTIONS = ['subjects', 'materials', 'studyLogs', 'reviewItems', 'assignments'];

class StudyStore {
  constructor() {
    this.state = {
      subjects: [],
      materials: [],
      studyLogs: [],
      reviewItems: [],
      assignments: []
    };
    this.listeners = new Set();
    this.firebase = null;
    this.user = null;
    this.unsubscribes = [];
    this.syncStatus = 'local'; // 'local' | 'syncing' | 'synced' | 'offline'
    this.pendingWrites = false;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) {
      fn(this.state);
    }
  }

  getState() {
    return this.state;
  }

  getUser() {
    return this.user;
  }

  isCloudAvailable() {
    return isFirebaseConfigured();
  }

  getSyncStatus() {
    if (!this.user) return 'local';
    if (!navigator.onLine || this.pendingWrites) return 'offline';
    return this.syncStatus;
  }

  async init() {
    this.loadLocal();
    window.addEventListener('online', () => this.emit());
    window.addEventListener('offline', () => this.emit());

    if (isFirebaseConfigured()) {
      try {
        this.firebase = await initFirebaseServices();
        const { auth, authMod } = this.firebase;
        authMod.onAuthStateChanged(auth, async (user) => {
          this.user = user;
          if (user) {
            this.syncStatus = 'syncing';
            this.emit();
            this.attachCloudListeners(user.uid);
          } else {
            this.detachCloudListeners();
            this.syncStatus = 'local';
            this.loadLocal();
            this.emit();
          }
        });
      } catch (err) {
        console.error('Firebase init failed, using local mode:', err);
        this.syncStatus = 'local';
      }
    }
    this.emit();
  }

  loadLocal() {
    try {
      const raw = localStorage.getItem(LOCAL_DATA_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        for (const col of COLLECTIONS) {
          this.state[col] = Array.isArray(parsed[col]) ? parsed[col] : [];
        }
      }
    } catch (err) {
      console.error('Failed to read localStorage:', err);
    }
    if (this.state.subjects.length === 0) {
      this.state.subjects = DEFAULT_SUBJECTS.map((s) => ({ ...s }));
      this.saveLocal();
    }
  }

  saveLocal() {
    try {
      localStorage.setItem(LOCAL_DATA_KEY, JSON.stringify(this.state));
    } catch (err) {
      console.error('Failed to write localStorage:', err);
    }
  }

  detachCloudListeners() {
    for (const unsub of this.unsubscribes) {
      try {
        unsub();
      } catch (_) {
        // ignore
      }
    }
    this.unsubscribes = [];
  }

  attachCloudListeners(uid) {
    this.detachCloudListeners();
    const { db, fsMod } = this.firebase;
    let initialLoadedCount = 0;

    for (const colName of COLLECTIONS) {
      const colRef = fsMod.collection(db, 'users', uid, colName);
      const unsub = fsMod.onSnapshot(
        colRef,
        { includeMetadataChanges: true },
        async (snapshot) => {
          const items = [];
          snapshot.forEach((docSnap) => {
            items.push({ ...docSnap.data(), id: docSnap.id });
          });

          // Seed default subjects if brand new cloud account
          if (colName === 'subjects' && items.length === 0 && !snapshot.metadata.fromCache) {
            for (const sub of DEFAULT_SUBJECTS) {
              await this.writeDoc('subjects', sub);
            }
            return;
          }

          this.state[colName] = items;
          this.pendingWrites = snapshot.metadata.hasPendingWrites;
          initialLoadedCount += 1;
          if (initialLoadedCount >= COLLECTIONS.length) {
            this.syncStatus = navigator.onLine ? 'synced' : 'offline';
          }
          this.saveLocal();
          this.emit();
        },
        (err) => {
          console.error(`Snapshot error on ${colName}:`, err);
          this.syncStatus = 'offline';
          this.emit();
        }
      );
      this.unsubscribes.push(unsub);
    }
  }

  async signInWithGoogle() {
    if (!this.firebase) {
      throw new Error('Firebase設定が未入力です（js/firebase-config.js を確認してください）。');
    }
    const { auth, authMod } = this.firebase;
    const provider = new authMod.GoogleAuthProvider();
    await authMod.signInWithPopup(auth, provider);
  }

  async signOutGoogle() {
    if (!this.firebase) return;
    const { auth, authMod } = this.firebase;
    await authMod.signOut(auth);
  }

  async writeDoc(colName, docObj) {
    const idx = this.state[colName].findIndex((x) => x.id === docObj.id);
    if (idx >= 0) {
      this.state[colName][idx] = docObj;
    } else {
      this.state[colName].push(docObj);
    }
    this.saveLocal();
    this.emit();

    if (this.user && this.firebase) {
      const { db, fsMod } = this.firebase;
      const ref = fsMod.doc(db, 'users', this.user.uid, colName, docObj.id);
      fsMod.setDoc(ref, docObj).catch((err) => console.error('Cloud write failed:', err));
    }
  }

  async removeDoc(colName, id) {
    this.state[colName] = this.state[colName].filter((x) => x.id !== id);
    this.saveLocal();
    this.emit();

    if (this.user && this.firebase) {
      const { db, fsMod } = this.firebase;
      const ref = fsMod.doc(db, 'users', this.user.uid, colName, id);
      fsMod.deleteDoc(ref).catch((err) => console.error('Cloud delete failed:', err));
    }
  }

  // Last-used selection helpers for 3-tap quick entry
  getLastSelection() {
    try {
      return JSON.parse(localStorage.getItem(LAST_SELECTION_KEY) || '{}');
    } catch (_) {
      return {};
    }
  }

  setLastSelection(partial) {
    const current = this.getLastSelection();
    localStorage.setItem(LAST_SELECTION_KEY, JSON.stringify({ ...current, ...partial }));
  }

  // ---- Subjects ----
  async addSubject({ name, color }) {
    const maxOrder = this.state.subjects.reduce((m, s) => Math.max(m, s.order || 0), 0);
    const subject = {
      id: generateId('sub'),
      name: name.trim(),
      color: color || '#2563eb',
      order: maxOrder + 1,
      archived: false,
      updatedAt: Date.now()
    };
    await this.writeDoc('subjects', subject);
    return subject;
  }

  async toggleArchiveSubject(id) {
    const target = this.state.subjects.find((s) => s.id === id);
    if (!target) return;
    await this.writeDoc('subjects', {
      ...target,
      archived: !target.archived,
      updatedAt: Date.now()
    });
  }

  // ---- Materials ----
  async addMaterial({ subjectId, name }) {
    const material = {
      id: generateId('mat'),
      subjectId,
      name: name.trim(),
      archived: false,
      lastUsedAt: Date.now(),
      updatedAt: Date.now()
    };
    await this.writeDoc('materials', material);
    return material;
  }

  async toggleArchiveMaterial(id) {
    const target = this.state.materials.find((m) => m.id === id);
    if (!target) return;
    await this.writeDoc('materials', {
      ...target,
      archived: !target.archived,
      updatedAt: Date.now()
    });
  }

  // ---- Study Logs (+ auto ReviewItem creation) ----
  async addStudyLog({
    subjectId,
    materialId = '',
    durationMin,
    memo = '',
    dateStr = getLocalDateString(),
    originType = 'normal',
    originId = '',
    createReview = false
  }) {
    const now = Date.now();
    const log = {
      id: generateId('log'),
      date: dateStr,
      loggedAt: now,
      subjectId,
      materialId,
      durationMin: Number(durationMin) || 0,
      memo: memo.trim(),
      originType,
      originId,
      updatedAt: now
    };
    await this.writeDoc('studyLogs', log);

    if (materialId) {
      const mat = this.state.materials.find((m) => m.id === materialId);
      if (mat) {
        await this.writeDoc('materials', { ...mat, lastUsedAt: now, updatedAt: now });
      }
    }

    this.setLastSelection({
      subjectId,
      materialId,
      memo: memo.trim()
    });

    let createdReview = null;
    if (createReview) {
      createdReview = createInitialReviewItem(log, dateStr);
      await this.writeDoc('reviewItems', createdReview);
    }

    return { log, createdReview };
  }

  async updateStudyLog(id, updates) {
    const target = this.state.studyLogs.find((l) => l.id === id);
    if (!target) return;
    await this.writeDoc('studyLogs', {
      ...target,
      ...updates,
      updatedAt: Date.now()
    });
  }

  async deleteStudyLog(id) {
    await this.removeDoc('studyLogs', id);
  }

  // ---- Review Items (+ auto StudyLog on completion) ----
  async addReviewFromLog(log) {
    const item = createInitialReviewItem(log, getLocalDateString());
    await this.writeDoc('reviewItems', item);
    return item;
  }

  async completeReviewItem(reviewId, durationMin = 15) {
    const item = this.state.reviewItems.find((r) => r.id === reviewId);
    if (!item) return null;

    const todayStr = getLocalDateString();
    const updatedReview = advanceReviewItem(item, todayStr);
    await this.writeDoc('reviewItems', updatedReview);

    // Auto-count into StudyLogs
    await this.addStudyLog({
      subjectId: item.subjectId,
      materialId: item.materialId || '',
      durationMin: Number(durationMin) || 15,
      memo: `[復習] ${item.title}`,
      dateStr: todayStr,
      originType: 'review',
      originId: item.id,
      createReview: false
    });

    return updatedReview;
  }

  async slideOverdueReviewsToTomorrow() {
    const todayStr = getLocalDateString();
    const tomorrowStr = addDaysToDateString(todayStr, 1);
    const overdue = this.state.reviewItems.filter(
      (r) => r.status === 'active' && r.nextReviewDate < todayStr
    );
    for (const item of overdue) {
      await this.writeDoc('reviewItems', {
        ...item,
        nextReviewDate: tomorrowStr,
        updatedAt: Date.now()
      });
    }
    return overdue.length;
  }

  async deleteReviewItem(id) {
    await this.removeDoc('reviewItems', id);
  }

  // ---- Assignments ----
  async addAssignment({ title, subjectId, source = '学校', dueDateTime, memo = '' }) {
    const assignment = {
      id: generateId('asg'),
      title: title.trim(),
      subjectId,
      source,
      dueDateTime,
      status: 'todo', // 'todo' | 'in_progress' | 'submitted'
      calendarExported: false,
      memo: memo.trim(),
      updatedAt: Date.now()
    };
    await this.writeDoc('assignments', assignment);
    return assignment;
  }

  async updateAssignment(id, updates) {
    const target = this.state.assignments.find((a) => a.id === id);
    if (!target) return;
    await this.writeDoc('assignments', {
      ...target,
      ...updates,
      updatedAt: Date.now()
    });
  }

  async toggleAssignmentSubmitted(id) {
    const target = this.state.assignments.find((a) => a.id === id);
    if (!target) return;
    const nextStatus = target.status === 'submitted' ? 'todo' : 'submitted';
    await this.writeDoc('assignments', {
      ...target,
      status: nextStatus,
      updatedAt: Date.now()
    });
  }

  async markAssignmentCalendarExported(id) {
    await this.updateAssignment(id, { calendarExported: true });
  }

  async deleteAssignment(id) {
    await this.removeDoc('assignments', id);
  }

  // ---- Full Backup Import ----
  async importFullBackup(data) {
    for (const col of COLLECTIONS) {
      const existingIds = this.state[col].map((x) => x.id);
      for (const oldId of existingIds) {
        await this.removeDoc(col, oldId);
      }
      for (const item of data[col]) {
        await this.writeDoc(col, item);
      }
    }
  }
}

export const store = new StudyStore();
