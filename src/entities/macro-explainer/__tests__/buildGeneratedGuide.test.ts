import type {
    MacroExplainerDraft,
    MacroExplainerSource,
} from '@y0ngha/siglens-core';
import { buildGeneratedGuide } from '../lib/buildGeneratedGuide';
import type { ExplainerTopic, GenerationRecord } from '../model';

const TOPIC: ExplainerTopic = {
    key: 'cpi',
    slug: 'cpi',
    titleKo: '소비자물가지수(CPI)',
    market: 'us',
    aliases: ['CPI', '소비자물가지수'],
    calendarPattern: /cpi/i,
    related: ['pce', 'ppi'],
    sources: ['https://www.bls.gov/cpi/'],
};

const SOURCES: MacroExplainerSource[] = [
    {
        id: 's1',
        publisher: '미국 노동통계국',
        url: 'https://www.bls.gov/cpi/',
        title: 'Consumer Price Index [CPI] (home)',
        text: '본문',
    },
    {
        id: 's2',
        publisher: '미국 노동통계국',
        url: 'https://www.bls.gov/cpi/faq(1).htm',
        title: 'FAQ',
        text: '본문',
    },
];

const RECORD: GenerationRecord = {
    model: 'deepseek-v4.1-pro',
    promptVersions: { write: 'w1', verify: 'v1' },
    sources: [],
    truncatedSourceIds: [],
    audit: null,
    softIssues: [],
};

function draft(
    overrides: Partial<MacroExplainerDraft> = {}
): MacroExplainerDraft {
    return {
        titleKo: '소비자물가지수(CPI)란',
        summaryKo:
            'CPI는 도시 소비자가 사는 상품과 서비스 가격의 평균 변화예요.',
        sections: [
            {
                heading: '무엇을 재나요',
                body: '장바구니 가격의 변화를 재요.\n대상은 도시 소비자예요.',
                sourceIds: ['s1'],
            },
            {
                heading: '어디서 보나요',
                body: '노동통계국이 내요.',
                sourceIds: ['s2'],
            },
        ],
        sourcesUsed: ['s1', 's2'],
        ...overrides,
    };
}

describe('buildGeneratedGuide', () => {
    it('slug·제목·별칭·요약을 주제와 초안에서 가져온다', () => {
        const guide = buildGeneratedGuide(TOPIC, draft(), SOURCES, RECORD);

        expect(guide).toMatchObject({
            slug: 'cpi',
            title: '소비자물가지수(CPI)란',
            aliases: ['CPI', '소비자물가지수'],
            summary:
                'CPI는 도시 소비자가 사는 상품과 서비스 가격의 평균 변화예요.',
            seoTitle: '소비자물가지수(CPI)란',
            generation: RECORD,
        });
    });

    it('본문은 섹션 제목과 단락이고, 주제가 바뀌는 줄바꿈은 단락 경계가 된다', () => {
        const { bodyMd } = buildGeneratedGuide(TOPIC, draft(), SOURCES, RECORD);

        expect(bodyMd).toContain(
            '## 무엇을 재나요\n\n장바구니 가격의 변화를 재요.\n\n대상은 도시 소비자예요.\n\n## 어디서 보나요\n\n노동통계국이 내요.'
        );
    });

    it('끝에 코드가 출처 구역을 만든다: sourcesUsed 순서, 링크 글자·주소는 마크다운을 깨지 않게 다듬는다', () => {
        const { bodyMd } = buildGeneratedGuide(TOPIC, draft(), SOURCES, RECORD);

        expect(
            bodyMd.endsWith(
                '## 출처\n\n- 미국 노동통계국, [Consumer Price Index CPI (home)](https://www.bls.gov/cpi/)\n- 미국 노동통계국, [FAQ](https://www.bls.gov/cpi/faq%281%29.htm)'
            )
        ).toBe(true);
    });

    it('sourcesUsed가 알 수 없는 id를 가리키면 그 줄은 건너뛰고, 모두 없으면 출처 구역이 없다', () => {
        const some = buildGeneratedGuide(
            TOPIC,
            draft({ sourcesUsed: ['s2', 'zz'] }),
            SOURCES,
            RECORD
        );
        const none = buildGeneratedGuide(
            TOPIC,
            draft({ sourcesUsed: ['zz'] }),
            SOURCES,
            RECORD
        );

        expect(some.bodyMd).toContain('- 미국 노동통계국, [FAQ]');
        expect(some.bodyMd).not.toContain('Consumer Price Index CPI (home)');
        expect(none.bodyMd).not.toContain('## 출처');
    });

    it('설명은 요약이 150자 이하면 그대로, 넘으면 첫 문장만 쓴다', () => {
        const short = buildGeneratedGuide(TOPIC, draft(), SOURCES, RECORD);
        const longSummary = `첫 문장이에요. ${'가'.repeat(200)}`;
        const long = buildGeneratedGuide(
            TOPIC,
            draft({ summaryKo: longSummary }),
            SOURCES,
            RECORD
        );

        expect(short.seoDescription).toBe(short.summary);
        expect(long.seoDescription).toBe('첫 문장이에요.');
        expect(long.summary).toBe(longSummary);
    });

    it('첫 문장도 길면 150자에서 자른다', () => {
        const guide = buildGeneratedGuide(
            TOPIC,
            draft({ summaryKo: '가'.repeat(300) }),
            SOURCES,
            RECORD
        );

        expect(guide.seoDescription).toHaveLength(150);
    });

    it('주제 목록의 related를 그대로 싣는다', () => {
        const { related } = buildGeneratedGuide(
            TOPIC,
            draft(),
            SOURCES,
            RECORD
        );

        expect(related).toEqual(['pce', 'ppi']);
    });
});
