import { minskToday, parseAnalyticsPeriod, previousAnalyticsPeriod, trailingAnalyticsPeriod } from './analytics-period';

describe('Analytics periods', () => {
    it('uses the Minsk calendar across midnight and includes today in presets', () => {
        expect(minskToday(new Date('2026-03-01T20:59:59Z'))).toBe('2026-03-01');
        expect(minskToday(new Date('2026-03-01T21:00:00Z'))).toBe('2026-03-02');
        expect(trailingAnalyticsPeriod(7, '2026-03-02')).toEqual({ from: '2026-02-24', to: '2026-03-02' });
    });

    it('compares with the immediately preceding period of equal length across a leap day', () => {
        expect(previousAnalyticsPeriod({ from: '2024-03-01', to: '2024-03-02' })).toEqual({
            from: '2024-02-28',
            to: '2024-02-29',
        });
    });

    it('accepts 366 dates and rejects invalid, reversed, future and longer periods', () => {
        const today = '2025-01-01';
        expect(parseAnalyticsPeriod('2024-01-01', '2024-12-31', today)).toEqual({ from: '2024-01-01', to: '2024-12-31' });
        expect(parseAnalyticsPeriod('2024-01-01', '2025-01-01', today)).toBeNull();
        expect(parseAnalyticsPeriod('2024-02-30', '2024-03-01', today)).toBeNull();
        expect(parseAnalyticsPeriod('2024-03-02', '2024-03-01', today)).toBeNull();
        expect(parseAnalyticsPeriod('1999-12-31', '2000-01-01', today)).toBeNull();
        expect(parseAnalyticsPeriod('2025-01-01', '2025-01-02', today)).toBeNull();
        expect(parseAnalyticsPeriod(null, today, today)).toBeNull();
    });
});
