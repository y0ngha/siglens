import { capByDailyBudget, newsAnalyzeLimit } from '../newsAnalyzeLimit';

// 2026-12-10은 목요일이다. 피크는 평일 UTC [01:00, 04:05)와 [06:00, 10:05).
const at = (hhmm: string, day = '2026-12-10') => new Date(`${day}T${hhmm}:00Z`);
const HOURLY = ['stock', 'crypto', 'forex'] as const;

describe('newsAnalyzeLimit', () => {
    it.each(['00:59', '04:05', '05:59', '10:05', '12:00', '12:14', '12:30'])(
        'general은 피크 밖(%s)에 매 tick 4건이다',
        hhmm => {
            expect(newsAnalyzeLimit('general', at(hhmm))).toBe(4);
        }
    );

    it.each(['01:00', '04:04', '06:00', '10:04', '02:45'])(
        'general은 피크 안(%s)에 2건이다',
        hhmm => {
            expect(newsAnalyzeLimit('general', at(hhmm))).toBe(2);
        }
    );

    it.each(['00:00', '04:05', '05:00', '10:05', '12:00', '12:14'])(
        'stock·crypto·forex는 피크 밖 매시 첫 tick(%s)에 8건이다',
        hhmm => {
            for (const category of HOURLY) {
                expect(newsAnalyzeLimit(category, at(hhmm))).toBe(8);
            }
        }
    );

    it.each(['12:15', '12:30', '12:45', '00:15', '23:45'])(
        'stock·crypto·forex는 매시 첫 tick이 아닌 %s에는 적재만 한다',
        hhmm => {
            for (const category of HOURLY) {
                expect(newsAnalyzeLimit(category, at(hhmm))).toBe(0);
            }
        }
    );

    it.each(['01:00', '04:00', '06:00', '10:00'])(
        'stock·crypto·forex는 피크의 매시 첫 tick(%s)에도 0이다',
        hhmm => {
            for (const category of HOURLY) {
                expect(newsAnalyzeLimit(category, at(hhmm))).toBe(0);
            }
        }
    );

    it('주말에는 피크 시각이어도 평소 한도다', () => {
        expect(newsAnalyzeLimit('stock', at('02:00', '2026-12-12'))).toBe(8);
        expect(newsAnalyzeLimit('general', at('07:00', '2026-12-13'))).toBe(4);
    });

    it('하루 합계: 평일 한도 합은 684건, 주말은 960건이다(문서의 최악 계산)', () => {
        const total = (day: string) => {
            let sum = 0;
            for (let hour = 0; hour < 24; hour += 1) {
                for (const minute of ['00', '15', '30', '45']) {
                    const hh = String(hour).padStart(2, '0');
                    for (const category of ['general', ...HOURLY] as const) {
                        sum += newsAnalyzeLimit(
                            category,
                            at(`${hh}:${minute}`, day)
                        );
                    }
                }
            }
            return sum;
        };

        expect(total('2026-12-10')).toBe(684);
        expect(total('2026-12-12')).toBe(960);
    });
});

describe('capByDailyBudget', () => {
    it('상한에 여유가 있으면 tick 한도를 그대로 쓴다', () => {
        expect(capByDailyBudget(8, 0)).toBe(8);
        expect(capByDailyBudget(8, 792)).toBe(8);
    });

    it('남은 몫이 tick 한도보다 작으면 남은 몫으로 자른다', () => {
        expect(capByDailyBudget(8, 795)).toBe(5);
    });

    it('상한에 닿았거나 넘었으면 0이다', () => {
        expect(capByDailyBudget(8, 800)).toBe(0);
        expect(capByDailyBudget(8, 950)).toBe(0);
    });
});
