import {
    CONFLUENCE_EXIT_SCORE,
    CONFLUENCE_EXPECTED_WEIGHT,
    CONFLUENCE_MIN_BARS,
    CONFLUENCE_TREND_MA_PERIOD,
    CONFLUENCE_TRIGGER_SCORE,
    EXTREME_ZONE_REENTRY_GAP,
    FEAR_GREED_LABEL_CUTOFFS,
    HIGH_CONFIDENCE_WEIGHT,
    PULLBACK_NEAR_WILLIAMS_R,
    PULLBACK_TREND_MA_PERIOD,
    PULLBACK_WASHOUT_WILLIAMS_R,
    PULLBACK_WILLIAMS_R_PERIOD,
    TREND_EMA_PERIOD,
} from '@y0ngha/siglens-core';

/**
 * 시그렌즈 화면 용어 한 항목. `get_guide`가 가이드 글로 답하지 못하는 화면 이름("청산점", "흐름이 깨지는 가격")의 뜻을 준다.
 *
 * 글은 모델이 읽는 자료다. 화면에 있는 말과 코드가 실제로 하는 계산만 적는다. 계산 규칙이 바뀌면 `how`도 함께 고친다.
 * core가 정한 숫자는 내보낸 상수를 끼우고, 내보내지 않는 숫자는 숫자 없이 적는다(`I18N.md#I18-6`).
 */
export interface GlossaryTerm {
    /** 화면에 나오는 이름. */
    readonly title: string;
    /** 그 이름이 있는 `messages/*.json` 키. 테스트가 이름이 그 문구에 들어 있는지 확인한다. */
    readonly sourceKey: string;
    /** 같은 항목으로 찾을 다른 이름: 사용자가 바꿔 부르는 말과 다른 로케일의 화면 문구. */
    readonly aliases: readonly string[];
    /** 뜻. */
    readonly meaning: string;
    /** 어디에 보이는지. */
    readonly where: string;
    /** 어떻게 정해지는지. */
    readonly how: string;
}

const PLAN_LINES_WHERE =
    "종목 차트 탭에서 '차트 작도' 메뉴의 '진입, 청산, 손절 가격선'을 켜면 차트에 선으로 보여요. 추세가 약세인 분석에서는 그리지 않아요.";
const PLAN_SECTION_WHERE =
    '종목 차트 탭의 AI 분석에서 매매 전략 부분에 보여요.';

export const PRODUCT_GLOSSARY: readonly GlossaryTerm[] = [
    {
        title: '청산점',
        sourceKey: 'widgets.chart.actionOverlay.exitPoint',
        aliases: ['exit point', '手仕舞い', '离场点'],
        meaning:
            '매수 계획에서 수익을 정리하는 목표 가격이에요. 목표가 여러 개면 #1, #2처럼 번호가 붙어요.',
        where: PLAN_LINES_WHERE,
        how: 'AI가 차트 구조를 읽고 제안한 목표 가격 그대로예요. 규칙에 맞지 않아 코드가 뺀 목표도 차트에는 남아 있어서, AI 분석의 고친 목표가와 다를 수 있어요.',
    },
    {
        title: '진입점',
        sourceKey: 'widgets.chart.actionOverlay.entryPoint',
        aliases: ['진입가', '진입 가격', 'entry point', 'エントリー', '入场点'],
        meaning:
            '매수 계획이 전제로 한 매수 가격이에요. 가격이 여러 개면 #1, #2처럼 번호가 붙어요.',
        where: PLAN_LINES_WHERE,
        how: 'AI가 차트 구조를 읽고 제안한 가격이에요. 가장 낮은 진입점과 가장 높은 진입점 사이가 진입 구간이에요.',
    },
    {
        title: '진입 구간',
        sourceKey: 'widgets.analysis.planState.inZone',
        aliases: [
            '진입구간',
            '권장 진입 구간',
            'entry zone',
            'エントリー価格帯',
            '入场区间',
        ],
        meaning:
            '매수 계획이 전제로 한 가격 범위예요. 가격이 이 범위에 있을 때를 전제로 손절가와 목표가를 잡아요.',
        where: `${PLAN_SECTION_WHERE} 계획 상태에 '진입 구간 안'처럼 나와요.`,
        how: 'AI가 제안한 진입 가격 가운데 가장 낮은 값부터 가장 높은 값까지예요. 코드는 이 값을 고치지 않아요.',
    },
    {
        title: '손절점',
        sourceKey: 'widgets.chart.actionOverlay.stopLoss',
        aliases: ['손절가', '손절선', 'stop loss', '損切り', '止损点'],
        meaning:
            'AI가 매수 계획에서 제안한 손절 가격이에요. 계획이 틀렸다고 보고 손실을 끊는 기준이에요.',
        where: PLAN_LINES_WHERE,
        how: "AI가 제안한 값 그대로예요. 진입 구간과의 거리가 평균 변동폭(ATR)에 견줘 너무 가깝거나 멀면 코드가 고친 값을 '손절 (보정)' 선으로 따로 그리고, 한눈에 보기의 흐름이 깨지는 가격은 고친 값을 따라가요. 진입 구간이 너무 넓어 맞는 손절가를 정할 수 없으면 손절선이 나오지 않아요.",
    },
    {
        title: '흐름이 깨지는 가격',
        sourceKey: 'widgets.analysis.conclusion.invalidation',
        aliases: [
            '무효화 기준',
            '무효화 가격',
            '무효화',
            'invalidation price',
            'invalidation',
            'invalidation level',
            'トレンド無効化価格',
            '趋势失效价',
        ],
        meaning:
            'AI의 매수 계획이 더는 맞지 않는다고 보는 가격이에요. 종가가 이 가격 아래로 내려가면 그 계획은 깨진 것으로 보고 다시 살펴봐요.',
        where: '종목 차트 탭의 한눈에 보기 카드와 차트 가격선에 보여요. 추세가 약세인 분석에서는 나오지 않아요.',
        how: 'AI가 제안한 손절 가격이고, 코드가 그 값을 고쳤으면 고친 값이에요. 그래서 차트의 손절점과 다를 수 있어요. 쓸 수 있는 손절 가격이 없으면 나오지 않아요. 차트 패턴에 붙는 무효화 선은 그 패턴이 깨지는 가격이라 이 값과 달라요.',
    },
    {
        title: '고친 손절가와 목표가',
        sourceKey: 'widgets.analysis.AnalysisPanel.b3df82',
        aliases: [
            '손절 (보정)',
            'corrected stop loss and targets',
            '修正した損切り価格と目標価格',
            '修正后的止损价和目标价',
        ],
        meaning:
            'AI가 제안한 손절가나 목표가가 규칙에 맞지 않을 때 코드가 다시 정리한 값이에요.',
        where: `${PLAN_SECTION_WHERE} 차트에는 고친 손절가만 '손절 (보정)' 선으로 따로 보여요.`,
        how: '손절가는 진입 구간 하단과의 거리를 평균 변동폭(ATR)으로 재서 너무 가깝거나 멀면 고쳐요. 목표가는 새 값으로 바꾸지 않고, 진입 구간보다 아래이거나 지나치게 먼 것을 빼고 가까운 순서로 정리해요. AI가 제안한 값은 차트에 그대로 남지만, 맞는 손절가를 정할 수 없을 때는 손절선이 나오지 않아요.',
    },
    {
        title: '손익비',
        sourceKey: 'widgets.analysis.sectionLabel.riskReward',
        aliases: [
            '위험 보상 비율',
            'risk-reward',
            'risk reward ratio',
            'リスクリワード',
            '盈亏比',
        ],
        meaning:
            '계획대로 됐을 때 얻는 폭이 틀렸을 때 잃는 폭의 몇 배인지예요. 1보다 작으면 감수하는 손실이 노리는 수익보다 커요.',
        where: `${PLAN_SECTION_WHERE} 계획 진입가 기준과 현재가 기준 두 값이 나와요.`,
        how: '기준 가격보다 위에 있는 가장 가까운 목표가까지의 거리를, 기준 가격에서 손절가까지의 거리로 나눠요. 코드가 고친 손절가와 목표가가 있으면 그 값을 써요.',
    },
    {
        title: '계획 상태',
        sourceKey: 'widgets.analysis.planState.label',
        aliases: [
            '진입 계획 없음',
            '진입 구간 바로 위',
            '진입 구간 안',
            'plan status',
            '計画の状態',
            '计划状态',
        ],
        meaning:
            '분석에 쓴 종가가 매수 계획의 진입 구간 안, 위, 아래 중 어디에 있는지예요. 사라는 뜻이 아니라 위치만 말해요.',
        where: PLAN_SECTION_WHERE,
        how: '종가를 진입 구간의 위아래 끝과 비교해요. 진입 구간이나 손절 기준이 없거나, 종가가 이미 손절 기준 아래이거나, 구간 위에 여유 있는 목표가가 없으면 진입 계획 없음이에요.',
    },
    {
        title: '현재 추세',
        sourceKey: 'widgets.analysis.conclusion.trendHeadline',
        aliases: [
            '추세 배지',
            '현재 추세 배지',
            '보합',
            'current trend',
            '現在のトレンド',
            '当前趋势',
        ],
        meaning:
            '보고 있는 봉 주기에서 가격 흐름이 강세, 약세, 보합 중 무엇인지예요. 앞으로의 방향을 맞히는 값이 아니라 지금까지의 흐름이에요.',
        where: '종목 차트 탭의 한눈에 보기 카드와 AI 분석 제목 옆 배지에 보여요.',
        how: `${TREND_EMA_PERIOD}봉 지수이동평균이 평균 변동폭(ATR)에 견줘 뚜렷이 오르고 종가가 그 평균 위면 강세, 뚜렷이 내리고 종가가 아래면 약세, 나머지는 보합이에요.`,
    },
    {
        title: '변동성',
        sourceKey: 'widgets.analysis.AnalysisPanel.volatilityLabel',
        aliases: [
            '위험도',
            '변동성 등급',
            'risk level',
            'volatility',
            'ボラティリティ',
            '波动率',
        ],
        meaning:
            '가격이 보통 얼마나 크게 움직이는지를 낮음, 보통, 높음으로 나눈 등급이에요. 오를지 내릴지를 뜻하지 않아요.',
        where: '종목 차트 탭의 AI 분석 제목 줄 오른쪽에 보여요.',
        how: `평균 변동폭(ATR)이 가격에서 차지하는 비율로 점수를 매겨요. 일봉에서는 ${PULLBACK_TREND_MA_PERIOD}일 평균 아래인지, 최근 최고 종가에서 얼마나 내려왔는지, 최근 악재성 기업 이벤트가 있었는지도 더해요.`,
    },
    {
        title: '주요 가격대',
        sourceKey: 'widgets.analysis.AnalysisPanel.5ec98c',
        aliases: [
            '핵심 가격대',
            '주요 가격',
            '주요 레벨',
            'key price zones',
            'key levels',
            '主要価格帯',
            '关键价位',
        ],
        meaning:
            '가격이 멈추거나 되돌아설 수 있어 지켜볼 지지선과 저항선을 모은 목록이에요.',
        where: '종목 차트 탭의 AI 분석에 저항과 지지 두 열로 보여요.',
        how: 'AI가 고른 지지선과 저항선에서, 서로 아주 가까이 붙어 있는 가격을 하나로 묶어 평균을 보여 줘요. 묶인 근거의 수가 함께 적혀요.',
    },
    {
        title: '신호 일치도',
        sourceKey: 'entities.email-report.email.signalScore',
        aliases: [
            '지표 합의',
            '신호 합의',
            'signal agreement',
            'シグナル一致度',
            '信号一致度',
        ],
        meaning:
            '여러 보조지표의 신호가 상승과 하락 중 어느 쪽에 모였는지를 0부터 100까지로 나타낸 값이에요. 예측이 아니라 지금 신호를 세어 본 결과예요.',
        where: '보유종목과 관심종목 메일 리포트의 신호 요약에 보여요.',
        how: `평소에는 가운데 근처의 좁은 범위에 머물러요. 여러 지표가 같은 방향이고, 새로 켜진 신호가 있고, 종가가 ${CONFLUENCE_TREND_MA_PERIOD}일 평균 위(하락은 아래)에 있으면 상승은 ${CONFLUENCE_TRIGGER_SCORE}, 하락은 ${CONFLUENCE_EXIT_SCORE}로 정해진 값이 나와요. 같은 지표의 신호는 한 번만 세고, 아직 확정되지 않은 신호는 ${CONFLUENCE_EXPECTED_WEIGHT}로 세요. 일봉이 ${CONFLUENCE_MIN_BARS}개를 넘어야 계산해요.`,
    },
    {
        title: '눌림목',
        sourceKey: 'entities.email-report.email.signalPullback',
        aliases: [
            '상승추세 내 단기 과매도',
            '상승추세 내 과매도 근접',
            '장기 하락 속 과매도',
            '押し目',
        ],
        meaning:
            '메일 리포트에서 짧은 기간에 크게 내린 종목에 붙는 표시예요. 흔히 말하는 눌림목(오르던 가격이 잠깐 쉬는 구간)뿐 아니라 긴 하락 흐름 속의 급락에도 붙고, 어느 쪽인지 함께 적어요.',
        where: '보유종목과 관심종목 메일 리포트의 신호 요약에 보여요.',
        how: `일봉 종가가 ${PULLBACK_TREND_MA_PERIOD}일 평균 위인지 아래인지와, ${PULLBACK_WILLIAMS_R_PERIOD}일 윌리엄스 %R이 ${PULLBACK_WASHOUT_WILLIAMS_R} 이하인지로 정해요. 평균 위에서는 ${PULLBACK_NEAR_WILLIAMS_R} 이하만 돼도 과매도 근접으로 적어요.`,
    },
    {
        title: '공포 탐욕 지수',
        sourceKey: 'shared.symbolTab.fear-greed',
        aliases: [
            '공포탐욕',
            '종목 공포탐욕 지수',
            '종목별 공포탐욕 지수',
            '시장 공포탐욕 지수',
            'fear & greed',
            'fear & greed index',
            'fear and greed index',
            '恐怖強欲指数',
            '恐惧与贪婪指数',
        ],
        meaning:
            '시장 전체 지수와 종목별 지수 두 가지가 있어요. 시장 지수는 미국, 한국, 암호화폐 시장마다 투자 심리를, 종목 지수는 그 종목의 매수 분위기를 0(공포)부터 100(탐욕)까지로 나타내요.',
        where: '시장 지수는 공포 탐욕 지수 페이지에, 종목 지수는 종목 화면의 공포 탐욕 지수 탭에 보여요.',
        how: '둘 다 구성 요소를 자기 과거 값과 견줘 순위로 바꿔 합쳐요. 시장 지수는 지수의 추세, 변동성, 안전자산과의 비교 같은 시장 자료를, 종목 지수는 그 종목의 거래량과 매수, 매도 불균형, 거래가 몰린 가격, 장기 평균과의 거리, 가격 위치를 써요. AI는 쓰지 않아요.',
    },
    {
        title: '데이터 부족',
        sourceKey: 'widgets.fear-greed.gauge.confidenceLimited',
        aliases: ['데이터 충분', 'not enough data', 'データ不足', '数据不足'],
        meaning:
            '공포 탐욕 지수를 매길 때 견줄 과거 기록이 적어 점수가 덜 정확할 수 있다는 표시예요.',
        where: '종목 공포 탐욕 지수 탭의 점수 근처에 보여요.',
        how: '견줄 과거 기록이 충분하지 않으면 붙어요. 그보다 훨씬 적으면 점수 자체를 내지 않아요.',
    },
    {
        title: '극단 구간 기록',
        sourceKey: 'views.symbol.fearGreedFacts.extremeZoneTitle',
        aliases: ['extreme zone record', '極端な区間の記録', '极端区间记录'],
        meaning:
            '공포 탐욕 지수가 극심한 공포나 극심한 탐욕에 들어간 날과 머문 기간을 정리한 표예요. 과거 기록이고 앞으로의 가격을 말하지 않아요.',
        where: '공포 탐욕 지수 화면에 보여요.',
        how: `점수가 ${FEAR_GREED_LABEL_CUTOFFS.EXTREME_FEAR_MAX} 미만이거나 ${FEAR_GREED_LABEL_CUTOFFS.GREED_MAX} 이상인 기간을 세고, 같은 구간에 ${EXTREME_ZONE_REENTRY_GAP}거래일 안에 다시 들어오면 한 기록으로 묶어요.`,
    },
    {
        title: '쉽게 보기',
        sourceKey: 'entities.email-report.email.sectionPlain',
        aliases: [
            '쉬운 말 보기',
            '쉽게',
            '원본 보기',
            'simple view',
            'in plain words',
            'かんたん解説',
            'かんたん',
            '简明解读',
            '简明',
        ],
        meaning:
            '같은 AI 분석을 전문 용어 없이 풀어 쓴 글이에요. 원본은 지표 이름과 수치가 그대로 있는 글이에요.',
        where: "종목 화면의 AI 분석 위에 있는 '쉽게'와 '원본' 버튼으로 바꿔 봐요. 메일 리포트에는 쉽게 보기 글이 실려요.",
        how: 'AI가 원본을 다시 써요. 원본과 계산된 값에 없는 가격이 섞이면 먼저 그 문장을 빼고, 빼야 할 양이 많으면 한 번 다시 써요. 다시 써도 남으면 그 문장을 빼요.',
    },
    {
        title: '재분석',
        sourceKey: 'widgets.analysis.staleBanner.reanalyze',
        aliases: [
            '다시 분석하기',
            're-analyze',
            'analyze again',
            '再分析',
            '重新分析',
        ],
        meaning:
            '저장된 AI 분석 대신 지금 시장 가격으로 분석을 새로 만드는 버튼이에요.',
        where: "종목 차트 탭의 AI 분석이 오래됐을 때 나오는 안내와, 분석 맨 아래 '다시 분석하기' 버튼에 있어요.",
        how: '한 번 누르면 몇 분 뒤에 다시 누를 수 있어요. 그동안 남은 시간이 버튼에 보여요.',
    },
    {
        title: '비중 높은 기법',
        sourceKey: 'widgets.analysis.panel.confidenceHigh',
        aliases: [
            '비중 보통 기법',
            '스킬 신뢰도',
            'high-weight technique',
            '比重の高い手法',
            '权重高的方法',
        ],
        meaning:
            '분석 기법마다 미리 정해 둔 비중이 높다는 표시예요. 신호가 뚜렷하다거나 실제로 잘 맞는다는 뜻이 아니에요.',
        where: '종목 차트 탭의 AI 분석에서 전략 항목 옆에 보여요.',
        how: `기법에 정해 둔 비중이 ${HIGH_CONFIDENCE_WEIGHT} 이상이면 비중 높은 기법, 아니면 비중 보통 기법이에요.`,
    },
    {
        title: '참고 목표',
        sourceKey: 'widgets.chart.StockChart.referenceDistance',
        aliases: ['참고 목표선', 'reference target'],
        meaning:
            '차트 패턴 모양으로 계산한 목표 가격 중, 과거에 더 잘 닿았다는 근거가 없는 선이에요.',
        where: '종목 차트에 흐린 선으로 보여요.',
        how: '과거 일봉에서 그 패턴의 목표에 닿은 비율이, 다른 날에 같은 폭으로 잡은 목표보다 높지 않거나 재지 못했으면 참고 목표로 그려요.',
    },
    {
        title: '상승 조짐',
        sourceKey: 'widgets.dashboard.SectorSignalPanel.976db4',
        aliases: [
            '하락 조짐',
            'bullish signs',
            'bearish signs',
            '上昇の兆し',
            '上涨迹象',
        ],
        meaning:
            '상승 쪽 신호가 가까워 보이지만 아직 확정되지 않은 종목 묶음이에요. 확정된 종목은 상승 신호로 따로 묶어요.',
        where: '시장 화면의 섹터별 신호 모아보기에 보여요. 하락 쪽도 하락 조짐과 하락 신호로 나뉘어요.',
        how: 'RSI 다이버전스, MACD 히스토그램 수렴, 볼린저 스퀴즈, 지지선이나 저항선 근접처럼 앞서 나타나는 신호를 규칙으로 찾아요.',
    },
    {
        title: '상승 신호',
        sourceKey: 'widgets.dashboard.SectorSignalPanel.080a8a',
        aliases: [
            '하락 신호',
            'uptrend signals',
            'downtrend signals',
            '上昇シグナル',
            '上涨信号',
        ],
        meaning:
            '이미 확정된 상승 쪽 신호가 잡힌 종목 묶음이에요. 앞으로 오른다는 뜻이 아니라 규칙에 맞는 일이 일어났다는 뜻이에요.',
        where: '시장 화면의 섹터별 신호 모아보기에 보여요. 하락 쪽은 하락 신호로 따로 묶어요.',
        how: '골든크로스, MACD 교차처럼 조건이 이미 채워진 신호를 규칙으로 찾아요. 한 종목에 두 방향이 섞이면 더 많은 쪽으로 묶어요.',
    },
    {
        title: '혼재',
        sourceKey: 'widgets.dashboard.SectorSignalPanel.760c9a',
        aliases: ['混在', '混合'],
        meaning:
            '상승 신호와 하락 신호가 같은 수로 잡혀 어느 쪽인지 말하기 어려운 종목 묶음이에요.',
        where: '시장 화면의 섹터별 신호 모아보기에 보여요.',
        how: '종목마다 상승 쪽 신호와 하락 쪽 신호의 수를 세어, 두 수가 같으면 여기에 둬요.',
    },
    {
        title: '목표가',
        sourceKey: 'widgets.news.AnalystActions.targetPrice',
        aliases: ['price target', 'target price', '目標株価', '目标价'],
        meaning:
            '보이는 곳에 따라 뜻이 달라요. AI 분석에서는 매수 계획이 수익을 정리할 가격으로 잡은 값이고, 애널리스트 등급과 목표가 변경에서는 증권사가 내놓은 의견이에요.',
        where: 'AI 분석의 목표가는 종목 차트 탭에(차트 선 이름은 청산점), 애널리스트 목표가는 뉴스 탭과 펀더멘털 탭에 보여요.',
        how: 'AI 분석의 목표가는 AI가 차트 구조를 읽고 제안하고 코드가 범위를 확인해요. 애널리스트 목표가는 외부 데이터 제공처가 모은 값이에요.',
    },
    {
        title: '이익의 질 주의',
        sourceKey: 'widgets.financials.signalType.accrualWarning',
        aliases: [
            '이익의 질 양호',
            'earnings quality caution',
            'strong earnings quality',
            '利益の質に注意',
            '盈利质量需关注',
        ],
        meaning:
            '장부상 순이익에 견줘 영업으로 실제 들어온 현금이 적은 편이라는 표시예요. 반대로 현금이 순이익을 충분히 뒷받침하면 이익의 질 양호가 붙어요.',
        where: '종목 재무제표 탭의 수익성과 질 항목에 보여요.',
        how: '영업현금흐름을 순이익으로 나눈 비율이 정해 둔 기준보다 낮으면 규칙으로 붙이고, 그 항목 점수도 낮춰요. 순이익이 흑자일 때만 읽어서, 적자 기업은 비율이 비고 이익의 질 표시도 붙지 않아요.',
    },
    {
        title: '숏스퀴즈 점수',
        sourceKey: 'widgets.investor-flows.squeeze.title',
        aliases: [
            'short squeeze score',
            'ショートスクイーズスコア',
            '轧空评分',
        ],
        meaning:
            '공매도한 쪽이 한꺼번에 되사야 할 압력이 얼마나 큰지를 0부터 100까지로 나타낸 값이에요. 높다고 주가가 오른다는 뜻은 아니에요.',
        where: '미국 종목의 수급 탭에 보여요.',
        how: '유통주식 대비 공매도 잔고, 상환일수, 잔고 증가세, 장외 공매도 비중, 결제 불이행, 과열 목록, 최근 주가 변화, 거래량을 정해진 비중으로 합쳐요. 점수에 따라 낮음, 주의, 높음, 매우 높음으로 나눠요.',
    },
    {
        title: '맥스 페인',
        sourceKey: 'widgets.options.OptionsMetricsRow.maxPain',
        aliases: ['최대 고통', 'max pain', 'マックスペイン', '最大痛点'],
        meaning:
            '그 만기에 옵션을 산 쪽이 받을 금액의 합이 가장 작아지는 행사가예요. 주가가 그리로 간다는 예측이 아니에요.',
        where: '미국 종목의 옵션 탭 위쪽 카드에 보여요.',
        how: '행사가마다 콜과 풋의 미결제약정으로 지급액을 모두 더해 가장 작은 행사가를 골라요.',
    },
    {
        title: '풋/콜 비율',
        sourceKey: 'widgets.options.OptionsMetricsRow.putCallRatio',
        aliases: [
            '풋/콜',
            '풋콜',
            '풋콜 비율',
            '풋콜레이쇼',
            'put/call ratio',
            'put call ratio',
            'プット/コール比率',
            '看跌/看涨比率',
        ],
        meaning:
            '풋옵션이 콜옵션의 몇 배인지예요. 1보다 크면 풋이, 작으면 콜이 더 많이 쌓여 있어요.',
        where: '미국 종목의 옵션 탭 위쪽 카드에 보여요.',
        how: '고른 만기의 풋 미결제약정 합계를 콜 미결제약정 합계로 나눠요.',
    },
    {
        title: '예상 변동폭',
        sourceKey: 'widgets.options.OptionsMetricsRow.impliedMove',
        aliases: [
            'implied move',
            'expected move',
            '予想変動幅',
            '预期波动幅度',
        ],
        meaning:
            '옵션 가격에 담긴, 만기까지 주가가 위아래로 움직일 폭이에요. 어느 방향인지는 말하지 않아요.',
        where: '미국 종목의 옵션 탭 위쪽 카드에 보여요.',
        how: '현재가에 가장 가까운 옵션의 내재변동성에, 만기까지 남은 기간을 1년에 견준 값의 제곱근을 곱해요.',
    },
    {
        title: '매수 추정',
        sourceKey: 'widgets.chart.VolumeChart.buy',
        aliases: [
            '매도 추정',
            'est. buying',
            'est. selling',
            '買い推定',
            '估算买盘',
        ],
        meaning:
            '한 봉의 거래량 가운데 매수 쪽으로 본 양이에요. 실제 체결 방향을 센 값이 아니라 추정이에요.',
        where: '종목 차트 아래 거래량 차트에 매도 추정과 나란히 보여요.',
        how: '종가가 그 봉의 저가와 고가 사이 어디에 있는지로 거래량을 나눠요. 고가에 가까울수록 매수 쪽이 커요.',
    },
    {
        title: '상세 분석',
        sourceKey: 'features.reasoning-toggle.a11y.featureLabel',
        aliases: ['추론 토글', 'detailed analysis', '詳細分析', '详细分析'],
        meaning:
            'AI가 답을 내기 전에 여러 단계로 더 깊이 따져 보게 하는 설정이에요. 시간이 조금 더 걸릴 수 있어요.',
        where: '종목 화면의 분석 설정에서 켜고 꺼요. 회원만 쓸 수 있어요.',
        how: '켜면 새로 만드는 AI 분석에 추론 기능을 쓰도록 요청해요. 지표 계산은 그대로예요.',
    },
];

/** 대소문자·유니코드 정규형·띄어쓰기 차이와 가격선 번호(`#1`)를 없앤다. */
function normalizeName(text: string): string {
    return text
        .normalize('NFC')
        .toLowerCase()
        .replace(/#\s*\d+/gu, '')
        .replace(/\s+/gu, '');
}

const TERM_BY_NAME: ReadonlyMap<string, GlossaryTerm> = new Map(
    PRODUCT_GLOSSARY.flatMap(term =>
        [term.title, ...term.aliases].map((name): [string, GlossaryTerm] => [
            normalizeName(name),
            term,
        ])
    )
);

/**
 * 이름이 정확히 같은(띄어쓰기·대소문자·`#1` 무시) 화면 용어. 부분 일치는 쓰지 않는다: "내재변동성"처럼 화면 용어를 품은 다른
 * 개념에 엉뚱한 설명을 주게 된다.
 */
export function findGlossaryTerm(query: string): GlossaryTerm | null {
    return TERM_BY_NAME.get(normalizeName(query)) ?? null;
}
