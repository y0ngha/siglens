import type { NewsAnalysisResponse } from '@y0ngha/siglens-core';
import { hasDigestBody } from '../hasDigestBody';

const digest = (
    currentDriverKo: string,
    keyEventsKo: string[]
): NewsAnalysisResponse => ({
    currentDriverKo,
    keyEventsKo,
    upcomingEventsKo: ['FOMC'],
    overallSentiment: 'neutral',
});

describe('hasDigestBody', () => {
    it.each([
        ['도입 문단만 있다', '흐름', [], true],
        ['주요 사건만 있다', '', ['사건'], true],
        ['둘 다 비었다', '', [], false],
        ['둘 다 공백뿐이다', ' \n', ['  '], false],
    ])('%s', (_label, driver, events, expected) => {
        expect(hasDigestBody(digest(driver, events))).toBe(expected);
    });
});
