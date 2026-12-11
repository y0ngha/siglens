import { describe, expect, it } from 'vitest';
import { SITE_URL } from '@/shared/lib/seo';
import { buildIssueMetadata } from '../_lib/issueMetadata';

const base = {
    locale: 'ko',
    slug: 'fed-rate-cut',
    title: '제목',
    description: '설명이에요.',
    index: true,
} as const;

describe('buildIssueMetadata — 공유 이미지', () => {
    it('이슈 본문이 있으면 이슈의 opengraph-image를 og와 twitter에 싣는다', () => {
        const metadata = buildIssueMetadata({ ...base, ownImage: true });
        const url = `${SITE_URL}/ko/market/issues/fed-rate-cut/opengraph-image`;

        expect(metadata.openGraph?.images).toEqual([
            expect.objectContaining({ url }),
        ]);
        expect(metadata.twitter?.images).toEqual([url]);
    });

    it('읽지 못한 안내 메타는 공용 이미지를 쓴다', () => {
        expect(buildIssueMetadata(base).openGraph?.images).toEqual([
            expect.objectContaining({ url: '/og-image.png' }),
        ]);
    });
});
