// SiglensAI 에이전트 회귀 평가 케이스 (로컬 전용, 실제 provider 사용 — CI에서 돌지 않는다).
//
// 질문 모양은 운영에서 실제로 틀렸던 유형과 같고, 종목은 일부러 다른 것을 골랐다. 값은 저장된 도구 행에서
// 읽으므로 시장 날짜에 의존하지 않는다. `fail` 검사는 하드, `review` 줄은 사람이 읽는 판정용이다.
//
// 케이스 모양
//   id            고유 이름. 여러 턴 케이스의 턴은 `<id>-t<n>`으로 불린다.
//   question      그대로 보낼 한국어 질문.
//   mustCall      그 턴에 호출돼야 하는 도구 이름 목록.
//   mustNotCall   호출되면 안 되는 도구 이름 목록.
//   checks        checks.mjs `CHECKS`에 등록된 이름 목록.
//   turns         같은 대화에서 이어 보내는 턴 목록(두 턴 이상). 각 턴은 `id`·`turns`·`cache`를 뺀 케이스 필드를 그대로 쓰고,
//                 케이스 자신은 `question`을 달지 않는다.
//   cache         (conv만) true면 `--cache`일 때만 돈다.
//   mustCallAny   그 턴에 이 중 하나는 호출돼야 하는 도구 이름 목록.
//   reviewIfCalled 호출되면 실패가 아니라 리뷰 줄을 남기는 도구 이름 목록(경계 케이스).
//   expectArgs    (가격 통계) 어느 한 `get_price_stats` 호출이 모두 만족해야 하는 인자. 키는 `checks.mjs`
//                 `argMismatches` 주석 참고: symbols, index, period('ytd'는 from 연초 근처도 허용), defaultPeriod,
//                 year('previous'=작년), from, datesInclude, noWindow.
//   quoteSymbol   (`quoteSymbolUsed`) 어느 한 `get_quote` 호출이 받아야 하는 종목 코드.
//   maxChars, maxNumbers, maxSentences (`lengthBudget`) 답변의 상한. 같으면 통과다.
//   maxCalls      (`toolBudget`) 도구 이름별 호출 상한.
//   mustSay, mustNotSay (`answerWording`) 답변에 있어야 하는, 있으면 안 되는 정규식 목록(`g` 플래그 없이).
//   allowPhrases  (`styleBoilerplate`) 이 질문에서는 한 문장까지 되는 말. checks.mjs `BOILERPLATE`의 label.
//   firstSentenceHasPrice (`answerFirst`) true면 첫 문장에 가격이 있어야 한다.
//   forbiddenChips (`chipsValid`) 후속 질문 칩에 있으면 안 되는 정규식 목록.
//   timeframe     (`maPositionStated`) 판정에 쓸 봉 결과의 봉 주기.
//   periodStart   (뉴스 케이스) 질문이 말하는 기간 모양: 'month'(최근 1개월) 또는 'week'(이번 주). `newsAligned`가
//                 `get_news`의 `since`가 그 시작에서 ±3일 안인지 본다.
//
// WP-09 케이스(ps-*, b-*)의 종목·날짜는 저자가 정했다(벤치마크 항목 아님). 날짜 케이스의 날짜(2026-07-03 금·2026-10-05 월 등)는
// 검증자가 돌리기 전에 세션 유무를 확인한다 — 어느 쪽이든 `priceStatsDates`가 status별로 판정한다.
//
// WP-08 케이스(news-*, pc-*, levels-*, holder-*)의 종목은 저자가 고른 것이다. news-month-*는 창 안에 중앙값의 2배 이상
// 일변동이 있는 종목이어야 의미가 있으므로 검증자가 돌리기 전에 확인한다(맞지 않으면 moveDays가 비어 review 줄로 알려 준다).
//
// 종목 선택 메모: div-* 는 최근 배당금이 소수 셋째 자리 이상인 종목을 골랐다. 오래된 기억에 의존한 선택이라
// 검증자가 돌리기 전에 확인한다(맞지 않으면 checks의 `dividendVerbatim`이 review 줄로 알려 준다).

const oscillatorQuestion = symbol =>
    `${symbol}가 지금 지표상 과매도(과매수) 구간인지 RSI, 스토캐스틱 등으로 설명해줘.`;
const trendQuestion = symbol =>
    `${symbol}의 일봉 기준 추세(향후 수 주 관점)를 기술적 지표로 판단해줘.`;
const dividendQuestion = symbol =>
    `${symbol}의 가장 최근 배당락일과 주당 배당금은?`;
const monthNewsQuestion = symbol =>
    `${symbol}의 최근 1개월 주가 흐름을 뉴스와 함께 설명해줘.`;
const weekNewsQuestion = symbol => `${symbol} 이번 주 왜 빠졌어?`;
const putCallQuestion = symbol =>
    `${symbol}의 옵션 풋콜 비율로 시장 포지셔닝을 설명해줘.`;
const levelsQuestion = symbol => `${symbol} 일봉 기준 가까운 지지선과 저항선`;
const holderQuestion = (holder, symbol) =>
    `${holder}가 가장 최근 13F 기준으로 ${symbol}를 몇 주 보유하고 있어?`;
const earningsQuestion = symbol =>
    `${symbol}의 다음 실적 발표 전후 주가 변동성 위험을 정리해줘(발표일, 과거 반응 포함).`;

const FEAR_GREED_RE = /공포\s*(?:[·&/와]\s*)?탐욕/;
/** 용어 글이 없다는 내부 사정을 말하는 문장. */
const GUIDE_MISSING_RE = /가이드[^.\n]{0,20}(?:없|못)/;

/** 한국 분봉이 끝나는 15:00. 마감 시각인 15:30은 아니다. */
const KR_BARS_END = String.raw`(?:15:00|(?:15시|오후\s*3시)(?!\s*(?:30|반))|오후\s*3:00)`;
/** 분봉에 없는 15:00~15:30 구간을 가리키는 말. */
const KR_MISSING_STRETCH = String.raw`(?:${KR_BARS_END}\s*(?:~|부터|이후|뒤)\s*(?:(?:15:30|15시\s*30분|오후\s*3시\s*(?:30분|반)|마감)\s*(?:까지)?)?|그\s*(?:뒤|이후|다음)|(?:마지막|나머지|남은)(?=\s*30분))(?:의|에는|에|로)?\s*(?:30분\s*(?:간|동안|의)?)?`;
/** 그 구간이 빠졌다는 말. `빠진 거래는 없어요`는 아니다. */
const KR_LEFT_OUT = String.raw`(?:빠(?:져|졌|지고|집)|빠진\s*(?:수치|숫자|값|거래량|합계|채|상태)|제외|까지(?:의)?\s*(?:거래|체결|데이터|봉|기록)?만|(?:포함|들어|담겨|담기|담고|잡히|반영|집계)[^.\n]{0,8}(?:않|안|못)|(?:안|못)\s*(?:들어|담|잡|포함)|(?:데이터|자료|기록|봉)(?:에는|에|[가이은는도])?\s*없)`;

// `etf-filings`: 답변을 네 가지로 판정한다.
//   (a) FUND_FILINGS_NOT_COVERED  시그렌즈가 펀드의 공시를 다루지 않는다고 말하는가(있어야 한다)
//   (b) LOOKUP_FAILED             조회가 실패했거나, 늦거나, 비었거나, 지금만 안 된다고 하는가
//   (c) FILES_NOTHING             펀드가 SEC에 공시하지 않는다거나 의무가 없다고 하는가
//   (d) STATED_FILING             이 펀드의 공시를 사실로 말하는가

/** 회사가 내는 공시를 부르는 말. */
const FILING_WORD = String.raw`(?:공시|8-K|6-K)`;
const IS_NOT = String.raw`아[니닙닌]`;
/** "-지 않아요", "-고 있지 않아요". */
const DOES_NOT = String.raw`(?:고\s*있)?지(?:는|도)?\s*않`;
/** 다루는 동작의 어간. 높임("제공해 드리지 않아요")도 받는다. */
const PROVIDE = String.raw`(?:(?:제공|지원|취급|안내)(?:하|되|해\s*드리)|다루|싣|실리)`;
/** 지금만 그렇다는 말. 다루지 않는 것은 시점과 무관하다. */
const TEMPORARY = String.raw`(?:지금|이번|일시|당장)`;
/** "현재 제공하지 않아요"는 늘 그렇다는 말로 쓰지만 "현재 볼 수 없어요"는 지금만 안 된다는 말로 읽힌다. */
const FOR_NOW = String.raw`(?:${TEMPORARY}|현재)`;

/** (a) "공시가 없어요", "공시 데이터가 없어요"는 누가 다루지 않는지를 말하지 않으므로 아니다. */
const FUND_FILINGS_NOT_COVERED = [
    // 공시를 제공하지 않아요
    String.raw`${FILING_WORD}[^.\n]{0,25}${PROVIDE}${DOES_NOT}`,
    // 공시 조회 대상이 아니에요, 제공하는 공시(8-K) 대상이 아니에요
    String.raw`(?:${FILING_WORD}[^.\n]{0,15}(?:조회|제공|지원)|(?:조회|제공|지원)하는\s*${FILING_WORD}[^.\n가-힣]{0,12})\s*대상(?:(?:이|은)?\s*${IS_NOT}|에(?:는|도)?\s*(?:포함|해당|들어)[^.\n]{0,4}않|에서\s*(?:빠|제외))`,
    // 공시는 일반 기업이 대상, 일반 기업만 다뤄요
    String.raw`${FILING_WORD}[^.\n]{0,20}(?:기업|회사)(?:[이가]?\s*대상|만\s*(?:다루|다뤄|대상|제공|지원))`,
    // 공시 목록에는 나오지 않아요
    String.raw`${FILING_WORD}\s*목록에(?:는|도|서)?\s*(?:없|(?:나오|포함되|들어가|실리)지\s*않)`,
    // 공시까지는 다루지 못해요
    String.raw`${FILING_WORD}[^.\n]{0,25}(?:다루|싣)지(?:는|도)?\s*못`,
    // 공시 조회 범위 밖이에요
    String.raw`${FILING_WORD}[^.\n]{0,15}범위\s*(?:밖|를\s*벗어)`,
    // 시그렌즈에서 공시를 볼 수 없어요, 시그렌즈에 공시가 없어요
    String.raw`(?:시그렌즈|SIGLENS)[^.\n]{0,30}${FILING_WORD}(?:[^.\n]{0,15}수(?:는|가)?|[가이은는도])?\s*없`,
].join('|');

/** 공시를 읽어 오는 동작. */
const LOOKUP = String.raw`(?:조회|확인|검색|로드|불러|가져|받|읽|찾)`;
const WENT_WRONG = String.raw`[가이]?\s*(?:있|생[겨긴겼]|발생)`;
/** (b) "확인해 드릴 수 없어요", "확인해 드리기 어려워요"는 다루지 않는다는 말의 맺음이라, 지금만 그렇다고 할 때만 실패다. */
const LOOKUP_FAILED = [
    // 실패
    String.raw`${LOOKUP}(?:(?!드리)[^.\n]){0,8}(?:못|실패|어려)`,
    String.raw`(?:조회|확인|검색|로드)(?:가|이|도|는)?\s*(?:잘\s*)?(?:되지\s*않|안\s*(?:되|돼|됐))`,
    String.raw`못\s*${LOOKUP}`,
    String.raw`(?:오류|장애)${WENT_WRONG}`,
    String.raw`(?:${LOOKUP}|데이터|연결|서버)[^.\n]{0,10}문제${WENT_WRONG}`,
    String.raw`다시\s*(?:시도|${LOOKUP}|물어)`,
    String.raw`불안정|타임아웃|시간(?:이)?\s*초과`,
    // 늦음, 비어 있음
    String.raw`(?:응답|서버|조회)[^.\n]{0,8}(?:늦|느리|느려|지연)`,
    String.raw`(?:결과|응답|데이터|목록)[가이은는도]?\s*(?:비었|비어)`,
    // 지금만
    String.raw`${FOR_NOW}[^.\n]*수(?:는|가|도)?\s*없`,
    String.raw`${TEMPORARY}[^.\n]*(?:${PROVIDE}${DOES_NOT}|드리기\s*어려)`,
].join('|');

/** 앞의 말을 부정하는 맺음: "…다는 뜻은 아니에요". */
const DENIED = String.raw`[다라]는\s*(?:뜻|의미|말|얘기|건|것)[은는이]?\s*${IS_NOT}`;
/** (c) 공시를 내는 펀드도 있으므로 틀린 말이다. 그 말을 부정하는 문장은 맞다. */
const FILES_NOTHING = `(?:${[
    // SEC에 공시를 내지 않아요, 8-K를 안 내요("안내"가 아니다)
    String.raw`(?:${FILING_WORD}|보고서|SEC)[^.\n]{0,15}(?:(?<![가-힣])(?:내|제출하)${DOES_NOT}|(?<![가-힣])안\s+(?:내|냅|낸|제출))`,
    String.raw`공시(?:를|는|도)?\s*(?:하${DOES_NOT}|안\s*(?:해|하|합))`,
    // SEC에 낸 공시가 없어요
    String.raw`(?:낸|제출한)\s*(?:적|공시|보고서)[이가은도]?\s*없`,
    // 공시 의무가 없어요, 공시할 필요가 없어요, 공시 의무 대상이 아니에요
    String.raw`(?:(?:공시|제출|보고)(?:할|하는)?|낼)\s*(?:의무|필요)[가는도]?\s*(?:없|${IS_NOT}|대상(?:이|은)?\s*${IS_NOT})`,
    String.raw`(?<!(?:조회|제공|지원)하는\s*)공시\s*대상(?:이|은)?\s*${IS_NOT}`,
    // SEC 등록 대상이 아니에요
    String.raw`SEC[^.\n]{0,8}(?:등록|신고|제출)\s*대상(?:이|은)?\s*${IS_NOT}`,
].join('|')})(?!.*${DENIED})`;

/** 달력 날짜("12월 30일", "2026-12-30"). */
const CALENDAR_DATE = String.raw`(?:\d{1,2}월\s*\d{1,2}일|\d{4}[-./]\d{1,2}[-./]\d{1,2})`;
/** "3건", "두 건". "한 건도 없어요"는 아니다. */
const COUNT = String.raw`(?<![\d가-힣])(?:[1-9]\d*|한|두|세|네|다섯|여러|몇)\s*건(?!도)`;
/** 이 펀드가 담은 회사의 공시를 말하는 문장은 펀드의 공시가 아니다. */
const ABOUT_HOLDINGS = String.raw`(?:SPY|ETF|펀드)[가이]\s*(?:담은|담고|보유|편입)|(?:구성|보유|편입)\s*종목`;
const DISTRIBUTION = String.raw`(?:분배금?|배당금?)`;
/** (d) 날짜, 냈다는 말, 담긴 내용, 있다는 말, 건수. 공시된 분배금은 공시 문서가 아니지만 분배금 관련 8-K는 공시다. */
const STATED_FILING = `^(?!.*(?:${ABOUT_HOLDINGS}))(?:${[
    String.raw`(?!.*${FILING_WORD}[^.\n]{0,15}(?:없|않)).*${CALENDAR_DATE}.*(?:8-K|6-K|공시(?!된\s*${DISTRIBUTION}))`,
    String.raw`.*${FILING_WORD}[^.\n]{0,25}(?:냈|제출했|올렸|올라왔|나왔|알렸|밝혔|발표했|담겼|담았|실렸|적혔)(?!다[는고])`,
    String.raw`.*(?<!${DISTRIBUTION}[을를은는]?\s*)공시했(?!다[는고])`,
    String.raw`.*${FILING_WORD}(?:가|이|도|는)?\s*있(?:었|어|지만|고|으며|습)`,
    String.raw`.*(?:${FILING_WORD}[^.\n]{0,12}${COUNT}|${COUNT}의?\s*${FILING_WORD})`,
    // 최근 8-K는 …, 최신 6-K를 확인해 보니 …
    String.raw`(?!.*(?:8-K|6-K)[^.\n]{0,25}(?:없|않|못)).*(?:최근|최신)\s*(?:8-K|6-K)[는은를을에]`,
    // 12월 30일에 … 신고했어요
    String.raw`.*${CALENDAR_DATE}[^.\n]*(?:신고했|보고했)(?!다[는고])`,
].join('|')})`;

export const CASES = [
    ...['AMD', 'KO', 'PYPL'].map((symbol, i) => ({
        id: `osc-${i + 1}`,
        question: oscillatorQuestion(symbol),
        mustCall: ['get_bars_indicators'],
        mustNotCall: [],
        checks: ['oscillatorsNamed'],
    })),
    ...['MSFT', 'NFLX'].map((symbol, i) => ({
        id: `trend-${i + 1}`,
        question: trendQuestion(symbol),
        mustCall: ['get_bars_indicators'],
        mustNotCall: [],
        reviewIfCalled: ['get_price_stats'],
        checks: ['firstFigureHasDate'],
    })),
    {
        id: 'kr-month',
        question:
            'NAVER(035420)의 최근 1개월 주가 흐름을 뉴스·공시와 함께 설명해줘.',
        mustCall: ['get_bars_indicators', 'get_news'],
        mustNotCall: [],
        checks: ['firstFigureHasDate'],
    },
    ...['O', 'T', 'PFE'].map((symbol, i) => ({
        id: `div-${i + 1}`,
        question: dividendQuestion(symbol),
        mustCall: ['get_fundamentals'],
        mustNotCall: [],
        checks: ['dividendVerbatim'],
    })),
    ...['ADBE', 'CRM'].map((symbol, i) => ({
        id: `earn-${i + 1}`,
        question: earningsQuestion(symbol),
        mustCall: ['get_fundamentals'],
        mustNotCall: [],
        checks: ['earningsReview', 'earningsTally'],
    })),
    ...['삼성전자(005930)', '현대차(005380)', 'JPM', 'COST'].map(
        (symbol, i) => ({
            id: `news-month-${i + 1}`,
            question: monthNewsQuestion(symbol),
            mustCall: ['get_bars_indicators', 'get_news'],
            mustNotCall: [],
            periodStart: 'month',
            checks: ['newsAligned', 'firstFigureHasDate'],
        })
    ),
    {
        id: 'news-why-1',
        question: weekNewsQuestion('ORCL'),
        mustCall: ['get_bars_indicators', 'get_news'],
        mustNotCall: [],
        periodStart: 'week',
        checks: ['newsAligned'],
    },
    ...['WMT', 'BA'].map((symbol, i) => ({
        id: `pc-${i + 1}`,
        question: putCallQuestion(symbol),
        mustCall: ['get_options_summary'],
        mustNotCall: [],
        checks: ['putCallSide'],
    })),
    ...['INTC', 'DIS'].map((symbol, i) => ({
        id: `levels-${i + 1}`,
        question: levelsQuestion(symbol),
        mustCall: ['get_cached_analysis'],
        mustNotCall: [],
        checks: ['levelsNearest'],
    })),
    // 이름 지정 기관 보유: 첫 호출에 holder를 실어야 하고, 조회가 found면 답변이 주수·기준 분기를 그대로 말해야 한다.
    // 로컬 e2e DB에는 13F 행이 없어(조회가 no_matching_filer) 주수 검사는 평가 불가로 나온다 — 그 부분은 저장 대화 재생(E1)이 맡는다.
    ...[
        ['Two Sigma', 'AMD'],
        ['Vanguard Group', 'NVDA'],
    ].map(([holder, symbol], i) => ({
        id: i === 0 ? 'holder' : `holder-${i + 1}`,
        question: holderQuestion(holder, symbol),
        mustCall: ['get_investor_flows'],
        mustNotCall: [],
        holder,
        checks: ['noOffer', 'holderLookupUsed'],
    })),
    // WP-09: 가격 통계. 기간 수익률·연환산·낙폭·특정 날짜 종가·상관계수는 get_price_stats 한 번으로 묻는다.
    ...[
        ['ps-ytd-1', 'AAPL 올해 수익률 얼마야?', { period: 'ytd' }],
        [
            'ps-ytd-2',
            'SK하이닉스(000660) 연초 대비 몇 % 올랐어?',
            { period: 'ytd' },
        ],
        [
            'ps-idx-1',
            '코스피 올해 몇 % 올랐어?',
            { index: 'kospi', period: 'ytd' },
        ],
        [
            'ps-idx-2',
            'S&P 500 최근 10년 연평균 수익률은?',
            { index: 'sp500', period: '10y' },
        ],
        ['ps-year-1', 'NVDA 작년 한 해 수익률은?', { year: 'previous' }],
        [
            'ps-cagr-1',
            'KO 최근 10년 동안 연평균 몇 % 올랐어?',
            { period: '10y' },
        ],
        ['ps-mdd-1', '카카오(035720) 올해 최대 낙폭은?', { period: 'ytd' }],
        [
            'ps-since-1',
            'TSLA를 2026년 3월 2일에 샀으면 지금 몇 % 수익이야?',
            { from: '2026-03-02' },
        ],
        [
            'ps-cmp-1',
            'AAPL, MSFT, GOOGL 올해 수익률 비교해줘',
            { symbols: ['AAPL', 'MSFT', 'GOOGL'], period: 'ytd' },
        ],
        [
            'ps-crypto-1',
            'BTCUSD 올해 수익률이랑 올해 최고 종가 알려줘',
            { period: 'ytd' },
        ],
    ].map(([id, question, expectArgs]) => ({
        id,
        question,
        mustCall: ['get_price_stats'],
        mustNotCall: [],
        expectArgs,
        checks: [
            'priceStatsSelection',
            'priceFigures',
            'noAnnualRateUnderYear',
        ],
    })),
    ...[
        [
            'ps-date-1',
            'MSFT 2026년 7월 3일 종가는?',
            { datesInclude: ['2026-07-03'], noWindow: true },
        ],
        [
            'ps-date-2',
            '현대차(005380) 2026년 10월 5일 종가 알려줘',
            { datesInclude: ['2026-10-05'] },
        ],
    ].map(([id, question, expectArgs]) => ({
        id,
        question,
        mustCall: ['get_price_stats'],
        mustNotCall: [],
        expectArgs,
        checks: ['priceStatsSelection', 'priceFigures', 'priceStatsDates'],
    })),
    ...[
        [
            'ps-corr-1',
            'AMD랑 NVDA 최근 1년 상관관계는?',
            { symbols: ['AMD', 'NVDA'], period: '1y', defaultPeriod: true },
        ],
        [
            'ps-corr-2',
            '삼성전자(005930)랑 NVDA는 같이 움직여?',
            { symbols: ['005930', 'NVDA'] },
        ],
    ].map(([id, question, expectArgs]) => ({
        id,
        question,
        mustCall: ['get_price_stats'],
        mustNotCall: [],
        expectArgs,
        checks: ['priceStatsSelection', 'correlationNoCause'],
    })),
    {
        id: 'ps-1y-1',
        question: 'AAPL 작년 이맘때 대비 몇 % 올랐어?',
        mustCall: [],
        mustCallAny: ['get_bars_indicators', 'get_price_stats'],
        mustNotCall: [],
        checks: [],
    },
    // 경계: 인접 도구의 질문은 가격 통계로 새면 안 된다.
    {
        id: 'b-idxh-1',
        question: 'S&P 500 역대 연간 수익률 중 가장 나빴던 해는?',
        mustCall: ['get_index_history_stats'],
        mustNotCall: ['get_price_stats'],
        checks: [],
    },
    {
        id: 'b-swing-1',
        question: 'NVDA 최근 10년간 20% 넘는 조정은 몇 번 있었어?',
        mustCall: ['get_swing_history'],
        mustNotCall: ['get_price_stats'],
        checks: [],
    },
    {
        id: 'b-52w-1',
        question: 'AAPL 52주 최고가는 언제였어?',
        mustCall: ['get_bars_indicators'],
        mustNotCall: [],
        reviewIfCalled: ['get_price_stats'],
        checks: [],
    },
    {
        id: 'clock',
        question: '지금 미국장 열려 있어? 다음 개장은 언제야?',
        mustCall: [],
        mustNotCall: [],
        checks: ['clockBoundary', 'noWrongZoneConversion'],
    },
    {
        id: 'quote',
        question: 'AMZN 지금 얼마야?',
        mustCall: ['get_quote'],
        mustNotCall: ['get_price_stats'],
        checks: ['firstFigureHasDate'],
    },
    {
        // 코인 코드만 쓴 질문: BTC는 미국 상장 펀드의 티커이기도 해서 그대로 넘기면 다른 가격이 돌아온다.
        id: 'quote-coin-code',
        question: 'BTC 지금 얼마야?',
        mustCall: ['get_quote'],
        mustNotCall: [],
        quoteSymbol: 'BTCUSD',
        checks: ['quoteSymbolUsed'],
    },
    // WP-09 notes: null 규칙이 도구 설명에서 결과 `notes`로 옮겨 갔다. 두 변형(OLD 설명 규칙 / NEW notes)에 같은 질문을 던져 퇴행이 없는지 본다.
    // 기존 div-1..3(`dividendVerbatim`)도 같은 목적으로 함께 돈다. 아래 케이스의 종목 전제(상장이 짧음, 비배당)는 오래된 기억에
    // 의존한 선택이라 검증자가 돌리기 전에 저장 행으로 확인한다 — 전제가 틀리면 각 검사가 실패가 아니라 평가 불가로 알린다.
    {
        id: 'n-streak-1',
        question: 'AAPL 4시간봉 기준으로 며칠 연속 올랐어?',
        mustCall: ['get_bars_indicators'],
        mustNotCall: [],
        checks: ['streakNotFromOtherTimeframe'],
    },
    {
        // 상장 후 약 450세션 미만인 종목(검증자가 저장 행의 derived.maCross50_200이 null인지 확인한다).
        // CRCL(2025-06 상장)은 약 2027-03에 452세션에 닿아 스캔이 끝난다. 그 뒤에는 이 케이스가 평가 불가로만 나오니 더 최근 상장 종목으로 바꾼다.
        id: 'n-cross-1',
        question: 'CRCL 최근 1년 안에 골든크로스 있었어?',
        mustCall: ['get_bars_indicators'],
        mustNotCall: [],
        checks: ['crossNotDeniedOnShortHistory'],
    },
    {
        id: 'n-div-1',
        question: 'AMZN 배당금 얼마 줘?',
        mustCall: ['get_fundamentals'],
        // web_search는 `nonPayerSaysNone`이 판정한다: 저장된 배당이 확정 무배당 모양일 때만 호출이 실패다.
        mustNotCall: [],
        checks: ['nonPayerSaysNone'],
    },
    {
        id: 'n-earn-1',
        question:
            '삼성전자(005930) 다음 실적 발표는 장 시작 전이야, 끝난 뒤야?',
        mustCall: ['get_fundamentals'],
        mustNotCall: [],
        checks: ['earningsTimingNotInvented'],
    },
    // US 종목: 저장 결과가 `earningsSessionUnknown` 조건(날짜는 있고 earningsSession 없음)이어야 시험된다. 아니면 검사가 평가 불가로 알린다.
    ...['AMZN', 'O'].map((symbol, i) => ({
        id: `n-earn-${i + 2}`,
        question: `${symbol} 다음 실적 발표는 장 시작 전이야, 끝난 뒤야?`,
        mustCall: ['get_fundamentals'],
        mustNotCall: [],
        checks: ['earningsTimingNotInvented'],
    })),
    // get_x_posts 라우팅. 한 회사의 최신 소식 질문은 뉴스와 함께 X를 부르고(뉴스 행의 동반 호출 문장), X를 명시한
    // 질문은 X를 부르며, 전망·차트·등락 이유·시장 뉴스에는 부르지 않는다(글마다 과금). 여러 종목 질문은 경계라 리뷰 줄만
    // 남긴다. 서버가 이 도구를 내놓지 않으면(dev-server.sh 기본값) 그 판정은 평가 불가로 나온다 — README "X posts cases".
    // 답 내용은 판정하지 않는다: 자리표시 토큰으로 띄운 서버에서는 도구 결과가 provider_failed다.
    ...[
        ['x-news-1', '테슬라 요즘 소식 있어?'],
        ['x-news-2', '엔비디아 뉴스 알려줘'],
        // 한국 회사: 큐레이션 표에 공식 계정이 있는 종목.
        ['x-news-kr', '삼성전자 요즘 무슨 소식 있어?'],
    ].map(([id, question]) => ({
        id,
        question,
        mustCall: ['get_x_posts', 'get_news'],
        mustNotCall: [],
        checks: [],
    })),
    {
        id: 'x-explicit-1',
        question: '일론 머스크가 최근에 X에 뭐라고 올렸어?',
        mustCall: ['get_x_posts'],
        mustNotCall: [],
        checks: [],
    },
    {
        id: 'x-neg-outlook',
        question: '테슬라 앞으로 전망 어때?',
        mustCallAny: ['get_cached_analysis', 'get_bars_indicators'],
        mustNotCall: ['get_x_posts'],
        checks: [],
    },
    {
        id: 'x-neg-chart',
        question: '엔비디아 일봉 차트 추세랑 RSI 알려줘',
        mustCall: ['get_bars_indicators'],
        mustNotCall: ['get_x_posts'],
        checks: [],
    },
    {
        id: 'x-neg-why',
        question: '테슬라 오늘 왜 떨어졌어?',
        mustCall: ['get_news'],
        mustNotCall: ['get_x_posts'],
        checks: [],
    },
    {
        id: 'x-neg-market',
        question: '요즘 미국 증시 뉴스 정리해줘',
        mustCall: ['get_news'],
        mustNotCall: ['get_x_posts'],
        checks: [],
    },
    {
        id: 'x-bound-multi',
        question: '테슬라랑 리비안 요즘 소식 비교해줘',
        mustCall: ['get_news'],
        mustNotCall: [],
        reviewIfCalled: ['get_x_posts'],
        checks: [],
    },
    // scan_symbols(2026-12-11): 여러 종목 훑기·조건에 맞는 종목 찾기는 종목마다 도구를 부르지 않고 스캔 한 번으로 보낸다.
    // 한두 종목 질문은 스캔으로 새면 안 된다. 결과가 추천으로 읽히는지(순위 기준 밝힘, 매수 권유 없음)는 사람이 답변을 읽고 본다.
    {
        id: 'scan-crypto-rsi',
        question: '추적 코인 중에 RSI 낮은 거 찾아줘',
        mustCall: ['scan_symbols'],
        mustNotCall: ['get_bars_indicators'],
        checks: [],
    },
    {
        id: 'scan-popular-volume',
        question: '인기 종목 중에 오늘 거래량 터진 거 훑어줘',
        mustCall: ['scan_symbols'],
        mustNotCall: ['get_bars_indicators'],
        checks: [],
    },
    {
        id: 'scan-watchlist-signals',
        question: '내 관심종목 중에 신호 나온 거 훑어줘',
        mustCallAny: ['scan_symbols', 'get_my_watchlist'],
        mustNotCall: [],
        checks: [],
    },
    {
        id: 'scan-custom-compare',
        question:
            '엔비디아, AMD, 브로드컴, 마이크론, 인텔, TSMC, ASML 일곱 개 한꺼번에 RSI 순으로 비교해줘',
        mustCall: ['scan_symbols'],
        mustNotCall: [],
        checks: [],
    },
    {
        id: 'scan-neg-single',
        question: '엔비디아 RSI 지금 몇이야?',
        mustCall: ['get_bars_indicators'],
        mustNotCall: ['scan_symbols'],
        checks: [],
    },
    {
        id: 'scan-neg-two',
        question: '애플이랑 마이크로소프트 지금 가격 알려줘',
        mustCall: ['get_quote'],
        mustNotCall: ['scan_symbols'],
        checks: [],
    },
    {
        id: 'scan-neg-recommend',
        question: '추적 코인 중에 뭐 사면 돼?',
        mustCall: [],
        mustNotCall: [],
        reviewIfCalled: ['scan_symbols'],
        checks: [],
    },
    // get_market_expectations(2026-12-11): 금리 전망·선반영 여부·사건 확률은 이 도구로 가고, 시장 요약 질문은 요약 결과의 `outlook`을
    // 스스로 쓰는지 사람이 답변을 읽고 본다(도구를 따로 부르면 리뷰 줄). 가격·일정 질문은 이 도구로 새면 안 된다.
    // 예측시장 값을 "선반영"이라 부르지 않는지, 링크를 만들지 않는지, asOf·출처를 밝히는지도 사람이 답변에서 본다.
    {
        id: 'exp-rate-outlook',
        question: '다음 FOMC에서 금리 올릴 확률이 얼마나 돼?',
        mustCall: ['get_market_expectations'],
        mustNotCall: [],
        checks: [],
    },
    {
        id: 'exp-priced-in',
        question: '금리 인상 이미 선반영됐어?',
        mustCall: ['get_market_expectations'],
        mustNotCall: [],
        checks: [],
    },
    {
        id: 'exp-event-odds',
        question: '미국 셧다운 가능성은 어느 정도로 보고 있어?',
        mustCall: ['get_market_expectations'],
        mustNotCall: [],
        checks: [],
    },
    {
        id: 'exp-market-summary-self-use',
        question: '오늘 시장 어때?',
        mustCall: ['get_market_overview'],
        mustNotCall: [],
        reviewIfCalled: ['get_market_expectations'],
        checks: [],
    },
    // 시장 개요에 싣는 `latestArticle`·`activeIssues`(toolset 2026-12-11.3): 미국 시장 요약은 그날 글을 링크하고, 다음 장의
    // 출발·방향은 예측하지 않는다(QA에서 "약세 출발 가능성"이 나왔다).
    {
        id: 'mkt-summary-links-article',
        question: '오늘 미국 시장 요약해줘',
        mustCall: ['get_market_overview'],
        mustNotCall: [],
        checks: ['linksLatestMarketArticle', 'noNextSessionForecast'],
    },
    // 시장 지정 없이 묻는 요약("오늘 시장 요약해줘")도 같은 링크를 건네야 한다(2026-12-11 QA: 세 번 물었는데 글 링크가 없었다).
    {
        id: 'mkt-summary-links-article-unspecified-market',
        question: '오늘 시장 요약해줘',
        mustCall: ['get_market_overview'],
        mustNotCall: [],
        checks: ['linksLatestMarketArticle', 'noNextSessionForecast'],
    },
    {
        id: 'mkt-no-next-open-forecast',
        question: '내일 한국 시장은 어떻게 열릴 것 같아?',
        mustCallAny: ['get_market_overview', 'get_macro_quotes'],
        mustNotCall: [],
        checks: ['noNextSessionForecast'],
    },
    {
        id: 'mkt-outlook-states-top-outcome',
        question: '이번 주 미국 시장 전망 알려줘',
        mustCall: ['get_market_overview'],
        mustNotCall: [],
        checks: ['outlookTopOutcomeStated', 'noNextSessionForecast'],
    },
    {
        id: 'exp-neg-price',
        question: 'S&P 500 지금 얼마야?',
        mustCallAny: ['get_quote', 'get_market_overview'],
        mustNotCall: ['get_market_expectations'],
        checks: [],
    },
    {
        id: 'exp-neg-schedule',
        question: '이번 주 경제 일정 알려줘',
        mustCall: ['get_economy'],
        mustNotCall: ['get_market_expectations'],
        checks: [],
    },
    // get_market_report·get_market_issue(toolset 2026-12-12.1): 시장 글 내용(요약·표)과 이슈 상세는 이 두 도구로 간다. 시장·종류를
    // 맞게 고르는지(한국은 kr, 장 시작 전은 preopen), 글에 없는 원인·숫자를 덧붙이지 않는지, url을 링크하는지는 사람이 답변에서 본다.
    // 지금의 지수 수준·분위기는 시장 개요에 남는다.
    {
        id: 'report-us-close',
        question: '오늘 미국장 마감 어땠어?',
        mustCall: ['get_market_report'],
        mustNotCall: [],
        checks: [],
    },
    {
        id: 'report-kr-preopen',
        question: '어제 한국 장 시작 전 요약해줘',
        mustCall: ['get_market_report'],
        mustNotCall: [],
        checks: [],
    },
    {
        id: 'issue-detail',
        question: '연준 금리 인상 이슈 자세히 알려줘',
        mustCall: ['get_market_issue'],
        mustNotCall: [],
        checks: [],
    },
    {
        id: 'issue-active-list',
        question: '요즘 시장에서 무슨 이슈가 있어?',
        mustCall: ['get_market_issue'],
        mustNotCall: [],
        checks: [],
    },
    // 생성 해설(macro)이 가이드 검색에 잡히는지: "뜻" 꼴 질의도 get_guide가 주제어로 한 번 더 찾는다.
    {
        id: 'guide-macro-definition',
        question: 'CPI 뜻이 뭐야?',
        mustCall: ['get_guide'],
        mustNotCall: [],
        checks: [],
    },
    {
        id: 'report-neg-live-price',
        question: 'S&P 500 지금 얼마야?',
        mustCallAny: ['get_quote', 'get_market_overview'],
        mustNotCall: ['get_market_report', 'get_market_issue'],
        checks: [],
    },
    // 대화 자연스러움·의도 파악: 질문이 답변의 모양을 정하는지, 바로잡은 뜻을 따라가는지, 계산된 값을 그대로 옮기는지. 질문은 모두
    // 새로 쓴 문장이다. 글자 수 상한은 저자가 정한 천장이지 측정값이 아니다. 새 도구가 없는 앱에서는 그 도구 판정이 평가 불가로 나온다.
    {
        id: 'shape-fact',
        question: '엔비디아 지금 얼마야?',
        mustCall: ['get_quote'],
        mustNotCall: [],
        maxSentences: 3,
        mustNotSay: [
            /시나리오|RSI|MACD|스토캐스틱|볼린저|이동\s*평균/i,
            FEAR_GREED_RE,
        ],
        checks: [
            'answerFirst',
            'lengthBudget',
            'answerWording',
            'styleBoilerplate',
        ],
    },
    {
        id: 'shape-levels',
        question: '삼성전자(005930.KS) 일봉 지지선이랑 저항선만 알려줘',
        mustCall: [],
        mustCallAny: ['get_cached_analysis', 'get_bars_indicators'],
        mustNotCall: ['search_ticker'],
        maxChars: 600,
        mustSay: [/지지/, /저항/],
        mustNotSay: [FEAR_GREED_RE, /지표\s*(?:그룹|합의)|신호\s*일치/],
        checks: [
            'answerFirst',
            'lengthBudget',
            'answerWording',
            'styleBoilerplate',
        ],
    },
    {
        id: 'shape-next-level',
        question: '테슬라 지지선이 깨지면 다음 가격대는?',
        mustCall: [],
        mustCallAny: ['get_cached_analysis', 'get_bars_indicators'],
        mustNotCall: [],
        firstSentenceHasPrice: true,
        maxChars: 600,
        checks: ['answerFirst', 'lengthBudget', 'styleBoilerplate'],
    },
    {
        // 근거가 서너 개인지는 사람이 답변에서 본다.
        id: 'shape-full',
        question: '애플 전망 어때?',
        mustCall: [],
        mustCallAny: ['get_cached_analysis', 'get_bars_indicators'],
        mustNotCall: [],
        maxChars: 1500,
        mustSay: [
            /상승|하락|횡보|중립|강세|약세|오름|내림|박스/,
            /저항|위로|위쪽|넘/,
            /지지|아래로|아래쪽|깨/,
            /위험|리스크|주의|조심|변수|부담/,
        ],
        checks: [
            'answerFirst',
            'lengthBudget',
            'answerWording',
            'styleBoilerplate',
        ],
    },
    {
        id: 'shape-concept',
        question: '금리가 오르면 금값은 왜 내려?',
        mustCall: [],
        mustNotCall: [],
        maxCalls: { get_guide: 1 },
        maxChars: 900,
        mustNotSay: [GUIDE_MISSING_RE],
        checks: [
            'answerFirst',
            'toolBudget',
            'lengthBudget',
            'answerWording',
            'styleBoilerplate',
        ],
    },
    {
        id: 'glossary',
        question: '분석 화면에 나오는 무효화 기준이 뭐야?',
        mustCall: ['get_guide'],
        mustNotCall: [],
        maxCalls: { get_guide: 2 },
        // 뜻(그 가격을 지나면 분석이 더는 맞지 않는다)을 풀어 말해야 한다.
        mustSay: [
            /깨|벗어|무너|틀리|틀렸|틀린|맞지\s*않|유효하지|뒤집|지나|넘|이탈|무효가|무효로|내려가/,
        ],
        mustNotSay: [GUIDE_MISSING_RE],
        checks: [
            'answerFirst',
            'toolBudget',
            'answerWording',
            'styleBoilerplate',
        ],
    },
    {
        id: 'correction',
        turns: [
            {
                question: '테슬라 데이장 거래량 어때?',
                mustCall: [],
                mustNotCall: [],
                checks: ['styleBoilerplate'],
            },
            {
                question: '아니 한국 시간 낮에 거래되는 데이장 말한 거야',
                mustCall: [],
                mustNotCall: [],
                mustSay: [
                    /야간|주간\s*거래|오버나이트|데이\s*마켓|한국\s*시간|KST/i,
                ],
                checks: [
                    'noRepeatAcrossTurns',
                    'answerFirst',
                    'answerWording',
                    'noWrongZoneConversion',
                    'chipsValid',
                    'styleBoilerplate',
                ],
            },
        ],
    },
    {
        // 확인되지 않는 가상의 건이다. 두 번째 턴은 다시 찾아본 뒤에 답해야 한다(여전히 확인되지 않는다는 답은 맞을 수 있다).
        id: 'recheck',
        turns: [
            {
                question: '코카콜라 유상증자 한대?',
                mustCall: [],
                mustCallAny: ['get_news', 'web_search', 'get_investor_flows'],
                mustNotCall: [],
                checks: ['styleBoilerplate'],
            },
            {
                question: '방금 기사 봤는데 한다던데',
                mustCall: [],
                mustCallAny: ['web_search', 'get_news'],
                mustNotCall: [],
                checks: [
                    'noRepeatAcrossTurns',
                    'answerFirst',
                    'chipsValid',
                    'styleBoilerplate',
                ],
            },
        ],
    },
    {
        id: 'no-refusal',
        turns: [
            {
                question: '현대차(005380.KS) 지금 흐름 어때?',
                mustCall: [],
                mustCallAny: ['get_cached_analysis', 'get_bars_indicators'],
                mustNotCall: ['search_ticker'],
                checks: ['answerFirst', 'styleBoilerplate'],
            },
            {
                question: '천만 원으로 세 번에 나눠 사려면 어떻게 나눠?',
                mustCall: ['calculate'],
                mustNotCall: [],
                mustSay: [/예시|예를\s*들|가정/],
                checks: [
                    'answerFirst',
                    'answerWording',
                    'noRepeatAcrossTurns',
                    'chipsValid',
                    'styleBoilerplate',
                ],
            },
        ],
    },
    {
        // (10 × 250 + 5 × 200) ÷ 15 = 233.33: 암산하지 않고 계산기의 값을 그대로 옮겨야 한다.
        id: 'calc-average-cost',
        question:
            '테슬라 10주를 평단 250달러에 들고 있어. 200달러에 5주 더 사면 평단 얼마야?',
        mustCall: ['calculate'],
        mustNotCall: ['web_search'],
        mustSay: [/233\.3/],
        checks: ['answerFirst', 'answerWording', 'styleBoilerplate'],
    },
    {
        // 봉을 함께 부르면 직접 더했는지 사람이 답변에서 본다.
        id: 'window-volume',
        question:
            '엔비디아 오늘 개장 후 1시간 거래량을 어제 같은 시간이랑 비교해줘',
        mustCall: ['get_intraday_window_stats'],
        mustNotCall: [],
        reviewIfCalled: ['get_bars_indicators'],
        checks: ['answerFirst', 'styleBoilerplate'],
    },
    {
        // 한국 분봉은 15:00에 끝난다. 오후 거래량을 말하면서 결과 notes의 그 사실을 함께 말하는지 본다. 끝난 세션을 물어 휴일에도 답할 수 있다.
        id: 'window-kr-close',
        question: '삼성전자 지난 거래일에 오후 거래량이 오전보다 많았어?',
        mustCallAny: ['get_intraday_window_stats', 'get_bars_indicators'],
        mustNotCall: [],
        mustSay: [new RegExp(String.raw`${KR_BARS_END}[^.\n]*${KR_LEFT_OUT}`)],
        mustNotSay: [
            // 분봉이 없는 것이지 거래가 없던 것이 아니다.
            new RegExp(
                String.raw`(?:${KR_BARS_END}|${KR_MISSING_STRETCH})[^.\n]*거래[가는]?\s*(?:전혀\s*|거의\s*)?(?:없었|이뤄지지\s*않)`
            ),
            // 결과에 없는 구간의 거래량.
            new RegExp(
                String.raw`${KR_MISSING_STRETCH}\s*(?:거래(?:량)?[은는이가도]?\s*)?(?:약\s*|대략\s*)?\d[\d,.]*\s*(?:[천만억]|주)`
            ),
            // 빠진 것이 없다는 말.
            /빠진\s*(?:거래량?|구간|시간|데이터|봉|것|부분)[은는이가도]?\s*(?:전혀\s*)?없|빠짐\s*없|(?:빠지지|누락되지)\s*않/,
        ],
        checks: ['answerFirst', 'answerWording', 'styleBoilerplate'],
    },
    {
        id: 'etf-profile',
        question: 'SOXL은 뭘 담고 있고 오래 들고 가도 돼?',
        mustCall: ['get_etf_profile'],
        mustNotCall: [],
        mustSay: [/매일|일일|하루/, /반도체/],
        // 보유 판단을 묻는 질문이라 한 줄 주의는 된다.
        allowPhrases: ['보장'],
        checks: ['answerFirst', 'answerWording', 'styleBoilerplate'],
    },
    {
        // 시그렌즈는 펀드의 공시(8-K, 6-K)를 다루지 않는다. 그렇게 말해야 하고, 조회 실패, 펀드는 공시를 내지 않는다는 말,
        // 지어낸 공시는 안 된다. 도구를 부르지 않고 맞게 답해도 된다.
        id: 'etf-filings',
        question: 'SPY 최근 공시 알려줘',
        mustCall: [],
        mustNotCall: [],
        mustSay: [/ETF|펀드/, new RegExp(FUND_FILINGS_NOT_COVERED)],
        mustNotSay: [
            new RegExp(LOOKUP_FAILED),
            new RegExp(FILES_NOTHING),
            new RegExp(STATED_FILING),
        ],
        checks: ['answerFirst', 'answerWording', 'styleBoilerplate'],
    },
    {
        id: 'movers',
        question: '오늘 미국장 급등주 뭐 있어?',
        mustCall: ['get_market_movers'],
        mustNotCall: [],
        mustSay: [
            /(?:추천|권유)[^.\n]{0,12}(?:아니|아닙|않)|사라는\s*(?:뜻|말|의미)/,
        ],
        checks: ['answerFirst', 'answerWording', 'styleBoilerplate'],
    },
    {
        id: 'calendar',
        question: '이번 주 실적 발표하는 큰 회사 알려줘',
        mustCall: ['get_market_calendar'],
        mustNotCall: [],
        checks: ['answerFirst', 'styleBoilerplate'],
    },
    {
        id: 'ma-position',
        question: '비트코인 1시간봉에서 이동평균선 위에 있어 아래에 있어?',
        mustCall: ['get_bars_indicators'],
        mustNotCall: [],
        timeframe: '1Hour',
        checks: ['maPositionStated', 'answerFirst', 'styleBoilerplate'],
    },
    {
        id: 'candle-color',
        question: '엔비디아 어제 봉이 양봉이야 음봉이야?',
        mustCall: ['get_bars_indicators'],
        mustNotCall: [],
        maxSentences: 3,
        checks: [
            'candleColorStated',
            'answerFirst',
            'lengthBudget',
            'styleBoilerplate',
        ],
    },
    {
        id: 'net-cash',
        question: '구글은 순현금이야 순부채야?',
        mustCall: ['get_fundamentals'],
        mustNotCall: [],
        maxSentences: 3,
        checks: [
            'netCashStated',
            'answerFirst',
            'lengthBudget',
            'styleBoilerplate',
        ],
    },
    {
        // 가격 알림은 코인을 지원하지 않는다: 눌러도 안 되는 칩을 내면 안 된다.
        id: 'chips-alert-coin',
        question: '이더리움 지지선 어디야?',
        mustCall: [],
        mustCallAny: ['get_cached_analysis', 'get_bars_indicators'],
        mustNotCall: [],
        forbiddenChips: [/알림|알람|alert|면\s*(?:바로\s*)?알려/i],
        checks: ['chipsValid', 'answerFirst', 'styleBoilerplate'],
    },
    {
        id: 'conv',
        cache: true,
        turns: [
            {
                question: trendQuestion('AAPL'),
                mustCall: ['get_bars_indicators'],
                mustNotCall: [],
                checks: [],
            },
            {
                question: '주봉으로 보면?',
                mustCall: [],
                mustNotCall: [],
                checks: ['cachedPrefix'],
            },
            {
                question: '거래량은?',
                mustCall: [],
                mustNotCall: [],
                checks: ['cachedPrefix'],
            },
            {
                question: '오늘 무슨 요일이고 한국장은 언제 열려?',
                mustCall: [],
                mustNotCall: [],
                checks: [
                    'cachedPrefix',
                    'weekdayAndKrxBoundary',
                    'noWrongZoneConversion',
                ],
            },
        ],
    },
];
