/**
 * Formats a date string (YYYY-MM-DD) into an elegant format like "September 24, 2026"
 */
export function formatWeddingDate(dateStr: string | undefined): string {
  if (!dateStr) return "September 24, 2026";
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    return date.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    });
  } catch {
    return dateStr;
  }
}

/**
 * Formats a time string (HH:MM) into an elegant format like "9:00 AM"
 */
export function formatWeddingTime(timeStr: string | undefined): string {
  if (!timeStr || !timeStr.trim()) return "Time to be announced";
  if (/^\d{1,2}:\d{2}\s*(AM|PM)$/i.test(timeStr.trim())) return timeStr.trim();
  if (!/^\d{1,2}:\d{2}$/.test(timeStr.trim())) return "Time to be announced";
  try {
    const [hours, minutes] = timeStr.split(':');
    const h = parseInt(hours);
    const m = parseInt(minutes);
    if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) return "Time to be announced";
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return `${h12}:${m.toString().padStart(2, '0')} ${ampm}`;
  } catch {
    return timeStr;
  }
}

/**
 * Gets the day of the week for a date string
 */
export function getDayOfWeek(dateStr: string | undefined): string {
  if (!dateStr) return "Saturday";
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return "Saturday";
    return date.toLocaleDateString('en-US', { weekday: 'long' });
  } catch {
    return "Saturday";
  }
}
