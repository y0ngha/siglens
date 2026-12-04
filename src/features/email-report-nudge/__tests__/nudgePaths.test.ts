import {
    isNudgeExcludedPath,
    isNudgeResetPath,
    NUDGE_EXCLUDED_PATH_PREFIXES,
} from '@/features/email-report-nudge/lib/nudgePaths';

describe('isNudgeExcludedPath', () => {
    it.each(NUDGE_EXCLUDED_PATH_PREFIXES)('%s 자체는 제외한다', prefix => {
        expect(isNudgeExcludedPath(prefix)).toBe(true);
    });

    it('하위 경로도 제외한다', () => {
        expect(isNudgeExcludedPath('/email-report/unsubscribe')).toBe(true);
    });

    it('이름만 겹치는 경로는 제외하지 않는다', () => {
        expect(isNudgeExcludedPath('/accounting')).toBe(false);
    });

    // 종목을 담고 고치러 온 화면이라 도착하자마자 모달이 주 버튼을 가렸다.
    it.each(['/portfolio', '/watchlist'])('%s는 제외한다', path => {
        expect(isNudgeExcludedPath(path)).toBe(true);
    });

    it('종목 페이지는 제외하지 않는다', () => {
        expect(isNudgeExcludedPath('/AAPL')).toBe(false);
    });
});

describe('isNudgeResetPath', () => {
    it.each(['/email-report', '/email-report/alerts', '/account', '/login'])(
        '설정·인증 화면 %s에서는 "꺼져 있음" 기억을 버린다',
        path => {
            expect(isNudgeResetPath(path)).toBe(true);
        }
    );

    // 넛지만 숨기는 작업 화면이다. 여기서는 수신을 켤 수 없어 기억을 버리면 꺼진 회원에게 다시 권하게 된다.
    it.each(['/portfolio', '/watchlist'])(
        '작업 화면 %s에서는 기억을 버리지 않는다',
        path => {
            expect(isNudgeResetPath(path)).toBe(false);
        }
    );
});
