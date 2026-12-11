import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { QuoteHeader } from '@/widgets/dashboard/ui/quote/QuoteHeader';
import type { QuoteHeaderData } from '@/widgets/dashboard/ui/quote/QuoteHeader';

vi.mock('@/shared/lib/cn', () => ({
    cn: (...args: unknown[]) => args.filter(Boolean).join(' '),
}));

vi.mock('@/shared/lib/priceFormat', () => ({
    formatPriceChange: (percent: number) => ({
        sign: percent >= 0 ? '+' : '-',
        colorClass: percent >= 0 ? 'text-green' : 'text-red',
        arrow: percent >= 0 ? '▲' : '▼',
        // 표시 문자열이 아니라 `shared.lib.priceMove` 키 — 컴포넌트가 `t()`로 푼다.
        arrowLabelKey: percent >= 0 ? 'up' : 'down',
    }),
    formatUsdPrice: (price: number) => price.toFixed(2),
    formatPrefixedMoney: (price: number, prefix: string, digits: number) =>
        `${prefix}${price.toFixed(digits)}`,
}));

const BASE: QuoteHeaderData = {
    symbol: 'AAPL',
    displayName: '애플',
    price: 189.5,
    changePercent: 1.23,
};

describe('QuoteHeader — priceFractionDigits', () => {
    it('넘기지 않으면 기본 가격 표기를 쓴다', () => {
        render(<QuoteHeader tickerIsReadable currencySymbol="$" data={BASE} />);
        expect(screen.getByText('$189.50')).toBeInTheDocument();
    });

    it('넘기면 그 자릿수로 가격을 낸다', () => {
        render(
            <QuoteHeader
                tickerIsReadable
                currencySymbol="$"
                data={BASE}
                priceFractionDigits={0}
            />
        );
        expect(screen.getByText('$190')).toBeInTheDocument();
    });
});

describe('QuoteHeader — layout: index (기본값)', () => {
    it('티커를 translate="no"로 렌더한다', () => {
        render(<QuoteHeader tickerIsReadable currencySymbol="$" data={BASE} />);
        expect(screen.getByText('AAPL')).toHaveAttribute('translate', 'no');
    });

    it('한국어 이름을 렌더한다', () => {
        render(<QuoteHeader tickerIsReadable currencySymbol="$" data={BASE} />);
        // getByText: 정확히 '애플' 텍스트 노드
        expect(screen.getByText('애플')).toBeInTheDocument();
    });

    it('가격을 $ 접두어와 함께 렌더한다', () => {
        render(<QuoteHeader tickerIsReadable currencySymbol="$" data={BASE} />);
        // formatUsdPrice mock → '189.50'
        expect(screen.getByText('$189.50')).toBeInTheDocument();
    });

    it('등락률 + 부호를 렌더하고 sr-only 레이블이 정확히 1개다', () => {
        render(<QuoteHeader tickerIsReadable currencySymbol="$" data={BASE} />);
        // 변동폭 span의 textContent에 '+1.23%'가 포함된다
        // (arrow aria-hidden + sr-only 레이블이 인접해 있으므로 함수 매처 사용)
        expect(
            screen.getByText(text => text.includes('+1.23%'))
        ).toBeInTheDocument();
        // sr-only는 arrowLabel 전용 — 정확히 1개
        const srOnlyEls = document.querySelectorAll('.sr-only');
        expect(srOnlyEls).toHaveLength(1);
        expect(srOnlyEls[0]).toHaveTextContent(
            koMessage('shared.lib.priceMove.up')
        );
    });

    it('index 레이아웃은 방향 색과 화살표를 그대로 쓴다', () => {
        const { container } = render(
            <QuoteHeader tickerIsReadable currencySymbol="$" data={BASE} />
        );
        expect(container.querySelector('.text-green')).not.toBeNull();
        expect(screen.queryByText('전일비')).not.toBeInTheDocument();
    });

    it('화살표 아이콘에 aria-hidden이 설정된다', () => {
        render(<QuoteHeader tickerIsReadable currencySymbol="$" data={BASE} />);
        // aria-hidden="true" 요소가 정확히 1개(화살표 span)
        const hiddenEls = document.querySelectorAll('[aria-hidden="true"]');
        expect(hiddenEls).toHaveLength(1);
        expect(hiddenEls[0]).toHaveTextContent('▲');
    });

    it('하락 시 음수 등락률과 sr-only "하락" 레이블을 렌더한다', () => {
        render(
            <QuoteHeader
                tickerIsReadable
                currencySymbol="$"
                data={{ ...BASE, changePercent: -2.5 }}
            />
        );
        // 변동폭 span의 textContent에 '2.50%'가 포함된다
        // (sign='-' + value='-2.50' 두 텍스트 노드가 조합되므로 함수 매처 사용)
        expect(
            screen.getByText(text => text.includes('2.50%'))
        ).toBeInTheDocument();
        expect(document.querySelector('.sr-only')).toHaveTextContent(
            koMessage('shared.lib.priceMove.down')
        );
    });
});

describe('QuoteHeader — layout: signal', () => {
    it('티커와 변동폭이 같은 행에 렌더된다 (signal 레이아웃)', () => {
        const { container } = render(
            <QuoteHeader
                tickerIsReadable
                currencySymbol="$"
                data={BASE}
                layout="signal"
            />
        );
        // signal 레이아웃: 첫 번째 자식이 flex justify-between 행(티커+변동폭)
        const firstRow = container.firstChild as HTMLElement;
        expect(firstRow.classList.contains('justify-between')).toBe(true);
        expect(firstRow.querySelector('[translate="no"]')).toHaveTextContent(
            'AAPL'
        );
    });

    it('한국어 이름이 독립 행으로 렌더된다', () => {
        render(
            <QuoteHeader
                tickerIsReadable
                currencySymbol="$"
                data={BASE}
                layout="signal"
            />
        );
        expect(screen.getByText('애플')).toBeInTheDocument();
    });

    it('가격을 $ 접두어와 함께 렌더한다', () => {
        render(
            <QuoteHeader
                tickerIsReadable
                currencySymbol="$"
                data={BASE}
                layout="signal"
            />
        );
        expect(screen.getByText('$189.50')).toBeInTheDocument();
    });

    /**
     * 신호 카드의 등락률은 전일 대비 값이라 카드가 속한 섹션(상승 신호 등)의 방향과
     * 무관하다. 상승 신호 섹션에서 빨간 ▼가 뜨면 한 카드가 두 방향을 말한다.
     */
    describe('등락률은 방향 색·화살표 없이 "전일비" 라벨로 중립 표기한다', () => {
        it.each([
            ['상승', 1.23, '+1.23%'],
            ['하락', -2.5, '2.50%'],
        ])(
            '%s: 상승/하락 색 클래스와 화살표가 없다',
            (_label, changePercent, text) => {
                const { container } = render(
                    <QuoteHeader
                        tickerIsReadable
                        currencySymbol="$"
                        data={{ ...BASE, changePercent }}
                        layout="signal"
                    />
                );
                const changeEl = screen.getByText(t => t.includes(text));
                expect(changeEl.className).not.toMatch(
                    /text-ui-success-text|text-ui-danger-text|text-green|text-red/
                );
                expect(container.innerHTML).not.toMatch(/text-green|text-red/);
                expect(container.textContent).not.toMatch(/[▲▼]/);
                expect(
                    container.querySelector('[aria-hidden="true"]')
                ).toBeNull();
            }
        );

        it('중립 색(text-secondary-300)과 "전일비" 라벨을 렌더한다', () => {
            const { container } = render(
                <QuoteHeader
                    tickerIsReadable
                    currencySymbol="$"
                    data={BASE}
                    layout="signal"
                />
            );
            expect(screen.getByText('전일비')).toBeInTheDocument();
            expect(
                container.querySelector('.text-secondary-300')
            ).toHaveTextContent('+1.23%');
        });

        it('방향은 부호와 스크린리더용 단어로만 전한다', () => {
            render(
                <QuoteHeader
                    tickerIsReadable
                    currencySymbol="$"
                    data={{ ...BASE, changePercent: -2.5 }}
                    layout="signal"
                />
            );
            const srOnly = document.querySelectorAll('.sr-only');
            expect(srOnly).toHaveLength(1);
            expect(srOnly[0]).toHaveTextContent(
                koMessage('shared.lib.priceMove.down')
            );
            expect(
                screen.getByText(text => text.includes('-2.50%'))
            ).toBeInTheDocument();
        });
    });
});

/**
 * KRX 티커는 `091160.KS`처럼 6자리 숫자라 읽어서 뜻이 통하지 않는다. 티커를 주 제목으로
 * 두면 알아볼 수 있는 `반도체`가 작은 회색 글씨로 밀려나고 숫자가 제목이 된다.
 */
describe('QuoteHeader — 주 제목 자리 결정 (tickerIsReadable)', () => {
    const KR: QuoteHeaderData = {
        symbol: '091160.KS',
        displayName: '반도체',
        price: 125405,
        changePercent: -0.67,
    };

    it('한국어명이 주 제목, 티커가 보조로 뒤바뀐다', () => {
        const { container } = render(
            <QuoteHeader
                tickerIsReadable={false}
                currencySymbol="₩"
                data={KR}
            />
        );

        // index 레이아웃의 첫 자식이 주 제목 자리다.
        const primary = container.firstChild as HTMLElement;
        expect(primary).toHaveTextContent('반도체');
        expect(primary).not.toHaveTextContent('091160.KS');
    });

    it('티커를 DOM에서 지우지는 않는다 — 시각적 우선순위만 바꾼다', () => {
        render(
            <QuoteHeader
                tickerIsReadable={false}
                currencySymbol="₩"
                data={KR}
            />
        );

        expect(screen.getByText('091160.KS')).toBeInTheDocument();
    });

    it('translate="no"가 자리를 옮긴 티커를 따라간다', () => {
        render(
            <QuoteHeader
                tickerIsReadable={false}
                currencySymbol="₩"
                data={KR}
            />
        );

        expect(screen.getByText('091160.KS')).toHaveAttribute(
            'translate',
            'no'
        );
        // 한국어명은 번역 대상에서 제외하지 않는다.
        expect(screen.getByText('반도체')).not.toHaveAttribute('translate');
    });

    /**
     * jsdom은 레이아웃을 계산하지 않아 실제 넘침을 재현할 수 없다. 그래서
     * `min-w-0`+`truncate` 짝을 클래스로 고정한다 — flex item 기본값
     * `min-width: auto`가 nowrap 텍스트를 min-content(전체 폭)로 잡아,
     * `min-w-0`이 없으면 `shrink-0`인 등락률 배지 옆에서 말줄임이 아예
     * 발동하지 않고 긴 종목명이 행을 넘긴다.
     */
    it('주 제목이 min-w-0과 truncate를 함께 갖는다', () => {
        const { container } = render(
            <QuoteHeader
                tickerIsReadable={false}
                currencySymbol="₩"
                data={{ ...KR, displayName: 'LG에너지솔루션' }}
                layout="signal"
            />
        );

        const primary = screen.getByText('LG에너지솔루션');
        expect(primary).toHaveClass('min-w-0');
        expect(primary).toHaveClass('truncate');
        // 같은 행의 등락률 배지는 줄어들지 않아야 한다 — 그래서 주 제목이 줄어야 한다.
        const row = container.firstChild as HTMLElement;
        expect(row.querySelector('.shrink-0')).not.toBeNull();
    });

    it('signal 레이아웃에서도 한국어명이 변동폭과 같은 행에 온다', () => {
        const { container } = render(
            <QuoteHeader
                tickerIsReadable={false}
                currencySymbol="₩"
                data={KR}
                layout="signal"
            />
        );

        const firstRow = container.firstChild as HTMLElement;
        expect(firstRow.classList.contains('justify-between')).toBe(true);
        expect(firstRow).toHaveTextContent('반도체');
        expect(firstRow).not.toHaveTextContent('091160.KS');
    });

    it('미국 시장(true)은 티커를 주 제목으로 둔다', () => {
        const { container } = render(
            <QuoteHeader tickerIsReadable currencySymbol="$" data={BASE} />
        );

        const primary = container.firstChild as HTMLElement;
        expect(primary).toHaveTextContent('AAPL');
        expect(primary).toHaveAttribute('translate', 'no');
    });
});

describe('QuoteHeader 가격 0', () => {
    describe('시세 조회 실패로 가격이 0일 때', () => {
        it('0원 대신 -를 그리고 등락률 줄을 숨긴다', () => {
            render(
                <QuoteHeader
                    tickerIsReadable
                    currencySymbol="₩"
                    data={{ ...BASE, price: 0, changePercent: 0 }}
                />
            );
            expect(screen.getByText('-')).toBeInTheDocument();
            expect(screen.queryByText(/₩/)).not.toBeInTheDocument();
            expect(screen.queryByText(/%/)).not.toBeInTheDocument();
            // 등락률의 방향 sr-only는 없고, 시세 없음 안내 하나만 남는다.
            const srOnly = document.querySelectorAll('.sr-only');
            expect(srOnly).toHaveLength(1);
            expect(srOnly[0]).toHaveTextContent(
                koMessage('widgets.dashboard.QuotePrice.unavailable')
            );
        });
    });
});

describe('QuoteHeader — hideTicker', () => {
    const KOSPI: QuoteHeaderData = {
        symbol: 'KS11',
        displayName: '코스피',
        price: 5064.32,
        changePercent: -5.36,
    };

    it('티커가 보조 제목인 카드에서 hideTicker면 티커를 그리지 않고 이름은 남긴다', () => {
        render(
            <QuoteHeader
                tickerIsReadable={false}
                currencySymbol=""
                data={KOSPI}
                hideTicker
            />
        );
        expect(screen.queryByText('KS11')).not.toBeInTheDocument();
        expect(screen.getByText('코스피')).toBeInTheDocument();
    });

    it('hideTicker를 넘기지 않으면 보조 자리에 티커가 그대로 뜬다', () => {
        render(
            <QuoteHeader
                tickerIsReadable={false}
                currencySymbol=""
                data={KOSPI}
            />
        );
        expect(screen.getByText('KS11')).toBeInTheDocument();
    });

    it('티커가 주 제목인 카드(tickerIsReadable)는 hideTicker여도 티커를 지우지 않는다', () => {
        render(
            <QuoteHeader
                tickerIsReadable
                currencySymbol="$"
                data={BASE}
                hideTicker
            />
        );
        expect(screen.getByText('AAPL')).toBeInTheDocument();
    });
});
