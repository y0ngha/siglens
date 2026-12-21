import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import { koMessage } from '@/shared/test-utils/koMessage';
import { EmptyState } from '@/widgets/agent-chat/EmptyState';
import ko from '../../../../messages/ko.json';

const wrap = (ui: React.ReactElement) =>
    render(
        <NextIntlClientProvider locale="ko" messages={ko}>
            {ui}
        </NextIntlClientProvider>
    );

/** 카드 props 기본값 — 테스트마다 다른 것만 덮는다. */
const cardProps = {
    localePrefix: '',
    onPick: () => {},
    onAttachImage: () => {},
    signedIn: true,
} as const;

describe('EmptyState: question cards', () => {
    it('prefers AI suggestions and sends the clicked one', async () => {
        const onPick = vi.fn();
        await act(async () => {
            wrap(
                <EmptyState
                    loginHref="/login"
                    {...cardProps}
                    onPick={onPick}
                    suggestions={Promise.resolve([
                        '오늘 시장 어때?',
                        'NVDA 뉴스 요약',
                    ])}
                />
            );
        });
        const list = await screen.findByRole('list', {
            name: koMessage('widgets.agent-chat.EmptyState.suggestionsLabel'),
        });
        expect(list.querySelectorAll('li')).toHaveLength(2);
        const card = screen.getByRole('button', { name: /NVDA 뉴스 요약/ });
        // AI 추천 질문에는 일의 이름이 없다 — 이름 칸을 비워 두지도 않는다(빈 칸은 카드 높이를 바꾼다).
        expect(card.firstElementChild?.children).toHaveLength(1);
        fireEvent.click(card);
        expect(onPick).toHaveBeenCalledWith('NVDA 뉴스 요약');
    });

    it('falls back to the capability cards when generation yields an empty list', async () => {
        await act(async () => {
            wrap(
                <EmptyState
                    loginHref="/login"
                    {...cardProps}
                    suggestions={Promise.resolve([])}
                />
            );
        });
        const list = await screen.findByRole('list', {
            name: koMessage('widgets.agent-chat.EmptyState.suggestionsLabel'),
        });
        expect(list.querySelectorAll('li')).toHaveLength(6);
        const card = screen.getByRole('button', { name: /^종목 상황/ });
        // 기본 카드는 이름과 예시 질문 두 칸이다.
        expect(card.firstElementChild?.children).toHaveLength(2);
    });

    /**
     * The landing must not wait for generation (up to 8s on a cache miss): the
     * rest of the page renders while six same-size placeholders hold the spot.
     */
    it('keeps six same-size placeholders and the /about link while suggestions are still generating', () => {
        wrap(
            <EmptyState
                loginHref="/login"
                {...cardProps}
                suggestions={new Promise(() => {})}
            />
        );
        expect(
            screen.getByRole('link', { name: /어떻게 답하는지/ })
        ).toBeInTheDocument();
        expect(screen.queryByRole('button')).toBeNull();
        expect(
            document.querySelectorAll('ul[aria-hidden="true"] > li')
        ).toHaveLength(6);
    });

    it('falls back to the capability cards when generation yields nothing', async () => {
        await act(async () => {
            wrap(
                <EmptyState
                    loginHref="/login"
                    {...cardProps}
                    suggestions={Promise.resolve(null)}
                />
            );
        });
        expect(
            await screen.findByRole('button', {
                name: /내 보유 종목 지금 어때/,
            })
        ).toBeInTheDocument();
    });

    it('member: one card per capability, each with its name and example question (six, holdings last)', () => {
        const onPick = vi.fn();
        wrap(
            <EmptyState
                loginHref="/login"
                {...cardProps}
                onPick={onPick}
                suggestions={null}
            />
        );
        const buttons = screen.getAllByRole('button');
        expect(buttons.map(b => b.textContent)).toEqual([
            '종목 상황 삼성전자 지금 어떤 상황이야?',
            '시장 분위기 오늘 코스피 분위기 어때?',
            '여러 종목 비교 엔비디아와 AMD 최근 3개월 비교해 줘',
            '차트 사진으로 묻기 차트 사진을 올려 물어볼 수 있어요',
            '가격대 알림 애플이 지지선 아래로 내려가면 알려 줘',
            '내 보유 종목 내 보유 종목 지금 어때?',
        ]);
        // 이름과 예시가 이름에서 붙어 읽히지 않는다.
        fireEvent.click(
            screen.getByRole('button', { name: /^종목 상황 삼성전자/ })
        );
        // 보내는 것은 예시 질문이다(카드 이름은 싣지 않는다).
        expect(onPick).toHaveBeenCalledWith('삼성전자 지금 어떤 상황이야?');
    });

    it('signed out: five cards (no holdings card), and personalised suggestions are ignored', () => {
        const onPick = vi.fn();
        wrap(
            <EmptyState
                loginHref="/login"
                {...cardProps}
                onPick={onPick}
                signedIn={false}
                suggestions={Promise.resolve(['무시돼야 할 개인화 제안'])}
            />
        );
        const examples = screen.getByRole('list', {
            name: koMessage('widgets.agent-chat.EmptyState.examplesLabel'),
        });
        const buttons = within(examples).getAllByRole('button');
        expect(buttons).toHaveLength(5);
        expect(examples.querySelectorAll('a')).toHaveLength(0);
        // The holdings question needs a login.
        expect(
            screen.queryByRole('button', { name: /내 보유 종목 지금 어때/ })
        ).toBeNull();
        fireEvent.click(
            screen.getByRole('button', { name: /오늘 코스피 분위기 어때/ })
        );
        expect(onPick).toHaveBeenCalledWith('오늘 코스피 분위기 어때?');
        // Personalised suggestions are for members.
        expect(screen.queryByText('무시돼야 할 개인화 제안')).toBeNull();
    });

    it('the chart-photo card opens the image picker and sends nothing', () => {
        const onPick = vi.fn();
        const onAttachImage = vi.fn();
        wrap(
            <EmptyState
                loginHref="/login"
                {...cardProps}
                onPick={onPick}
                onAttachImage={onAttachImage}
            />
        );
        fireEvent.click(
            screen.getByRole('button', { name: /차트 사진으로 묻기/ })
        );
        expect(onAttachImage).toHaveBeenCalledTimes(1);
        expect(onPick).not.toHaveBeenCalled();
    });
});

describe('EmptyState: intro', () => {
    it('signed out: one quiet line on what login adds, with the login link', () => {
        wrap(
            <EmptyState
                {...cardProps}
                signedIn={false}
                loginHref="https://siglens.io/login?next=x"
            />
        );
        expect(
            screen.getByRole('link', { name: /시그렌즈 계정으로 로그인/ })
        ).toHaveAttribute('href', 'https://siglens.io/login?next=x');
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
            '시그렌즈 AI'
        );
        // 로그인하면 더해지는 것을 한 줄로 알린다(문구는 카탈로그가 정한다).
        expect(
            screen.getByText(
                koMessage('widgets.agent-chat.EmptyState.guestNote')
            )
        ).toBeInTheDocument();
    });

    it('signed in: no login line', () => {
        wrap(<EmptyState {...cardProps} loginHref="/login" />);
        expect(
            screen.queryByRole('link', { name: /시그렌즈 계정으로 로그인/ })
        ).toBeNull();
    });

    it('carries the brand: Beta tag and what the assistant looks up', () => {
        wrap(<EmptyState {...cardProps} loginHref="/login" />);
        expect(screen.getByText('Beta')).toHaveAttribute('translate', 'no');
        expect(
            screen.getByRole('list', {
                name: koMessage(
                    'widgets.agent-chat.EmptyState.capabilitiesLabel'
                ),
            })
        ).toHaveTextContent(
            koMessage('widgets.agent-chat.EmptyState.capQuotes')
        );
    });

    it('leaves how-it-works to /about: one link there, none of the old landing sections', () => {
        wrap(
            <EmptyState
                {...cardProps}
                localePrefix="/en"
                signedIn={false}
                loginHref="/login"
            />
        );
        expect(
            screen.getByRole('link', {
                name: /시그렌즈 AI가 어떻게 답하는지 보기/,
            })
        ).toHaveAttribute('href', '/en/about');
        expect(
            screen.getByRole('link', { name: /벤치마크 결과 보기/ })
        ).toHaveAttribute('href', '/en/benchmark');
        for (const name of ['답변은 어디서 오나요', '자주 묻는 질문'])
            expect(
                screen.queryByRole('heading', { level: 2, name })
            ).toBeNull();
        // The h1's two parts read as two phrases, not one run-on word.
        expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(
            /요 \S/
        );
    });
});
