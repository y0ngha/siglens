import { isSensitiveQuestion } from '@/entities/market-expectations/lib/sensitiveQuestion';
import type {
    ExpectationSource,
    MarketExpectation,
} from '@/entities/market-expectations/model';
import {
    ISSUE_ODDS_MAX_LINKS,
    ISSUE_ODDS_MIN_SHARED_TOKENS,
    ISSUE_ODDS_MIN_VOLUME_24H_USD,
} from '@/shared/config/marketExpectations';
import { MS_PER_DAY } from '@/shared/config/time';

/** 이슈 한 건에서 매칭이 읽는 것. 사건 키는 영어 슬러그(`us-government-shutdown-2026`), 제목은 한국어다. */
export interface IssueOddsIssue {
    readonly slug: string;
    readonly titleKo: string;
    readonly eventKey: string | null;
    /** 이슈가 처음·마지막으로 보도된 시각(ISO). 날짜가 정해진 시장이 이 이슈의 시기와 맞는지 가른다. */
    readonly firstSeen: string;
    readonly lastSeen: string;
    /**
     * 이슈 주제. 통화정책과 지표 서프라이즈는 시장 기대 화면의 금리·지표 줄이 이미 잇고 있어(`issueRelated`) 사건 확률을
     * 붙이지 않는다.
     */
    readonly topic: string;
}

/** 이슈에 이어진 사건 확률 한 건. 원래 질문 문장을 함께 두어 화면이 그대로 보여 준다. */
export interface IssueOddsLink {
    /** 시장 기대 항목의 식별: `source`와 `subject`(`event:<슬러그>`·`event-shutdown:2026-12-12`)가 화면 행 id를 이룬다. */
    readonly source: ExpectationSource;
    readonly subject: string;
    /** 출처가 준 원래 질문 문장. */
    readonly question: string;
    /** 맞춘 낱말 수. 같으면 거래액이 큰 쪽이 앞선다. */
    readonly score: number;
}

export interface IssueOddsLinks {
    readonly updatedAt: string;
    readonly links: readonly IssueOddsLink[];
}

/** 주제로 따로 이어지는 이슈(`issueRelated`). */
const TOPICS_WITH_OWN_EXPECTATIONS: ReadonlySet<string> = new Set([
    'monetary_policy',
    'macro_surprise',
]);

/** 질문과 사건 키에서 뜻이 없는 낱말. */
const STOPWORDS: ReadonlySet<string> = new Set([
    'the',
    'and',
    'will',
    'for',
    'with',
    'from',
    'than',
    'any',
    'new',
    'more',
    'less',
    'before',
    'after',
    'end',
    'out',
    'its',
    'this',
    'that',
    'does',
    'have',
    'has',
    'been',
    'was',
    'are',
    'not',
    'who',
    'what',
    'when',
    'through',
    'continues',
    'effective',
    'announces',
    'announce',
    'jan',
    'feb',
    'mar',
    'apr',
    'may',
    'jun',
    'jul',
    'aug',
    'sep',
    'oct',
    'nov',
    'dec',
]);

/**
 * 이슈 제목(한국어)의 낱말 → 질문에 나오는 영어 낱말. 이슈 쪽 사건 키가 영어 슬러그라 대부분 영어로 맞지만 제목에만 있는
 * 주체(트럼프, 이란)를 잡으려는 작은 표다. 표에 없는 낱말은 쓰지 않는다 — 번역을 지어내 맞추지 않는다.
 */
const KOREAN_KEYWORDS: Readonly<Record<string, string>> = {
    셧다운: 'shutdown',
    관세: 'tariff',
    트럼프: 'trump',
    이란: 'iran',
    중국: 'china',
    러시아: 'russia',
    우크라이나: 'ukraine',
    이스라엘: 'israel',
    대만: 'taiwan',
    베네수엘라: 'venezuela',
    휴전: 'ceasefire',
    봉쇄: 'blockade',
    침공: 'invade',
    정부: 'government',
    부채한도: 'debt',
    제재: 'sanction',
};

/**
 * 이슈를 특정하는 낱말. 질문과 이슈가 겹친 낱말 중 하나는 반드시 여기서 나와야 한다(`trump`·`china`·`government`·`deal`처럼
 * 어느 이슈에나 나오는 낱말만 둘 겹친 것은 다른 이야기다). 표에 없는 낱말은 겹침 수에는 들지만 이 조건을 채우지 못한다.
 * 이슈가 새로 생기는 주제가 이 표에 없으면 그 이슈는 이어지지 않는다 — 놓치는 쪽이 틀린 시장을 붙이는 것보다 낫다.
 */
const ANCHOR_TOKENS: ReadonlySet<string> = new Set([
    'shutdown',
    'tariff',
    'iran',
    'israel',
    'ukraine',
    'russia',
    'taiwan',
    'venezuela',
    'ceasefire',
    'blockade',
    'sanction',
    'debt',
]);

/** 날짜가 정해진 시장의 결과 시각이 이슈의 활동 기간(첫 보도 ~ 마지막 보도) 뒤로 이만큼까지는 같은 이야기로 본다. */
const MARKET_WINDOW_SLACK_MS = 30 * MS_PER_DAY;

const MIN_TOKEN_LENGTH = 3;

/** 낱말 끝의 복수형 `s`만 걷는다(`tariffs`→`tariff`). 그 밖의 어미는 건드리지 않는다. */
function singular(word: string): string {
    return word.length > MIN_TOKEN_LENGTH + 1 && word.endsWith('s')
        ? word.slice(0, -1)
        : word;
}

/** 영어 문장·슬러그 → 뜻 있는 낱말 집합. 숫자와 짧은 낱말, 불용어는 뺀다. */
export function tokensOf(text: string): Set<string> {
    return new Set(
        text
            .toLowerCase()
            .split(/[^a-z0-9]+/)
            .filter(
                word =>
                    word.length >= MIN_TOKEN_LENGTH &&
                    !/^\d+$/.test(word) &&
                    !STOPWORDS.has(word)
            )
            .map(singular)
    );
}

interface IssueTokens {
    /** 사건 키와 제목에서 나온 모든 낱말. */
    readonly all: ReadonlySet<string>;
    /** 사건 키(구조화된 값)에서 나온 낱말. 제목만으로는 이슈를 특정하지 않는다. */
    readonly fromKey: ReadonlySet<string>;
}

function issueTokens(issue: IssueOddsIssue): IssueTokens {
    const fromKey = tokensOf(issue.eventKey ?? '');
    const korean = Object.entries(KOREAN_KEYWORDS).flatMap(([ko, en]) =>
        issue.titleKo.includes(ko) ? [en] : []
    );
    return { all: new Set([...fromKey, ...korean]), fromKey };
}

const volumeOf = (item: MarketExpectation): number =>
    item.liquidity.volume24hUsd ?? 0;

/** 날짜가 정해진 시장이면 결과 시각이 이슈의 활동 기간(+30일) 안인가. 결과 시각을 모르면 날짜 조건이 없다. */
function withinIssueWindow(
    item: MarketExpectation,
    issue: IssueOddsIssue
): boolean {
    if (item.resolvesAt === null) return true;
    const resolves = Date.parse(item.resolvesAt);
    return (
        resolves >= Date.parse(issue.firstSeen) &&
        resolves <= Date.parse(issue.lastSeen) + MARKET_WINDOW_SLACK_MS
    );
}

function isCandidate(item: MarketExpectation, now: Date): boolean {
    return (
        item.family === 'event_odds' &&
        !isSensitiveQuestion(item.question) &&
        item.primary &&
        item.outcomes !== null &&
        item.quality === 'ok' &&
        item.question !== null &&
        volumeOf(item) >= ISSUE_ODDS_MIN_VOLUME_24H_USD &&
        (item.resolvesAt === null ||
            Date.parse(item.resolvesAt) > now.getTime())
    );
}

/**
 * 이슈에 이을 사건 확률을 고른다. 순수 함수다.
 *
 * 사건 확률(`event_odds`)만, 대표(`primary`)이고 얇지 않으며 24시간 거래액이 하한 이상인 시장만 본다. 폭력·인명 질문
 * (`isSensitiveQuestion`)은 보지 않는다. 이슈의 사건 키·제목 낱말과 시장 질문의 낱말이 `ISSUE_ODDS_MIN_SHARED_TOKENS`개 이상
 * 겹치고, 그중 하나는 사건 키에서 나온 이슈 특정 낱말(`ANCHOR_TOKENS`)이어야 한다. 날짜가 정해진 시장은 결과 시각이 이슈의
 * 활동 기간 + 30일 안이어야 한다. 이슈 특정 낱말이 많은 순, 같으면 겹친 수, 거래액 순으로 `ISSUE_ODDS_MAX_LINKS`개까지다.
 * 모자라면 아무것도 잇지 않는다(틀린 시장을 붙이지 않는 쪽이 안전하다).
 */
export function matchIssueOdds(
    issue: IssueOddsIssue,
    items: readonly MarketExpectation[],
    now: Date
): IssueOddsLink[] {
    if (TOPICS_WITH_OWN_EXPECTATIONS.has(issue.topic)) return [];
    const wanted = issueTokens(issue);
    if (wanted.all.size === 0) return [];
    return items
        .flatMap(item => {
            if (
                !isCandidate(item, now) ||
                item.question === null ||
                !withinIssueWindow(item, issue)
            ) {
                return [];
            }
            const shared = [...tokensOf(item.question)].filter(token =>
                wanted.all.has(token)
            );
            const anchors = shared.filter(
                token => ANCHOR_TOKENS.has(token) && wanted.fromKey.has(token)
            ).length;
            return shared.length >= ISSUE_ODDS_MIN_SHARED_TOKENS && anchors >= 1
                ? [
                      {
                          item,
                          question: item.question,
                          score: shared.length,
                          anchors,
                      },
                  ]
                : [];
        })
        .toSorted(
            (a, b) =>
                b.anchors - a.anchors ||
                b.score - a.score ||
                volumeOf(b.item) - volumeOf(a.item) ||
                a.item.subject.localeCompare(b.item.subject)
        )
        .slice(0, ISSUE_ODDS_MAX_LINKS)
        .map(({ item, question, score }) => ({
            source: item.source,
            subject: item.subject,
            question,
            score,
        }));
}

/** 두 링크 목록이 같은 시장을 같은 순서로 가리키는가(점수·질문은 같은 시장이면 같다). 쓰기를 건너뛰는 판정이다. */
export function sameIssueOddsLinks(
    previous: readonly IssueOddsLink[] | null,
    next: readonly IssueOddsLink[]
): boolean {
    const key = (link: IssueOddsLink): string =>
        `${link.source}|${link.subject}`;
    return (previous ?? []).map(key).join('\n') === next.map(key).join('\n');
}
