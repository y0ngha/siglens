import {
    FEAR_GREED_MARKETS_FIELD,
    topicToRow,
} from '@/entities/mail-alert/lib/topics';
import type {
    MailAlertFearGreedMarket,
    MailAlertTopic,
} from '@/entities/mail-alert/model';
import { topicFormFields } from './topicFields';

/**
 * 한 번의 신청이 가리키는 것: 항목 하나, 또는 공포 탐욕 시장 여럿(홈 카드의 미국·한국). 시장 여럿은 코드 확인 한 번,
 * 버튼 한 번으로 전부 받는다. 서버는 이 모양을 `kind: 'fear_greed'`와 `markets`로 받는다(`parseTopicsInput`).
 */
export type MailAlertTopicRequest =
    | MailAlertTopic
    | {
          readonly kind: 'fear_greed_markets';
          /** 둘 이상. 하나면 `fear_greed` 항목을 쓴다. */
          readonly markets: readonly MailAlertFearGreedMarket[];
      };

/** 요청이 가리키는 항목들. */
export function topicsOfRequest(
    request: MailAlertTopicRequest
): readonly MailAlertTopic[] {
    return request.kind === 'fear_greed_markets'
        ? request.markets.map(market => ({ kind: 'fear_greed', market }))
        : [request];
}

/** 서버 액션에 싣는 모양. 항목 하나는 그대로, 시장 여럿은 `markets` 배열이다. */
export function requestPayload(request: MailAlertTopicRequest):
    | MailAlertTopic
    | {
          readonly kind: 'fear_greed';
          readonly markets: readonly MailAlertFearGreedMarket[];
      } {
    return request.kind === 'fear_greed_markets'
        ? { kind: 'fear_greed', markets: request.markets }
        : request;
}

/** 쿼리 키: 항목마다의 `kind`와 `key`를 이어, 같은 요청이면 같은 키다. */
export function requestQueryParts(request: MailAlertTopicRequest): {
    readonly kind: string;
    readonly key: string;
} {
    const rows = topicsOfRequest(request).map(topicToRow);
    return { kind: rows[0].kind, key: rows.map(row => row.key).join(',') };
}

/** 코드 확인 폼의 숨은 입력. 시장 여럿은 쉼표로 이은 `markets` 하나다(서버 입력과 같은 이름). */
export function requestFormFields(
    request: MailAlertTopicRequest
): readonly (readonly [name: string, value: string])[] {
    return request.kind === 'fear_greed_markets'
        ? [
              ['kind', 'fear_greed'],
              [FEAR_GREED_MARKETS_FIELD, request.markets.join(',')],
          ]
        : topicFormFields(request);
}
