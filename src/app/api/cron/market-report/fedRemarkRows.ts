import type { MarketNewsRow } from '@/entities/market-news/model';
import {
    fetchFedRemarks,
    type FedRemark,
} from '@/shared/api/fed/fedRemarksClient';

/*
 * 연준 이사회 공식 연설·증언(RSS)을 발언 요지 후보 기사 행으로 바꾼다. 발언 매칭(`matchRemarkRows`)은 기사 제목을 읽으므로
 * 그 규칙이 알아보는 꼴로 제목을 짓는다: `Fed's <성>: <제목> (speech at <자리>)`. `Fed's <성>`은 흔한 성(Cook·Bowman)의
 * 연준 별칭이고 연준 문맥어이며, 콜론이 인물을 말하는 쪽으로 만들고, `speech`·`testifying`이 발언 단서다.
 *
 * 이 행은 글의 기사 목록에 들어가지 않고 발언 요지 후보에만 더한다. 요약이 없어 매칭 순서에서 요약이 있는 기사 뒤에 온다 —
 * 같은 연설을 다룬 기사가 있으면 기사가 먼저고, 기사가 없는 연설도 공식 출처로 잡힌다.
 */

/** 공식 발언 행의 출처 이름. 글의 발언 출처(`outlet`)로 그대로 보인다. */
export const FED_REMARK_SOURCE = 'Federal Reserve';

/** 공식 발언 행의 버킷 심볼. DB에 저장하지 않는 행이라 어느 뉴스 버킷과도 겹치지 않는다. */
export const FED_REMARK_SYMBOL = '__FED_REMARKS__';

/** RSS 자리 글의 머리(`Speech At`, `Testimony Before`). 뒤의 전치사만 살린다. */
const VENUE_LEAD = /^(?:speech|testimony)\s+(at|before|to|on)\s+/i;

function venuePhrase(remark: FedRemark): string {
    const verb = remark.kind === 'speech' ? 'speech' : 'testifying';
    const lead = VENUE_LEAD.exec(remark.venue);
    if (lead !== null)
        return `${verb} ${lead[1].toLowerCase()} ${remark.venue.slice(lead[0].length)}`;
    return remark.venue === '' ? verb : `${verb}: ${remark.venue}`;
}

export function toFedRemarkRow(remark: FedRemark): MarketNewsRow {
    const titleEn = `Fed's ${remark.surname}: ${remark.title} (${venuePhrase(remark)})`;
    return {
        id: `fed-remark:${remark.url}`,
        publishedAt: remark.publishedAt,
        titleEn,
        titleKo: null,
        sentiment: null,
        category: null,
        bodyKo: null,
        summaryKo: null,
        priceImpact: null,
        url: remark.url,
        source: FED_REMARK_SOURCE,
        bodyEn: null,
        symbol: FED_REMARK_SYMBOL,
        tickers: [],
        analyzedAt: null,
    };
}

/** 연준 RSS 두 피드를 읽어 발언 요지 후보 행으로 바꾼다. 던지지 않는다 — 못 읽은 피드는 빠진다. */
export async function listFedRemarkRows(): Promise<MarketNewsRow[]> {
    return (await fetchFedRemarks()).map(toFedRemarkRow);
}
