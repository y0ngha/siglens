import 'server-only';
import { recordGuideTopicDemand } from '@/entities/guide-topic-demand/api/recordGuideTopicDemand';
import { loadGuideCatalog } from '@/entities/guide/api';
import { termsFirst } from '@/entities/guide/lib/termsFirst';
import type { GuideCatalog, GuideEntry } from '@/entities/guide/types';
import {
    findGlossaryTerm,
    type GlossaryTerm,
} from '@/features/agent-tools/lib/productGlossary';
import type { ToolExecutor } from '@/features/agent-tools/model';
import { GUIDE_RESULT_NOTES } from '@/features/agent-tools/spec/resultNotes';
import { DEFAULT_LOCALE, localePath, type Locale } from '@/shared/i18n/locales';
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
 * 원문으로 찾은 것이 없을 때 주제어로 이어 찾는다(`guideQueryForms`). 질문형 글이 있으면 원문의 완전 일치가 그 글을 고른다.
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

/** 화면 이름 앞에 붙는 말("시그렌즈 분석 화면에 나오는 무효화 기준"). */
const SCREEN_PREFIX_RE =
    /^(?:(?:시그렌즈|siglens|분석|차트|화면|메일|리포트)(?:에서|에|의)?\s*(?:나오는|보이는)?\s+)+/iu;
/** 이름 뒤에 붙는 갈래 이름("헤드앤숄더 패턴", "MACD indicator"). */
const KIND_SUFFIX_RE =
    /\s+(?:패턴|지표|캔들|전략|pattern|indicator|candlestick|candle|strategy)\s*$/iu;
/** 두 언어를 함께 적은 질의("엘리어트 파동 (Elliott Wave)"). */
const PARENTHESIZED_RE = /^(.+?)\s*[(（]([^()（）]+)[)）]\s*$/u;

/** 찾아볼 말 하나. `partial`이 `false`면 이름이 정확히 같을 때만 쓴다. */
export interface GuideQueryForm {
    text: string;
    partial: boolean;
}

/**
 * 한 질의에서 차례로 찾아볼 말. 모델이 말을 바꿔 도구를 다시 부르지 않도록, 바꿔 볼 만한 꼴을 한 번의 호출 안에서 모두 찾는다:
 * 원문, 주제어(`howtoTopic`), 괄호로 함께 적은 두 이름, 화면 이름만, 갈래 이름을 뗀 말, 붙여 쓴 말.
 *
 * 부분 일치는 원문과 주제어에만 허용한다. 말을 떼어 낸 꼴은 짧고 흔해서("차트 지표" → "지표") 부분 일치까지 받으면 엉뚱한
 * 글이 첫 결과가 된다.
 */
export function guideQueryForms(query: string): GuideQueryForm[] {
    const base = [query, howtoTopic(query)].filter(form => form !== null);
    const named = base.flatMap(form => {
        const pair = PARENTHESIZED_RE.exec(form);
        return pair === null ? [form] : [form, ...pair.slice(1)];
    });
    const stripped = named.flatMap(form => [
        form,
        form.replace(SCREEN_PREFIX_RE, ''),
        form.replace(KIND_SUFFIX_RE, ''),
    ]);
    const derived = [
        ...stripped,
        ...stripped.map(form => form.replace(/\s+/gu, '')),
    ].filter(form => form !== '' && !base.includes(form));
    return [
        ...base.map(text => ({ text, partial: true })),
        ...[...new Set(derived)].map(text => ({ text, partial: false })),
    ];
}

/** 색인 대상만 찾는다: 읽기 감사는 통과했지만 SEO 점검에 걸린 생성 해설(`macro`)은 noindex라 링크로 권하지 않는다. */
function searchableEntries(catalog: GuideCatalog): GuideEntry[] {
    return termsFirst(catalog.entries.filter(entry => entry.indexable));
}

function isNamedExactly(entry: GuideEntry, form: string): boolean {
    const target = form.normalize('NFC').toLowerCase();
    return [
        entry.title,
        ...entry.aliases,
        entry.slug,
        entry.slug.replaceAll('-', ' '),
    ].some(name => name.normalize('NFC').toLowerCase().trim() === target);
}

type GuideHit =
    | { kind: 'guide'; matches: readonly [GuideEntry, ...GuideEntry[]] }
    | { kind: 'glossary'; term: GlossaryTerm };

/**
 * 가이드 글과 화면 용어 사전에서 찾는다. 같은 말로 이름이 정확히 같은 가이드 글이 먼저고, 그다음이 화면 용어, 마지막이 부분
 * 일치한 가이드 글이다. 화면 용어를 부분 일치보다 앞에 두는 이유: "무효화 기준"이 요약에 들어 있을 뿐인 차트 패턴 글이 화면
 * 용어의 뜻 대신 나가지 않게 한다.
 */
function findHit(
    entries: readonly GuideEntry[],
    forms: readonly GuideQueryForm[]
): GuideHit | null {
    for (const { text, partial } of forms) {
        const [best, ...others] = searchGuide(entries, text, GUIDE_MATCH_LIMIT);
        if (best !== undefined && isNamedExactly(best, text))
            return { kind: 'guide', matches: [best, ...others] };
        const term = findGlossaryTerm(text);
        if (term !== null) return { kind: 'glossary', term };
        if (partial && best !== undefined)
            return { kind: 'guide', matches: [best, ...others] };
    }
    return null;
}

/** 요청 로케일의 이름으로 못 찾은 말을 찾아볼 다른 언어 카탈로그. */
const ALIAS_LOCALES: readonly Locale[] = [DEFAULT_LOCALE, 'en'];

/**
 * 한국어·영어 카탈로그의 이름으로 찾아 요청 로케일의 같은 글로 바꿔 돌려준다("double top"을 한국어 화면에서, "이중천장"을
 * 영어 화면에서 찾는 경우). 카탈로그는 하루 캐시라 못 찾은 질의에서만 드는 추가 조회도 대개 캐시 적중이다.
 */
async function findInOtherLanguages(
    entries: readonly GuideEntry[],
    forms: readonly GuideQueryForm[],
    locale: Locale
): Promise<GuideHit | null> {
    const bySlug = new Map(entries.map(entry => [entry.slug, entry]));
    for (const aliasLocale of ALIAS_LOCALES) {
        if (aliasLocale === locale) continue;
        const catalog = await loadGuideCatalog(aliasLocale);
        if (catalog === null) continue;
        const hit = findHit(searchableEntries(catalog), forms);
        if (hit?.kind !== 'guide') continue;
        const [best, ...others] = hit.matches.flatMap(
            match => bySlug.get(match.slug) ?? []
        );
        if (best !== undefined)
            return { kind: 'guide', matches: [best, ...others] };
    }
    return null;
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

/** 화면 용어 사전의 결과. 글은 한국어뿐이라 다른 로케일에는 가이드의 ko 대체 본문처럼 `language`를 단다. */
function glossaryResult(term: GlossaryTerm, locale: Locale) {
    return {
        asOf: new Date().toISOString(),
        source: 'siglens-guide',
        found: true,
        kind: 'glossary' as const,
        best: {
            title: term.title,
            meaning: term.meaning,
            where: term.where,
            how: term.how,
            ...(locale === DEFAULT_LOCALE ? {} : { language: 'ko' as const }),
        },
        others: [],
    };
}

/**
 * `get_guide` — SIGLENS 차트 가이드(캔들·차트 패턴·보조지표·전략 용어 항목과 질문형 실전 가이드)와 화면 용어 사전
 * (`lib/productGlossary.ts`) 검색.
 *
 * 허브 검색 UI와 같은 `searchGuide`를 쓴다. 최상위 1건만 본문을 싣고 나머지 최대 2건은
 * 제목·요약·url만 — 도구 결과 상한 안에서 모델이 근거를 인용하고 링크를 걸 수 있게 한다.
 * 요청 로케일의 번역이 없으면 카탈로그가 ko 내용으로 채워 준다. 종목·계정과 무관한 공개
 * 콘텐츠라 게스트에게도 열려 있다. 한 번의 호출이 한국어·영어 이름을 모두 찾으므로 다시 부를 필요가 없고, 그래도 없으면
 * `notes`가 일반 지식으로 설명하라고 알려 준다. 아무것도 찾지 못한 질의가 큐레이션 용어 해설 주제에 닿으면 그 주제 키만
 * `guide_topic_demand`에 기록해 반복되는 용어를 해설 대기열 후보로 올린다.
 */
export const getGuideTool: ToolExecutor = async (args, ctx) => {
    const query = typeof args.query === 'string' ? args.query.trim() : '';
    if (query === '') return { error: 'invalid_query' };

    const forms = guideQueryForms(query);
    const catalog = await loadGuideCatalog(ctx.locale);
    const entries = catalog === null ? [] : searchableEntries(catalog);
    const hit = findHit(entries, forms);
    // 화면 용어 사전은 코드에 있어 카탈로그를 못 읽어도 답할 수 있다.
    if (hit?.kind === 'glossary') return glossaryResult(hit.term, ctx.locale);
    if (catalog === null) return { found: false, reason: 'guide_unavailable' };

    const guideHit =
        hit ?? (await findInOtherLanguages(entries, forms, ctx.locale));
    const asOf = new Date().toISOString();
    if (guideHit?.kind !== 'guide') {
        await recordMiss(query);
        return {
            asOf,
            source: 'siglens-guide',
            found: false,
            others: [],
            notes: [GUIDE_RESULT_NOTES.noEntry],
        };
    }

    const [best, ...others] = guideHit.matches;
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
