import type {
    EarningsOutcome,
    EarningsReaction,
    EarningsReactionSession,
    EarningsTiming,
} from '@/entities/market-calendar/model';
import { MARKET_ARTICLE_USD_LABEL } from '@/shared/config/marketArticle';
import { formatKoreanUnits } from '@/shared/lib/formatKoreanUnits';
import { roundTo2Decimals } from '@/shared/lib/roundTo2Decimals';

/*
 * 이 파일의 한국어는 core 글 생성 모델 입력과 메일 문장 재료다(I18N.md: AI 프롬프트·모델 입력). 단위는 경제 캘린더 표와 같은
 * 한글 단위(`formatKoreanUnits`: 억·조)이고 금액은 `달러`다.
 */

const REACTION_LABEL: Readonly<Record<EarningsReactionSession, string>> = {
    regular: '정규장',
    'after-hours': '시간외',
    'pre-market': '프리마켓',
};

const TIMING_LABEL: Readonly<Record<EarningsTiming, string>> = {
    bmo: '장전 발표',
    amc: '장후 발표',
};

/** 마감 글의 전 거래일 장 마감 뒤 발표. 뒤따르는 `정규장` 반응이 오늘 첫 반응이다. */
const PRIOR_DAY_AMC_LABEL = '전 거래일 장후 발표';

const dollars = (value: number): string =>
    `${roundTo2Decimals(value).toFixed(2)}${MARKET_ARTICLE_USD_LABEL}`;

const revenue = (value: number): string =>
    `${formatKoreanUnits(value)} ${MARKET_ARTICLE_USD_LABEL}`;

function signedPct(value: number): string {
    const rounded = roundTo2Decimals(value);
    return `${rounded > 0 ? '+' : ''}${rounded.toFixed(2)}%`;
}

function withEstimate(
    label: string,
    actual: number | null,
    estimated: number | null,
    format: (value: number) => string
): string[] {
    if (actual === null) return [];
    return [
        estimated === null
            ? `${label} ${format(actual)}`
            : `${label} ${format(actual)}(예상 ${format(estimated)})`,
    ];
}

/** `{nameKo}({symbol})`. 일정 표와 같은 이름 꼴이다. */
export function earningsLabel(item: EarningsOutcome): string {
    return `${item.nameKo}(${item.symbol})`;
}

function reactionPart(reaction: EarningsReaction | null | undefined): string[] {
    return reaction === null || reaction === undefined
        ? []
        : [
              `${REACTION_LABEL[reaction.session]} ${signedPct(reaction.changePct)}`,
          ];
}

/** 발표 시점 머리. 전 거래일 장후 발표(마감 글)는 반응이 오늘 정규장이라 그날을 밝힌다. */
function timingPart(item: EarningsOutcome): string[] {
    if (item.reportedPriorDay === true) return [PRIOR_DAY_AMC_LABEL];
    return item.timing === null ? [] : [TIMING_LABEL[item.timing]];
}

/**
 * 실적 결과 한 건의 문장 재료: `주당순이익 1.23달러(예상 1.10달러), 매출 123억 달러(예상 120억 달러), 정규장 +3.20%, 시간외
 * -1.10%`. 값이 있는 부분만 잇는다. 발표 시점은 Yahoo 힌트가 그날을 확정했을 때만 맨 앞에 `장후 발표`로 붙는다(없어도 실적은
 * 싣는다). 마감 글의 전 거래일 장후 발표는 `전 거래일 장후 발표`로 붙는다. 모델은 이 문자열의 값만 인용하고 계산하지 않는다. 쓸 값(숫자·반응)이 하나도 없으면 `null`이다.
 *
 * 메일의 실적 줄도 이 문자열을 그대로 쓴다. 아침 시장 요약 메일이 한국어로 저장된 글 요약·이슈 제목을 모든 로케일에 그대로
 * 싣는 것과 같은 종류의 글 데이터이고(시장 글은 한국어 전용), 줄의 틀(머리글·줄 문형)만 카탈로그에서 로케일별로 번역한다.
 */
export function earningsDetail(item: EarningsOutcome): string | null {
    const parts = [
        ...withEstimate(
            '주당순이익',
            item.epsActual,
            item.epsEstimated,
            dollars
        ),
        ...withEstimate(
            '매출',
            item.revenueActual,
            item.revenueEstimated,
            revenue
        ),
        ...reactionPart(item.reaction),
        ...reactionPart(item.afterHoursReaction),
    ];
    if (parts.length === 0) return null;
    return [...timingPart(item), ...parts].join(', ');
}
