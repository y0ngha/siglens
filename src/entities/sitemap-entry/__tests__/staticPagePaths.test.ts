import { STATIC_PAGE_PATHS, isGuideEntryPath } from '../lib/staticPagePaths';

describe('isGuideEntryPath', () => {
    it('알려진 분류의 /guide/{category}/{slug} pathname을 항목으로 본다', () => {
        expect(isGuideEntryPath('/guide/candlesticks/doji')).toBe(true);
        expect(isGuideEntryPath('/guide/indicators/rsi')).toBe(true);
    });

    it('허브·분류 허브·모르는 분류·더 깊은 경로는 항목이 아니다', () => {
        expect(isGuideEntryPath('/guide')).toBe(false);
        expect(isGuideEntryPath('/guide/candlesticks')).toBe(false);
        expect(isGuideEntryPath('/guide/unknown/x')).toBe(false);
        expect(isGuideEntryPath('/guide/candlesticks/doji/extra')).toBe(false);
    });

    it('쿼리·해시가 섞인 값은 pathname이 아니므로 항목으로 보지 않는다', () => {
        expect(isGuideEntryPath('/guide/candlesticks/doji?x=1')).toBe(false);
        expect(isGuideEntryPath('/guide/candlesticks/doji#h')).toBe(false);
    });
});

describe('생성 해설 분류(macro)', () => {
    it('macro 항목 주소도 가이드 항목으로 본다(IndexNow 지연표·변화 감시가 같은 판정을 쓴다)', () => {
        expect(isGuideEntryPath('/guide/macro/cpi')).toBe(true);
    });

    it('macro 분류 허브는 고정 목록에 없다: 항목이 생기기 전에는 404라 정적으로 알릴 수 없다', () => {
        expect(STATIC_PAGE_PATHS).not.toContain('/guide/macro');
        expect(STATIC_PAGE_PATHS).toContain('/guide/indicators');
    });
});
