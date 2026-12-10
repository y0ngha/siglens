import { verifyUnpublishParams } from '../lib/unpublishLink';
import type { PublishedExplainer } from '../model';
import { renderPublishedList } from '../templates/operator-mail/renderPublishedList';

const SECRET = 'mail-secret-mail-secret-mail-secret-12';
const NOW = new Date('2026-12-14T00:05:00Z');
const SITE = 'https://siglens.io';

const ITEMS: PublishedExplainer[] = [
    {
        slug: 'cpi',
        title: '소비자물가지수(CPI)란',
        generatedAt: new Date('2026-12-10T04:40:00Z'),
    },
    {
        slug: 'fomc',
        title: 'FOMC <기준금리>',
        generatedAt: new Date('2026-12-08T04:40:00Z'),
    },
];

describe('renderPublishedList', () => {
    it('글마다 제목·한국 날짜·글 주소·내리기 링크를 싣는다', () => {
        const { text } = renderPublishedList(ITEMS, {
            siteUrl: SITE,
            secret: SECRET,
            now: NOW,
        });

        expect(text).toContain('[이번 주 발행 목록 (생성 해설)]');
        expect(text).toContain('- 소비자물가지수(CPI)란 (2026-12-10)');
        expect(text).toContain('- FOMC <기준금리> (2026-12-08)');
        expect(text).toContain('글: https://siglens.io/guide/macro/cpi');
    });

    it('내리기 링크는 그 글의 slug에 서명된 유효한 링크다', () => {
        const { text } = renderPublishedList(ITEMS, {
            siteUrl: SITE,
            secret: SECRET,
            now: NOW,
        });
        const links = text
            .split('\n')
            .filter(line => line.trim().startsWith('내리기: '))
            .map(line => line.trim().slice('내리기: '.length));

        expect(links).toHaveLength(2);
        expect(
            links.map(
                link =>
                    verifyUnpublishParams(
                        SECRET,
                        new URL(link).searchParams,
                        NOW
                    )?.slug
            )
        ).toEqual(['cpi', 'fomc']);
    });

    it('시크릿이 없으면 내리기 링크 없이 목록만 싣는다', () => {
        const { text, html } = renderPublishedList(ITEMS, {
            siteUrl: SITE,
            secret: null,
            now: NOW,
        });

        expect(text).not.toContain('내리기');
        expect(html).not.toContain('내리기');
        expect(text).toContain('소비자물가지수(CPI)란');
    });

    it('html은 제목을 이스케이프하고 주소의 &를 엔티티로 쓴다', () => {
        const { html } = renderPublishedList(ITEMS, {
            siteUrl: SITE,
            secret: SECRET,
            now: NOW,
        });

        expect(html).toContain('FOMC &lt;기준금리&gt;');
        expect(html).not.toContain('<기준금리>');
        expect(html).toMatch(
            /href="https:\/\/siglens\.io\/api\/explainer\/unpublish\?slug=cpi&amp;exp=\d+&amp;sig=/
        );
    });

    it('목록이 비면 한 줄만 싣는다', () => {
        const { text, html } = renderPublishedList([], {
            siteUrl: SITE,
            secret: SECRET,
            now: NOW,
        });

        expect(text).toBe(
            '[이번 주 발행 목록 (생성 해설)]\n- 이번 주에 새로 발행한 해설이 없어요'
        );
        expect(html).toContain('이번 주에 새로 발행한 해설이 없어요');
    });
});
