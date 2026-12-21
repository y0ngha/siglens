import { koMessage } from '@/shared/test-utils/koMessage';

/**
 * 헤더·서랍·회원 메뉴·내 종목 화면·메일과 알림 화면이 같은 목적지를 같은 이름으로 부르는지.
 *
 * 같은 목적지를 가리키는 자리들(헤더 버튼, 서랍, 아바타 메뉴, 화면 제목, 탭 제목)이 각자의 키를 갖고 있어, 한 곳만
 * 고치면 같은 화면이 두 이름으로 불린다. 그래서 키끼리 같은 값인지를 먼저 보고, 설계가 정한 이름 자체는 한 번만 적는다.
 */
describe('내 종목 이름', () => {
    const name = koMessage('widgets.my-stocks.title');

    it('설계가 정한 이름이다', () => {
        expect(name).toBe('내 종목');
    });

    it.each([
        'widgets.layout.HeaderNav.myStocks',
        'features.watchlist.quick.label',
        'features.watchlist.preview.title',
        'shared.seo.watchlist.title',
        'shared.seo.portfolio.title',
    ])('%s도 같은 이름이다', key => {
        expect(koMessage(key)).toBe(name);
    });

    it('탭 이름은 관심, 보유다', () => {
        expect([
            koMessage('widgets.my-stocks.tabWatchlist'),
            koMessage('widgets.my-stocks.tabHoldings'),
        ]).toEqual(['관심', '보유']);
    });
});

describe('메일과 알림 이름', () => {
    const name = koMessage('widgets.layout.HeaderUserMenu.411c76');

    it('설계가 정한 이름이다', () => {
        expect(name).toBe('메일과 알림');
    });

    it.each([
        'app.email-report.page.411c76',
        'app.email-report.alerts.page.title',
        'shared.seo.emailReport.title',
        'features.mail-alert.manage',
        'features.mail-alert.settingsLink',
        'entities.mail-alert.email.manage',
    ])('%s도 같은 이름이다', key => {
        expect(koMessage(key)).toBe(name);
    });

    it.each([
        'features.email-report-sample.settings',
        'features.email-report-unsubscribe.UnsubscribeConfirm.036dda',
        'features.email-report-unsubscribe.UnsubscribeConfirm.83a2ba',
        'features.mail-alert.errLimit',
        'widgets.agent-chat.PriceAlertCard.limit',
    ])('%s 문장이 화면을 새 이름으로 부른다', key => {
        expect(koMessage(key)).toContain(name);
        expect(koMessage(key)).not.toContain('메일 설정');
    });
});

describe('푸터 사이트맵 이름', () => {
    it.each([
        ['widgets.layout.Footer.symbolsLink', '인기 종목'],
        ['shared.config.nav.full.briefing.daily', '시황'],
        ['shared.config.nav.full.briefing.issues', '주요 이슈'],
        ['shared.config.nav.full.market.us', '미국 시장'],
        ['shared.config.nav.full.market.kr', '한국 시장'],
    ])('%s는 %s다', (key, expected) => {
        expect(koMessage(key)).toBe(expected);
    });
});
