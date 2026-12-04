export interface AnalyticsPeriod {
    from: string;
    to: string;
}

const dayMs = 86_400_000;
const minskCalendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Minsk', dateStyle: 'short' });
export const earliestAnalyticsDate = '2000-01-01';

export function minskToday(now = new Date()): string {
    return minskCalendar.format(now);
}

function dayStart(date: string): number {
    return Date.parse(`${date}T00:00:00Z`);
}

function dateAt(timestamp: number): string {
    return new Date(timestamp).toISOString().slice(0, 10);
}

function isCalendarDate(value: string): boolean {
    const timestamp = dayStart(value);
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= earliestAnalyticsDate && Number.isFinite(timestamp) && dateAt(timestamp) === value;
}

export function parseAnalyticsPeriod(from: string | null, to: string | null, today = minskToday()): AnalyticsPeriod | null {
    if (!from || !to || !isCalendarDate(from) || !isCalendarDate(to) || from > to || to > today) return null;
    return dayStart(to) - dayStart(from) < 366 * dayMs ? { from, to } : null;
}

export function trailingAnalyticsPeriod(days: number, today = minskToday()): AnalyticsPeriod {
    return { from: dateAt(dayStart(today) - (days - 1) * dayMs), to: today };
}

export function previousAnalyticsPeriod(period: AnalyticsPeriod): AnalyticsPeriod {
    return trailingAnalyticsPeriod(1 + (dayStart(period.to) - dayStart(period.from)) / dayMs, dateAt(dayStart(period.from) - dayMs));
}

export function formatAnalyticsDate(date: string): string {
    return `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`;
}
