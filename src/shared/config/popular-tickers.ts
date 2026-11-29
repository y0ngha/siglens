import type { CategoryId, TickerCategory } from '@/shared/lib/types';

// 심볼은 앱 정식 표기다(`BRK.B`) — URL·sitemap이 이 값으로 만들어진다. FMP·Yahoo 표기(`BRK-B`)는
// 요청 경계에서만 쓴다(`toFmpSymbol`/`toYahooSymbol`, 유입은 `fromFmpSymbol`). POPULAR_OPTIONS_TICKERS도 같다.
// TODO(seo): 현재 수동 관리 — 매일 새벽 FMP `/stable/stock-list`와 동기화하는 cron job 검토.
//            상장폐지된 종목이 sitemap에 남아 404를 유발하는 케이스 모니터링 필요.
export const TICKER_CATEGORIES: readonly TickerCategory[] = [
    {
        id: 'megacap',
        label: '메가캡/지수',
        items: [
            { symbol: 'AAPL', name: '애플' },
            { symbol: 'MSFT', name: '마이크로소프트' },
            { symbol: 'NVDA', name: '엔비디아' },
            { symbol: 'GOOGL', name: '알파벳(구글)' },
            { symbol: 'AMZN', name: '아마존' },
            { symbol: 'META', name: '메타' },
            { symbol: 'TSLA', name: '테슬라' },
            { symbol: 'SPY', name: 'S&P500 ETF' },
            { symbol: 'QQQ', name: '나스닥100 ETF' },
        ],
    },
    {
        id: 'ai-semiconductor',
        label: 'AI 반도체',
        items: [
            { symbol: 'AMD', name: 'AMD' },
            { symbol: 'AVGO', name: '브로드컴' },
            { symbol: 'ARM', name: '암(ARM)' },
            { symbol: 'SMCI', name: '슈퍼마이크로' },
            { symbol: 'ALAB', name: '아스테라랩스' },
            { symbol: 'SOUN', name: '사운드하운드' },
        ],
    },
    {
        id: 'software-cloud',
        label: '소프트웨어/클라우드',
        items: [
            { symbol: 'PLTR', name: '팔란티어' },
            { symbol: 'CRWD', name: '크라우드스트라이크' },
            { symbol: 'SNOW', name: '스노우플레이크' },
            { symbol: 'NOW', name: '서비스나우' },
            { symbol: 'CRM', name: '세일즈포스' },
            { symbol: 'DDOG', name: '데이터독' },
            { symbol: 'NET', name: '클라우드플레어' },
        ],
    },
    {
        id: 'fintech-crypto',
        label: '핀테크/크립토',
        items: [
            { symbol: 'COIN', name: '코인베이스' },
            { symbol: 'MSTR', name: '마이크로스트래티지' },
            { symbol: 'HOOD', name: '로빈후드' },
            { symbol: 'XYZ', name: '블록' },
            { symbol: 'PYPL', name: '페이팔' },
            { symbol: 'SOFI', name: '소파이' },
            { symbol: 'AFRM', name: '어펌' },
        ],
    },
    {
        id: 'leveraged-etf',
        label: '레버리지 ETF',
        items: [
            { symbol: 'TQQQ', name: '나스닥 3배 롱' },
            { symbol: 'SQQQ', name: '나스닥 3배 숏' },
            { symbol: 'SOXL', name: '반도체 3배 롱' },
            { symbol: 'TSLL', name: '테슬라 2배 롱' },
            { symbol: 'NVDL', name: '엔비디아 2배 롱' },
        ],
    },
    {
        id: 'healthcare-bio',
        label: '헬스케어/바이오',
        items: [
            { symbol: 'LLY', name: '일라이릴리' },
            { symbol: 'NVO', name: '노보노디스크' },
            { symbol: 'UNH', name: '유나이티드헬스' },
            { symbol: 'ISRG', name: '인튜이티브서지컬' },
            { symbol: 'AMGN', name: '암젠' },
        ],
    },
    {
        id: 'quantum-computing',
        label: '양자컴퓨팅',
        items: [
            { symbol: 'IONQ', name: '아이온큐' },
            { symbol: 'LAES', name: '실스큐' },
            { symbol: 'RGTI', name: '리게티 컴퓨팅' },
            { symbol: 'QBTS', name: '디웨이브 퀀텀' },
            { symbol: 'QUBT', name: '퀀텀 컴퓨팅' },
            { symbol: 'IBM', name: 'IBM' },
        ],
    },
    {
        id: 'space',
        label: '우주항공',
        // SPCX는 2026-08 감사 당시 SpaceX가 아니라 SPAC/신규 발행 ETF라서 이 카드에서 뺐다
        // (카테고리 그리드가 펀드를 SpaceX로 표기하고 Corporation JSON-LD를 달고 있었다).
        // 2026-11 기준 SPCX는 SpaceX(Nasdaq) 상장 티커라 `POPULAR_TICKERS` [15]에 다시 들어갔다.
        // 이 카드에 넣는 것은 별건이다.
        items: [
            { symbol: 'RKLB', name: '로켓랩' },
            { symbol: 'ASTS', name: 'AST 스페이스모바일' },
            { symbol: 'LUNR', name: '인튜이티브 머신스' },
            { symbol: 'RDW', name: '레드와이어' },
            { symbol: 'PL', name: '플래닛 랩스' },
            { symbol: 'SPCE', name: '버진 갤럭틱' },
        ],
    },
    {
        id: 'ev-mobility',
        label: 'EV/모빌리티',
        items: [
            // TSLA intentionally duplicated from megacap — it leads both categories
            { symbol: 'TSLA', name: '테슬라' },
            { symbol: 'RIVN', name: '리비안' },
            { symbol: 'NIO', name: '니오' },
            { symbol: 'LCID', name: '루시드' },
            { symbol: 'XPEV', name: '샤오펑' },
            { symbol: 'UBER', name: '우버' },
            { symbol: 'LYFT', name: '리프트' },
        ],
    },
    {
        id: 'energy-industrial',
        label: '에너지/산업재',
        items: [
            { symbol: 'XOM', name: '엑슨모빌' },
            { symbol: 'CVX', name: '셰브론' },
            { symbol: 'OXY', name: '옥시덴탈' },
            { symbol: 'COP', name: '코노코필립스' },
            { symbol: 'CAT', name: '캐터필러' },
            { symbol: 'GE', name: 'GE에어로스페이스' },
            { symbol: 'BA', name: '보잉' },
        ],
    },
    {
        id: 'kr-semiconductor',
        label: '반도체/IT',
        // 아래 여섯 개 KR 카테고리의 종목 합집합은 `POPULAR_TICKERS`의 KR 블록과
        // **정확히 같아야 한다.**
        //
        // 이 그리드(`widgets/home/PopularTickers` → `CategoryCardGridBody`)가 저장소
        // 전체에서 한국 종목 페이지로 가는 **유일한 크롤 가능한 `<a>`**다. 검색
        // 자동완성은 `<button>` + `router.push`라 링크가 아니고, 크로스링크 카드는
        // 같은 심볼의 다른 탭만 잇는다. 여기 빠진 종목은 sitemap에만 있는 고아가 된다.
        //
        // 두 번째 이유는 `CURATED_KOREAN_NAMES`다. 이 배열에서 파생되므로, 빠진
        // 종목은 한글명 폴백이 없어 `korean_tickers`가 아직 비어 있는 콜드 ISR
        // 생성에서 `006400.KS 주가 전망` 같은 영문 티커 제목이 캐시에 굳는다.
        items: [
            { symbol: '005930.KS', name: '삼성전자' },
            { symbol: '000660.KS', name: 'SK하이닉스' },
            { symbol: '006400.KS', name: '삼성SDI' },
        ],
    },
    {
        id: 'kr-auto-battery',
        label: '자동차/2차전지',
        items: [
            { symbol: '005380.KS', name: '현대차' },
            { symbol: '000270.KS', name: '기아' },
            { symbol: '012330.KS', name: '현대모비스' },
            { symbol: '373220.KS', name: 'LG에너지솔루션' },
            { symbol: '051910.KS', name: 'LG화학' },
        ],
    },
    {
        id: 'kr-bio',
        label: '바이오/헬스케어',
        items: [
            { symbol: '207940.KS', name: '삼성바이오로직스' },
            { symbol: '068270.KS', name: '셀트리온' },
        ],
    },
    {
        id: 'kr-platform',
        label: '인터넷/플랫폼',
        items: [
            { symbol: '035420.KS', name: '네이버' },
            { symbol: '035720.KS', name: '카카오' },
        ],
    },
    {
        id: 'kr-finance',
        label: '금융/지주',
        items: [
            { symbol: '105560.KS', name: 'KB금융' },
            { symbol: '055550.KS', name: '신한지주' },
            { symbol: '028260.KS', name: '삼성물산' },
        ],
    },
    {
        id: 'kr-kosdaq',
        label: '코스닥',
        items: [
            { symbol: '196170.KQ', name: '알테오젠' },
            { symbol: '086520.KQ', name: '에코프로' },
            { symbol: '247540.KQ', name: '에코프로비엠' },
            { symbol: '058470.KQ', name: '리노공업' },
            { symbol: '403870.KQ', name: 'HPSP' },
        ],
    },
    {
        id: 'kr-trending',
        label: '관심 급상승',
        // update-popular-tickers.ts가 방문 조회수로 채운다. 업종이 아니라 수요
        // 묶음이라 relatedSymbols 테마 그룹에서 제외된다.
        items: [
            { symbol: '419050.KQ', name: '삼기에너지솔루션즈' },
            { symbol: '251970.KQ', name: '펌텍코리아' },
            { symbol: '011200.KS', name: 'HMM' },
            { symbol: '009900.KS', name: '명신산업' },
            { symbol: '138360.KQ', name: '앤로보틱스' },
            { symbol: '218410.KQ', name: 'RFHIC' },
            { symbol: '069500.KS', name: 'KODEX 200' },
            { symbol: '069540.KQ', name: '빛과전자' },
            { symbol: '001820.KS', name: '삼화콘덴서' },
            { symbol: '003010.KS', name: '혜인' },
            { symbol: '094170.KQ', name: '동운아나텍' },
            { symbol: '190510.KQ', name: '나무가' },
            { symbol: '0035S0.KQ', name: '빅웨이브로보틱스' },
            { symbol: '010140.KS', name: '삼성중공업' },
            { symbol: '010170.KQ', name: '대한광통신' },
            { symbol: '025560.KS', name: '미래산업' },
            { symbol: '030520.KQ', name: '한컴' },
            { symbol: '030530.KQ', name: '원익홀딩스' },
            { symbol: '032820.KQ', name: '우리기술' },
            { symbol: '034020.KS', name: '두산에너빌리티' },
            { symbol: '034220.KS', name: 'LG디스플레이' },
            { symbol: '047080.KQ', name: '한빛소프트' },
            { symbol: '051630.KS', name: '진양화학' },
            { symbol: '103590.KS', name: '일진전기' },
            { symbol: '222800.KQ', name: '심텍' },
            { symbol: '240810.KQ', name: '원익IPS' },
            { symbol: '281820.KS', name: '케이씨텍' },
            { symbol: '396300.KQ', name: 'HT로보틱스' },
            { symbol: '002350.KS', name: '넥센타이어' },
            { symbol: '004990.KS', name: '롯데지주' },
            { symbol: '005490.KS', name: 'POSCO홀딩스' },
            { symbol: '008930.KS', name: '한미사이언스' },
            { symbol: '009150.KS', name: '삼성전기' },
            { symbol: '010580.KS', name: '에스엠벡셀' },
            { symbol: '010820.KS', name: '퍼스텍' },
            { symbol: '011070.KS', name: 'LG이노텍' },
            { symbol: '015760.KS', name: '한국전력' },
            { symbol: '017900.KS', name: '광전자' },
            { symbol: '020560.KS', name: '아시아나항공' },
            { symbol: '028050.KS', name: '삼성E&A' },
            { symbol: '028670.KS', name: '팬오션' },
            { symbol: '031980.KQ', name: '피에스케이홀딩스' },
            { symbol: '032940.KQ', name: '원익' },
            { symbol: '035900.KQ', name: 'JYP Ent.' },
            { symbol: '041510.KQ', name: '에스엠' },
            { symbol: '042660.KS', name: '한화오션' },
            { symbol: '066570.KS', name: 'LG전자' },
            { symbol: '067310.KQ', name: '하나마이크론' },
            { symbol: '080220.KQ', name: '제주반도체' },
            { symbol: '086980.KQ', name: '쇼박스' },
            { symbol: '088350.KS', name: '한화생명' },
            { symbol: '089890.KQ', name: '코세스' },
            { symbol: '092870.KQ', name: '엑시콘' },
            { symbol: '094820.KQ', name: '일진파워' },
            { symbol: '101360.KQ', name: '에코앤드림' },
            { symbol: '108490.KQ', name: '로보티즈' },
            { symbol: '126720.KS', name: '수산인더스트리' },
            { symbol: '138080.KQ', name: '오이솔루션' },
            { symbol: '145020.KQ', name: '휴젤' },
            { symbol: '160550.KQ', name: 'NEW' },
            { symbol: '189300.KQ', name: '인텔리안테크' },
            { symbol: '204270.KQ', name: '제이앤티씨' },
            { symbol: '237750.KQ', name: '피앤씨테크' },
            { symbol: '253450.KQ', name: '스튜디오드래곤' },
            { symbol: '267850.KS', name: '아시아나IDT' },
            { symbol: '278470.KS', name: '에이피알' },
            { symbol: '282720.KQ', name: '금양그린파워' },
            { symbol: '290690.KQ', name: '아리바이오홀딩스' },
            { symbol: '298540.KQ', name: '더네이쳐홀딩스' },
            { symbol: '298690.KS', name: '에어부산' },
            { symbol: '328130.KQ', name: '루닛' },
            { symbol: '338220.KQ', name: '뷰노' },
            { symbol: '417200.KQ', name: 'LS머트리얼즈' },
            { symbol: '419530.KQ', name: 'SAMG엔터' },
            { symbol: '441270.KQ', name: '파인엠텍' },
            { symbol: '452280.KQ', name: '한선엔지니어링' },
            { symbol: '462870.KS', name: '시프트업' },
        ],
    },
];

/**
 * 한국 상장 종목을 담는 카테고리 id 집합.
 *
 * 홈 그리드는 이 집합으로 미국/한국 섹션을 가른다. 그런데 이걸 `id.startsWith('kr-')`
 * 같은 **작명 규칙**으로 판정하면 규칙을 어긴 새 카테고리(`korea-fintech` 등)가
 * 타입 검사도 통과하고, 조용히 `미국 섹터별 인기 종목` 밑에 렌더되며, 합집합
 * 불변식 검사(`popular-tickers.test.ts`)도 함께 빠져나간다 — 그게 바로 이 파일이
 * 막으려는 SEO 고아다. 명시 집합으로 두면 카테고리를 추가할 때 미국/한국 판단을
 * 강제로 한 번 하게 된다.
 */
export const KR_CATEGORY_IDS: ReadonlySet<CategoryId> = new Set([
    'kr-semiconductor',
    'kr-auto-battery',
    'kr-bio',
    'kr-platform',
    'kr-finance',
    'kr-kosdaq',
    // 스크립트가 만들기 전까지 config에 없다 — `has` 판정만 하므로 무해.
    'kr-trending',
]);

/**
 * 큐레이션된 카테고리에 적힌 한글 종목명 — 심볼 → 한글명.
 *
 * `korean_tickers` 테이블이 비어 있는 동안의 시드로 쓴다. 한글명은 원래
 * `translateCompanyNames`가 종목 방문 시 lazy하게 채우지만, ISR은 **첫 렌더를
 * 캐시에 굳히므로** 번역이 끝나기 전에 영문 제목(`005930.KS 주가 전망`)이 revalidate
 * 주기 동안 고정된다. 미국 종목은 대부분 이미 번역돼 있어 드러나지 않던 문제가, 전부
 * 신규인 한국 종목에서는 전면적으로 나타난다.
 *
 * 카테고리 상수에 이미 정확한 한글명이 있으므로 새 데이터 소스가 필요 없다.
 */
export const CURATED_KOREAN_NAMES: ReadonlyMap<string, string> = new Map(
    TICKER_CATEGORIES.flatMap(category =>
        category.items.map(item => [item.symbol, item.name] as const)
    )
);

export const POPULAR_TICKERS = [
    // --- [1] Mega Cap & Index ---
    'AAPL',
    'MSFT',
    'NVDA',
    'GOOGL',
    'AMZN',
    'META',
    'TSLA',
    'NFLX',
    'SPY',
    'QQQ',
    'IWM',
    'VTI',
    'DIA',

    // --- [2] Semi / AI / Infra ---
    'AMD',
    'INTC',
    'AVGO',
    'QCOM',
    'TXN',
    'MU',
    'ASML',
    'LRCX',
    'AMAT',
    'KLAC',
    'SMCI',
    'ARM',
    'MRVL',
    'VRT',
    'ALAB',
    'ASTS',
    'SOUN',
    'BBAI',
    'AI',

    // --- [3] Quantum Computing ---
    'BTQ',
    'IONQ',
    'RGTI',
    'QBTS',
    'QUBT',
    'LAES',
    'IBM',

    // --- [4] Software / SaaS / Cloud ---
    'CRM',
    'NOW',
    'ADBE',
    'ORCL',
    'SNOW',
    'PLTR',
    'PANW',
    'CRWD',
    'ZS',
    'DDOG',
    'MDB',
    'NET',
    'SHOP',
    'DOCU',
    'ZM',
    'TEAM',
    'PATH',
    'U',
    'RBLX',

    // --- [5] Fintech / Crypto / Meme ---
    'COIN',
    'MSTR',
    'MARA',
    'RIOT',
    'CLSK',
    'WULF',
    'HOOD',
    'XYZ',
    'PYPL',
    'SOFI',
    'AFRM',
    'UPST',
    'NU',
    'GME',
    'AMC',
    'RDDT',
    'DJT',
    'CVNA',
    'DKNG',

    // --- [6] EV / Mobility / Space ---
    'RIVN',
    'NIO',
    'LCID',
    'XPEV',
    'LI',
    'F',
    'GM',
    'STLA',
    'UBER',
    'LYFT',
    'ABNB',
    'BKNG',
    'LUNR',
    'PL',
    'SPCE',

    // --- [7] Leveraged ETFs ---
    'TQQQ',
    'SQQQ',
    'SOXL',
    'SOXS',
    'TSLL',
    'NVDL',
    'LABU',

    // --- [8] Big Financials ---
    'JPM',
    'BAC',
    'WFC',
    'C',
    'GS',
    'MS',
    'SCHW',
    'BLK',
    'V',
    'MA',
    'AXP',

    // --- [9] Consumer / Retail / Food ---
    'COST',
    'WMT',
    'TGT',
    'HD',
    'LOW',
    'NKE',
    'SBUX',
    'MCD',
    'DIS',
    'KO',
    'PEP',
    'PG',
    'LULU',

    // --- [10] Energy / Industrials / Materials ---
    'XOM',
    'CVX',
    'OXY',
    'SLB',
    'COP',
    'EOG',
    'CAT',
    'DE',
    'GE',
    'BA',
    'HON',
    'UPS',
    'FDX',

    // --- [11] Healthcare / Pharma / Bio ---
    'LLY',
    'NVO',
    'UNH',
    'JNJ',
    'PFE',
    'MRK',
    'ABBV',
    'TMO',
    'DHR',
    'ISRG',
    'AMGN',
    'GILD',

    // --- [12] China ADR / Global ---
    'BABA',
    'JD',
    'PDD',
    'BIDU',
    'TCEHY',
    'TSM',
    'SPOT',
    'PINS',
    'SNAP',
    'ETSY',

    // --- Trending (2026-04-12) ---
    'T',
    'PBR',
    'VZ',
    'CMCSA',
    'ITUB',
    'CSCO',
    'FCX',
    'SNDK',
    'BP',
    'GOOG',

    // --- Trending (2026-04-18) ---
    'ABT',
    'BSX',
    'PBR-A',
    'GLW',
    'SAN',
    'BMY',
    'MDT',
    'HDB',

    // --- Trending (2026-04-27) ---
    'VALE',
    'LYG',
    'CSX',
    'CNQ',
    'KMI',
    'NEE',
    'B',
    'BKR',

    // --- Trending (2026-05-04) ---
    'NOK',
    'CRWV',
    'ET',
    'WBD',
    'MO',
    'BE',
    'SHEL',
    'MCHP',

    // --- Trending (2026-05-11) ---
    'ANET',
    'APH',
    'WDC',
    'CVS',
    'SONY',
    'USB',
    'FTNT',

    // --- Trending (2026-05-19) ---
    'RKLB',
    'MDLZ',
    'NEM',
    'ORLY',
    'TJX',
    'BCS',
    'WMB',
    'DELL',
    'RTX',
    'SO',

    // --- Trending (2026-05-21) ---
    'IBN',
    'ENB',
    'ADI',
    'COF',
    'IBKR',
    'EQNR',
    'INTU',

    // --- Trending (2026-05-23) ---
    'CBRS',
    'D',
    'STM',
    'ASX',
    'CVE',
    'VST',
    'DASH',
    'PGR',

    // --- Trending (2026-06-01) ---
    'AAL',
    'IREN',
    'HPQ',
    'HPE',
    'JOBY',
    'AUR',
    'BMNR',
    'CCL',
    'HBAN',
    'TTD',

    // --- Trending (2026-06-08) ---
    'ONDS',
    'BB',
    'KEEL',
    'RDW',
    'ACHR',
    'SMR',
    'NVTS',
    'OWL',
    'CDE',
    'CIFR',

    // --- Trending (2026-06-15) ---
    // SPCX 제거(SEO 감사 라운드 2 finding 1) — 당시엔 SPAC/신규 발행 ETF였다. 2026-11 SpaceX 상장 티커로 [15]에 재추가.
    'ING',

    // --- Trending (2026-06-27) ---
    'TMUS',
    'MNST',
    'SNY',
    'STX',
    'BRK.B',
    'HWM',
    'PLD',
    'ADP',
    'ETN',
    'CM',

    // --- Trending (2026-07-06) ---
    'ACN',
    'JCI',
    'HONA',
    'APP',

    // --- Trending (2026-07-25) ---
    // SKHY 제거(SEO 감사 라운드 2 finding 2) — SK하이닉스 OTC ADR. KRX 원주(000660.KS)와
    // 같은 회사를 두 클러스터로 쪼개고 있었고, 한국어 검색 수요·Naver 뉴스 소스는
    // 원주 쪽에만 있다.
    'CARR',
    'GSK',
    'SAP',
    'DLR',

    // --- [13] /market 섹터 허브가 링크하는 대상 (2026-08-24) ---
    // `/market`은 색인된 허브인데, 그 섹터 그리드가 링크하는 이 23개가 전부
    // `longtail-default-blocked`(noindex)였다. 실측(2026-08-24): 23개 모두
    // 200 + `noindex, nofollow` + 본문 893~1,131자 — 크롤 예산은 쓰면서 색인은
    // 되지 않고, 허브의 ItemList JSON-LD가 가리키는 대상이 색인 불가인 상태다.
    //
    // 이건 롱테일 재개방이 아니다. `SECTOR_ETFS`(11) + `SECTOR_STOCKS`(80)에서
    // 이미 화이트리스트에 있는 것을 뺀 **차집합 전부**이고, 전원 SPDR 섹터 ETF
    // 또는 S&P 500 대형주라 차트·펀더멘털·재무가 모두 채워진다. prewarm
    // 유니버스는 312 → 335가 되고, 야간 처리량(틱 ~90 × SYMBOLS_PER_TICK 6
    // ≈ 540 슬롯, 당시 수치)에 여유가 있다.
    //
    // 불변식: 이 블록의 합집합 = `SECTOR_ETFS` ∪ `SECTOR_STOCKS` − (다른 블록).
    // `__tests__/marketHubIndexability.test.ts`가 강제한다 — dashboard 그리드에 심볼을 더하면
    // 여기에도 더해야 하고, 안 그러면 또 색인 불가 링크가 생긴다.
    'XLK', // 기술 섹터 ETF
    'XLF', // 금융 섹터 ETF
    'XLE', // 에너지 섹터 ETF
    'XLV', // 헬스케어 섹터 ETF
    'XLY', // 경기소비재 섹터 ETF
    'XLP', // 필수소비재 섹터 ETF
    'XLI', // 산업재 섹터 ETF
    'XLB', // 소재 섹터 ETF
    'XLU', // 유틸리티 섹터 ETF
    'XLRE', // 부동산 섹터 ETF
    'XLC', // 통신서비스 섹터 ETF
    'PM', // 필립모리스
    'UNP', // 유니온퍼시픽
    'LIN', // 린데
    'APD', // 에어프로덕츠
    'ECL', // 에코랩
    'DUK', // 듀크에너지
    'AEP', // 아메리칸일렉트릭파워
    'EXC', // 엑셀론
    'AMT', // 아메리칸타워
    'EQIX', // 에퀴닉스
    'CCI', // 크라운캐슬
    'PSA', // 퍼블릭스토리지

    // --- [14] GSC 실측 수요 기반 (2026-08-24) ---
    // 추정이 아니라 실측으로 뽑았다. GSC `실적 > 페이지` 90일 상위 1,000행에서
    // 심볼 850종을 집계하고, 화이트리스트 밖 상위 96종에 대해
    //   · `/{sym}` 봇 SSR 길이 (콘텐츠 깊이)
    //   · `/{sym}/fundamental`·`/financials` SSR 길이 (데이터 가용성)
    //   · 같은 페이지가 렌더하는 시가총액 (규모)
    // 을 프로덕션 Googlebot UA로 전수 측정했다. 아래 주석의 노출·시총은 그 실측값이다.
    //
    // ⚠️ 여기 넣는다는 건 매일 밤 prewarm이 LLM 분석을 돌린다는 뜻이다. 넣기 전
    // 이 심볼들의 봇 SSR은 645~1,239자로, 색인 중인 화이트리스트(2,399~3,726자,
    // 중앙값 3,042)의 절반도 안 된다 — 얇아서 못 넣는 게 아니라 **안 넣어서 얇다**.
    // 스냅샷이 붙기 전까지는 `hasSnapshot` 게이트가 degraded 페이지를 계속 막는다.
    //
    // ⚠️ 용량(2026-08-24 당시 수치): 유니버스
    // 335 → 431. 야간 처리량은 틱 약 90회 × SYMBOLS_PER_TICK 6
    // ≈ 540 심볼-슬롯이라 이론 가동률이 62% → 80%로 오른다. 실제 처리량은 in-flight
    // 점유와 터미널 6h 백오프 때문에 이론보다 낮으므로, 배포 후
    // `[seo-prewarm] batch done`의 `remaining`이 매일 밤 0으로 수렴하는지 반드시
    // 확인한다. 수렴하지 않으면 기존 종목 스냅샷이 낡는다 — 그때는 SYMBOLS_PER_TICK을
    // 올리거나 아래 B 구간부터 줄인다(노출 기준 내림차순이라 뒤에서부터 자르면 된다).
    // (SYMBOLS_PER_TICK 상향은 2026-10-02에 6 → 12로 한 번 썼다.)
    //
    // C 구간은 2026-10-01에 제거됐다 — 이 블록 맨 끝 주석 참고.

    // A: 미국 정규 상장 ETF — 90일 노출 1349
    'SOXX', // 반도체 ETF · 203노출 · 시총 $461.0억
    'TLT', // 미국 장기국채 ETF · 199노출 · 시총 $414.8억
    'QQQM', // 인베스코 나스닥 100 ETF · 161노출 · 시총 $792.8억
    'SCHD', // 배당 ETF (슈왑) · 98노출 · 시총 $1004.8억
    'SOXQ', // 인베스코 필라델피아 반도체 ETF · 90노출 · 시총 $27.4억
    'AGQ', // 프로셰어즈 울트라 실버 · 83노출 · 시총 $16.0억
    'SPYG', // 79노출 · 시총 $535.6억
    'FTEC', // 피델리티 MSCI 정보 기술 지수 ETF · 77노출 · 시총 $170.5억
    'UCO', // 프로셰어즈 울트라 블룸버그 원유 · 74노출 · 시총 $5.4억
    'SGOL', // 아브던 피지컬 골드 셰어즈 ETF · 62노출 · 시총 $77.3억
    'SLV', // 은 ETF · 46노출 · 시총 $337.5억
    'QLD', // 프로셰어즈 울트라 QQQ · 35노출 · 시총 $109.2억
    'ROM', // 프로셰어스 울트라 테크놀로지 · 34노출 · 시총 $7.9억
    'NLR', // 반엑 코리아 우라늄 핵 에너지 ETF · 34노출 · 시총 $28.7억
    'EWY', // 아이셰어즈 MSCI 한국 ETF · 31노출 · 시총 $134.8억
    'BCAT', // 블랙록 캐피탈 알로케이션 트러스트 · 43노출 · 시총 $16.7억

    // A: 미국 정규 상장 주식 — 90일 노출 896
    'CNC', // 센테인 코퍼레이션 · 30노출 · 시총 $321.2억
    'PEN', // 펜브라 · 95노출 · 시총 $128.1억
    'AEIS', // 어드밴스드 에너지 인더스트리즈 · 30노출 · 시총 $114.5억
    'ARW', // 애로우 일렉트로닉스 · 35노출 · 시총 $107.8억
    'AAOI', // 애플라이드 옵토일렉트로닉스 · 183노출 · 시총 $100.2억
    'ALTR', // 알테어 엔지니어링 · 50노출 · 시총 $96.3억
    'BAH', // 부즈 앨런 해밀턴 · 50노출 · 시총 $92.7억
    'AVT', // 애브넷 · 166노출 · 시총 $72.7억
    'ALTM', // 아카디움 리튬 · 81노출 · 시총 $62.9억
    'ARCB', // 아크베스트 · 39노출 · 시총 $31.4억
    'NLST', // 넷리스트 · 31노출 · 시총 $17.0억
    'RCAT', // 레드캣 홀딩스 · 39노출 · 시총 $14.6억

    // B: OTC/ADR — 한국 투자자 검색 수요가 실측되는 해외 종목. 90일 노출 786
    //    (NBMFF·SLROF는 OTC라 여기 묶였지만 시총 $20~30M 마이크로캡이라 성격이 C에 가깝다)
    'AIQUY', // 에어리퀴드 · 229노출 · 시총 $1237.1억
    'DCNSF', // 다이이치 생명 홀딩스 · 101노출 · 시총 $396.2억
    'STMNF', // 스미토모 금속 광산 · 135노출 · 시총 $168.8억
    'ASMVF', // ASMPT · 43노출 · 시총 $88.1억
    'ARKAY', // 아케마 · 42노출 · 시총 $52.6억
    'TOSCF', // 토소 코퍼레이션 · 47노출 · 시총 $49.3억
    'HPHTY', // 하마마츠 포토닉스 · 80노출 · 시총 $39.1억
    'ORAAF', // 아우라 미네랄스 · 42노출 · 시총 $20.0억
    'NBMFF', // 네오 배터리 머티리얼즈 · 35노출 · 시총 $0.2억
    'SLROF', // 스텔라 리소스 리미티드 · 32노출 · 시총 $0.3억

    // C 구간(페니주·SPAC·워런트·뮤추얼펀드·2배 단일종목 ETF, 마지막 43종)은
    // 2026-10-01에 통째로 뺐다. 90일 노출은 가장 컸지만(4372) 2026-07 절벽에서
    // 지목된 종목군과 구성이 같고, "숫자만 바뀌는 프로그래매틱 금융 페이지"의 분모를
    // 키우는 쪽이었다. 이제
    // `longtail-default-blocked`로 noindex이고, 프리웜·sitemap에서도 빠진다.

    // --- [15] GSC 16개월 실적 기반 확장 (2026-11-29) ---
    // GSC `실적 > 페이지` 16개월(대부분 2026-05~07)에서 이 목록 밖 심볼 중 노출 10회 이상이거나
    // 클릭이 있었던 종목을 모으고, 정규 거래소 상장·거래량(주식 30만·ETF 10만 이상)으로 거른 뒤
    // 레버리지·인버스·옵션인컴(커버드콜)·버퍼 ETF, 워런트·SPAC·우선주·노트, 뮤추얼펀드, OTC, 상장폐지를 뺐다.
    // 폐쇄형 펀드(DXYZ·GGN)는 남겼고 `KNOWN_ETF_TICKERS`로 펀드 분류한다.
    // 가격 하한은 두지 않았다(사용자 결정 2026-11-29). 주석의 노출·클릭은 16개월 합계다.
    //
    // ⚠️ 수요가 확인된 종목은 TTWO(13클릭) 정도이고 나머지는 노출 중앙값 13회의 실험 구간이다.
    // 색인·노출이 늘지 않거나 GSC `크롤링됨-현재 색인 생성되지 않음`이 이 구간에 쌓이면
    // 수요 점수(클릭×20 + 노출) 내림차순이라 뒤에서부터 자른다.
    // ⚠️ 용량(2026-11-22~29 `[seo-prewarm] batch done` 실측): 미국 마감 창 64 tick 중 기존
    // ~340 심볼이 29 tick을 쓴다(12심볼/tick) — 127종목을 더해도 약 11 tick이 늘어 첫 창 안에 끝난다.
    // 배포 후 `remaining`이 매일 밤 0 근처로 수렴하는지 확인한다.

    // 주식
    'TTWO', // Take-Two Interactive Software, Inc. · 22노출 · 13클릭
    'GPUS', // Hyperscale Data, Inc. · 244노출 · 1클릭
    'MNTS', // Momentus Inc. · 29노출 · 4클릭
    'EDHL', // Everbright Digital Holding Limited · 59노출
    'GLXG', // Galaxy Payroll Group Limited · 47노출
    'AIRJ', // AirJoule Technologies Corporation · 19노출 · 1클릭
    'BTBT', // Bit Digital, Inc. · 17노출 · 1클릭
    'NBIS', // Nebius Group N.V. · 35노출
    'DOCN', // DigitalOcean Holdings, Inc. · 13노출 · 1클릭
    'RCKT', // Rocket Pharmaceuticals, Inc. · 13노출 · 1클릭
    'AIIO', // Robo.ai Inc. · 12노출 · 1클릭
    'AMPX', // Amprius Technologies, Inc. · 32노출
    'AZI', // Autozi Internet Technology (Global) Ltd. · 9노출 · 1클릭
    'MBLY', // Mobileye Global Inc. · 8노출 · 1클릭
    'CHWY', // Chewy, Inc. · 7노출 · 1클릭
    'FULC', // Fulcrum Therapeutics, Inc. · 27노출
    'MAX', // MediaAlpha, Inc. · 7노출 · 1클릭
    'MPT', // Medical Properties Trust, Inc. · 7노출 · 1클릭
    'VRRM', // Verra Mobility Corporation · 7노출 · 1클릭
    'DOMO', // Domo Inc · 6노출 · 1클릭
    'GCTS', // GCT Semiconductor Holding, Inc. · 26노출
    'RXRX', // Recursion Pharmaceuticals, Inc. · 26노출
    'SBEV', // Splash Beverage Group Inc · 26노출
    'SRTA', // Strata Critical Medical, Inc. · 5노출 · 1클릭
    'APLD', // Applied Digital Corporation · 24노출
    'BGL', // Blue Gold Limited · 4노출 · 1클릭
    'SRFM', // Surf Air Mobility Inc. · 4노출 · 1클릭
    'TLN', // Talen Energy Corporation · 4노출 · 1클릭
    'ABSI', // Absci Corporation · 23노출
    'APVO', // Aptevo Therapeutics Inc. · 3노출 · 1클릭
    'BDTX', // Black Diamond Therapeutics, Inc. · 3노출 · 1클릭
    'EOLS', // Evolus, Inc. · 23노출
    'EXLS', // ExlService Holdings, Inc. · 3노출 · 1클릭
    'INV', // Innventure, Inc. · 23노출
    'USAS', // Americas Gold and Silver Corporation · 3노출 · 1클릭
    'CABO', // Cable One, Inc. · 2노출 · 1클릭
    'GGN', // GAMCO Global Gold, Natural Resources & Income Tr · 2노출 · 1클릭
    'IVVD', // Invivyd, Inc. · 2노출 · 1클릭
    'JHX', // James Hardie Industries plc · 2노출 · 1클릭
    'LGN', // Legence Corp. · 2노출 · 1클릭
    'WLTH', // Wealthfront Corporation · 2노출 · 1클릭
    'WTI', // W&T Offshore, Inc. · 2노출 · 1클릭
    'FFAI', // Faraday Future Intelligent Electric Inc. · 1노출 · 1클릭
    'NOG', // Northern Oil and Gas, Inc. · 1노출 · 1클릭
    'NXT', // Nextpower Inc. · 21노출
    'VICR', // Vicor Corporation · 21노출
    'MVIS', // MicroVision, Inc. · 20노출
    'NTNX', // Nutanix, Inc. · 20노출
    'ASST', // Strive, Inc. · 19노출
    'TIC', // TIC Solutions, Inc. · 19노출
    'ALB', // Albemarle Corporation · 18노출
    'DXYZ', // Destiny Tech100 Inc. · 18노출
    'VELO', // Velo3D, Inc. · 18노출
    'HOVR', // New Horizon Aircraft Ltd. · 17노출
    'ALM', // Almonty Industries Inc. · 16노출
    'TER', // Teradyne, Inc. · 16노출
    'TTMI', // TTM Technologies, Inc. · 16노출
    'CRVO', // CervoMed Inc. · 15노출
    'NRGV', // Energy Vault Holdings, Inc. · 15노출
    'PPG', // PPG Industries, Inc. · 15노출
    'RPD', // Rapid7, Inc. · 15노출
    'CRDO', // Credo Technology Group Holding Ltd · 14노출
    'EC', // Ecopetrol S.A. · 14노출
    'NUAI', // New Era Energy & Digital, Inc. · 14노출
    'ADSK', // Autodesk, Inc. · 13노출
    'CELH', // Celsius Holdings, Inc. · 13노출
    'CLS', // Celestica Inc. · 13노출
    'CNM', // Core & Main, Inc. · 13노출
    'KNX', // Knight-Swift Transportation Holdings Inc. · 13노출
    'LTBR', // Lightbridge Corporation · 13노출
    'MDXG', // MiMedx Group, Inc. · 13노출
    'OUST', // Ouster, Inc. · 13노출
    'TWG', // Top Wealth Group Holding Limited · 13노출
    'DBGI', // Digital Brands Group, Inc. · 12노출
    'J', // Jacobs Solutions Inc. · 12노출
    'MLTX', // MoonLake Immunotherapeutics · 12노출
    'OMC', // Omnicom Group Inc. · 12노출
    'Q', // Qnity Electronics, Inc. · 12노출
    'S', // SentinelOne, Inc. · 12노출
    'SWK', // Stanley Black & Decker, Inc. · 12노출
    'AUPH', // Aurinia Pharmaceuticals Inc. · 11노출
    'BAK', // Braskem S.A. · 11노출
    'CEG', // Constellation Energy Corporation · 11노출
    'ENVX', // Enovix Corporation · 11노출
    'HYLN', // Hyliion Holdings Corp. · 11노출
    'ODFL', // Old Dominion Freight Line, Inc. · 11노출
    'ROAD', // Construction Partners, Inc. · 11노출
    'TRIN', // Trinity Capital Inc. · 11노출
    'AIP', // Arteris, Inc. · 10노출
    'CC', // The Chemours Company · 10노출
    'FCEL', // FuelCell Energy, Inc. · 10노출
    'FN', // Fabrinet · 10노출
    'INOD', // Innodata Inc. · 10노출
    'KT', // KT Corporation · 10노출
    'MICC', // The Magnum Ice Cream Company N.V. · 10노출
    'PRME', // Prime Medicine, Inc. · 10노출
    'SPCX', // Space Exploration Technologies Corp.(스페이스X) · 10노출 · 사람 조회 17회(2026-09-26~11-29)

    // ETF
    'QTOP', // iShares Nasdaq Top 30 Stocks ETF · 34노출
    'VFLO', // Victoryshares Free Cash Flow ETF · 7노출 · 1클릭
    'SCHE', // Schwab Emerging Markets Equity ETF · 26노출
    'SHY', // iShares 1-3 Year Treasury Bond ETF · 24노출
    'VNQI', // Vanguard Global ex-U.S. Real Estate Index Fund E · 4노출 · 1클릭
    'BAI', // iShares A.I. Innovation and Tech Active ETF · 23노출
    'ROBO', // Robo Global Robotics and Automation Index ETF · 23노출
    'SIVR', // abrdn Physical Silver Shares ETF · 23노출
    'URA', // Global X Uranium ETF · 23노출
    'COPX', // Global X Copper Miners ETF · 22노출
    'IFRA', // iShares U.S. Infrastructure ETF · 1노출 · 1클릭
    'EWI', // iShares MSCI Italy ETF · 20노출
    'GLD', // SPDR Gold Shares · 19노출
    'XBI', // State Street SPDR S&P Biotech ETF · 18노출
    'SLVP', // iShares MSCI Global Silver and Metals Miners ETF · 17노출
    'VDC', // Vanguard Consumer Staples Index Fund ETF Shares · 17노출
    'BUG', // Global X Cybersecurity ETF · 16노출
    'IBB', // iShares Biotechnology ETF · 16노출
    'SPMO', // Invesco S&P 500 Momentum ETF · 15노출
    'FDVV', // Fidelity High Dividend ETF · 14노출
    'SPLV', // Invesco S&P 500 Low Volatility ETF · 13노출
    'MGK', // Vanguard Morningstar Mega Cap Growth ETF · 12노출
    'SPHD', // Invesco S&P 500 High Dividend Low Volatility ETF · 12노출
    'MMIN', // NYLIM MacKay Muni Insured ETF · 11노출
    'SHV', // iShares 0–1 Year Treasury Bond ETF · 11노출
    'XOVR', // ERShares Private-Public Crossover ETF · 11노출
    'BOTZ', // Global X Robotics & Artificial Intelligence ETF · 10노출
    'HACK', // Amplify Cybersecurity ETF · 10노출
    'UFO', // Procure Space ETF · 10노출
    'VXUS', // Vanguard Total International Stock Index Fund ET · 10노출

    // --- [16] 사람 조회 기반 확장 (2026-11-29) ---
    // `symbol_views_daily`(상호작용 게이트 이후 2026-09-26~11-29)에서 사람이 연 종목 페이지 중
    // noindex였던 것을 전부 넣었다(사용자 결정 2026-11-29). 가격·거래소·상품 유형 필터는 두지 않았고,
    // 뺀 것: 사이트에 가격 데이터가 없는 상장폐지·인수 종목(넣어도 `no-price-data`로 noindex),
    // BRK-B(BRK.B로 301), 이미 목록에 있는 회사의 중복 표기 — SKHY·SSNLF(000660.KS·005930.KS의
    // OTC), GOOGN(GOOG·GOOGL과 같은 Alphabet) —. 한글명이 다른 회사로 잘못 매핑돼 처음에 뺐던
    // MICR('마이크론' → '마이크론 솔루션즈')과 VIDTUSD('비트코인' → 'VIDT DAO')는 2026-11-29 운영 DB의
    // `korean_tickers`·`asset_translations`·`crypto_assets` 이름을 고친 뒤 다시 넣었다.
    // [14]·[15]와 달리 C 구간(레버리지 ETF·OTC·저가주)도 들어 있다 — 2026-10-01에 뺀 이유
    // (2026-07 절벽 종목군과 같은 구성)를 알고 받아들인 실험이다. 노출·색인이 나빠지면 이 구간부터 되돌린다.
    // 조회수 내림차순이라 뒤에서부터 자른다. 한국 종목은 `kr-trending` 카테고리와 KR 블록에 들어갔다.

    'QQQH', // NEOS Nasdaq-100 Hedged Equity Income ETF · 사람 조회 32회/7일
    'BMMX', // 블랙 매머드 메탈스 · 사람 조회 16회/3일
    'AMZE', // 어메이즈 홀딩스 · 사람 조회 5회/4일
    'VIXY', // 프로셰어스 VIX 단기 선물 ETF · 사람 조회 4회/4일
    'MVLL', // 그래나이트셰어즈 2x 롱 MRVL 데일리 ETF · 사람 조회 3회/2일
    'BGMS', // 바이오 그린 메드 솔루션 · 사람 조회 2회/2일
    'CCCX', // 처칠 캐피탈 코퍼레이션 X · 사람 조회 2회/2일
    'CRCL', // 서클 인터넷 그룹 · 사람 조회 2회/2일
    'FSK', // FS KKR 캐피탈 · 사람 조회 2회/2일
    'IBD', // 인스파이어 기업채권 ETF · 사람 조회 2회/2일
    'KORU', // 디렉션 데일리 MSCI 한국 불 3X ETF · 사람 조회 2회/2일
    'MPWR', // 모놀리식 파워 시스템즈 · 사람 조회 2회/2일
    'NDAQ', // 나스닥 · 사람 조회 2회/2일
    'SMH', // VanEck Semiconductor ETF · 사람 조회 2회/2일
    'TOTZF', // 토탈 에너지 서비스 · 사람 조회 2회/2일
    'UNBX', // 유니티 바이오테크놀로지 · 사람 조회 2회/2일
    'VIVO', // 비보파워 · 사람 조회 2회/2일
    'AXAHF', // 악사 · 사람 조회 2회/1일
    'DKI', // 다크아이리스 · 사람 조회 2회/1일
    'OPEN', // 오픈도어 · 사람 조회 2회/1일
    'VOO', // 뱅가드 S&P500 ETF · 사람 조회 2회/1일
    'XNDU', // 자나두 퀀텀 테크놀로지스 · 사람 조회 2회/1일
    'ADRZY', // 안드리츠 AG · 사람 조회 1회/1일
    'AHPIQ', // 얼라이드 헬스케어 프로덕츠 · 사람 조회 1회/1일
    'AIVAF', // 아비바 · 사람 조회 1회/1일
    'ARDS', // 아리디스 파마슈티컬스 · 사람 조회 1회/1일
    'ASTC', // 애스트로테크 · 사람 조회 1회/1일
    'ATROB', // 애스트로닉스 · 사람 조회 1회/1일
    'AUKUF', // ams-OSRAM AG · 사람 조회 1회/1일
    'AZIHF', // 아지무트 홀딩 · 사람 조회 1회/1일
    'BANT', // 반텍 · 사람 조회 1회/1일
    'BKHYY', // 하포알림 은행 · 사람 조회 1회/1일
    'BNET', // 바이온 환경 기술 · 사람 조회 1회/1일
    'BNKL', // 바이오닉 래버러토리스 · 사람 조회 1회/1일
    'BOIL', // 프로셰어즈 울트라 블룸버그 천연가스 · 사람 조회 1회/1일
    'BOLSY', // B3 S.A. - 브라질 증권거래소 · 사람 조회 1회/1일
    'BOT', // 로보스트래티지 · 사람 조회 1회/1일
    'BRVO', // 브라보 멀티내셔널 인코퍼레이티드 · 사람 조회 1회/1일
    'BWAGF', // 바왁 그룹 AG · 사람 조회 1회/1일
    'BXRXQ', // 보닥스 바이오 · 사람 조회 1회/1일
    'BYND', // 비욘드 미트 · 사람 조회 1회/1일
    'CFTLF', // 차이나소프트 인터내셔널 리미티드 · 사람 조회 1회/1일
    'CKISY', // CK 인프라스트럭처 홀딩스 리미티드 · 사람 조회 1회/1일
    'CKNQP', // 코뱅크, ACB · 사람 조회 1회/1일
    'CMCLF', // CMOC 그룹 리미티드 · 사람 조회 1회/1일
    'CODX', // 코-다이그노스틱스 · 사람 조회 1회/1일
    'CRCE', // 서클 에너지 · 사람 조회 1회/1일
    'CRT', // 크로스 팀버스 로열티 트러스트 · 사람 조회 1회/1일
    'CSTPF', // 애로우 익스플로레이션 코퍼레이션 · 사람 조회 1회/1일
    'CUPR', // Cuprina Holdings (Cayman) Limited · 사람 조회 1회/1일
    'CXW', // 코어시빅 · 사람 조회 1회/1일
    'DOCMF', // 닥터마틴 · 사람 조회 1회/1일
    'DRAM', // Roundhill Memory ETF · 사람 조회 1회/1일
    'EEMA', // 아이셰어즈 MSCI 이머징 마켓 아시아 ETF · 사람 조회 1회/1일
    'ELAMF', // 엘라멕스 · 사람 조회 1회/1일
    'ELF', // 이엘에프 뷰티 · 사람 조회 1회/1일
    'EME', // 이엠씨오알 그룹 · 사람 조회 1회/1일
    'EOSE', // 이오스 에너지 엔터프라이즈 · 사람 조회 1회/1일
    'ETH', // 그레이스케일 이더리움 미니 트러스트 ETF · 사람 조회 1회/1일
    'EUFN', // iShares MSCI 유럽 금융 ETF · 사람 조회 1회/1일
    'EWT', // 아이셰어즈 MSCI 대만 ETF · 사람 조회 1회/1일
    'FBCD', // FBC 홀딩스 · 사람 조회 1회/1일
    'FLWBF', // 플로우 비버리지 · 사람 조회 1회/1일
    'FNDA', // Schwab Fundamental U.S. Small Company ET · 사람 조회 1회/1일
    'FRFHF', // 페어팩스 파이낸셜 홀딩스 · 사람 조회 1회/1일
    'FSNUY', // 프레제니우스 · 사람 조회 1회/1일
    'FUJIY', // 후지필름 홀딩스 · 사람 조회 1회/1일
    'GASNF', // 나투르지 에너지 그룹 · 사람 조회 1회/1일
    'GCT', // 기가클라우드 테크놀로지 · 사람 조회 1회/1일
    'GDX', // 금광주 ETF · 사람 조회 1회/1일
    'GESI', // 제네럴 유러피언 스트래티직 인베스트먼트 · 사람 조회 1회/1일
    'GHBWF', // 글래스 하우스 브랜드 워런트 · 사람 조회 1회/1일
    'GLHD', // PSH 그룹 홀딩 · 사람 조회 1회/1일
    'GLND', // 그린랜드 에너지 컴퍼니 · 사람 조회 1회/1일
    'GOLD', // 골드닷컴 · 사람 조회 1회/1일
    'GPEAF', // 그레이트 포틀랜드 에스테이츠 · 사람 조회 1회/1일
    'GWH', // ESS 테크 · 사람 조회 1회/1일
    'HAL', // 할리버튼 · 사람 조회 1회/1일
    'HAZAF', // 하자마 안도 · 사람 조회 1회/1일
    'HMMR', // 해머 테크놀로지 홀딩스 · 사람 조회 1회/1일
    'HUKEF', // 호쿠리쿠 전기 건설 · 사람 조회 1회/1일
    'HUT', // Hut8 · 사람 조회 1회/1일
    'ICOP', // 아이셰어즈 구리 및 금속 채굴 ETF · 사람 조회 1회/1일
    'IPDQF', // 소조헬스 홀딩스 · 사람 조회 1회/1일
    'IRIDQ', // 이리듐 월드 커뮤니케이션즈 · 사람 조회 1회/1일
    'IXC', // 아이셰어즈 글로벌 에너지 ETF · 사람 조회 1회/1일
    'JEDI', // 제디 · 사람 조회 1회/1일
    'JFBC', // 제퍼슨빌 은행 · 사람 조회 1회/1일
    'KELYB', // 켈리 서비스 · 사람 조회 1회/1일
    'KOPN', // 코핀 · 사람 조회 1회/1일
    'LDVAX', // AXS FTSE 벤처 캐피털 리턴 트래커 펀드 · 사람 조회 1회/1일
    'LEN', // 레나 · 사람 조회 1회/1일
    'LPTH', // 라이트패스 테크놀로지스 · 사람 조회 1회/1일
    'LQRCF', // 블랙맘모스메탈스 · 사람 조회 1회/1일
    'LRLCF', // 로레알 · 사람 조회 1회/1일
    'LUCY', // 루시드 · 사람 조회 1회/1일
    'MCHI', // iShares MSCI China ETF · 사람 조회 1회/1일
    'MGDDY', // 미쉐린 · 사람 조회 1회/1일
    'MI', // NFT 리미티드 · 사람 조회 1회/1일
    'MKGAF', // 머크 KGaA · 사람 조회 1회/1일
    'MNQFF', // 매뉴라이프 파이낸셜 · 사람 조회 1회/1일
    'NAIL', // Direxion Daily Homebuilders & Supplies B · 사람 조회 1회/1일
    'NASDX', // 나스닥-100 인덱스 펀드 · 사람 조회 1회/1일
    'NBGIF', // 그리스국립은행SA · 사람 조회 1회/1일
    'NBLWF', // 노블 코퍼레이션 · 사람 조회 1회/1일
    'NCRE', // 콜람다 테크놀로지스 · 사람 조회 1회/1일
    'NMHI', // 네이처스 미라클 홀딩스 · 사람 조회 1회/1일
    'NPRFF', // 네프라 푸드 · 사람 조회 1회/1일
    'NPSNY', // 나스퍼스 · 사람 조회 1회/1일
    'NSKFF', // 콩스버그 그룹 ASA · 사람 조회 1회/1일
    'ORRAF', // 오로라 리미티드 · 사람 조회 1회/1일
    'OSTX', // OS 테라퓨틱스 · 사람 조회 1회/1일
    'PAAI', // 패라디움 AI · 사람 조회 1회/1일
    'PACC', // 퍼시픽 CMA · 사람 조회 1회/1일
    'PCTGY', // 팩트 그룹 홀딩스 · 사람 조회 1회/1일
    'POSC', // 포지트론 코퍼레이션 · 사람 조회 1회/1일
    'POST', // 포스트 홀딩스 · 사람 조회 1회/1일
    'PTNDY', // PT 발레 인도네시아 Tbk · 사람 조회 1회/1일
    'PUFLF', // 퓨리플로흐 리미티드 · 사람 조회 1회/1일
    'PUMSY', // 푸마 SE · 사람 조회 1회/1일
    'QURE', // 유니큐어 N.V. · 사람 조회 1회/1일
    'RADX', // 라디오팜 테라퓨틱스 리미티드 · 사람 조회 1회/1일
    'RECAF', // 리콘산스 에너지 아프리카 · 사람 조회 1회/1일
    'ROOT', // 루트 · 사람 조회 1회/1일
    'RZLV', // 레졸브 AI PLC · 사람 조회 1회/1일
    'SBGSF', // 슈나이더 일렉트릭 · 사람 조회 1회/1일
    'SDEV', // 스테이블코인 디벨롭먼트 · 사람 조회 1회/1일
    'SDOT', // 사돗 그룹 · 사람 조회 1회/1일
    'SERV', // 서브 로보틱스 · 사람 조회 1회/1일
    'SIHBY', // 선전투자홀딩스베이구역개발유한회사 · 사람 조회 1회/1일
    'SILXY', // 사일렉스 시스템즈 리미티드 · 사람 조회 1회/1일
    'SLVY', // FT Vest Silver Strategy & Target Income  · 사람 조회 1회/1일
    'SMMNY', // 지멘스 헬시니어스 AG · 사람 조회 1회/1일
    'SMNEY', // 지멘스 에너지 · 사람 조회 1회/1일
    'SNPS', // 시놉시스 · 사람 조회 1회/1일
    'SPAX', // T-REX 2X 롱 스페이스X 데일리 타겟 ETF · 사람 조회 1회/1일
    'SPMMF', // Space-Communication Ltd · 사람 조회 1회/1일
    'SYRS', // 사이로스 파마슈티컬스 · 사람 조회 1회/1일
    'TBIO', // 텔레시스 바이오 · 사람 조회 1회/1일
    'TDIV', // First Trust NASDAQ Technology Dividend I · 사람 조회 1회/1일
    'TE', // T1 에너지 · 사람 조회 1회/1일
    'TECL', // 디렉션 데일리 테크놀로지 불 3X ETF · 사람 조회 1회/1일
    'THCBF', // THC 바이오메드 인터내셔널 · 사람 조회 1회/1일
    'THLLY', // 탈레스 · 사람 조회 1회/1일
    'TILT', // Northern Trust Morningstar US Market Fac · 사람 조회 1회/1일
    'TTNDY', // Techtronic Industries Company Limited · 사람 조회 1회/1일
    'URTH', // 아이셰어즈 MSCI 월드 ETF · 사람 조회 1회/1일
    'UVSE', // 유니버설 에너지 코퍼레이션 · 사람 조회 1회/1일
    'VGWEF', // VANGUARD FUNDS PLC · 사람 조회 1회/1일
    'VIXM', // 프로셰어스 - VIX 중기 선물 ETF · 사람 조회 1회/1일
    'VOX', // 뱅가드 커뮤니케이션 서비스 ETF · 사람 조회 1회/1일
    'VT', // 뱅가드 토탈 월드 스톡 ETF · 사람 조회 1회/1일
    'VUG', // 뱅가드 그로스 ETF · 사람 조회 1회/1일
    'VWAV', // 비전웨이브홀딩스 · 사람 조회 1회/1일
    'WEJTY', // 웹베즈 그룹 · 사람 조회 1회/1일
    'WINSF', // 윈스 파이낸스 홀딩스 · 사람 조회 1회/1일
    'XANAF', // 자나두 마인즈 리미티드 · 사람 조회 1회/1일
    'XAUG', // FT Vest U.S. Equity Enhance & Moderate B · 사람 조회 1회/1일
    'XAUMF', // 골드머니 · 사람 조회 1회/1일
    'XRPR', // REX-Osprey™ XRP ETF · 사람 조회 1회/1일
    'ZBAO', // 즈바오 테크놀로지 · 사람 조회 1회/1일
    'MICR', // 마이크론 솔루션즈(Micron Solutions, MU 아님) · 사람 조회 1회/1일

    // --- [KR] KOSPI / KOSDAQ (2026-08-16) ---
    // 시가총액 상위 + 코스닥 대표주. 이 목록에 있어야 `evaluateSymbolIndexability`가
    // indexable로 판정하고 sitemap에도 실린다(그 외 종목은 longtail-default-blocked).
    // 전 종목을 넣지 않는 이유: 2026-07 노출 절벽이 thin 콘텐츠 대량 색인에서 비롯됐고,
    // 여기 있는 종목은 차트·펀더멘털·재무가 모두 채워지는 것을 실측으로 확인한 것들이다.
    // 20종목 전부 2026-08-16 yahoo quote 응답으로 상장 상태를 검증했다.
    '005930.KS', // 삼성전자
    '000660.KS', // SK하이닉스
    '005380.KS', // 현대차
    '373220.KS', // LG에너지솔루션
    '207940.KS', // 삼성바이오로직스
    '028260.KS', // 삼성물산
    '105560.KS', // KB금융
    '000270.KS', // 기아
    '055550.KS', // 신한지주
    '012330.KS', // 현대모비스
    '068270.KS', // 셀트리온
    '006400.KS', // 삼성SDI
    '035420.KS', // 네이버
    '051910.KS', // LG화학
    '035720.KS', // 카카오
    '196170.KQ', // 알테오젠
    '086520.KQ', // 에코프로
    '247540.KQ', // 에코프로비엠
    '058470.KQ', // 리노공업
    '403870.KQ', // HPSP
    '419050.KQ', // 삼기에너지솔루션즈
    '251970.KQ', // 펌텍코리아
    '011200.KS', // HMM
    '009900.KS', // 명신산업
    '138360.KQ', // 앤로보틱스
    '218410.KQ', // RFHIC
    '069500.KS', // KODEX 200
    '069540.KQ', // 빛과전자
    '001820.KS', // 삼화콘덴서
    '003010.KS', // 혜인
    '094170.KQ', // 동운아나텍
    '190510.KQ', // 나무가
    '0035S0.KQ', // 빅웨이브로보틱스
    '010140.KS', // 삼성중공업
    '010170.KQ', // 대한광통신
    '025560.KS', // 미래산업
    '030520.KQ', // 한컴
    '030530.KQ', // 원익홀딩스
    '032820.KQ', // 우리기술
    '034020.KS', // 두산에너빌리티
    '034220.KS', // LG디스플레이
    '047080.KQ', // 한빛소프트
    '051630.KS', // 진양화학
    '103590.KS', // 일진전기
    '222800.KQ', // 심텍
    '240810.KQ', // 원익IPS
    '281820.KS', // 케이씨텍
    '396300.KQ', // HT로보틱스
    '002350.KS', // 넥센타이어
    '004990.KS', // 롯데지주
    '005490.KS', // POSCO홀딩스
    '008930.KS', // 한미사이언스
    '009150.KS', // 삼성전기
    '010580.KS', // 에스엠벡셀
    '010820.KS', // 퍼스텍
    '011070.KS', // LG이노텍
    '015760.KS', // 한국전력
    '017900.KS', // 광전자
    '020560.KS', // 아시아나항공
    '028050.KS', // 삼성E&A
    '028670.KS', // 팬오션
    '031980.KQ', // 피에스케이홀딩스
    '032940.KQ', // 원익
    '035900.KQ', // JYP Ent.
    '041510.KQ', // 에스엠
    '042660.KS', // 한화오션
    '066570.KS', // LG전자
    '067310.KQ', // 하나마이크론
    '080220.KQ', // 제주반도체
    '086980.KQ', // 쇼박스
    '088350.KS', // 한화생명
    '089890.KQ', // 코세스
    '092870.KQ', // 엑시콘
    '094820.KQ', // 일진파워
    '101360.KQ', // 에코앤드림
    '108490.KQ', // 로보티즈
    '126720.KS', // 수산인더스트리
    '138080.KQ', // 오이솔루션
    '145020.KQ', // 휴젤
    '160550.KQ', // NEW
    '189300.KQ', // 인텔리안테크
    '204270.KQ', // 제이앤티씨
    '237750.KQ', // 피앤씨테크
    '253450.KQ', // 스튜디오드래곤
    '267850.KS', // 아시아나IDT
    '278470.KS', // 에이피알
    '282720.KQ', // 금양그린파워
    '290690.KQ', // 아리바이오홀딩스
    '298540.KQ', // 더네이쳐홀딩스
    '298690.KS', // 에어부산
    '328130.KQ', // 루닛
    '338220.KQ', // 뷰노
    '417200.KQ', // LS머트리얼즈
    '419530.KQ', // SAMG엔터
    '441270.KQ', // 파인엠텍
    '452280.KQ', // 한선엔지니어링
    '462870.KS', // 시프트업

    // --- Trending (2026-09-20) ---
    'VLO',
    'BX',
    'MPC',
    'WELL',

    // --- Trending (2026-10-11) ---
    'MRNA',
    'UMC',
    'TFC',
    'COHR',
    'FAST',
    'SE',
    'LITE',

    // --- Trending (2026-11-06) ---
    'UL',
    'BTI',
    'GEV',
    'RIO',
    'BHP',
] as const;
