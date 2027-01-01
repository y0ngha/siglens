import { render, screen } from '@testing-library/react';
import type { EarlySessionEnd } from '@y0ngha/siglens-core';
import { koMessage } from '@/shared/test-utils/koMessage';
import { IntradayCoverageLine } from '@/widgets/analysis/ui/IntradayCoverageLine';

const READING: EarlySessionEnd = {
    timeZone: 'Asia/Seoul',
    lastBarEndMinute: 895,
    lastBarEndTime: '14:55',
    closeMinute: 925,
    closeTime: '15:25',
    closesDiffer: false,
    sessions: 41,
    finishedSessions: 41,
    closingPointLoaded: false,
};
const textOf = (key: string): string =>
    koMessage(`widgets.analysis.intradayCoverage.${key}`)
        .replace('{end}', '14:55')
        .replace('{close}', '15:25');

describe('IntradayCoverageLine', () => {
    it.each([
        ['모든 세션이 같은 시각에 끝나면', 'every', {}],
        [
            '마감 시각이 세션마다 다르면',
            'everyCloseVaries',
            { closesDiffer: true },
        ],
        ['다르게 끝난 세션이 있으면', 'most', { finishedSessions: 42 }],
        [
            '둘 다면',
            'mostCloseVaries',
            { closesDiffer: true, finishedSessions: 42 },
        ],
    ])('%s %s 문구를 판정의 시각으로 보인다', (_label, key, over) => {
        const { container } = render(
            <IntradayCoverageLine reading={{ ...READING, ...over }} />
        );
        expect(container.textContent).toBe(textOf(key));
        expect(container.textContent).toContain('14:55');
        expect(container.textContent?.includes('15:25')).toBe(
            !('closesDiffer' in over)
        );
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.queryByRole('status')).toBeNull();
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it.each([[null], [undefined]])(
        '판정이 %s이면 아무것도 그리지 않는다',
        reading => {
            const { container } = render(
                <IntradayCoverageLine reading={reading} />
            );
            expect(container.childElementCount).toBe(0);
        }
    );
});
