const CLINIC_TIMEZONE = 'Africa/Cairo';

/**
 * Returns the clinic's current calendar date (YYYY-MM-DD) matching backend Africa/Cairo timezone.
 */
export function getClinicTodayDate(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: CLINIC_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toLocaleDateString('en-CA');
  }
}

/**
 * Returns the clinic's current hour (0-23) in clinic timezone.
 */
export function getClinicCurrentHour(): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: CLINIC_TIMEZONE,
      hour: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const hourStr = parts.find((p) => p.type === 'hour')?.value;
    const hour = hourStr ? Number(hourStr) : NaN;
    if (Number.isFinite(hour)) {
      return hour === 24 ? 0 : hour;
    }
  } catch {
    // Fallback to local clock hour if Intl timezone lookup fails.
  }
  return new Date().getHours();
}
