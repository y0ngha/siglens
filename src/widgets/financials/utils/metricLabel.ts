/**
 * 재무 스코어카드 지표 라벨의 번역 키.
 *
 * core(`computeFinancialsScorecard`)의 지표(`ScoreMetric`)에는 안정 id가 없고 한국어 `labelKo`만 있다. 그래서 다른
 * 로케일에서도 "매출 성장률"이 그대로 나갔다. core를 고치기 전까지 `labelKo`를 키로 `widgets.financials.metricLabel`
 * 카탈로그를 찾는다. 이 파일의 한국어는 화면 문구가 아니라 core가 주는 원본 값과 맞추는 조회 키라
 * `scripts/i18n/lib/context.mjs`의 `CATALOG_BACKED_DATA_RE`에 올려 두었다.
 *
 * core가 지표를 더하거나 라벨을 바꾸면 여기서 찾지 못하고 `labelKo`를 그대로 보인다(빈 라벨보다 낫다).
 * `__tests__/utils/metricLabel.test.ts`가 core의 실제 지표 라벨이 모두 여기 있는지 확인한다.
 *
 * core 후속: `ScoreMetric`에 안정 id(예: `revenue_growth`)가 생기면 그 id로 카탈로그를 찾고 이 한국어 조회표를
 * 지운다(`CATALOG_BACKED_DATA_RE`의 이 파일 항목도 함께 뺀다).
 */

/** `widgets.financials.metricLabel` 아래 키. */
export type MetricLabelKey =
    | 'revenueGrowth'
    | 'netIncomeGrowth'
    | 'epsGrowth'
    | 'fcfGrowth'
    | 'operatingIncomeGrowth'
    | 'netMargin'
    | 'operatingMargin'
    | 'accrualRatio'
    | 'currentRatio'
    | 'debtRatio'
    | 'netDebt'
    | 'fcfMargin'
    | 'fcfConversion'
    | 'capexIntensity'
    | 'operatingCashFlowGrowth';

const METRIC_LABEL_KEY: Readonly<Record<string, MetricLabelKey>> = {
    '매출 성장률': 'revenueGrowth',
    '순이익 성장률': 'netIncomeGrowth',
    'EPS 성장률': 'epsGrowth',
    'FCF 성장률': 'fcfGrowth',
    '영업이익 성장률': 'operatingIncomeGrowth',
    순이익률: 'netMargin',
    영업이익률: 'operatingMargin',
    '발생액 비율': 'accrualRatio',
    유동비율: 'currentRatio',
    부채비율: 'debtRatio',
    순부채: 'netDebt',
    'FCF 마진': 'fcfMargin',
    'FCF 전환율': 'fcfConversion',
    '설비투자 강도': 'capexIntensity',
    '영업현금흐름 성장률': 'operatingCashFlowGrowth',
};

/** core 지표 라벨 → 카탈로그 키. 모르는 라벨이면 `null`(호출부가 `labelKo`를 그대로 쓴다). */
export function metricLabelKey(labelKo: string): MetricLabelKey | null {
    return Object.hasOwn(METRIC_LABEL_KEY, labelKo)
        ? METRIC_LABEL_KEY[labelKo]
        : null;
}
