import { formatOneDecimal, formatPace, parseDecimal, parseTime } from './format.js';

export function rateInputKind(segment) {
  if (!segment || !segment.rateUnit) return null;
  if (segment.rateUnit === 'min/km' || segment.rateUnit === 's/500m') return 'clock';
  return 'decimal';
}

export function rateFor(segment, seconds) {
  const value = Number(seconds);
  if (!segment || !segment.rateUnit) return null;
  if (!Number.isFinite(value) || value <= 0) return null;
  const target = Number(segment.target);
  if (!Number.isFinite(target) || target <= 0) return null;

  if (segment.rateUnit === 'min/km') {
    const pace = value / 0.6;
    const text = formatPace(pace);
    if (!text) return null;
    return { kind: 'clock', value: pace, text: text + '/km' };
  }
  if (segment.rateUnit === 's/500m') {
    const split = value / (target / 500);
    const text = formatPace(split);
    if (!text) return null;
    return { kind: 'clock', value: split, text: text + '/500m' };
  }
  if (segment.rateUnit.indexOf('/min') !== -1) {
    const perMinute = target / (value / 60);
    const text = formatOneDecimal(perMinute);
    if (!text) return null;
    return { kind: 'decimal', value: perMinute, text: text + ' ' + segment.rateUnit };
  }
  const per = value / target;
  const text = formatOneDecimal(per);
  if (!text) return null;
  return { kind: 'decimal', value: per, text: text + ' ' + segment.rateUnit };
}

export function secondsFromRate(segment, rate) {
  const value = Number(rate);
  if (!segment || !segment.rateUnit) return null;
  if (!Number.isFinite(value) || value <= 0) return null;
  const target = Number(segment.target);
  if (!Number.isFinite(target) || target <= 0) return null;

  let seconds = null;
  if (segment.rateUnit === 'min/km') seconds = Math.round(value * 0.6);
  else if (segment.rateUnit === 's/500m') seconds = Math.round(value * (target / 500));
  else if (segment.rateUnit.indexOf('/min') !== -1) seconds = Math.round((target * 60) / value);
  else seconds = Math.round(value * target);

  if (!Number.isFinite(seconds) || seconds < 1) return null;
  return seconds;
}

export function secondsFromRateText(segment, text) {
  const kind = rateInputKind(segment);
  if (!kind) return null;
  if (kind === 'clock') {
    const parsed = parseTime(text);
    if (parsed === null) return null;
    return secondsFromRate(segment, parsed);
  }
  const parsed = parseDecimal(text);
  if (parsed === null) return null;
  return secondsFromRate(segment, parsed);
}

export function rateTextFor(segment, seconds) {
  const rate = rateFor(segment, seconds);
  if (!rate) return '';
  if (rate.kind === 'clock') return formatPace(rate.value);
  return formatOneDecimal(rate.value);
}

export function sumSeconds(values) {
  return values.reduce((total, value) => {
    const number = Number(value);
    return total + (Number.isFinite(number) && number > 0 ? Math.round(number) : 0);
  }, 0);
}
