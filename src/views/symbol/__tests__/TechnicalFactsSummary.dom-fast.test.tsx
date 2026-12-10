import { render, screen } from '@testing-library/react';
import {
    RSI_OVERBOUGHT_LEVEL,
    RSI_OVERSOLD_LEVEL,
    type Bar,
    type IndicatorResult,
} from '@y0ngha/siglens-core';
import { describe, it, expect } from 'vitest';
import { RECENT_BARS_WINDOW } from '@/entities/bars/lib/technicalFacts';
import { catalogMessage, koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { TechnicalFactsSummary } from '../TechnicalFactsSummary';

const OVERBOUGHT_RSI = RSI_OVERBOUGHT_LEVEL + 1;
const OVERSOLD_RSI = RSI_OVERSOLD_LEVEL - 1;
const NEUTRAL_RSI = (RSI_OVERBOUGHT_LEVEL + RSI_OVERSOLD_LEVEL) / 2;

function bar(close: number, high = close, low = close): Bar {
    return { time: 0, open: close, high, low, close, volume: 100 };
}
const emptyIndicators = {
    macd: [],
    bollinger: [],
    dmi: [],
    stochastic: [],
    stochRsi: [],
    rsi: [],
    cci: [],
    vwap: [],
    ma: {},
    ema: {},
    volumeProfile: null,
    ichimoku: [],
    atr: [],
    obv: [],
    parabolicSar: [],
    williamsR: [],
    supertrend: [],
    mfi: [],
    keltnerChannel: [],
    cmf: [],
    donchianChannel: [],
    buySellVolume: [],
    smc: {},
    squeezeMomentum: [],
} as unknown as IndicatorResult;

describe('TechnicalFactsSummary', () => {
    /** `globals.css`가 이 표식으로 패널 사본이 있을 때 page 사본을 감춘다. */
    it.each([
        [undefined, 'panel'],
        ['panel', 'panel'],
        ['page', 'page'],
    ] as const)(
        'placement=%s → data-technical-facts="%s"',
        (placement, expected) => {
            const { container } = render(
                <TechnicalFactsSummary
                    symbol="AAPL"
                    bars={[bar(100), bar(110)]}
                    indicators={emptyIndicators}
                    {...(placement === undefined ? {} : { placement })}
                />
            );
            expect(container.querySelector('section')).toHaveAttribute(
                'data-technical-facts',
                expected
            );
        }
    );

    it('현재가와 RSI를 텍스트로 렌더한다', () => {
        render(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100), bar(110)]}
                indicators={{ ...emptyIndicators, rsi: [null, OVERBOUGHT_RSI] }}
            />
        );
        expect(screen.getByText(/현재가/)).toBeInTheDocument();
        expect(screen.getAllByText(/\$110/).length).toBeGreaterThan(0);
        expect(
            screen.getAllByText(new RegExp(String(OVERBOUGHT_RSI))).length
        ).toBeGreaterThan(0);
        expect(screen.getAllByText(/과매수/).length).toBeGreaterThan(0);
    });

    it('RSI가 과매도 임계값 미만이면 과매도로 렌더한다', () => {
        render(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100), bar(110)]}
                indicators={{ ...emptyIndicators, rsi: [null, OVERSOLD_RSI] }}
            />
        );
        expect(screen.getAllByText(/과매도/).length).toBeGreaterThan(0);
    });

    it('RSI가 정확히 과매수 임계값이면 과매수로 렌더한다 (경계값)', () => {
        render(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100), bar(110)]}
                indicators={{
                    ...emptyIndicators,
                    rsi: [null, RSI_OVERBOUGHT_LEVEL],
                }}
            />
        );
        expect(screen.getAllByText(/과매수/).length).toBeGreaterThan(0);
    });

    it('RSI가 정확히 과매도 임계값이면 과매도로 렌더한다 (경계값)', () => {
        render(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100), bar(110)]}
                indicators={{
                    ...emptyIndicators,
                    rsi: [null, RSI_OVERSOLD_LEVEL],
                }}
            />
        );
        expect(screen.getAllByText(/과매도/).length).toBeGreaterThan(0);
    });

    it('RSI가 중간 구간이면 중립으로 렌더한다', () => {
        render(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100), bar(110)]}
                indicators={{ ...emptyIndicators, rsi: [null, NEUTRAL_RSI] }}
            />
        );
        expect(screen.getAllByText(/중립/).length).toBeGreaterThan(0);
    });

    it('MACD histogram이 양수이면 MACD 모멘텀을 강세(shared.enumLabel.trend.bullish)로 렌더한다', () => {
        render(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100), bar(110)]}
                indicators={{
                    ...emptyIndicators,
                    macd: [{ macd: 1, signal: 0.5, histogram: 0.3 }],
                }}
            />
        );
        const macdRow =
            screen.getByText(/MACD 모멘텀/).closest('div')?.textContent ?? '';
        expect(macdRow).toContain('강세');
    });

    it('MACD histogram이 음수이면 약세(shared.enumLabel.trend.bearish)로 렌더한다', () => {
        render(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100), bar(110)]}
                indicators={{
                    ...emptyIndicators,
                    macd: [{ macd: -1, signal: -0.5, histogram: -0.3 }],
                }}
            />
        );
        const macdRow =
            screen.getByText(/MACD 모멘텀/).closest('div')?.textContent ?? '';
        expect(macdRow).toContain('약세');
    });

    it('MACD histogram이 0이면 보합으로 렌더한다 (경계값)', () => {
        // shared.enumLabel.trend를 재사용한다(momentum이 up/down/flat →
        // trend.bullish/bearish/neutral) — ko neutral 값은 "보합"이다(기존
        // technicalFactsMacdMomentumLabel의 '중립' 리터럴과 다름, 의도된 변경).
        render(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100), bar(110)]}
                indicators={{
                    ...emptyIndicators,
                    macd: [{ macd: 0, signal: 0, histogram: 0 }],
                }}
            />
        );
        const macdRow =
            screen.getByText(/MACD 모멘텀/).closest('div')?.textContent ?? '';
        expect(macdRow).toContain('보합');
        expect(macdRow).not.toContain('강세');
        expect(macdRow).not.toContain('약세');
    });

    it('등락률이 0이면 현재가 행에서 보합으로 렌더한다', () => {
        render(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100), bar(100)]}
                indicators={emptyIndicators}
            />
        );

        const priceText =
            screen.getByText(/현재가/).closest('div')?.textContent ?? '';
        expect(priceText).toContain('0.00% 보합');
        expect(priceText).not.toContain('▲');
    });

    it('데이터 기반 기술 서사를 사용자에게 보이는 문단으로 렌더한다', () => {
        render(
            <TechnicalFactsSummary
                symbol="AAPL"
                subject="애플(AAPL)"
                bars={[bar(100, 120, 90), bar(110, 115, 100)]}
                indicators={{
                    ...emptyIndicators,
                    rsi: [null, NEUTRAL_RSI],
                    macd: [{ macd: 1, signal: 0.5, histogram: 0.3 }],
                }}
            />
        );

        expect(
            screen.getByText(
                '애플(AAPL)의 최근 종가는 $110.00이고, 직전 봉 대비 10.00% 상승했어요.'
            )
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                new RegExp(`RSI는 ${NEUTRAL_RSI.toFixed(1)}\\(중립 구간\\)`)
            )
        ).toBeInTheDocument();
    });

    it('지표 가이드 링크 3개를 보조 내비로 렌더한다(prefetch 없음)', () => {
        render(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100), bar(110)]}
                indicators={emptyIndicators}
            />
        );
        const nav = screen.getByRole('navigation', { name: '지표 가이드' });
        const links = Array.from(nav.querySelectorAll('a')).map(a => [
            a.textContent,
            a.getAttribute('href'),
        ]);
        expect(links).toEqual([
            ['RSI 뜻과 기준', '/guide/indicators/rsi'],
            ['MACD 보는 법', '/guide/indicators/macd'],
            ['보조지표 가이드 전체', '/guide/indicators'],
        ]);
    });

    it('en에서는 가이드 링크 문구가 en 카탈로그를 따른다', () => {
        renderWithIntl(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100), bar(110)]}
                indicators={emptyIndicators}
            />,
            { locale: 'en' }
        );
        const nav = screen.getByRole('navigation', {
            name: catalogMessage(
                'en',
                'views.symbol.TechnicalFactsSummary.guideLinksLabel'
            ),
        });
        expect(
            Array.from(nav.querySelectorAll('a')).map(a => a.textContent)
        ).toEqual([
            'What RSI means and its levels',
            'How to read MACD',
            'All indicator guides',
        ]);
    });

    it('데이터 부족 시 아무것도 렌더하지 않는다', () => {
        const { container } = render(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100)]}
                indicators={emptyIndicators}
            />
        );
        expect(container).toBeEmptyDOMElement();
    });

    it('marketProfile=crypto + sub-cent 가격은 동적 자릿수로 렌더된다(2dp로 납작해지지 않는다)', () => {
        // 0.058158 → dynamicDecimals: leadingZeros=1, digits=1+4=5 → "$0.05816" (5dp)
        render(
            <TechnicalFactsSummary
                symbol="BTCUSD"
                bars={[bar(0.05), bar(0.058158)]}
                indicators={emptyIndicators}
                marketProfile="crypto"
            />
        );
        const priceText =
            screen.getByText(/현재가/).closest('div')?.textContent ?? '';
        // 2dp로 반올림하면 "$0.06" — 이보다 소수점이 많아야 한다.
        expect(priceText).not.toMatch(/\$0\.06\b/);
        // 실제 정밀도(5자리 이상) 확인 — 최소 3자리 이상 표시.
        expect(priceText).toMatch(/\$0\.0\d{2,}/);
    });

    it('최근 구간 위치와 차트 데이터 기반 안내문을 렌더한다', () => {
        render(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100, 120, 90), bar(110, 115, 100)]}
                indicators={emptyIndicators}
            />
        );

        expect(
            screen.getByText(`최근 ${RECENT_BARS_WINDOW}개 봉 위치`)
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('views.symbol.TechnicalFactsSummary.beae1d')
            )
        ).toBeInTheDocument();
    });
});

describe('TechnicalFactsSummary — en 로케일 (audit item 1: enum 값 카탈로그 회귀 가드)', () => {
    it('RSI 구간·MACD 모멘텀 값이 en으로 번역되고 한글이 남지 않는다', () => {
        // narrative 문단(buildTechnicalFactsNarrative)은 이번 마이그레이션 범위
        // 밖(로케일 무관 ko 고정 — FearGreedFactsSummary와 동일 패턴)이라
        // 컨테이너 전체가 아니라 RSI/MACD 값 줄만 좁혀서 한글 없음을 확인한다.
        renderWithIntl(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100), bar(110)]}
                indicators={{
                    ...emptyIndicators,
                    rsi: [null, OVERBOUGHT_RSI],
                    macd: [{ macd: 1, signal: 0.5, histogram: 0.3 }],
                }}
            />,
            { locale: 'en' }
        );

        const rsiRow =
            screen.getByText('RSI').closest('div')?.textContent ?? '';
        expect(rsiRow).toContain('Overbought');
        expect(rsiRow).not.toMatch(/[가-힣]/);

        const macdRow =
            screen
                .getByText(
                    catalogMessage(
                        'en',
                        'views.symbol.TechnicalFactsSummary.d8446c'
                    )
                )
                .closest('div')?.textContent ?? '';
        expect(macdRow).toContain('Bullish');
        expect(macdRow).not.toMatch(/[가-힣]/);
    });

    it('zh는 RSI 값의 괄호를 로케일 카탈로그(전각)대로 쓴다', () => {
        renderWithIntl(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100), bar(110)]}
                indicators={{ ...emptyIndicators, rsi: [null, NEUTRAL_RSI] }}
            />,
            { locale: 'zh' }
        );

        const rsiValue = screen.getByText('RSI').nextElementSibling;
        expect(rsiValue?.textContent).toMatch(/^\d+\.\d（[^)）]+）$/);
    });

    it('MACD histogram이 음수이면 en에서 Bearish로 렌더한다', () => {
        renderWithIntl(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100), bar(110)]}
                indicators={{
                    ...emptyIndicators,
                    macd: [{ macd: -1, signal: -0.5, histogram: -0.3 }],
                }}
            />,
            { locale: 'en' }
        );

        const macdRow =
            screen
                .getByText(
                    catalogMessage(
                        'en',
                        'views.symbol.TechnicalFactsSummary.d8446c'
                    )
                )
                .closest('div')?.textContent ?? '';
        expect(macdRow).toContain('Bearish');
        expect(macdRow).not.toMatch(/[가-힣]/);
    });
});

/**
 * 네이버는 본문 첫 텍스트로 스니펫을 만든다. 예전에는 첫 텍스트가 `<dl>`
 * ("현재가 : $25.40 … RSI : 50.5")이라 스니펫이 숫자 나열이 됐다 — 서술 문장을
 * 표보다 DOM 앞에 둔다(2026-10-04). 순서만 보므로 `compareDocumentPosition`을 쓴다.
 */
describe('TechnicalFactsSummary — DOM 순서', () => {
    function renderSummary() {
        const { container } = render(
            <TechnicalFactsSummary
                symbol="AAPL"
                bars={[bar(100, 120, 90), bar(110, 115, 100)]}
                indicators={{
                    ...emptyIndicators,
                    rsi: [null, NEUTRAL_RSI],
                    macd: [{ macd: 1, signal: 0.5, histogram: 0.3 }],
                }}
            />
        );
        const section = container.querySelector('section')!;
        return {
            section,
            heading: section.querySelector('h2')!,
            firstParagraph: section.querySelector('p')!,
            dl: section.querySelector('dl')!,
            note: section.querySelector(':scope > p:last-child')!,
        };
    }

    const FOLLOWING = Node.DOCUMENT_POSITION_FOLLOWING;

    it('서술 문단이 <dl>보다 DOM에서 앞선다', () => {
        const { firstParagraph, dl } = renderSummary();

        expect(firstParagraph.compareDocumentPosition(dl) & FOLLOWING).toBe(
            FOLLOWING
        );
        // 첫 <p>가 실제 서술 문장이다(안내 각주가 아니다).
        expect(firstParagraph.textContent).toContain('최근 종가');
    });

    it('제목이 맨 앞이고 자동 계산 안내 각주가 맨 뒤다', () => {
        const { section, heading, dl, note } = renderSummary();

        expect(section.firstElementChild).toBe(heading);
        expect(section.lastElementChild).toBe(note);
        expect(dl.compareDocumentPosition(note) & FOLLOWING).toBe(FOLLOWING);
        // 각주는 서술 문단과 다른 요소다.
        expect(note.className).toContain('text-xs');
    });
});
