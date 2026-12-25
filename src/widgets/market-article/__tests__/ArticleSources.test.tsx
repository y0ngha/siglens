import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FIXTURE_SOURCES } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import { defined } from '@/shared/test-utils/defined';
import { ArticleSources } from '../ui/ArticleSources';

describe('ArticleSources', () => {
    it('기사 제목은 원문 링크이고 외부 링크라 nofollow다', () => {
        render(
            <ArticleSources heading="참고한 기사" sources={FIXTURE_SOURCES} />
        );

        const link = screen.getByRole('link', {
            name: '미국 증시, 물가 지표 이후 혼조',
        });
        expect(link).toHaveAttribute('href', 'https://example.com/news/1');
        expect(link).toHaveAttribute('target', '_blank');
        expect(link.getAttribute('rel')).toContain('nofollow');
        expect(screen.getByText('Reuters')).toBeInTheDocument();
    });

    it('http(s)가 아닌 주소(javascript: 등)는 링크로 내지 않는다', () => {
        const source = FIXTURE_SOURCES[0];
        if (source === undefined) throw new Error('fixture');
        render(
            <ArticleSources
                heading="참고한 기사"
                sources={[{ ...source, url: 'javascript:alert(1)' }]}
            />
        );

        expect(screen.queryByRole('link')).not.toBeInTheDocument();
        expect(
            screen.getByText('미국 증시, 물가 지표 이후 혼조')
        ).toBeInTheDocument();
    });

    it.each([
        ['저장된 도메인', 'press9.kr'],
        ['사이트 주소만 온 FMP 기사', 'example-wire.com'],
        ['중개 플랫폼 표기', 'Naver News'],
    ])(
        '%s(%s)는 출처 이름으로 보이지 않고 빈 칸도 남기지 않는다',
        (_, publisher) => {
            const source = defined(FIXTURE_SOURCES[0]);

            render(
                <ArticleSources
                    heading="참고한 기사"
                    sources={[{ ...source, publisher }]}
                />
            );

            expect(screen.queryByText(publisher)).not.toBeInTheDocument();
            expect(screen.getByRole('listitem').innerHTML).toMatch(/<\/a>$/);
        }
    );

    it('기사가 없으면 제목도 그리지 않는다', () => {
        const { container } = render(
            <ArticleSources heading="참고한 기사" sources={[]} />
        );

        expect(container).toBeEmptyDOMElement();
    });
});
