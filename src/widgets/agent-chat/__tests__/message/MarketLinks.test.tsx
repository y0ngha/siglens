import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ChatMarketLinksBlock } from '@/entities/chat-conversation/types';
import type { AgentUiMessage } from '@/features/agent-chat/model/types';
import { AssistantMessage } from '@/widgets/agent-chat/message/AssistantMessage';
import { MarketLinks } from '@/widgets/agent-chat/message/MarketLinks';
import ko from '../../../../../messages/ko.json';

const LABEL = ko.widgets['agent-chat'].MessageList.marketLinksLabel;

const links: ChatMarketLinksBlock = {
    version: 1,
    kind: 'market_links',
    article: {
        title: '12월 9일 미국 증시 마감',
        url: 'https://siglens.io/market/daily/us/2026-12-09',
    },
    issues: [
        { title: '도매물가 급등', url: 'https://siglens.io/market/issues/ppi' },
    ],
};

const wrap = (node: React.ReactNode) =>
    render(
        <NextIntlClientProvider locale="ko" messages={ko}>
            {node}
        </NextIntlClientProvider>
    );

describe('MarketLinks', () => {
    it('글은 "시황 글:" 접두로, 이슈는 제목 그대로 글자 링크로 그린다', () => {
        wrap(<MarketLinks links={links} />);

        const nav = screen.getByRole('navigation', { name: LABEL });
        const anchors = within(nav).getAllByRole('link');
        expect(anchors.map(a => a.getAttribute('href'))).toEqual([
            links.article?.url,
            links.issues[0]?.url,
        ]);
        expect(anchors[0]).toHaveTextContent(
            '시황 글: 12월 9일 미국 증시 마감'
        );
        expect(anchors[1]).toHaveTextContent('도매물가 급등');
    });

    it('대화가 사라지지 않게 새 탭으로 연다', () => {
        wrap(<MarketLinks links={links} />);

        for (const a of screen.getAllByRole('link')) {
            expect(a).toHaveAttribute('target', '_blank');
            expect(a).toHaveAttribute('rel', 'noopener noreferrer');
        }
    });

    it('글이 없으면 이슈만 그린다', () => {
        wrap(<MarketLinks links={{ article: null, issues: links.issues }} />);

        expect(screen.getAllByRole('link')).toHaveLength(1);
    });
});

describe('AssistantMessage 관련 글', () => {
    const message = (
        status: AgentUiMessage['status'],
        content = '시장은 올랐어요.'
    ): AgentUiMessage => ({
        id: 'a1',
        role: 'assistant',
        content,
        status,
        tools: [
            {
                id: 't1',
                name: 'get_market_overview',
                args: {},
                status: 'ok',
                chart: links,
            },
        ],
    });
    const renderMessage = (m: AgentUiMessage) =>
        wrap(
            <AssistantMessage
                message={m}
                relatedPages={[]}
                symbolLabels={{}}
                showFollowUps={false}
                onPickFollowUp={() => {}}
                siteUrl="https://siglens.io"
                localePrefix=""
                minHeight={undefined}
                actions={null}
            />
        );

    it('답이 끝나면 답 아래에 관련 글을 그린다', () => {
        renderMessage(message('complete'));

        expect(
            screen.getByRole('navigation', { name: LABEL })
        ).toBeInTheDocument();
    });

    it('스트리밍 중에는 그리지 않는다', () => {
        renderMessage(message('streaming'));

        expect(screen.queryByRole('navigation', { name: LABEL })).toBeNull();
    });

    it('본문이 이미 담은 링크는 중복해서 그리지 않는다', () => {
        renderMessage(
            message(
                'complete',
                `[글](${links.article?.url}) [이슈](${links.issues[0]?.url})`
            )
        );

        expect(screen.queryByRole('navigation', { name: LABEL })).toBeNull();
    });
});
