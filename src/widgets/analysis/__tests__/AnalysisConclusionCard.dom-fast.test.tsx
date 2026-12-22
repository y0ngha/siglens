import { fireEvent, render, screen, within } from '@testing-library/react';
import type {
    ActionRecommendation,
    AnalysisResponse,
    ClusteredKeyLevel,
    ClusteredKeyLevels,
    PlanCheck,
} from '@y0ngha/siglens-core';
import { defined } from '@/shared/test-utils/defined';
import { catalogMessage, koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { AnalysisConclusionCard } from '@/widgets/analysis/sections/AnalysisConclusionCard';

function level(price: number): ClusteredKeyLevel {
    return { price, reason: 'r', count: 1, sources: [] };
}

const LEVELS: ClusteredKeyLevels = {
    support: [level(95), level(90)],
    resistance: [level(105), level(110)],
};
const NO_LEVELS: ClusteredKeyLevels = { support: [], resistance: [] };

function planCheck(belowStopLoss: boolean): PlanCheck {
    return {
        currentPrice: 100,
        entryZoneTop: null,
        exceedsEntryZone: false,
        belowStopLoss,
        riskRewardAtEntry: null,
        riskRewardAtCurrent: null,
    };
}

function analysisOf(
    trend: string | undefined,
    action?: Partial<ActionRecommendation>
): AnalysisResponse {
    return {
        trend,
        actionRecommendation: action === undefined ? undefined : { ...action },
    } as unknown as AnalysisResponse;
}

const BASE = {
    symbol: 'AAPL',
    status: 'ready' as const,
    keyLevels: LEVELS,
};

function row(label: string): HTMLElement {
    const term = screen.getByText(label).closest('dt');
    const wrapper = term?.parentElement;
    if (wrapper == null) throw new Error(`row not found: ${label}`);
    return wrapper;
}

describe('AnalysisConclusionCard', () => {
    describe('채워진 상태', () => {
        it('추세 헤드라인과 세 가격 행을 보여 준다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish', { stopLoss: 88 })}
                />
            );

            expect(screen.getByText('강세')).toBeInTheDocument();
            expect(
                within(row('저항선')).getByText('105.00')
            ).toBeInTheDocument();
            expect(
                within(row('지지선')).getByText('95.00')
            ).toBeInTheDocument();
            expect(
                within(row('흐름이 깨지는 가격')).getByText('88.00')
            ).toBeInTheDocument();
        });

        it('저항·지지·무효화 가격에 각자의 색을 쓴다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish', { stopLoss: 88 })}
                />
            );

            expect(within(row('저항선')).getByText('105.00')).toHaveClass(
                'text-ui-danger-text'
            );
            expect(within(row('지지선')).getByText('95.00')).toHaveClass(
                'text-ui-success-text'
            );
            expect(
                within(row('흐름이 깨지는 가격')).getByText('88.00')
            ).toHaveClass('text-secondary-100');
        });

        it.each([
            ['bullish', '강세', 'text-ui-success-text'],
            ['bearish', '약세', 'text-ui-danger-text'],
            ['neutral', '보합', 'text-secondary-200'],
        ] as const)(
            '%s 헤드라인 색은 값에 붙는다',
            (trend, text, colorClass) => {
                render(
                    <AnalysisConclusionCard
                        {...BASE}
                        analysis={analysisOf(trend)}
                    />
                );
                expect(screen.getByText(text)).toHaveClass(colorClass);
                expect(screen.getByText('현재 추세')).toHaveClass(
                    'text-secondary-300'
                );
            }
        );

        it('접두어만 줄어들고 추세 값은 줄지 않는다(좁은 패널)', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish')}
                />
            );
            expect(screen.getByText('현재 추세')).toHaveClass(
                'min-w-0',
                'truncate'
            );
            expect(screen.getByText('강세')).toHaveClass('shrink-0');
            expect(
                document.querySelector('[data-conclusion-headline]')
            ).toHaveClass('h-7');
        });

        it.each([
            ['en', 'Current trend:', 'Bullish'],
            ['ja', '現在のトレンド：', '強気'],
            ['zh', '当前趋势：', '看涨'],
        ] as const)(
            '%s 헤드라인도 접두어와 값으로 나뉜다',
            (locale, prefix, value) => {
                renderWithIntl(
                    <AnalysisConclusionCard
                        {...BASE}
                        analysis={analysisOf('bullish')}
                    />,
                    { locale }
                );
                expect(screen.getByText(prefix)).toHaveClass('truncate');
                expect(screen.getByText(value)).toHaveClass('shrink-0');
            }
        );

        it('알 수 없는 추세는 "추세 정보 없음"을 그린다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('sideways')}
                />
            );
            expect(
                screen.getByText(
                    koMessage('widgets.analysis.conclusion.trendUnknown')
                )
            ).toHaveClass('text-secondary-300');
            expect(screen.queryByText(/현재 추세/)).toBeNull();
        });

        it('한국 종목은 호가 단위로 맞춘 가격을 쓴다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    symbol="005930.KS"
                    krxTickTable="share"
                    keyLevels={{
                        support: [level(71234)],
                        resistance: [level(80456)],
                    }}
                    analysis={analysisOf('bullish', { stopLoss: 69987 })}
                />
            );

            expect(
                within(row('지지선')).getByText('71,200')
            ).toBeInTheDocument();
            expect(
                within(row('저항선')).getByText('80,500')
            ).toBeInTheDocument();
            expect(
                within(row('흐름이 깨지는 가격')).getByText('70,000')
            ).toBeInTheDocument();
        });

        it('영어 로케일은 영어 라벨을 쓴다', () => {
            renderWithIntl(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish', { stopLoss: 88 })}
                />,
                { locale: 'en' }
            );
            expect(
                screen.getByRole('heading', {
                    name: catalogMessage(
                        'en',
                        'widgets.analysis.conclusion.title'
                    ),
                })
            ).toBeInTheDocument();
            expect(
                screen.getByText(
                    catalogMessage(
                        'en',
                        'widgets.analysis.conclusion.resistance'
                    )
                )
            ).toBeInTheDocument();
            expect(
                screen.getByText(
                    catalogMessage(
                        'en',
                        'widgets.analysis.conclusion.invalidation'
                    )
                )
            ).toBeInTheDocument();
        });
    });

    describe('분석 시각', () => {
        it('제목 아래 줄에 패널 머리와 같은 형식으로 보인다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={{
                        ...analysisOf('bullish'),
                        analyzedAt: '2026-11-20T01:30:00.000Z',
                    }}
                />
            );
            const time = screen.getByText('2026-11-20 10:30');
            expect(time.tagName).toBe('TIME');
            // 스크린 리더는 맨 날짜 대신 "분석 시각 …"으로 읽는다. 화면에는 날짜만 보인다.
            expect(time).toHaveTextContent('분석 시각 2026-11-20 10:30');
            expect(within(time).getByText('분석 시각')).toHaveClass('sr-only');
            expect(time).toHaveAttribute(
                'dateTime',
                '2026-11-20T01:30:00.000Z'
            );
            expect(time.parentElement).not.toContainElement(
                screen.getByRole('heading', { level: 2 })
            );
            expect(time.parentElement).toHaveClass('h-4');
        });

        it('시각이 없으면 아무것도 그리지 않고 제목 줄 높이는 같다', () => {
            const { container } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish')}
                />
            );
            expect(container.querySelector('time')).toBeNull();
            expect(container.querySelector('h2')?.parentElement).toHaveClass(
                'h-5'
            );
        });

        it('로딩 중에는 이전 시각이 있어도 그리지 않는다', () => {
            const { container } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    status="pending"
                    analysis={{
                        ...analysisOf('bullish'),
                        analyzedAt: '2026-11-20T01:30:00.000Z',
                    }}
                />
            );
            expect(container.querySelector('time')).toBeNull();
        });
    });

    describe('행 상태', () => {
        it('손절이 없으면 흐름이 깨지는 가격은 없음이다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish')}
                />
            );
            expect(
                within(row('흐름이 깨지는 가격')).getByText('없음')
            ).toHaveClass('text-secondary-400');
            expect(within(row('저항선')).queryByText('없음')).toBeNull();
        });

        it('저항선만 비면 그 행만 없음이다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    keyLevels={{ support: [level(95)], resistance: [] }}
                    analysis={analysisOf('bullish', { stopLoss: 88 })}
                />
            );
            expect(within(row('저항선')).getByText('없음')).toBeInTheDocument();
            expect(
                within(row('지지선')).getByText('95.00')
            ).toBeInTheDocument();
        });

        it('지지선만 비면 그 행만 없음이다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    keyLevels={{ support: [], resistance: [level(105)] }}
                    analysis={analysisOf('bullish', { stopLoss: 88 })}
                />
            );
            expect(within(row('지지선')).getByText('없음')).toBeInTheDocument();
            expect(
                within(row('저항선')).getByText('105.00')
            ).toBeInTheDocument();
        });

        it('레벨이 전부 없으면 세 행이 모두 없음이다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    keyLevels={NO_LEVELS}
                    analysis={analysisOf('neutral')}
                />
            );
            expect(screen.getAllByText('없음')).toHaveLength(3);
        });

        // 무효화 기준 값은 매수 계획의 손절이다 — 약세 판단의 무효화로 읽히면 헤드라인과 모순된다.
        it('약세 추세면 흐름이 깨지는 가격 행을 그리지 않는다(손절이 있어도, 잠겨 있어도)', () => {
            const { rerender } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bearish', {
                        stopLoss: 88,
                        planCheck: planCheck(true),
                    })}
                />
            );
            expect(screen.queryByText('흐름이 깨지는 가격')).toBeNull();
            expect(screen.queryByText('88.00')).toBeNull();
            expect(screen.queryByText('이탈')).toBeNull();
            expect(
                screen.queryByRole('button', {
                    name: koMessage(
                        'widgets.analysis.conclusion.invalidationHelpLabel'
                    ),
                })
            ).toBeNull();
            expect(
                within(row('저항선')).getByText('105.00')
            ).toBeInTheDocument();

            rerender(
                <AnalysisConclusionCard
                    {...BASE}
                    lockedInfoDepth={['stoploss']}
                    analysis={analysisOf('bearish', { stopLoss: 88 })}
                />
            );
            expect(screen.queryByText('흐름이 깨지는 가격')).toBeNull();
        });

        it.each([
            ['bullish', '88.00'],
            ['neutral', '88.00'],
        ])(
            '%s 추세면 흐름이 깨지는 가격 행이 보이고 툴팁은 매수 계획의 손절이라고 말한다',
            (trend, price) => {
                render(
                    <AnalysisConclusionCard
                        {...BASE}
                        analysis={analysisOf(trend, { stopLoss: 88 })}
                    />
                );
                expect(
                    within(row('흐름이 깨지는 가격')).getByText(price)
                ).toBeInTheDocument();
                fireEvent.click(
                    screen.getByRole('button', {
                        name: koMessage(
                            'widgets.analysis.conclusion.invalidationHelpLabel'
                        ),
                    })
                );
                expect(
                    screen.getByRole('tooltip', { hidden: true })
                ).toHaveTextContent(
                    koMessage('widgets.analysis.conclusion.invalidationHelp')
                );
            }
        );

        it('비회원(전부 잠김)은 세 행이 회원 전용이고 가격이 새지 않는다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    lockedInfoDepth={['partial_detail', 'stoploss']}
                    analysis={analysisOf('bullish', { stopLoss: 88 })}
                />
            );
            expect(
                screen.getAllByText(
                    koMessage('widgets.analysis.conclusion.locked')
                )
            ).toHaveLength(3);
            expect(screen.getByText('강세')).toBeInTheDocument();
            expect(screen.queryByText('105.00')).toBeNull();
            expect(screen.queryByText('88.00')).toBeNull();
        });

        it('매매 전략만 잠기면 흐름이 깨지는 가격 행만 회원 전용이다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    lockedInfoDepth={['entry']}
                    analysis={analysisOf('bullish', { stopLoss: 88 })}
                />
            );
            expect(
                within(row('흐름이 깨지는 가격')).getByText(
                    koMessage('widgets.analysis.conclusion.locked')
                )
            ).toBeInTheDocument();
            expect(
                within(row('저항선')).getByText('105.00')
            ).toBeInTheDocument();
        });

        it('오늘의 무료 공개로 잠금이 풀리면 같은 행에 가격이 채워진다', () => {
            const analysis = analysisOf('bullish', { stopLoss: 88 });
            const { rerender } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    lockedInfoDepth={['partial_detail', 'stoploss']}
                    analysis={analysis}
                />
            );
            const before = row('저항선');
            expect(
                within(before).getByText(
                    koMessage('widgets.analysis.conclusion.locked')
                )
            ).toBeInTheDocument();

            rerender(
                <AnalysisConclusionCard
                    {...BASE}
                    lockedInfoDepth={[]}
                    analysis={analysis}
                />
            );

            expect(row('저항선')).toBe(before);
            expect(within(before).getByText('105.00')).toBeInTheDocument();
        });
    });

    describe('이미 내려감 배지', () => {
        it('손절이 보이고 계획이 무효면 같은 행에 배지를 붙인다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish', {
                        stopLoss: 88,
                        planCheck: planCheck(true),
                    })}
                />
            );
            const invalidation = row('흐름이 깨지는 가격');
            expect(within(invalidation).getByText('88.00')).toBeInTheDocument();
            // 화면에는 짧은 배지, 스크린 리더에는 전체 뜻(분석 시점 종가 기준)을 읽는다.
            expect(within(invalidation).getByText('이탈')).toHaveAttribute(
                'aria-hidden',
                'true'
            );
            expect(
                within(invalidation).getByText(
                    koMessage('widgets.analysis.conclusion.planVoidDescription')
                )
            ).toHaveClass('sr-only');
        });

        it('배지가 있으면 설명 툴팁에도 분석 시점 기준의 뜻이 실린다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish', {
                        stopLoss: 88,
                        planCheck: planCheck(true),
                    })}
                />
            );
            fireEvent.click(
                screen.getByRole('button', {
                    name: koMessage(
                        'widgets.analysis.conclusion.invalidationHelpLabel'
                    ),
                })
            );
            const tooltip = screen.getByRole('tooltip', { hidden: true });
            expect(tooltip).toHaveTextContent(
                koMessage('widgets.analysis.conclusion.invalidationHelp')
            );
            expect(tooltip).toHaveTextContent(
                koMessage('widgets.analysis.conclusion.planVoidDescription')
            );
        });

        it('배지가 없으면 툴팁은 기본 설명만 싣는다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish', { stopLoss: 88 })}
                />
            );
            fireEvent.click(
                screen.getByRole('button', {
                    name: koMessage(
                        'widgets.analysis.conclusion.invalidationHelpLabel'
                    ),
                })
            );
            const tooltip = screen.getByRole('tooltip', { hidden: true });
            expect(tooltip).not.toHaveTextContent('종가가 이미');
            // 빈 문단도 남기지 않는다 — 기본 설명 한 문단뿐이다.
            expect(tooltip.querySelectorAll('p')).toHaveLength(1);
        });

        it.each([
            ['ko', '이탈'],
            ['en', 'Broken'],
            ['ja', '割れ'],
            ['zh', '已跌破'],
        ] as const)('%s 배지는 짧은 단어다', (locale, text) => {
            renderWithIntl(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish', {
                        stopLoss: 88,
                        planCheck: planCheck(true),
                    })}
                />,
                { locale }
            );
            expect(screen.getByText(text)).toBeInTheDocument();
            expect(text.length).toBeLessThanOrEqual(6);
        });

        it('좁은 폭에서 가격·배지는 줄지 않는다(원화 큰 가격)', () => {
            const { container } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    symbol="005930.KS"
                    keyLevels={{ support: [level(1234567)], resistance: [] }}
                    analysis={analysisOf('bullish', {
                        stopLoss: 1234567,
                        planCheck: planCheck(true),
                    })}
                />
            );
            const invalidation = row('흐름이 깨지는 가격');
            expect(
                within(invalidation).getByText('1,235,000')
            ).toBeInTheDocument();
            expect(invalidation.querySelector('dd')).toHaveClass('shrink-0');
            expect(
                within(invalidation).getByText('이탈').parentElement
            ).toHaveClass('shrink-0');
            expect(container.querySelector('dt')).toHaveClass('min-w-0');
        });

        it('ⓘ 버튼은 줄지 않고 라벨만 줄어든다(가격 밑으로 들어가 눌리지 않는 것 방지)', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    symbol="005930.KS"
                    analysis={analysisOf('bullish', {
                        stopLoss: 1234567,
                        planCheck: planCheck(true),
                    })}
                />
            );
            const invalidation = row('흐름이 깨지는 가격');
            expect(
                within(invalidation).getByRole('button', {
                    name: koMessage(
                        'widgets.analysis.conclusion.invalidationHelpLabel'
                    ),
                })
            ).toHaveClass('shrink-0');
            const label = within(invalidation).getByText('흐름이 깨지는 가격');
            expect(label).toHaveClass('min-w-0', 'truncate');
            expect(label.className).not.toMatch(/min-w-\[/);
            expect(label.parentElement).toHaveClass('min-w-0');
        });

        it('무효가 아니면 배지가 없다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish', {
                        stopLoss: 88,
                        planCheck: planCheck(false),
                    })}
                />
            );
            expect(screen.queryByText('이탈')).toBeNull();
            expect(screen.queryByText(/종가가 이미/)).toBeNull();
        });
    });

    describe('로딩(pending)', () => {
        it('라벨·면책 문장·진행 문구는 글자로, 값 세 칸만 자리표시줄로 그린다', () => {
            const { container } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    status="pending"
                    analysis={analysisOf(undefined)}
                />
            );

            expect(screen.getByText('저항선')).toBeInTheDocument();
            expect(screen.getByText('지지선')).toBeInTheDocument();
            expect(screen.getByText('흐름이 깨지는 가격')).toBeInTheDocument();
            expect(screen.getByText(/예측이 아니에요/)).toBeInTheDocument();
            expect(
                screen.getByText(
                    koMessage('widgets.analysis.AnalysisProgress.784c44')
                )
            ).toBeInTheDocument();
            expect(
                screen.queryByText(
                    koMessage('widgets.analysis.conclusion.locked')
                )
            ).toBeNull();
            expect(screen.queryByText('없음')).toBeNull();
            expect(screen.queryByText(/현재 추세/)).toBeNull();
            expect(
                container.querySelectorAll('[aria-hidden="true"]')
            ).toHaveLength(3);
        });

        // 재분석은 같은 카드를 `pending`으로 되돌린다(`ChartContent`) — 행 수가 늘었다 줄면 카드가 출렁인다.
        it.each([
            ['bearish', 2],
            ['bullish', 3],
        ] as const)(
            '%s 결과 → 재분석 pending → 같은 추세 결과 동안 행 수가 %i개로 유지된다',
            (trend, rows) => {
                const ready = analysisOf(trend, { stopLoss: 88 });
                const pending = analysisOf(undefined);
                const rowCount = (c: HTMLElement): number =>
                    c.querySelectorAll('dt').length;
                const { container, rerender } = render(
                    <AnalysisConclusionCard {...BASE} analysis={ready} />
                );
                expect(rowCount(container)).toBe(rows);
                rerender(
                    <AnalysisConclusionCard
                        {...BASE}
                        status="pending"
                        analysis={pending}
                    />
                );
                expect(rowCount(container)).toBe(rows);
                rerender(<AnalysisConclusionCard {...BASE} analysis={ready} />);
                expect(rowCount(container)).toBe(rows);
            }
        );

        it('추세가 바뀐 결과가 오면 그 커밋에서 행 수가 바뀐다', () => {
            const rowCount = (c: HTMLElement): number =>
                c.querySelectorAll('dt').length;
            const { container, rerender } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bearish', { stopLoss: 88 })}
                />
            );
            expect(rowCount(container)).toBe(2);
            rerender(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish', { stopLoss: 88 })}
                />
            );
            expect(rowCount(container)).toBe(3);
        });

        it('자리표시줄은 모션 감소 설정에서 멈춘다', () => {
            const { container } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    status="pending"
                    analysis={analysisOf(undefined)}
                />
            );
            const bars = container.querySelectorAll('[aria-hidden="true"]');
            expect(bars.length).toBeGreaterThan(0);
            bars.forEach(bar => {
                expect(bar).toHaveClass(
                    'animate-pulse',
                    'motion-reduce:animate-none'
                );
            });
        });
    });

    describe('잠긴 행 안내', () => {
        const LOCKED = ['partial_detail', 'stoploss'] as const;
        const notice = (c: HTMLElement) =>
            c.querySelector('[data-conclusion-locked]');

        it('잠긴 행이 있으면 이유 한 줄과 가입 링크를 행 바로 아래에 둔다', () => {
            const { container } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    lockedInfoDepth={LOCKED}
                    analysis={analysisOf('bullish')}
                />
            );
            expect(
                screen.getByText('비회원은 하루 한 종목까지 볼 수 있어요.')
            ).toBeInTheDocument();
            const link = screen.getByRole('link', {
                name: koMessage('widgets.analysis.conclusion.lockedCta'),
            });
            expect(link.getAttribute('href')).toMatch(/^\/signup/);
            const dl = defined(container.querySelector('dl'));
            expect(dl.nextElementSibling).toBe(notice(container));
        });

        it('비회원으로 확정되면 pending 동안 안내 자리를 잡고, 아니면 잡지 않는다', () => {
            const pending = analysisOf(undefined);
            const { container, rerender } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    status="pending"
                    analysis={pending}
                    reserveLockedNotice
                />
            );
            expect(
                container.querySelector('[data-conclusion-locked-pending]')
            ).not.toBeNull();
            rerender(
                <AnalysisConclusionCard
                    {...BASE}
                    status="pending"
                    analysis={pending}
                />
            );
            expect(
                container.querySelector('[data-conclusion-locked-pending]')
            ).toBeNull();
        });

        it('잠긴 행이 없으면 안내도 링크도 없다', () => {
            const { container } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish')}
                />
            );
            expect(notice(container)).toBeNull();
            expect(screen.queryByRole('link')).toBeNull();
        });

        it('잠긴 결과 뒤 pending 동안 자리를 유지하고, 행이 채워진 결과에서 사라진다', () => {
            const { container, rerender } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    lockedInfoDepth={LOCKED}
                    analysis={analysisOf('bullish')}
                />
            );
            expect(notice(container)).not.toBeNull();
            rerender(
                <AnalysisConclusionCard
                    {...BASE}
                    status="pending"
                    analysis={analysisOf(undefined)}
                />
            );
            expect(notice(container)).not.toBeNull();
            rerender(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish')}
                />
            );
            expect(notice(container)).toBeNull();
        });

        // 사용자가 누르지 않았는데 결과와 함께 나오는 안내라 채움을 쓰지 않는다(UX-3).
        it('가입 링크는 테두리 모양이다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    lockedInfoDepth={LOCKED}
                    analysis={analysisOf('bullish')}
                />
            );
            const link = screen.getByRole('link', {
                name: koMessage('widgets.analysis.conclusion.lockedCta'),
            });
            expect(link.className).toContain('border-border-control');
            expect(link.className).not.toContain('bg-primary-600');
        });
    });

    /**
     * 서버가 그린 캐시 seed를 뒤에서 갱신하는 동안(`lockedPending`) seed는 늘 무료 등급이라 회원 결과나 오늘의 무료
     * 공개가 오면 잠긴 값이 열린다. "회원 전용"이 떴다가 값으로 바뀌지 않게 잠긴 줄만 자리표시로 둔다.
     */
    describe('캐시 seed 갱신 중(lockedPending)', () => {
        const LOCKED = ['partial_detail', 'stoploss'] as const;
        const skeletonIn = (el: HTMLElement) =>
            el.querySelector('span[aria-hidden].animate-pulse');

        it('잠긴 줄은 "회원 전용" 대신 자리표시이고 추세는 seed 그대로 보인다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    lockedPending
                    lockedInfoDepth={LOCKED}
                    analysis={analysisOf('bullish')}
                />
            );

            expect(screen.getByText('강세')).toBeInTheDocument();
            expect(
                screen.queryByText(
                    koMessage('widgets.analysis.conclusion.locked')
                )
            ).toBeNull();
            expect(skeletonIn(row('저항선'))).not.toBeNull();
            expect(skeletonIn(row('흐름이 깨지는 가격'))).not.toBeNull();
        });

        it('열린 줄은 자리표시가 아니라 값이다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    lockedPending
                    lockedInfoDepth={['stoploss']}
                    analysis={analysisOf('bullish')}
                />
            );

            expect(
                within(row('저항선')).getByText('105.00')
            ).toBeInTheDocument();
            expect(skeletonIn(row('흐름이 깨지는 가격'))).not.toBeNull();
        });

        it('잠금 안내도 같은 높이의 자리표시로 두고 가입 링크를 그리지 않는다', () => {
            const { container } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    lockedPending
                    lockedInfoDepth={LOCKED}
                    analysis={analysisOf('bullish')}
                />
            );

            expect(
                container.querySelector('[data-conclusion-locked-pending]')
            ).not.toBeNull();
            expect(
                container.querySelector('[data-conclusion-locked]')
            ).toBeNull();
            expect(screen.queryByRole('link')).toBeNull();
        });

        it('갱신이 끝나면(lockedPending=false) 잠긴 줄과 안내가 그대로 보인다', () => {
            const { container } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    lockedInfoDepth={LOCKED}
                    analysis={analysisOf('bullish')}
                />
            );

            expect(
                within(row('저항선')).getByText(
                    koMessage('widgets.analysis.conclusion.locked')
                )
            ).toBeInTheDocument();
            expect(
                container.querySelector('[data-conclusion-locked]')
            ).not.toBeNull();
            expect(
                container.querySelector('[data-conclusion-locked-pending]')
            ).toBeNull();
        });

        it('잠긴 줄이 없으면 갱신 중이어도 안내 자리표시를 두지 않는다', () => {
            const { container } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    lockedPending
                    analysis={analysisOf('bullish')}
                />
            );

            expect(
                container.querySelector('[data-conclusion-locked-pending]')
            ).toBeNull();
        });

        it('결과가 있고 잠긴 줄이 없으면 비회원 자리 잡기(reserveLockedNotice)도 자리표시를 두지 않는다', () => {
            const { container } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    reserveLockedNotice
                    analysis={analysisOf('bullish')}
                />
            );

            expect(
                container.querySelector('[data-conclusion-locked-pending]')
            ).toBeNull();
        });
    });

    describe('조용한 갱신의 한 줄 알림(refreshNotice)', () => {
        const ANALYZED = {
            ...analysisOf('bullish'),
            analyzedAt: '2026-11-20T01:30:00.000Z',
        } as AnalysisResponse;

        it('받는 중이면 분석 시각 자리에 그 한 줄을 알림 영역으로 보인다. 제목과 같은 줄이 아니다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={ANALYZED}
                    refreshNotice="receiving"
                />
            );

            const line = screen.getByText(
                koMessage('widgets.analysis.conclusion.refreshing')
            );
            expect(line).toHaveAttribute('aria-live', 'polite');
            expect(screen.queryByText('2026-11-20 10:30')).toBeNull();
            expect(line.parentElement).not.toContainElement(
                screen.getByRole('heading', { level: 2 })
            );
            expect(line.parentElement).toHaveClass('h-4');
        });

        it('알림 문구는 좁은 폭에서 잘리지 않도록 짧게 유지한다', () => {
            expect(
                koMessage('widgets.analysis.conclusion.refreshing').length
            ).toBeLessThanOrEqual(24);
            expect(
                koMessage('widgets.analysis.conclusion.refreshed').length
            ).toBeLessThanOrEqual(24);
        });

        it('바꿨으면 방금 새로 분석했다고 보이고, 분석 시각은 숨겼다가 알림이 걷히면 돌아온다', () => {
            const { container, rerender } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={ANALYZED}
                    refreshNotice="replaced"
                />
            );

            expect(
                screen.getByText(
                    koMessage('widgets.analysis.conclusion.refreshed')
                )
            ).toBeInTheDocument();
            expect(container.querySelector('time')).toBeNull();

            rerender(<AnalysisConclusionCard {...BASE} analysis={ANALYZED} />);

            const time = screen.getByText('2026-11-20 10:30');
            expect(time).toHaveTextContent('분석 시각 2026-11-20 10:30');
            expect(within(time).getByText('분석 시각')).toHaveClass('sr-only');
        });

        it('알림이 없으면 분석 시각을 보이고 빈 알림 영역은 남겨 둔다', () => {
            const { container } = render(
                <AnalysisConclusionCard {...BASE} analysis={ANALYZED} />
            );

            expect(screen.getByText('2026-11-20 10:30')).toBeInTheDocument();
            expect(
                container.querySelector('[aria-live="polite"]')
            ).toBeEmptyDOMElement();
        });
    });

    describe('접근성과 구조', () => {
        it('제목 h2가 id로 영역 이름에 연결된다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish')}
                />
            );
            const heading = screen.getByRole('heading', {
                level: 2,
                name: koMessage('widgets.analysis.conclusion.title'),
            });
            const region = screen.getByRole('region', {
                name: koMessage('widgets.analysis.conclusion.title'),
            });
            expect(region).toHaveAttribute('aria-labelledby', heading.id);
            expect(heading.id).not.toBe('');
        });

        it('두 사본이 같은 화면에 있어도 제목 id가 겹치지 않는다', () => {
            render(
                <>
                    <AnalysisConclusionCard
                        {...BASE}
                        analysis={analysisOf('bullish')}
                    />
                    <AnalysisConclusionCard
                        {...BASE}
                        analysis={analysisOf('bullish')}
                    />
                </>
            );
            const [first, second] = screen.getAllByRole('heading', {
                level: 2,
            });
            expect(first.id).not.toBe(second.id);
        });

        it('채워진 상태는 aria-busy가 거짓이다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish')}
                />
            );
            expect(
                screen.getByRole('region', {
                    name: koMessage('widgets.analysis.conclusion.title'),
                })
            ).toHaveAttribute('aria-busy', 'false');
        });

        it('로딩 중이면 aria-busy가 참이다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    status="pending"
                    analysis={analysisOf(undefined)}
                />
            );
            expect(
                screen.getByRole('region', {
                    name: koMessage('widgets.analysis.conclusion.title'),
                })
            ).toHaveAttribute('aria-busy', 'true');
        });

        it('잠긴 행 아래 가입 링크와 흐름이 깨지는 가격 설명 버튼 말고는 링크도 버튼도 없다', () => {
            render(
                <AnalysisConclusionCard
                    {...BASE}
                    lockedInfoDepth={['partial_detail', 'stoploss']}
                    analysis={analysisOf('bullish')}
                />
            );
            const links = screen.getAllByRole('link');
            expect(links).toHaveLength(1);
            expect(links[0]).toHaveAccessibleName(
                koMessage('widgets.analysis.conclusion.lockedCta')
            );
            const buttons = screen.getAllByRole('button');
            expect(buttons).toHaveLength(1);
            expect(buttons[0]).toHaveAccessibleName(
                koMessage('widgets.analysis.conclusion.invalidationHelpLabel')
            );
        });

        it('행은 정의 목록이고 면책 문장은 어떤 상태에서도 있다', () => {
            const { container } = render(
                <AnalysisConclusionCard
                    {...BASE}
                    analysis={analysisOf('bullish')}
                />
            );
            expect(container.querySelectorAll('dl > div > dt')).toHaveLength(3);
            expect(container.querySelectorAll('dl > div > dd')).toHaveLength(3);
            expect(
                screen.getByText(
                    koMessage('widgets.analysis.conclusion.caveat')
                )
            ).toBeInTheDocument();
        });

        it('모든 상태에서 행 높이 클래스가 같다', () => {
            const states = [
                { status: 'pending' as const, lockedInfoDepth: [] },
                {
                    status: 'ready' as const,
                    lockedInfoDepth: ['partial_detail', 'stoploss'] as const,
                },
                { status: 'ready' as const, lockedInfoDepth: [] },
            ];
            const classLists = states.map(state => {
                const { container, unmount } = render(
                    <AnalysisConclusionCard
                        {...BASE}
                        {...state}
                        analysis={analysisOf('bullish', { stopLoss: 88 })}
                    />
                );
                const classes = Array.from(
                    container.querySelectorAll('dl > div')
                ).map(el => el.className);
                const headline = container.querySelector(
                    '[data-conclusion-headline]'
                )?.className;
                unmount();
                return { classes, headline };
            });

            expect(classLists[0].classes).toEqual([
                'flex h-6 items-center justify-between gap-2',
                'flex h-6 items-center justify-between gap-2',
                'flex h-6 items-center justify-between gap-2',
            ]);
            expect(classLists[1]).toEqual(classLists[0]);
            expect(classLists[2]).toEqual(classLists[0]);
            expect(classLists[0].headline).toContain('h-7');
        });
    });
});

describe('AnalysisConclusionCard 상위 시간대·시장 배경 줄', () => {
    function withContext(extra: Partial<AnalysisResponse>): AnalysisResponse {
        return { ...analysisOf('bullish'), ...extra };
    }
    const HTF = {
        kind: 'weekly',
        trend: 'bullish',
        slopeAtr: 1.62,
        rsi14: 61.2,
        closeVsMa50Pct: 12.4,
        lastBarInProgress: true,
        bars: 246,
        alignment: 'aligned',
    } as const;
    const BACKDROP = {
        label: 'S&P 500 (SPY)',
        trend: 'bullish',
        closeVsMa200Pct: 6.2,
        endDate: '2026-11-20',
        relative: [
            { sessions: 20, symbolPct: 4.1, benchmarkPct: 1.3 },
            { sessions: 60, symbolPct: 9.8, benchmarkPct: 5.0 },
        ],
    } as const;

    function contextBlock(): HTMLElement | null {
        return document.querySelector<HTMLElement>('[data-conclusion-context]');
    }

    it('주봉 읽기와 시장 배경을 문장 줄로 보여 준다', () => {
        render(
            <AnalysisConclusionCard
                {...BASE}
                analysis={withContext({
                    higherTimeframe: HTF,
                    marketBackdrop: BACKDROP,
                })}
            />
        );

        const block = contextBlock();
        expect(block).not.toBeNull();
        expect(
            within(defined(block, 'context block')).getByText(
                '주봉 추세는 강세 흐름이고, 이 차트와 같은 방향이에요.'
            )
        ).toBeInTheDocument();
        expect(
            within(defined(block, 'context block')).getByText(
                koMessage('widgets.analysis.conclusion.progressWeekly')
            )
        ).toBeInTheDocument();
        expect(
            within(defined(block, 'context block')).getByText(
                '비교 지수 S&P 500 (SPY)의 추세는 강세 흐름이에요.'
            )
        ).toBeInTheDocument();
        expect(
            within(defined(block, 'context block')).getByText(
                '최근 20거래일 변화는 AAPL +4.1%, 지수 +1.3%예요.'
            )
        ).toBeInTheDocument();
    });

    it('진행 중이 아니면 진행 중 문장이 없고, 정렬이 갈리면 그대로 말한다', () => {
        render(
            <AnalysisConclusionCard
                {...BASE}
                analysis={withContext({
                    higherTimeframe: {
                        ...HTF,
                        lastBarInProgress: false,
                        trend: 'bearish',
                        alignment: 'opposed',
                    },
                })}
            />
        );

        expect(
            screen.getByText(
                '주봉 추세는 약세 흐름이고, 이 차트와 반대 방향이에요.'
            )
        ).toBeInTheDocument();
        expect(
            screen.queryByText(/아직 진행 중이어서/)
        ).not.toBeInTheDocument();
    });

    it('판단하지 못한 추세는 "아직 판단할 수 없어요"로 말하고 보합으로 읽지 않는다', () => {
        render(
            <AnalysisConclusionCard
                {...BASE}
                analysis={withContext({
                    higherTimeframe: {
                        ...HTF,
                        trend: null,
                        alignment: null,
                        lastBarInProgress: false,
                    },
                    marketBackdrop: { ...BACKDROP, trend: null },
                })}
            />
        );

        expect(
            screen.getByText('주봉 추세는 아직 판단할 수 없어요.')
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                '비교 지수 S&P 500 (SPY)의 추세는 아직 판단할 수 없어요.'
            )
        ).toBeInTheDocument();
        expect(
            within(defined(contextBlock(), 'context block')).queryByText(/보합/)
        ).toBeNull();
    });

    it('비교 지수 기준일이 분석 봉의 날짜와 다르면 기준일을 밝힌다', () => {
        render(
            <AnalysisConclusionCard
                {...BASE}
                analysis={withContext({
                    marketBackdrop: BACKDROP,
                    // 2026-11-19 00:00 UTC 봉, 지수는 11-20까지.
                    dataAsOf: { barTime: 1_795_046_400, close: 100 },
                })}
            />
        );
        expect(
            screen.getByText('비교 지수는 11월 20일 기준이에요.')
        ).toBeInTheDocument();
    });

    it('기준일이 분석 봉의 날짜와 같으면 따로 말하지 않는다', () => {
        render(
            <AnalysisConclusionCard
                {...BASE}
                analysis={withContext({
                    marketBackdrop: BACKDROP,
                    // 2026-11-20 00:00 UTC.
                    dataAsOf: { barTime: 1_795_132_800, close: 100 },
                })}
            />
        );
        expect(screen.queryByText(/기준이에요/)).not.toBeInTheDocument();
    });

    it('분석 봉의 날짜를 모르면(dataAsOf 없음) 기준일을 밝힌다', () => {
        render(
            <AnalysisConclusionCard
                {...BASE}
                analysis={withContext({ marketBackdrop: BACKDROP })}
            />
        );
        expect(
            screen.getByText('비교 지수는 11월 20일 기준이에요.')
        ).toBeInTheDocument();
    });

    it('한국 종목 변화 줄은 거래소 접미사를 뗀 코드를 찍는다', () => {
        render(
            <AnalysisConclusionCard
                {...BASE}
                symbol="005930.KS"
                analysis={withContext({ marketBackdrop: BACKDROP })}
            />
        );
        expect(
            screen.getByText(
                '최근 20거래일 변화는 005930 +4.1%, 지수 +1.3%예요.'
            )
        ).toBeInTheDocument();
    });

    it('크립토처럼 시장 배경이 없으면 주봉 줄만 있다', () => {
        render(
            <AnalysisConclusionCard
                {...BASE}
                symbol="BTC-USD"
                analysis={withContext({ higherTimeframe: HTF })}
            />
        );
        expect(screen.queryByText(/비교 지수/)).not.toBeInTheDocument();
        expect(contextBlock()).not.toBeNull();
    });

    it('옛 결과(두 필드 없음)는 아무것도 더하지 않는다', () => {
        render(
            <AnalysisConclusionCard
                {...BASE}
                analysis={analysisOf('bullish')}
            />
        );
        expect(contextBlock()).toBeNull();
    });

    it('로딩 중에는 그리지 않는다', () => {
        render(
            <AnalysisConclusionCard
                {...BASE}
                status="pending"
                analysis={withContext({ higherTimeframe: HTF })}
            />
        );
        expect(contextBlock()).toBeNull();
    });

    it('영어 카탈로그에서도 같은 값이 읽힌다', () => {
        renderWithIntl(
            <AnalysisConclusionCard
                {...BASE}
                analysis={withContext({
                    higherTimeframe: HTF,
                    marketBackdrop: BACKDROP,
                })}
            />,
            { locale: 'en' }
        );
        expect(
            screen.getByText(
                'The weekly trend is bullish, moving the same way as this chart.'
            )
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                'Over the last 20 sessions, AAPL changed +4.1% and the benchmark changed +1.3%.'
            )
        ).toBeInTheDocument();
    });
});

describe('AnalysisConclusionCard — 모바일에서 판정 띠 아래에 놓일 때(summaryShownAbove)', () => {
    const ANALYZED = {
        ...analysisOf('bullish'),
        analyzedAt: '2026-12-20T00:00:00.000Z',
    } as AnalysisResponse;
    const TITLE = koMessage('widgets.analysis.conclusion.title');

    it('제목과 분석 시각을 한 줄에 두고 면책 문장의 빈 높이를 접는다', () => {
        const { container } = render(
            <AnalysisConclusionCard
                {...BASE}
                analysis={ANALYZED}
                summaryShownAbove
            />
        );

        const time = defined(container.querySelector('time'));
        const line = screen.getByRole('heading', { name: TITLE }).parentElement
            ?.parentElement;
        expect(line).toContainElement(time);
        expect(line).toHaveClass('max-md:flex', 'max-md:justify-between');
        expect(
            screen.getByText(koMessage('widgets.analysis.conclusion.caveat'))
        ).toHaveClass('max-md:min-h-0');
    });

    // 띠가 같은 알림을 보이므로 여기서는 읽어 주기만 한다.
    it('갱신 알림은 모바일에서 보이지 않되 읽어 주는 영역으로 남는다', () => {
        const { container } = render(
            <AnalysisConclusionCard
                {...BASE}
                analysis={ANALYZED}
                refreshNotice="receiving"
                summaryShownAbove
            />
        );

        const live = defined(container.querySelector('[aria-live="polite"]'));
        expect(live).toHaveClass('max-md:sr-only');
        expect(live).toHaveTextContent(
            koMessage('widgets.analysis.conclusion.refreshing')
        );
    });

    it('띠가 없는 화면의 카드는 제목 아래 줄과 면책 문장 높이를 그대로 둔다', () => {
        render(<AnalysisConclusionCard {...BASE} analysis={ANALYZED} />);

        const line = screen.getByRole('heading', { name: TITLE }).parentElement
            ?.parentElement;
        expect(line).not.toHaveClass('max-md:flex');
        expect(
            screen.getByText(koMessage('widgets.analysis.conclusion.caveat'))
        ).not.toHaveClass('max-md:min-h-0');
    });
});
