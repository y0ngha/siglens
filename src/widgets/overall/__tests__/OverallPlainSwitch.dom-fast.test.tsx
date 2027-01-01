import { fireEvent, render, screen } from '@testing-library/react';
import type { OverallAnalysisResponse } from '@y0ngha/siglens-core';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it } from 'vitest';
import type { InstrumentKind } from '@/entities/ticker/lib/fundKind';
import { OverallPlainSwitch } from '@/widgets/overall/OverallPlainSwitch';
import messages from '../../../../messages/ko.json';

const RESULT: OverallAnalysisResponse = {
    headlineKo: '애플은 중립이에요.',
    technicalBulletsKo: ['종가 342.01달러는 EMA20 위에 있어요.'],
    fundamentalBulletsKo: ['ROE 127.61%, 영업이익률 33.01%예요.'],
    newsBulletsKo: [],
    optionsBulletsKo: [],
    financialsBulletsKo: [],
    integratedConclusionKo: '중립',
    scenarios: [],
    riskFactorsKo: [],
};
const PLAIN = [
    '12월 21일 종가 기준 애플 주가는 342.01달러입니다. 뚜렷한 방향이 없습니다. 거래량은 많지 않습니다.',
    '회사는 돈을 잘 법니다. 영업이익이 차지하는 비율은 33.01%입니다.',
    '종합하면 방향은 중립에 가깝습니다.',
].join('\n\n');

const renderSwitch = (plain: string | null, kind: InstrumentKind = 'stock') =>
    render(
        <NextIntlClientProvider locale="ko" messages={messages}>
            <OverallPlainSwitch
                result={RESULT}
                plain={plain}
                instrumentKind={kind}
            >
                <p>전문가용 원본</p>
            </OverallPlainSwitch>
        </NextIntlClientProvider>
    );

const headings = () =>
    screen
        .queryAllByRole('heading', { level: 3 })
        .map(heading => heading.textContent);

describe('OverallPlainSwitch', () => {
    beforeEach(() => localStorage.clear());

    it('쉬운 글을 종목 탭과 같은 이름의 주제로 나눠 보여 준다', () => {
        renderSwitch(PLAIN);

        const tab = messages.shared.symbolTab;
        expect(headings()).toEqual([tab.chart, tab.company, tab.overall]);
        expect(screen.queryByText('전문가용 원본')).not.toBeInTheDocument();
    });

    it.each(['etf', 'etn'] as const)(
        '펀드(%s)면 기업 주제의 제목이 "펀드"다',
        kind => {
            renderSwitch(PLAIN, kind);

            const tab = messages.shared.symbolTab;
            expect(headings()).toEqual([tab.chart, tab.fundGroup, tab.overall]);
        }
    );

    it('주제를 나눌 수 없는 글은 문단 그대로 보여 준다', () => {
        renderSwitch('첫 문단입니다.\n\n둘째 문단입니다.');

        expect(headings()).toEqual([]);
        expect(screen.getByText('둘째 문단입니다.')).toBeInTheDocument();
    });

    it('쉬운 글이 없으면 원본만 보인다', () => {
        renderSwitch(null);

        expect(screen.getByText('전문가용 원본')).toBeInTheDocument();
        expect(headings()).toEqual([]);
    });

    it('원본으로 바꾸면 주제 목록 대신 원본이 나온다', () => {
        renderSwitch(PLAIN);

        fireEvent.click(
            screen.getByRole('radio', {
                name: messages.widgets.analysis.viewToggle.raw,
            })
        );

        expect(screen.getByText('전문가용 원본')).toBeInTheDocument();
        expect(headings()).toEqual([]);
    });
});
