const ANTILOPAY_SCHEDULE_DAYS = new Set([7, 30, 90, 365]);

export function supportsAntilopaySchedule(days: number): boolean {
  return ANTILOPAY_SCHEDULE_DAYS.has(days);
}
