import { DEFAULT_LOCALE, type Locale } from '@/shared/i18n/locales';
/**
 * 경제 지표명 한국어화 — 코드 const 사전(source-of-truth, `dict`)이 1차, DB 캐시(`ai`)가
 * 2차다. 이 모듈은 순수(React/server-only/DB 비의존)하므로 클라 그리드와 서버 reader가
 * 함께 import할 수 있다. DB 캐시 룩업과 AI 트리거는 서버 계층(api/, actions/)이 담당하고,
 * 여기서는 이미 로드된 DB 맵을 받아 동기 합성만 한다.
 *
 * 초기 사전은 FMP 샘플에서 가장 흔한 지표 일부만 확정해 시드한다. 전체 ~277개 큐레이션은
 * 인제스션 백필 name-dump를 소비하는 별도 데이터 작업이다.
 */

/** `INDICATOR_NAME_KO`/DB 캐시의 키 = 정규화된 base 지표명, 값 = 한국어. */
export const INDICATOR_NAME_KO: Record<string, string> = {
    // 물가
    'Core PCE Price Index YoY': '근원 PCE 물가지수(전년比)',
    'Core PCE Price Index MoM': '근원 PCE 물가지수(전월比)',
    'PCE Price Index YoY': 'PCE 물가지수(전년比)',
    'Inflation Rate YoY': '소비자물가 상승률(전년比)',
    'Core Inflation Rate YoY': '근원 소비자물가 상승률(전년比)',
    CPI: '소비자물가지수',
    'CPI YoY': '소비자물가지수(전년比)',
    'CPI MoM': '소비자물가지수(전월比)',
    'Core CPI YoY': '근원 소비자물가지수(전년比)',
    'Core CPI MoM': '근원 소비자물가지수(전월比)',
    'PPI MoM': '생산자물가지수(전월比)',
    'Core PPI MoM': '근원 생산자물가지수(전월比)',
    // 고용
    'Nonfarm Payrolls': '비농업 고용',
    'ADP Employment Change': 'ADP 고용 변화',
    'Initial Jobless Claims': '신규 실업수당 청구',
    'Continuing Jobless Claims': '연속 실업수당 청구',
    'Unemployment Rate': '실업률',
    'Average Hourly Earnings MoM': '시간당 평균 임금(전월比)',
    'JOLTs Job Openings': '구인 건수(JOLTs)',
    // 성장·심리
    'GDP Growth Rate QoQ': 'GDP 성장률(전분기比)',
    'Retail Sales MoM': '소매판매(전월比)',
    'ISM Manufacturing PMI': 'ISM 제조업 PMI',
    'ISM Services PMI': 'ISM 서비스업 PMI',
    'Michigan Consumer Sentiment': '미시간대 소비자심리지수',
    // 정책·국채
    'Fed Interest Rate Decision': '연준 기준금리 결정',
    '10-Year Note Auction': '10년물 국채 입찰',
    '30-Year Bond Auction': '30년물 국채 입찰',
    '2-Year Note Auction': '2년물 국채 입찰',
    '3-Month Bill Auction': '3개월물 국채 입찰',
    /*
     * 한국 캘린더 항목. 한국어 페이지(`/economy/kr`)인데 이 이름들만 영문으로
     * 남아, 같은 패널 안에서 "수출물가지수 전년比" 옆에 "50-Year KTB Auction"이
     * 나란히 놓였다(프로덕션에서도 동일 확인).
     *
     * 국채 입찰은 바로 위 미국 항목과 같은 어법을 쓴다 — 한국은 국고채(KTB)라
     * 부르므로 '국고채 N년 입찰'이다. 심리지수 둘은 지표 카드가 이미 쓰는
     * 이름(소비자심리지수)과 통일한다.
     */
    '50-Year KTB Auction': '국고채 50년 입찰',
    '30-Year KTB Auction': '국고채 30년 입찰',
    '20-Year KTB Auction': '국고채 20년 입찰',
    '10-Year KTB Auction': '국고채 10년 입찰',
    '5-Year KTB Auction': '국고채 5년 입찰',
    '3-Year KTB Auction': '국고채 3년 입찰',
    '2-Year KTB Auction': '국고채 2년 입찰',
    'M2 Money Supply': 'M2 통화량',
    'M3 Money Supply': 'M3 통화량',
    'M2/M3 Money Supply': 'M2, M3 통화량',
    'Consumer Confidence': '소비자심리지수',
    'Business Confidence': '기업경기실사지수',
};

/** 변화-방향 접미 토큰의 한국어 매핑. */
const PERIOD_DIRECTION_KO: Record<string, string> = {
    YoY: '전년比',
    MoM: '전월比',
    QoQ: '전분기比',
};

/** 영어 월 약어 → 1-indexed 월. */
const MONTH_INDEX: Record<string, number> = {
    Jan: 1,
    Feb: 2,
    Mar: 3,
    Apr: 4,
    May: 5,
    Jun: 6,
    Jul: 7,
    Aug: 8,
    Sep: 9,
    Oct: 10,
    Nov: 11,
    Dec: 12,
};

/**
 * 연준 인사 성 → 한국어 표기. AI 번역이 사람 성을 일반 명사로 읽어 "Goolsbee"를
 * "구즈베리"로 옮긴 적이 있다(2026-12 QA). 이 사전에 있는 성이 들어간 연설 일정은
 * AI 캐시 행을 거치지 않고 {@link koreanizeFedSpeakerEvent}가 결정적으로 합성한다.
 */
export const FED_SPEAKER_KO: Readonly<Record<string, string>> = {
    Goolsbee: '굴스비',
    Powell: '파월',
    Waller: '월러',
    Bowman: '보먼',
    Jefferson: '제퍼슨',
    Barr: '바',
    Cook: '쿡',
    Miran: '마이런',
    Logan: '로건',
    Hammack: '해맥',
    Musalem: '무살렘',
    Schmid: '슈미드',
    Daly: '데일리',
    Kashkari: '카시카리',
    Barkin: '바킨',
    Collins: '콜린스',
    Williams: '윌리엄스',
    Paulson: '폴슨',
    Warsh: '워시',
};

/**
 * 현직 연준 의장의 성(`FED_SPEAKER_KO`의 키). 의장 교체 때 여기만 고친다. 성 없이 열리는 FOMC 기자회견 일정과 미국 글의
 * 고정 인물이 이 사람을 가리킨다.
 */
export const FED_CHAIR_SURNAME = 'Warsh';

const FED_ROLE_KO: Readonly<Record<string, string>> = {
    Chair: '의장',
    'Vice Chair': '부의장',
    'Vice Chair for Supervision': '감독 담당 부의장',
    Governor: '이사',
};

const FED_EVENT_KO: Readonly<Record<string, string>> = {
    Speech: '연설',
    Speaks: '연설',
    Speaking: '연설',
    Remarks: '발언',
    Testimony: '증언',
    'Press Conference': '기자회견',
    Interview: '인터뷰',
};

const FED_SPEAKER_EVENT_PATTERN = new RegExp(
    `^(?:(?:Fed|FOMC)(?:'s|\u2019s)?\\s+)?` +
        `(?:(Vice Chair for Supervision|Vice Chair|Chair|Governor)\\s+)?` +
        `(${Object.keys(FED_SPEAKER_KO).join('|')})\\s+` +
        `(${Object.keys(FED_EVENT_KO).join('|')})$`
);

/**
 * `Fed Goolsbee Speech`처럼 연준 인사 이름이 든 연설·발언 일정을 한국어로 합성한다.
 * 사전에 없는 형태면 null이라 호출부가 기존 사전/DB 경로로 넘어간다.
 */
export function koreanizeFedSpeakerEvent(base: string): string | null {
    const match = base.match(FED_SPEAKER_EVENT_PATTERN);
    if (match === null) return null;
    const [, role, speaker, event] = match;
    const roleKo = role === undefined ? '' : ` ${FED_ROLE_KO[role]}`;
    return `연준${roleKo} ${FED_SPEAKER_KO[speaker]} ${FED_EVENT_KO[event]}`;
}

/** `normalizeIndicatorName` 반환 형태. */
export interface NormalizedIndicatorName {
    /** 접미 괄호를 제거한 base 지표명. */
    base: string;
    /** 마지막 괄호 안의 기간 토큰(없으면 ''). 예 'May' | 'Q1' | 'Jun/20'. */
    period: string;
}

/**
 * 마지막 괄호 그룹을 base와 period로 분리한다. 중간 괄호('Index (ex Food) MoM')는
 * 보존하고 끝 괄호만 떼어낸다. 접미 괄호가 없으면 period는 ''.
 */
export function normalizeIndicatorName(raw: string): NormalizedIndicatorName {
    const match = raw.trim().match(/^(.*?)\s*\(([^()]*)\)\s*$/);
    if (match === null) {
        return { base: raw.trim(), period: '' };
    }
    return { base: match[1].trim(), period: match[2].trim() };
}

/**
 * 기간 토큰을 한국어로 변환한다 — 변화-방향(YoY/MoM/QoQ), 월 약어(May→5월),
 * 분기(Q1→1분기). 미지 토큰은 원문 유지(예 'Jun/20').
 */
export function koreanizePeriodToken(token: string): string {
    if (token in PERIOD_DIRECTION_KO) {
        return PERIOD_DIRECTION_KO[token];
    }
    if (token in MONTH_INDEX) {
        return `${MONTH_INDEX[token]}월`;
    }
    const quarter = token.match(/^Q([1-4])$/);
    if (quarter !== null) {
        return `${quarter[1]}분기`;
    }
    return token;
}

/**
 * 동기 표시 헬퍼 — dict(코드 사전) → dbMap(이미 로드된 DB 캐시) 순으로 base를 룩업한다.
 * 둘 다 miss면 raw 영어 원문을 그대로 반환(결정론적 fallback). hit이면 한국어 base에
 * period 토큰을 한국어로 붙인다(' (5월)'). period가 dict base 안에 이미 녹아 있으면
 * (예 'Core PCE Price Index YoY' base는 '(전년比)' 포함) period 괄호만 추가된다.
 *
 * AI 트리거/캐시 쓰기는 서버 계층(resolveIndicatorLabels)이 담당 — 이 함수는 순수.
 */
export function indicatorLabelKoFromMaps(
    raw: string,
    dbMap: Record<string, string>,
    // 기본값을 두지 않는다 — 빠지면 그 화면만 조용히 한국어로 돌아간다.
    locale: Locale
): string {
    /**
     * 이 사전은 **영문 지표명 → 한국어**다. 그래서 비-ko 로케일에서는 사전을
     * 아예 타지 않고 원본(FMP가 준 영문명)을 그대로 쓴다 — `/en/economy`가
     * `근원 PCE 물가지수(전년比)`를 렌더하던 결함이 여기서 났다.
     *
     * ja/zh도 영문으로 떨어진다. 한국어보다는 낫고, 지표명은 국제 통용
     * 표기라 그대로 읽힌다. 각 언어 사전이 생기면 여기서 갈래를 늘리면 된다.
     */
    if (locale !== DEFAULT_LOCALE) return raw;

    const { base, period } = normalizeIndicatorName(raw);
    // `Record<string, string>` 타입은 `noUncheckedIndexedAccess` 없이 항상 string을
    // 반환하므로 `?? dbMap[base]` fallback이 타입 상 dead code처럼 보인다. `Object.hasOwn`으로
    // dict miss를 명시적으로 검사해 fallback 체인(dict → dbMap → raw)을 타입 안전하게 만든다.
    // 연준 인사 일정은 DB의 AI 번역보다 먼저 본다(과거 오역 행이 남아 있어도 덮는다).
    const ko = Object.hasOwn(INDICATOR_NAME_KO, base)
        ? INDICATOR_NAME_KO[base]
        : (koreanizeFedSpeakerEvent(base) ?? dbMap[base] ?? undefined);
    if (ko === undefined) {
        return raw;
    }
    if (period === '') {
        return ko;
    }
    return `${ko} (${koreanizePeriodToken(period)})`;
}

/**
 * 코드가 이미 한국어 이름을 갖는 base인가: 사전 항목이거나 연준 인사 연설 일정. AI 번역이 필요 없는 이름을 가르는
 * 모든 곳(크론 선별, 방문자 트리거, 번역 요청 검증, 레이블 조회)이 이 하나를 쓴다.
 */
export function hasKoreanDictionaryName(base: string): boolean {
    return (
        Object.hasOwn(INDICATOR_NAME_KO, base) ||
        koreanizeFedSpeakerEvent(base) !== null
    );
}
