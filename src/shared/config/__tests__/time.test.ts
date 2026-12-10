import {
    MS_PER_DAY,
    MS_PER_HOUR,
    MS_PER_MINUTE,
    MS_PER_SECOND,
    SECONDS_PER_DAY,
    SECONDS_PER_HOUR,
    SECONDS_PER_MINUTE,
    SECONDS_PER_YEAR,
} from '@/shared/config/time';

describe('time constants', () => {
    describe('파생 상수 일관성', () => {
        it('SECONDS_PER_HOUR은 SECONDS_PER_MINUTE * 60이다', () => {
            expect(SECONDS_PER_HOUR).toBe(SECONDS_PER_MINUTE * 60);
        });

        it('SECONDS_PER_DAY은 SECONDS_PER_HOUR * 24이다', () => {
            expect(SECONDS_PER_DAY).toBe(SECONDS_PER_HOUR * 24);
        });

        it('SECONDS_PER_YEAR은 SECONDS_PER_DAY * 365이다', () => {
            expect(SECONDS_PER_YEAR).toBe(SECONDS_PER_DAY * 365);
        });

        it('MS_PER_MINUTE은 SECONDS_PER_MINUTE * MS_PER_SECOND이다', () => {
            expect(MS_PER_MINUTE).toBe(SECONDS_PER_MINUTE * MS_PER_SECOND);
        });

        it('MS_PER_HOUR은 SECONDS_PER_HOUR * MS_PER_SECOND이다', () => {
            expect(MS_PER_HOUR).toBe(SECONDS_PER_HOUR * MS_PER_SECOND);
        });

        it('MS_PER_DAY은 SECONDS_PER_DAY * MS_PER_SECOND이다', () => {
            expect(MS_PER_DAY).toBe(SECONDS_PER_DAY * MS_PER_SECOND);
        });
    });
});
