import { NAVER_NEWS_DISPLAY_NAME } from '@/entities/market-issue/lib/krOutletNames';
import {
    displayOutletOfArticle,
    outletOfArticle,
} from '@/entities/market-issue/lib/normalizeOutlet';
import type { MarketNewsRow } from '@/entities/market-news/model';
import { NAVER_NEWS_SOURCE_LABEL } from '@/entities/news-article/lib/toNaverNewsItem';
import {
    REMARK_APPENDED_SOURCES_LIMIT,
    REMARK_ITEMS_PER_SPEAKER,
} from '@/shared/config/marketArticle';
import type { MarketArticleSource, SnapshotRemark } from '../model';
import type { RemarkSpeaker } from './remarkSpeakers';
import {
    isSpeakerSubject,
    leadSentence,
    mentionsSpeaker,
    SAY_VERBS,
} from './remarkSubject';

/**
 * 발언 기사라는 단서: 발언 동사·따옴표(작은따옴표 포함)·연설 낱말. 이름만 스친 기사(실적 기사 속 CEO 이름 등)를 거른다. 누가
 * 말했는지는 이 단서가 아니라 `isSpeakerSubject`가 가른다.
 */
const REMARK_CUE_WORDS = `${SAY_VERBS}|speech|speaks?|remarks|testif\\w*|interview|press conference`;
const KO_CUES = '말했|밝혔|발언|연설|강조|언급|주장|경고|시사|비판';
const REMARK_CUE = new RegExp(
    `\\b(?:${REMARK_CUE_WORDS})\\b|${KO_CUES}|[“”"‘’]|(?:^|\\s)'|'(?:\\s|$)`,
    'i'
);

/**
 * 흔한 성(`ambiguous`)에 쓰는 발언 단서: 따옴표를 뺀 `REMARK_CUE`. 따옴표 한 쌍은 어떤 기사에나 있어 동명이인의 인용구를
 * 발언으로 읽는다.
 */
const STRICT_REMARK_CUE = new RegExp(
    `\\b(?:${REMARK_CUE_WORDS})\\b|${KO_CUES}`,
    'i'
);

/** 요약이 "발언 내용을 알 수 없다"고 밝힌 기사. 이름만 있고 요지가 없어 글에 쓸 재료가 아니다. */
const CONTENT_UNKNOWN = /알 수 없/;

/** 도메인 그대로인 이름(`wikitree.co.kr`). 사람이 읽는 매체 이름이 아니라 귀속할 수 없다. */
const BARE_DOMAIN = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

/** 매칭 대상 인물 한 명과 그 인물이 오늘 일정에 있었다면 그 일정 이름. */
export interface RemarkTarget {
    speaker: RemarkSpeaker;
    eventKo: string | null;
}

function titleOf(row: MarketNewsRow): string {
    return `${row.titleEn} ${row.titleKo ?? ''}`;
}

/**
 * 글에 쓸 발언 요지 문장. 저장된 요약이 있으면 그것이고, 없으면 기사 제목이다(요약 보강이 못 따라간 기사도 제목은 있다).
 * 요약이 발언 내용을 알 수 없다고 하면 `null`이다. 쓸 문장이 없어도 `null`.
 */
export function remarkSummaryOf(row: MarketNewsRow): string | null {
    const summary = row.summaryKo?.trim() ?? '';
    if (summary !== '') return CONTENT_UNKNOWN.test(summary) ? null : summary;
    const title = row.titleKo?.trim() || row.titleEn.trim();
    return title === '' ? null : title;
}

function hasStoredSummary(row: MarketNewsRow): boolean {
    return (row.summaryKo?.trim() ?? '') !== '';
}

/**
 * 인물이 그 기사에서 **말하는 쪽**인가. 제목(영문·한글)에 별칭이 있으면 제목이 가린다: 어느 한 제목에서라도 주어여야 한다
 * (`isSpeakerSubject`: `Trump says Warsh ...`의 워시, `economists split after Warsh's ...`의 워시는 아니다). 별칭이 요약에만
 * 있으면 요약의 첫 문장이 가린다.
 */
function speaksInArticle(
    speaker: RemarkSpeaker,
    row: MarketNewsRow,
    summary: string
): boolean {
    const titles = [row.titleEn, row.titleKo ?? ''];
    if (titles.some(title => mentionsSpeaker(speaker, title)))
        return titles.some(title => isSpeakerSubject(speaker, title));
    return isSpeakerSubject(speaker, leadSentence(summary));
}

/**
 * 기사 한 건이 그 인물의 발언 기사인가. 순서대로 본다: ① 제외 패턴이 없다 ② 별칭이 (제목에만 허용하는 인물이면 제목에) 있다
 * ③ 문맥어가 제목·요약에 있다 ④ 발언 단서가 있다 ⑤ 인물이 말하는 쪽이다(`speaksInArticle`). 하나라도 어긋나면 아니다 —
 * 놓치는 쪽이 틀린 사람의 말을 싣는 쪽보다 낫다.
 *
 * 제목에만 허용하는 인물(대통령)은 요약이 있으면 요약의 **첫 문장**에 그 인물이나 시장 주제어가 있어야 한다: 제목에 이름이 스쳤을 뿐 본문은 다른
 * 주제인 기사(비트코인 기사의 제목 언급)를 거른다. 흔한 성(`ambiguous`)은 별칭과 문맥어가 모두 제목에 있어야 하고 발언 단서도
 * 따옴표로는 안 된다.
 */
function isRemarkAbout(speaker: RemarkSpeaker, row: MarketNewsRow): boolean {
    const title = titleOf(row);
    const summary = row.summaryKo?.trim() ?? '';
    const text = `${title} ${summary}`;
    if (speaker.exclude !== null && speaker.exclude.test(text)) return false;
    const haystack = speaker.aliasInTitle ? title : text;
    if (!speaker.aliases.some(alias => alias.test(haystack))) return false;
    if (speaker.ambiguous) {
        if (speaker.context !== null && !speaker.context.test(title))
            return false;
        return (
            STRICT_REMARK_CUE.test(text) &&
            speaksInArticle(speaker, row, summary)
        );
    }
    if (speaker.context !== null && !speaker.context.test(text)) return false;
    if (speaker.aliasInTitle && summary !== '') {
        const lead = leadSentence(summary);
        if (
            !speaker.aliases.some(alias => alias.test(lead)) &&
            (speaker.context === null || !speaker.context.test(lead))
        )
            return false;
    }
    return REMARK_CUE.test(text) && speaksInArticle(speaker, row, summary);
}

export interface RemarkWindow {
    sinceMs: number;
    untilMs: number;
}

/**
 * 매체를 사람이 읽을 이름으로 확정할 수 없는 기사는 귀속할 수 없어 쓰지 않는다: 네이버 뉴스 그대로이거나, 원문 도메인으로
 * 매체를 못 찾아 도메인이 이름 자리에 남은 기사(`wikitree.co.kr`)다. FMP 기사는 `source`가 이미 매체 이름이다.
 */
function hasNamedOutlet(row: MarketNewsRow): boolean {
    const outlet = displayOutletOfArticle(row.source, row.url);
    if (outlet === NAVER_NEWS_DISPLAY_NAME) return false;
    return !(
        row.source === NAVER_NEWS_SOURCE_LABEL && BARE_DOMAIN.test(outlet)
    );
}

/**
 * 창 안의 기사에서 인물별 발언 기사(최대 `REMARK_ITEMS_PER_SPEAKER`건)를 고른다. 요약이 저장된 기사가 먼저고 그다음 최신순이다.
 * 요약이 아직 없는 기사는 제목을 요지로 쓴다(새로 요약하지 않는다). 요약이 내용을 알 수 없다고 한 기사는 뺀다. 창은
 * `[sinceMs, untilMs]`로 양끝을 포함한다. 같은 URL의 기사는 한 번만 센다.
 */
export function matchRemarkRows(
    targets: readonly RemarkTarget[],
    rows: readonly MarketNewsRow[],
    window: RemarkWindow
): { target: RemarkTarget; rows: MarketNewsRow[] }[] {
    const seen = new Set<string>();
    // 최신순으로 먼저 늘어놓고 같은 URL은 새 쪽만 남긴다.
    const usable = rows
        .filter(row => {
            const publishedMs = Date.parse(row.publishedAt);
            return (
                publishedMs >= window.sinceMs &&
                publishedMs <= window.untilMs &&
                remarkSummaryOf(row) !== null &&
                hasNamedOutlet(row)
            );
        })
        // 요약이 있는 기사가 먼저, 같은 쪽 안에서는 최신순.
        .toSorted(
            (a, b) =>
                Number(hasStoredSummary(b)) - Number(hasStoredSummary(a)) ||
                Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
        )
        .filter(row => {
            if (seen.has(row.url)) return false;
            seen.add(row.url);
            return true;
        });
    return targets
        .map(target => ({
            target,
            rows: usable
                .filter(row => isRemarkAbout(target.speaker, row))
                .slice(0, REMARK_ITEMS_PER_SPEAKER),
        }))
        .filter(({ rows: matched }) => matched.length > 0);
}

/**
 * 발언 기사는 `toSources`의 자격(분석 완료·한국어 제목과 요약)을 따로 요구하지 않는다: 요약 보강이 못 따라간 기사의 제목도
 * 요지로 쓰기 때문이다. 그래서 새로 붙는 기사의 요약은 제목일 수 있다.
 *
 * 매칭된 기사를 글의 기사 목록(`news`)에 잇는다. 이미 목록에 있는 기사(같은 URL)는 그 id를 재사용하고, 없으면 `news-<다음 번호>`로
 * 뒤에 붙인다 — 서술은 `sourceIds`로 기사를 인용하므로 발언의 `sourceId`는 반드시 목록의 id여야 한다.
 */
export function buildRemarks(
    matches: readonly { target: RemarkTarget; rows: MarketNewsRow[] }[],
    sources: readonly MarketArticleSource[]
): { sources: MarketArticleSource[]; remarks: SnapshotRemark[] } {
    const rowsInOrder = matches.flatMap(({ rows }) => rows);
    // 목록에 없는 기사는 처음 나온 순서대로 다음 번호를 받는다. 같은 URL은 한 번만 붙는다.
    // 글의 기사 목록이 발언 기사로 불어나지 않게 새로 붙는 기사는 `REMARK_APPENDED_SOURCES_LIMIT`건까지만 받는다.
    const added = rowsInOrder
        .filter(
            (row, index) =>
                !sources.some(item => item.url === row.url) &&
                rowsInOrder.findIndex(other => other.url === row.url) === index
        )
        .slice(0, REMARK_APPENDED_SOURCES_LIMIT)
        .map((row, index): MarketArticleSource => ({
            id: `news-${sources.length + index + 1}`,
            publisher: outletOfArticle(row.source, row.url),
            url: row.url,
            publishedAt: new Date(row.publishedAt).toISOString(),
            titleKo: row.titleKo ?? row.titleEn,
            // 요약이 아직 없는 기사는 제목이 요약 자리를 채운다(글 모델이 빈 요약을 읽지 않게).
            summaryKo: remarkSummaryOf(row) ?? '',
        }));
    const list = [...sources, ...added];
    const idByUrl = new Map(list.map(item => [item.url, item.id]));
    const remarks = matches
        .map(({ target, rows }) => ({
            speaker: target.speaker.nameKo,
            role: target.speaker.role,
            event: target.eventKo,
            items: rows.flatMap(row => {
                const sourceId = idByUrl.get(row.url);
                const summary = remarkSummaryOf(row);
                return sourceId === undefined || summary === null
                    ? []
                    : [
                          {
                              // 요약이 있으면 저장된 값 그대로고, 없는 기사는 제목이다.
                              summary,
                              outlet: displayOutletOfArticle(
                                  row.source,
                                  row.url
                              ),
                              sourceId,
                              publishedAt: new Date(
                                  row.publishedAt
                              ).toISOString(),
                          },
                      ];
            }),
        }))
        .filter(remark => remark.items.length > 0);
    return { sources: list, remarks };
}
