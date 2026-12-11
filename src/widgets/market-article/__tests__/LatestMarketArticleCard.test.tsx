import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
    krCloseArticleDbRow,
    krPreopenArticleDbRow,
    marketArticleListItem,
} from '@/__tests__/fixtures/marketArticleFixtures';
import { toArticleListItem } from '@/entities/market-article/lib/mapArticleRow';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import en from '../../../../messages/en.json';
import ko from '../../../../messages/ko.json';
import { LatestMarketArticleCard } from '../LatestMarketArticleCard';

const copy = ko.widgets['market-article'].card;
const item = marketArticleListItem();

describe('LatestMarketArticleCard', () => {
    it('카드: 제목과 요약, 글 주소로 가는 링크를 낸다', () => {
        renderWithIntl(
            <LatestMarketArticleCard article={item} variant="card" />
        );

        expect(
            screen.getByRole('heading', { level: 2, name: item.title })
        ).toBeInTheDocument();
        expect(screen.getByText(item.summary ?? '')).toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: new RegExp(copy.read) })
        ).toHaveAttribute('href', '/market/daily/us/2026-12-09');
    });

    it('카드: 다른 섹션 안에서는 제목 단계를 낮춘다', () => {
        renderWithIntl(
            <LatestMarketArticleCard
                article={item}
                variant="card"
                headingLevel="h3"
            />
        );

        expect(
            screen.getByRole('heading', { level: 3, name: item.title })
        ).toBeInTheDocument();
    });

    it('카드: 요약이 없으면(표만 있는 글) 요약 줄 없이 제목만 낸다', () => {
        renderWithIntl(
            <LatestMarketArticleCard
                article={marketArticleListItem({ summary: null })}
                variant="card"
            />
        );

        expect(screen.queryByText(item.summary ?? '')).not.toBeInTheDocument();
        expect(
            screen.getByRole('heading', { name: item.title })
        ).toBeInTheDocument();
    });

    it('한 줄: 행 전체가 글 링크이고 제목이 이름에 들어간다(요약은 없다)', () => {
        renderWithIntl(
            <LatestMarketArticleCard article={item} variant="row" />
        );

        const link = screen.getByRole('link');
        expect(link).toHaveAttribute('href', '/market/daily/us/2026-12-09');
        expect(link).toHaveTextContent(item.title);
        expect(link).toHaveTextContent(copy.eyebrow);
        expect(screen.queryByText(item.summary ?? '')).not.toBeInTheDocument();
    });

    it('글 제목은 한국어 원문이라 lang="ko"를 달고, 카드 문구는 화면 로케일을 따른다', () => {
        renderWithIntl(
            <LatestMarketArticleCard article={item} variant="row" />,
            {
                locale: 'en',
            }
        );

        expect(screen.getByText(item.title)).toHaveAttribute('lang', 'ko');
        expect(
            screen.getByText(en.widgets['market-article'].card.eyebrow)
        ).toBeInTheDocument();
        // 링크는 로케일 접두사를 유지한다(내비 클릭 한 번에 언어가 사라지지 않게).
        expect(screen.getByRole('link')).toHaveAttribute(
            'href',
            '/en/market/daily/us/2026-12-09'
        );
    });
});

describe('LatestMarketArticleCard: 한국 글', () => {
    it('한국 마감 글은 /kr/ 주소로 잇는다', () => {
        renderWithIntl(
            <LatestMarketArticleCard
                article={toArticleListItem(krCloseArticleDbRow())}
                variant="card"
            />
        );

        expect(
            screen.getByRole('link', { name: new RegExp(copy.read) })
        ).toHaveAttribute('href', '/market/daily/kr/2026-12-11');
    });

    it('한국 개장 전 글은 개장 전 라벨과 /kr/…/preopen 주소로 잇는다', () => {
        renderWithIntl(
            <LatestMarketArticleCard
                article={toArticleListItem(krPreopenArticleDbRow())}
                variant="row"
            />
        );

        expect(screen.getByRole('link')).toHaveAttribute(
            'href',
            '/market/daily/kr/2026-12-11/preopen'
        );
        expect(screen.getByText(copy.eyebrowPreopen)).toBeInTheDocument();
    });

    it('시장을 주지 않으면 미국 주소다', () => {
        renderWithIntl(
            <LatestMarketArticleCard
                article={{ slug: '2026-12-09', title: 't', summary: null }}
                variant="row"
            />
        );

        expect(screen.getByRole('link')).toHaveAttribute(
            'href',
            '/market/daily/us/2026-12-09'
        );
    });
});
