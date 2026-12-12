import 'server-only';
import { recordGuideTopicDemand } from '@/entities/guide-topic-demand/api/recordGuideTopicDemand';
import { loadGuideCatalog } from '@/entities/guide/api';
import { termsFirst } from '@/entities/guide/lib/termsFirst';
import type { GuideEntry } from '@/entities/guide/types';
import type { ToolExecutor } from '@/features/agent-tools/model';
import { localePath, type Locale } from '@/shared/i18n/locales';
import { guideEntryPath } from '@/shared/lib/guidePaths';
import { searchGuide } from '@/shared/lib/guideSearch';
import { logToolDegrade } from '@/shared/lib/logToolDegrade';
import { SITE_URL } from '@/shared/lib/seo';

/** 최상위 일치 1건의 본문 상한(문자). 문단 경계에서 자른다. */
export const GUIDE_BODY_MAX_CHARS = 3_500;
/** 검색 결과 수 — 최상위 1건 + 나머지 최대 2건. */
const GUIDE_MATCH_LIMIT = 3;

/**
 * `maxChars` 이하가 되도록 **문단(빈 줄) 경계**에서 본문을 자른다.
 *
 * 첫 문단 하나가 상한보다 길면 문단 경계가 없으니 그 문단을 문자 수로 자른다 — 빈 본문을
 * 돌려주는 것보다 낫다. 서로게이트 쌍 중간에서 끊지 않는다.
 */
export function cutAtParagraph(
    body: string,
    maxChars: number
): { text: string; truncated: boolean } {
    if (body.length <= maxChars) return { text: body, truncated: false };

    const paragraphs = body.split(/\n{2,}/);
    // 문단 i까지 이어 붙인 길이(구분자 `\n\n` 2자 포함)의 누적. 단조 증가라 첫 초과 지점이 경계다.
    let runningLength = 0;
    const joinedLengths = paragraphs.map((paragraph, index) => {
        runningLength += (index === 0 ? 0 : 2) + paragraph.length;
        return runningLength;
    });
    const overIndex = joinedLengths.findIndex(length => length > maxChars);
    const kept = paragraphs.slice(
        0,
        overIndex === -1 ? paragraphs.length : overIndex
    );
    if (kept.length > 0) return { text: kept.join('\n\n'), truncated: true };

    const cut = body.slice(0, maxChars);
    const lastCode = cut.charCodeAt(cut.length - 1);
    const midPair = lastCode >= 0xd800 && lastCode <= 0xdbff;
    return { text: midPair ? cut.slice(0, -1) : cut, truncated: true };
}

/** 한국어 how-to 꼬리("RSI 보는 법", "골든크로스를 확인하는법"). */
const KO_HOWTO_SUFFIX_RE =
    /\s*(?:[을를]\s*)?(?:어떻게\s*)?(?:보는|확인하는|읽는|쓰는|활용하는|사용하는|해석하는|찾는)\s*법\s*$/u;
/** 영어 how-to 머리("how to read RSI"). */
const EN_HOWTO_PREFIX_RE =
    /^how\s+to\s+(?:read|use|check|confirm|spot|find|interpret)\s+/i;

/** 한국어 정의 질문 꼬리("CPI 뜻", "CPI의 의미", "CPI가 뭐야", "소비자물가지수란"). */
const KO_DEFINITION_SUFFIX_RE =
    /\s*(?:이?란|이?라는|(?:[이가은는]\s*)?(?:뭐야|뭔가요|뭐예요|뭐지|뭘까|무엇인가요|무엇이야)|(?:의\s*)?(?:뜻|의미|정의|개념|설명)(?:이\s*(?:뭐야|뭔가요|뭐예요))?)\s*$/u;
/** 영어 정의 질문 머리("what is CPI", "meaning of CPI"). */
const EN_DEFINITION_PREFIX_RE =
    /^(?:what\s+(?:is|are|does)|define|(?:the\s+)?(?:meaning|definition)\s+of|explain)\s+(?:an?\s+|the\s+)?/i;
/** 영어 정의 질문 꼬리("CPI meaning", "what does CPI mean"). */
const EN_DEFINITION_SUFFIX_RE =
    /\s+(?:mean|means|meaning|definition|explained)\s*$/i;
const TRAILING_QUESTION_MARK_RE = /\s*[?？]+\s*$/u;

/**
 * 질의에서 주제어만 남긴다. 바뀐 것이 없으면 `null`.
 *
 * 에이전트는 "어떻게 봐?" 질문을 "거래량 보는 법"처럼 how-to 제목 꼴로, "뜻이 뭐야?" 질문을 "CPI 뜻"처럼 정의 꼴로 검색한다.
 * 그 주제의 질문형 글이 아직 없으면 이름 일치가 하나도 없어 용어 항목("거래량")·생성 해설(`macro`의 "CPI")조차 못 찾으므로,
 * 첫 검색이 비었을 때만 주제어로 한 번 더 찾는다. 질문형 글이 있으면 첫 검색의 완전 일치가 그 글을 고른다.
 */
export function howtoTopic(query: string): string | null {
    const topic = query
        .replace(TRAILING_QUESTION_MARK_RE, '')
        .replace(KO_HOWTO_SUFFIX_RE, '')
        .replace(EN_HOWTO_PREFIX_RE, '')
        .replace(KO_DEFINITION_SUFFIX_RE, '')
        .replace(EN_DEFINITION_PREFIX_RE, '')
        .replace(EN_DEFINITION_SUFFIX_RE, '')
        .trim();
    return topic === '' || topic === query.trim() ? null : topic;
}

function guideUrl(entry: GuideEntry, locale: Locale): string {
    return `${SITE_URL}${localePath(locale, guideEntryPath(entry.category, entry.slug))}`;
}

/**
 * 요청 로케일 번역이 없어 ko 본문을 대신 싣는 항목만 `language: 'ko'`를 달아, 모델이 비-ko
 * 사용자에게 인용할 때 원문 언어를 밝히게 한다. 번역된 항목에는 키 자체를 넣지 않는다.
 */
function fallbackLanguage(entry: GuideEntry): { language?: 'ko' } {
    return entry.isFallback ? { language: 'ko' as const } : {};
}

/**
 * 못 찾은 질의를 용어 해설 주제 대기열의 수요 신호로 남긴다. 저장되는 것은 큐레이션 주제 키뿐이라 질의 글자는 남지 않는다. 기록이 실패해도 답은 막지
 * 않는다 — 실패는 로그로만 남긴다.
 */
async function recordMiss(query: string): Promise<void> {
    try {
        await recordGuideTopicDemand(query);
    } catch (error) {
        logToolDegrade('get_guide', 'record search miss', error);
    }
}

/**
 * `get_guide` — SIGLENS 차트 가이드(캔들·차트 패턴·보조지표·전략 용어 항목과 질문형 실전 가이드) 검색.
 *
 * 허브 검색 UI와 같은 `searchGuide`를 쓴다. 최상위 1건만 본문을 싣고 나머지 최대 2건은
 * 제목·요약·url만 — 도구 결과 상한 안에서 모델이 근거를 인용하고 링크를 걸 수 있게 한다.
 * 요청 로케일의 번역이 없으면 카탈로그가 ko 내용으로 채워 준다. 종목·계정과 무관한 공개
 * 콘텐츠라 게스트에게도 열려 있다. 아무것도 찾지 못한 질의가 큐레이션 용어 해설 주제에 닿으면 그 주제 키만 `guide_topic_demand`에
 * 기록해 반복되는 용어를 해설 대기열 후보로 올린다.
 */
export const getGuideTool: ToolExecutor = async (args, ctx) => {
    const query = typeof args.query === 'string' ? args.query.trim() : '';
    if (query === '') return { error: 'invalid_query' };

    const catalog = await loadGuideCatalog(ctx.locale);
    if (catalog === null) return { found: false, reason: 'guide_unavailable' };

    // 색인 대상만 찾는다: 읽기 감사는 통과했지만 SEO 점검에 걸린 생성 해설(`macro`)은 noindex라 링크로 권하지 않는다.
    const searchable = termsFirst(
        catalog.entries.filter(entry => entry.indexable)
    );
    const direct = searchGuide(searchable, query, GUIDE_MATCH_LIMIT);
    const topic = direct.length === 0 ? howtoTopic(query) : null;
    const matches =
        topic === null
            ? direct
            : searchGuide(searchable, topic, GUIDE_MATCH_LIMIT);
    const [best, ...others] = matches;
    const asOf = new Date().toISOString();

    if (best === undefined) {
        await recordMiss(query);
        return { asOf, source: 'siglens-guide', found: false, others: [] };
    }

    const body = cutAtParagraph(best.bodyMd, GUIDE_BODY_MAX_CHARS);
    return {
        asOf,
        source: 'siglens-guide',
        found: true,
        best: {
            title: best.title,
            category: best.category,
            summary: best.summary,
            body: body.text,
            bodyTruncated: body.truncated,
            url: guideUrl(best, ctx.locale),
            ...fallbackLanguage(best),
        },
        others: others.map(entry => ({
            title: entry.title,
            category: entry.category,
            summary: entry.summary,
            url: guideUrl(entry, ctx.locale),
            ...fallbackLanguage(entry),
        })),
    };
};
