import type {
    PriceAlertConfirmState,
    PriceAlertCreateResult,
    PriceAlertOwnerKind,
    PriceAlertProposalState,
    PriceAlertStoredTerms,
} from '@/entities/mail-alert/model';

/** 가격대 알림 흐름이 끝난 상태로 보여 주는 결과. 이 상태에서는 버튼이 사라지고 문장만 남는다. */
export type PriceAlertOutcome =
    | {
          readonly kind: 'created';
          readonly maskedEmail: string;
          readonly owner: PriceAlertOwnerKind;
          readonly stored: PriceAlertStoredTerms;
      }
    | {
          readonly kind:
              | 'exists'
              | 'already_met'
              | 'limit_reached'
              | 'proposal_expired'
              | 'unavailable';
      };

/**
 * 서버가 돌려준 상태·결과를 끝난 상태로 옮긴다. 아직 만들 수 있거나 코드 확인이 남았으면 `null`.
 * AI 대화의 제안 카드와 분석 카드의 "이 가격대 알림 받기"가 같은 결과 문구를 쓰도록 한 곳에 둔다.
 */
export function priceAlertOutcomeOf(
    result:
        | PriceAlertProposalState
        | PriceAlertCreateResult
        | PriceAlertConfirmState
        | undefined
): PriceAlertOutcome | null {
    if (result === undefined) return null;
    switch (result.status) {
        case 'created':
            return {
                kind: 'created',
                maskedEmail: result.maskedEmail,
                owner: result.owner,
                stored: result.stored,
            };
        case 'exists':
        case 'already_met':
        case 'limit_reached':
        case 'proposal_expired':
        case 'unavailable':
            return { kind: result.status };
        // 제안 뒤 세션이 마감됐는데 시세를 다시 읽지 못했다 — 다시 요청하면 풀리므로 만료와 같은 안내다.
        case 'proposal_stale':
            return { kind: 'proposal_expired' };
        // 서명이 틀리거나 다른 사람의 제안이라 이 카드로는 누구도 만들 수 없다. 에이전트에게 다시 부탁하면 지금 브라우저에 묶인 새 제안이 나오므로 만료와 같은 안내가 맞다.
        case 'invalid':
            return { kind: 'proposal_expired' };
        default:
            return null;
    }
}
