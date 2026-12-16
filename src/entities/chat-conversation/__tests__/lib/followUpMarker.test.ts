import { splitAgentFollowUps } from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import {
    MAX_FOLLOW_UP_CHARS,
    MAX_FOLLOW_UPS,
    splitFollowUps,
} from '@/entities/chat-conversation/lib/followUpMarker';

const ITEMS = ['지표별 수치 자세히 보여줘', '기관 수급과 공매도 더 자세히'];
const LINE = `[[followups]] ${ITEMS.join(' | ')}`;

describe('splitFollowUps', () => {
    it('끝줄 마커는 core와 같이 나눈다', () => {
        const text = `본문입니다.\n\n${LINE}`;
        expect(splitFollowUps(text)).toEqual(splitAgentFollowUps(text));
        expect(splitFollowUps(text)).toEqual({
            body: '본문입니다.',
            followUps: ITEMS,
        });
    });

    it('마커가 없으면 core 결과 그대로다(반쯤 온 끝줄 처리 포함)', () => {
        for (const text of ['그냥 답변', '본문\n[[foll', '본문\n[', ''])
            expect(splitFollowUps(text)).toEqual(splitAgentFollowUps(text));
    });

    it('마커 뒤에 출처 줄이 와도 마커 줄을 빼고 칩으로 만든다', () => {
        expect(
            splitFollowUps(`본문입니다.\n\n${LINE}\n\n(출처: SIGLENS)`)
        ).toEqual({
            body: '본문입니다.\n\n\n(출처: SIGLENS)',
            followUps: ITEMS,
        });
    });

    it('마지막 문장과 같은 줄에 이어 쓴 마커는 그 뒤만 뺀다', () => {
        expect(splitFollowUps(`투자 판단의 보장은 아니에요. ${LINE}`)).toEqual({
            body: '투자 판단의 보장은 아니에요.',
            followUps: ITEMS,
        });
    });

    it('목록 기호·굵게·인용으로 꾸민 마커 줄은 줄째로 빼고 항목의 꾸밈을 걷는다', () => {
        for (const line of [
            '- [[followups]] A | B',
            '> [[followups]] A | B',
            '  * [[followups]] A | B',
            '**[[followups]]** A | B',
            '`[[followups]] A | B`',
        ])
            expect(splitFollowUps(`본문\n${line}`)).toEqual({
                body: '본문',
                followUps: ['A', 'B'],
            });
        expect(splitFollowUps('본문\n**[[followups]] A | B**')).toEqual({
            body: '본문',
            followUps: ['A', 'B'],
        });
    });

    it('마커 변형(대소문자, 하이픈, 괄호 안 공백)도 마커로 본다', () => {
        for (const marker of [
            '[[FOLLOWUPS]]',
            '[[follow-ups]]',
            '[[ followups ]]',
        ])
            expect(splitFollowUps(`본문\n${marker} A | B`)).toEqual({
                body: '본문',
                followUps: ['A', 'B'],
            });
    });

    it('마커가 둘이면 둘 다 빼고 항목은 마지막 마커에서 고른다', () => {
        expect(
            splitFollowUps(
                '첫 답\n[[followups]] 옛 질문\n이어지는 답\n[[followups]] 새 질문 | 둘째'
            )
        ).toEqual({
            body: '첫 답\n이어지는 답',
            followUps: ['새 질문', '둘째'],
        });
    });

    it('항목 없는 마커 줄도 본문에서 빼고, 칩은 항목이 있는 마커에서 고른다', () => {
        expect(splitFollowUps('본문\n[[followups]] A\n[[followups]]')).toEqual({
            body: '본문',
            followUps: ['A'],
        });
        expect(splitFollowUps('본문\n[[followups]]\n뒷줄')).toEqual({
            body: '본문\n뒷줄',
            followUps: [],
        });
    });

    it('상한 상수가 core 판정의 상한과 같다', () => {
        const items = Array.from(
            { length: MAX_FOLLOW_UPS + 2 },
            (_, i) => `${i}${'가'.repeat(MAX_FOLLOW_UP_CHARS + 5)}`
        );
        const text = `본문\n[[followups]] ${items.join(' | ')}`;
        const core = splitAgentFollowUps(text).followUps;
        expect(core).toHaveLength(MAX_FOLLOW_UPS);
        expect(
            core.every(item => Array.from(item).length === MAX_FOLLOW_UP_CHARS)
        ).toBe(true);
        expect(splitFollowUps(text).followUps).toEqual(core);
    });

    it('core와 같은 상한(3개, 60자)을 건다', () => {
        const long = '가'.repeat(61);
        expect(
            splitFollowUps(`본문\n[[followups]] ${long} | B | C | D\n출처`)
        ).toEqual({
            body: '본문\n출처',
            followUps: ['가'.repeat(60), 'B', 'C'],
        });
    });

    it('줄 끝 공백과 CRLF가 있어도 나눈다', () => {
        expect(
            splitFollowUps('본문\r\n[[followups]] A | B\r\n출처\r\n')
        ).toEqual({
            body: '본문\r\n출처',
            followUps: ['A', 'B'],
        });
    });
});
