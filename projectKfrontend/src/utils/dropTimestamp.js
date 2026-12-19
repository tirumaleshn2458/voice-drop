const normalizeTimestampMs = (value) => {
  const raw = (
    value && typeof value === 'object' && Object.prototype.hasOwnProperty.call(value, '$date')
      ? value.$date
      : value
  );
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw < 100000000000 ? raw * 1000 : raw;
  }
  const text = `${raw || ''}`.trim();
  if (!text) {
    return NaN;
  }
  if (/^\d+(\.\d+)?$/.test(text)) {
    const numeric = Number(text);
    return numeric < 100000000000 ? numeric * 1000 : numeric;
  }
  const timestamp = new Date(text).getTime();
  return Number.isFinite(timestamp) ? timestamp : NaN;
};

export const formatDropPostedAt = (value, nowMs = Date.now()) => {
  const timestampMs = normalizeTimestampMs(value);
  if (!Number.isFinite(timestampMs)) {
    return '';
  }
  const safeNowMs = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const elapsedSeconds = Math.max(0, Math.floor((safeNowMs - timestampMs) / 1000));
  if (elapsedSeconds < 60) {
    return `${Math.max(1, elapsedSeconds)}s ago`;
  }
  const elapsedMinutes = Math.floor(elapsedSeconds / 60);
  if (elapsedMinutes < 60) {
    return `${elapsedMinutes}m ago`;
  }
  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) {
    return `${elapsedHours}h ago`;
  }
  const elapsedDays = Math.floor(elapsedHours / 24);
  if (elapsedDays < 7) {
    return `${elapsedDays}d ago`;
  }
  const elapsedWeeks = Math.floor(elapsedDays / 7);
  if (elapsedDays < 30) {
    return `${elapsedWeeks}w ago`;
  }
  const elapsedMonths = Math.floor(elapsedDays / 30);
  if (elapsedMonths < 12) {
    return `${elapsedMonths} mon ago`;
  }
  const elapsedYears = Math.floor(elapsedDays / 365);
  return `${Math.max(1, elapsedYears)}y ago`;
};
