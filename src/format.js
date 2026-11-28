const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad(value) {
  return String(value).padStart(2, '0');
}

export function formatTime(totalSeconds) {
  const total = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return hours + ':' + pad(minutes) + ':' + pad(seconds);
  return minutes + ':' + pad(seconds);
}

export function formatDelta(totalSeconds) {
  const total = Math.round(Number(totalSeconds) || 0);
  if (total === 0) return '0:00';
  const sign = total > 0 ? '+' : '-';
  return sign + formatTime(Math.abs(total));
}

export function parseTime(text) {
  if (typeof text !== 'string') return null;
  const value = text.trim();
  if (!value) return null;
  const parts = value.split(':');
  if (parts.length > 3) return null;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
  }
  if (parts.length === 1) return Number(parts[0]);
  if (parts.length === 2) {
    const minutes = Number(parts[0]);
    const seconds = Number(parts[1]);
    if (seconds > 59) return null;
    return minutes * 60 + seconds;
  }
  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);
  const seconds = Number(parts[2]);
  if (minutes > 59 || seconds > 59) return null;
  return hours * 3600 + minutes * 60 + seconds;
}

export function parseDecimal(text) {
  if (typeof text !== 'string') return null;
  const value = text.trim();
  if (!/^\d{1,5}(\.\d{0,2})?$/.test(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function formatPace(seconds) {
  const total = Math.round(Number(seconds));
  if (!Number.isFinite(total) || total <= 0) return null;
  return formatTime(total);
}

export function formatOneDecimal(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return number.toFixed(1);
}

export function formatDateTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'unknown date';
  return (
    date.getDate() +
    ' ' +
    MONTHS[date.getMonth()] +
    ' ' +
    date.getFullYear() +
    ', ' +
    pad(date.getHours()) +
    ':' +
    pad(date.getMinutes())
  );
}

export function formatDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  return (
    date.getDate() + ' ' + MONTHS[date.getMonth()] + ' ' + date.getFullYear()
  );
}

export function parseLocalDate(isoDate) {
  if (typeof isoDate !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function daysUntil(isoDate, now = new Date()) {
  const target = parseLocalDate(isoDate);
  if (!target) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export function countdownLabel(isoDate, now = new Date()) {
  const days = daysUntil(isoDate, now);
  if (days === null) return 'no date';
  if (days > 1) return days + ' days';
  if (days === 1) return '1 day';
  if (days === 0) return 'race day';
  return 'done';
}
