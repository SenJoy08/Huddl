/** @param {Date} date */
export function toDateValue(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** @param {{startsAt?: string, dateValue?: string, time?: string}} event */
export function eventStartTimestamp(event) {
  if (event.startsAt) {
    const timestamp = new Date(event.startsAt).getTime();
    if (!Number.isNaN(timestamp)) return timestamp;
  }
  if (!event.dateValue) return Number.MAX_SAFE_INTEGER;
  const [hours = '0', minutes = '0'] = String(event.time ?? '00:00').split(':');
  const date = new Date(`${event.dateValue}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00`);
  const timestamp = date.getTime();
  return Number.isNaN(timestamp) ? Number.MAX_SAFE_INTEGER : timestamp;
}

/** @param {string} dateValue @param {string} timeValue */
export function isFutureLocalDateTime(dateValue, timeValue) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue) || !/^\d{2}:\d{2}$/.test(timeValue)) return false;
  const [year, month, day] = dateValue.split('-').map(Number);
  const [hours, minutes] = timeValue.split(':').map(Number);
  const parsed = new Date(year, month - 1, day, hours, minutes, 0, 0);
  const exactDateTime = parsed.getFullYear() === year
    && parsed.getMonth() === month - 1
    && parsed.getDate() === day
    && parsed.getHours() === hours
    && parsed.getMinutes() === minutes;
  return exactDateTime && parsed.getTime() > Date.now();
}
