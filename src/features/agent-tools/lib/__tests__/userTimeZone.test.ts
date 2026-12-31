import { buildAgentTurnContext, type AgentLocale } from '@y0ngha/siglens-core';
import { resolveUserTimeZone } from '@/features/agent-tools/lib/userTimeZone';

const LOCALES: readonly AgentLocale[] = ['ko', 'en', 'ja', 'zh'];
const NOW = new Date('2027-01-05T15:30:00Z');

describe('resolveUserTimeZone', () => {
    it('올바른 IANA 이름은 공백만 걷고 그대로 쓴다', () => {
        expect(resolveUserTimeZone(' Europe/London ', 'ko')).toBe(
            'Europe/London'
        );
    });

    it.each([undefined, '', '  ', 'Mars/Olympus', `A/${'b'.repeat(80)}`])(
        '%j는 로케일의 기본 시간대로 떨어진다',
        raw => {
            expect(resolveUserTimeZone(raw, 'ko')).toBe('Asia/Seoul');
            expect(resolveUserTimeZone(raw, 'en')).toBe('America/New_York');
        }
    );

    it('기본 시간대는 core가 모델에게 알려 주는 시간대와 같다', () => {
        for (const locale of LOCALES)
            expect(
                buildAgentTurnContext({
                    locale,
                    now: NOW,
                    timeZone: resolveUserTimeZone(undefined, locale),
                })
            ).toBe(buildAgentTurnContext({ locale, now: NOW }));
        // 다른 시간대를 넘기면 노트가 달라진다(위 비교가 헛돌지 않는다).
        expect(
            buildAgentTurnContext({
                locale: 'ko',
                now: NOW,
                timeZone: 'Europe/London',
            })
        ).not.toBe(buildAgentTurnContext({ locale: 'ko', now: NOW }));
    });
});
