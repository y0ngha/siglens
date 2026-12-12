import { describe, expect, it } from 'vitest';
import { matchRemarkRows, type RemarkTarget } from '../lib/matchRemarks';
import {
    KR_FIXED_SPEAKERS,
    US_FIXED_SPEAKERS,
    speakersFromCalendar,
    type RemarkSpeaker,
} from '../lib/remarkSpeakers';
import { remarkNewsRow } from './fixtures/remarkNews';
import { REMARK_QA_VERDICTS } from './fixtures/remarkQaVerdicts';

const WINDOW = {
    sinceMs: Date.parse('2026-12-09T00:00:00Z'),
    untilMs: Date.parse('2026-12-12T00:00:00Z'),
};

const FED_SURNAMES = ['Goolsbee', 'Waller', 'Cook', 'Warsh', 'Powell'];

function speakerOf(key: string): RemarkSpeaker {
    const fixed = [...US_FIXED_SPEAKERS, ...KR_FIXED_SPEAKERS].find(
        item => item.key === key
    );
    if (fixed !== undefined) return fixed;
    const fromCalendar = speakersFromCalendar(
        FED_SURNAMES.map(name => ({ event: `Fed ${name} Speech` })),
        event => event
    ).find(item => item.speaker.key === key);
    if (fromCalendar === undefined) throw new Error(key);
    return fromCalendar.speaker;
}

function matches(
    speaker: RemarkSpeaker,
    overrides: Parameters<typeof remarkNewsRow>[1]
): boolean {
    const target: RemarkTarget = { speaker, eventKo: null };
    return (
        matchRemarkRows(
            [target],
            [
                remarkNewsRow(1, {
                    publishedAt: '2026-12-10T15:00:00Z',
                    ...overrides,
                }),
            ],
            WINDOW
        ).length > 0
    );
}

describe('실제 글 판정(2026-12-12 QA)', () => {
    it.each(REMARK_QA_VERDICTS)(
        '$speaker × $outlet: $titleEn → keep=$keep',
        verdict => {
            expect(
                matches(speakerOf(verdict.speaker), {
                    source: verdict.outlet,
                    titleEn: verdict.titleEn,
                    titleKo: verdict.titleKo,
                    summaryKo: verdict.summaryKo,
                })
            ).toBe(verdict.keep);
        }
    );

    it('거절 4건은 모두 오귀속 유형이고 통과 12건은 모두 그 인물이 말하는 쪽이다', () => {
        expect(REMARK_QA_VERDICTS.filter(item => !item.keep)).toHaveLength(4);
        expect(REMARK_QA_VERDICTS.filter(item => item.keep)).toHaveLength(12);
    });
});

describe('인물이 말하는 쪽인가', () => {
    const warsh = speakerOf('fed:Warsh');
    const trump = speakerOf('trump');

    it('트럼프가 워시를 두고 한 말은 워시의 발언이 아니라 트럼프의 발언이다', () => {
        const titles = [
            "Trump says Warsh will not cut rates, ‘no way'",
            "트럼프 '워시는 이사회를 상대하고 싶어 하지 않아'",
            '트럼프 "워시 의장은 금리를 올리지 않을 것"',
        ];
        for (const title of titles) {
            expect(matches(warsh, { titleEn: title, titleKo: title })).toBe(
                false
            );
        }
        expect(
            matches(trump, {
                titleEn: "Trump says Warsh will not cut rates, ‘no way'",
                titleKo: null,
                summaryKo: null,
            })
        ).toBe(true);
    });

    it('기자회견 뒤 경제학자 반응 기사는 워시의 발언이 아니다', () => {
        expect(
            matches(warsh, {
                titleEn:
                    'Economists react after Warsh press conference: more hikes ahead',
                titleKo: '워시 기자회견 후 경제학자들 "추가 인상 전망"',
                summaryKo: null,
            })
        ).toBe(false);
    });

    it.each([
        'Fed Hikes as Warsh Signals Communication Changes',
        'Warsh Calms Markets After Hawkish Dots',
        'Fed Chair Warsh says rates will stay high',
        '워시 연준 의장은 금리를 올렸다고 밝혔어요',
        '워시 연준 의장 "물가가 먼저"',
        '연준 워시 의장, 금리 인상 배경 설명하며 강조',
    ])('워시가 직접 말한 기사는 통과한다: %s', title => {
        expect(matches(warsh, { titleEn: title, titleKo: null })).toBe(true);
    });

    it('작은따옴표 인용과 worries·calms 같은 동사도 발언 단서다(CNBC Goolsbee)', () => {
        expect(
            matches(speakerOf('fed:Goolsbee'), {
                source: 'CNBC',
                titleEn:
                    "Chicago Fed President Goolsbee worries that inflation is 'getting worse'",
                titleKo: null,
                summaryKo: null,
            })
        ).toBe(true);
    });

    it('이름이 다른 이의 지명자로만 나오면 발언이 아니다', () => {
        expect(
            matches(warsh, {
                titleEn: "Trump's pick Warsh is under pressure",
                titleKo: null,
                summaryKo: null,
            })
        ).toBe(false);
    });
});

describe('트럼프 요약 첫 문장', () => {
    const trump = speakerOf('trump');

    it('제목은 트럼프 인용이어도 요약 첫 문장이 다른 주제면 거른다(비트코인 기사)', () => {
        expect(
            matches(trump, {
                titleEn:
                    '비트코인, 10주 연속 하락 위기…트럼프 “연준이 시장 죽이고...',
                titleKo: null,
                summaryKo:
                    '비트코인이 10주 연속 하락 위기에 놓였어요. 트럼프 대통령은 연준이 시장을 죽이고 있다고 비판했어요.',
            })
        ).toBe(false);
    });
});

describe('한국은행 총재(현직 이름과 직함)', () => {
    const governor = speakerOf('bok-governor');

    it.each([
        '최태원 금리 인상 질문에 신현송 "선제 대응으로 정책 여력 확보"',
        '신현송 총재 "물가 안정에 최선" 강조',
        '한은 총재 "환율 변동성 주시"',
        '한국은행 총재는 금리 인상 배경을 밝혔어요',
        'Shin Hyun-song says Bank of Korea will stay vigilant',
    ])('현직 총재의 발언 기사다: %s', title => {
        expect(
            matches(governor, {
                titleEn: title,
                titleKo: title,
                summaryKo: null,
            })
        ).toBe(true);
    });

    it.each([
        '2023년 이창용 당시 한국은행 총재가 밝힌 입장 언급',
        '전 한은 총재 "금리 결정 비판"',
        '이창용 "금리 인하는 아직" 말했다',
    ])(
        '옛 총재 이름이나 전임을 가리키는 말은 현직 발언이 아니다: %s',
        title => {
            expect(
                matches(governor, {
                    titleEn: title,
                    titleKo: title,
                    summaryKo: null,
                })
            ).toBe(false);
        }
    );
});

describe('별칭이 요약에만 있을 때는 요약 첫 문장이 가린다', () => {
    const powell = speakerOf('fed:Powell');
    const base = {
        titleEn: 'Rates stay high as Fed signals patience',
        titleKo: '연준이 인내를 시사하며 금리 유지',
    };

    it('첫 문장에서 인물이 말하는 쪽이면 통과한다', () => {
        expect(
            matches(powell, {
                ...base,
                summaryKo: '파월 연준 의장은 금리를 유지한다고 밝혔어요.',
            })
        ).toBe(true);
    });

    it('첫 문장에서 인물이 목적어이거나 둘째 문장에만 나오면 거른다', () => {
        expect(
            matches(powell, {
                ...base,
                summaryKo: '트럼프는 파월 연준 의장을 비판했다고 밝혔어요.',
            })
        ).toBe(false);
        expect(
            matches(powell, {
                ...base,
                summaryKo:
                    '시장이 금리 동결을 점쳤어요. 파월 연준 의장은 인내를 강조했어요.',
            })
        ).toBe(false);
    });
});
