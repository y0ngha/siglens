import { signReportValue } from '@/entities/email-report/lib/reportSignature';
import {
    buildUnpublishUrl,
    EXPLAINER_UNPUBLISH_PATH,
    isExplainerSlug,
    UNPUBLISH_LINK_TTL_MS,
    verifyUnpublishParams,
} from '../lib/unpublishLink';

const SECRET = 'unpublish-secret-unpublish-secret-123';
const NOW = new Date('2026-12-14T00:00:00Z');
const SITE = 'https://siglens.io';

function paramsOf(url: string): URLSearchParams {
    return new URL(url).searchParams;
}

describe('unpublishLink', () => {
    it('만든 링크는 같은 시크릿으로 검증되고 slug를 돌려준다', () => {
        const url = buildUnpublishUrl(SITE, SECRET, 'cpi', NOW);

        expect(url.startsWith(`${SITE}${EXPLAINER_UNPUBLISH_PATH}?`)).toBe(
            true
        );
        expect(verifyUnpublishParams(SECRET, paramsOf(url), NOW)).toEqual({
            slug: 'cpi',
        });
    });

    it('다른 시크릿으로는 검증되지 않는다', () => {
        const url = buildUnpublishUrl(SITE, SECRET, 'cpi', NOW);

        expect(
            verifyUnpublishParams(
                'other-secret-other-secret-other-1',
                paramsOf(url),
                NOW
            )
        ).toBeNull();
    });

    it('slug를 바꾸면 서명이 어긋난다', () => {
        const params = paramsOf(buildUnpublishUrl(SITE, SECRET, 'cpi', NOW));
        params.set('slug', 'fomc');

        expect(verifyUnpublishParams(SECRET, params, NOW)).toBeNull();
    });

    it('만료 시각을 늘려도 서명이 어긋난다', () => {
        const params = paramsOf(buildUnpublishUrl(SITE, SECRET, 'cpi', NOW));
        params.set('exp', String(NOW.getTime() + UNPUBLISH_LINK_TTL_MS * 10));

        expect(verifyUnpublishParams(SECRET, params, NOW)).toBeNull();
    });

    it('기한이 지나면 열리지 않고, 기한 직전까지는 열린다', () => {
        const params = paramsOf(buildUnpublishUrl(SITE, SECRET, 'cpi', NOW));
        const lastMoment = new Date(NOW.getTime() + UNPUBLISH_LINK_TTL_MS);
        const after = new Date(lastMoment.getTime() + 1);

        expect(verifyUnpublishParams(SECRET, params, lastMoment)).toEqual({
            slug: 'cpi',
        });
        expect(verifyUnpublishParams(SECRET, params, after)).toBeNull();
    });

    it('다른 용도의 서명(수신거부 등)을 같은 값에 붙여도 통과하지 못한다', () => {
        const exp = NOW.getTime() + UNPUBLISH_LINK_TTL_MS;
        const params = new URLSearchParams({
            slug: 'cpi',
            exp: String(exp),
            sig: signReportValue(SECRET, 'unsubscribe', `cpi:${exp}`),
        });

        expect(verifyUnpublishParams(SECRET, params, NOW)).toBeNull();
    });

    it.each([
        ['slug 없음', { exp: '1', sig: 'x' }],
        ['서명 없음', { slug: 'cpi', exp: '99999999999999' }],
        ['exp가 숫자가 아님', { slug: 'cpi', exp: 'abc', sig: 'x' }],
        ['slug에 경로 문자', { slug: '../x', exp: '99999999999999', sig: 'x' }],
        ['대문자 slug', { slug: 'CPI', exp: '99999999999999', sig: 'x' }],
    ])('%s 는 던지지 않고 null이다', (_label, query) => {
        expect(
            verifyUnpublishParams(SECRET, new URLSearchParams(query), NOW)
        ).toBeNull();
    });

    it('slug 모양: 소문자·숫자·하이픈, 하이픈으로 시작할 수 없다', () => {
        expect(isExplainerSlug('nonfarm-payrolls')).toBe(true);
        expect(isExplainerSlug('-cpi')).toBe(false);
        expect(isExplainerSlug('cpi_x')).toBe(false);
        expect(isExplainerSlug('')).toBe(false);
        expect(isExplainerSlug('a'.repeat(81))).toBe(false);
    });
});
