// ============================================================================
// Pure Business Logic: Dates, Fixed Spaced-Repetition, Urgency, .ics, Backup
// ============================================================================

export const REVIEW_INTERVALS = [1, 3, 7, 14];
export const REVIEW_STAGE_LABELS = [
  '第1回 (+1日)',
  '第2回 (+3日)',
  '第3回 (+7日)',
  '第4回 (+14日)'
];

const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'];

export function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function pad2(n) {
  return String(n).padStart(2, '0');
}

// Local-time YYYY-MM-DD (avoids UTC shift bugs on iOS Safari)
export function getLocalDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  return `${y}-${m}-${d}`;
}

export function parseLocalDateString(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

export function addDaysToDateString(dateStr, days) {
  const dt = parseLocalDateString(dateStr);
  dt.setDate(dt.getDate() + days);
  return getLocalDateString(dt);
}

export function diffDays(fromDateStr, toDateStr) {
  const a = parseLocalDateString(fromDateStr);
  const b = parseLocalDateString(toDateStr);
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatDisplayDate(dateStr) {
  const dt = parseLocalDateString(dateStr);
  const m = dt.getMonth() + 1;
  const d = dt.getDate();
  const w = WEEKDAYS_JA[dt.getDay()];
  return `${m}月${d}日（${w}）`;
}

export function formatShortDate(dateStr) {
  const dt = parseLocalDateString(dateStr);
  return `${dt.getMonth() + 1}/${dt.getDate()}`;
}

export function formatDuration(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}分`;
  if (m === 0) return `${h}時間`;
  return `${h}時間${m}分`;
}

export function getWeekStartDateString(date = new Date()) {
  const dt = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = dt.getDay(); // 0=Sun, 1=Mon...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffToMonday);
  return getLocalDateString(dt);
}

export function parseDueDateTime(dueDateTimeStr) {
  if (!dueDateTimeStr) return null;
  if (dueDateTimeStr.includes('T')) {
    const [datePart, timePart] = dueDateTimeStr.split('T');
    const [y, m, d] = datePart.split('-').map(Number);
    const [hh, mm] = (timePart || '23:59').split(':').map(Number);
    return new Date(y, m - 1, d, hh || 0, mm || 0, 0, 0);
  }
  const [y, m, d] = dueDateTimeStr.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 0, 0);
}

export function getAssignmentUrgency(dueDateTimeStr, now = new Date()) {
  const due = parseDueDateTime(dueDateTimeStr);
  if (!due) return { level: 'normal', hoursLeft: Infinity };
  const diffMs = due.getTime() - now.getTime();
  const hoursLeft = diffMs / (1000 * 60 * 60);
  if (hoursLeft < 0) return { level: 'overdue', hoursLeft };
  if (hoursLeft <= 24) return { level: 'urgent', hoursLeft };
  if (hoursLeft <= 48) return { level: 'soon', hoursLeft };
  return { level: 'normal', hoursLeft };
}

export function formatRemainingTime(dueDateTimeStr, now = new Date()) {
  const { level, hoursLeft } = getAssignmentUrgency(dueDateTimeStr, now);
  if (level === 'overdue') {
    const overHours = Math.ceil(Math.abs(hoursLeft));
    if (overHours >= 24) return `${Math.floor(overHours / 24)}日超過`;
    return `${overHours}時間超過`;
  }
  if (hoursLeft < 1) return 'まもなく締切';
  if (hoursLeft < 48) return `あと${Math.ceil(hoursLeft)}時間`;
  const days = Math.ceil(hoursLeft / 24);
  return `あと${days}日`;
}

export function formatDueDisplay(dueDateTimeStr) {
  if (!dueDateTimeStr) return '期限未設定';
  const [datePart, timePart] = dueDateTimeStr.split('T');
  const dateLabel = formatDisplayDate(datePart);
  if (timePart) {
    return `${dateLabel} ${timePart.slice(0, 5)}`;
  }
  return dateLabel;
}

// Fixed Preset Spaced Repetition: 1d -> 3d -> 7d -> 14d -> completed
export function createInitialReviewItem(log, todayStr = getLocalDateString()) {
  const nextDate = addDaysToDateString(todayStr, REVIEW_INTERVALS[0]);
  return {
    id: generateId('rev'),
    subjectId: log.subjectId,
    materialId: log.materialId || '',
    title: log.memo ? log.memo.trim() : '学習範囲の復習',
    stage: 0,
    nextReviewDate: nextDate,
    lastReviewedDate: '',
    status: 'active',
    originLogId: log.id,
    updatedAt: Date.now()
  };
}

export function advanceReviewItem(item, todayStr = getLocalDateString()) {
  const nextStage = (item.stage ?? 0) + 1;
  if (nextStage >= REVIEW_INTERVALS.length) {
    return {
      ...item,
      stage: nextStage,
      lastReviewedDate: todayStr,
      status: 'mastered',
      updatedAt: Date.now()
    };
  }
  const intervalDays = REVIEW_INTERVALS[nextStage];
  return {
    ...item,
    stage: nextStage,
    lastReviewedDate: todayStr,
    nextReviewDate: addDaysToDateString(todayStr, intervalDays),
    status: 'active',
    updatedAt: Date.now()
  };
}

// RFC 5545 .ics Calendar Export (Asia/Tokyo, CRLF, 2 alarms: prev day 21:00 & due day 07:00)
function escapeICS(str = '') {
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function toICSLocalDateTime(dt) {
  return `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}T${pad2(dt.getHours())}${pad2(dt.getMinutes())}00`;
}

function toICSUtcStamp(dt) {
  return `${dt.getUTCFullYear()}${pad2(dt.getUTCMonth() + 1)}${pad2(dt.getUTCDate())}T${pad2(dt.getUTCHours())}${pad2(dt.getUTCMinutes())}${pad2(dt.getUTCSeconds())}Z`;
}

export function generateAssignmentICS(assignment, subjectName = '') {
  const due = parseDueDateTime(assignment.dueDateTime) || new Date();
  const startDt = new Date(due.getTime());
  const endDt = new Date(due.getTime() + 30 * 60 * 1000);

  // Alarm 1: Previous day 21:00 JST
  const prevEvening = new Date(due.getFullYear(), due.getMonth(), due.getDate() - 1, 21, 0, 0);
  // Alarm 2: Due day 07:00 JST
  const dueMorning = new Date(due.getFullYear(), due.getMonth(), due.getDate(), 7, 0, 0);

  const summaryPrefix = subjectName ? `[${subjectName}] ` : '';
  const summary = `${summaryPrefix}${assignment.title}（提出締切）`;
  const descParts = [];
  if (assignment.source) descParts.push(`提出先: ${assignment.source}`);
  if (assignment.memo) descParts.push(`メモ: ${assignment.memo}`);
  descParts.push('StudyHubから登録');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//StudyHub//PWA//JA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Tokyo',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0900',
    'TZOFFSETTO:+0900',
    'TZNAME:JST',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:${assignment.id}@studyhub.local`,
    `DTSTAMP:${toICSUtcStamp(new Date())}`,
    `DTSTART;TZID=Asia/Tokyo:${toICSLocalDateTime(startDt)}`,
    `DTEND;TZID=Asia/Tokyo:${toICSLocalDateTime(endDt)}`,
    `SUMMARY:${escapeICS(summary)}`,
    `DESCRIPTION:${escapeICS(descParts.join('\n'))}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeICS(`明日締切: ${summary}`)}`,
    `TRIGGER;VALUE=DATE-TIME:${toICSUtcStamp(prevEvening)}`,
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeICS(`本日締切: ${summary}`)}`,
    `TRIGGER;VALUE=DATE-TIME:${toICSUtcStamp(dueMorning)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ];

  return lines.join('\r\n') + '\r\n';
}

export function downloadICS(icsContent, filename = 'assignment.ics') {
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// JSON Backup Export & Validation
export function exportBackupJSON(state) {
  const payload = {
    app: 'StudyHub',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {
      subjects: state.subjects,
      materials: state.materials,
      studyLogs: state.studyLogs,
      reviewItems: state.reviewItems,
      assignments: state.assignments
    }
  };
  const jsonStr = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `studyhub_backup_${getLocalDateString()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function validateBackupData(parsed) {
  if (!parsed || typeof parsed !== 'object' || !parsed.data) {
    return { valid: false, error: 'StudyHubのバックアップ形式ではありません。' };
  }
  const required = ['subjects', 'materials', 'studyLogs', 'reviewItems', 'assignments'];
  for (const key of required) {
    if (!Array.isArray(parsed.data[key])) {
      return { valid: false, error: `データ項目「${key}」が不足しています。` };
    }
  }
  return { valid: true, data: parsed.data };
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
