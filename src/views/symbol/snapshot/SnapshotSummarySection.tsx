import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import type { SnapshotBasis } from '@/entities/seo-snapshot/lib/snapshotBasis';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { cn } from '@/shared/lib/cn';
import {
    formatSnapshotAsOf,
    resolveSnapshotAsOf,
} from '@/shared/lib/formatSnapshotAsOf';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { MoreDetails } from '@/shared/ui/MoreDetails';
import { PlainAnalysisSwitch } from '@/shared/ui/PlainAnalysisSwitch';
import type { PlainSection } from '@/shared/ui/PlainSectionList';
import { AnalysisProvenanceNote } from './AnalysisProvenanceNote';
import { SnapshotProseDisclosure } from './SnapshotProseDisclosure';

interface SnapshotSummarySectionProps {
    /** 섹션 헤딩 텍스트. 생략 시 "최근 분석 요약". */
    title?: string;
    /** 캡션에 노출되는 심볼 표시명(예: "Apple Inc."). */
    displayName: string;
    /**
     * 캡션 문구·타임존을 고르는 데 쓴다(`AS_OF_CAPTION_KEY`, `formatSnapshotAsOf`).
     * 필수 prop이고 안전한 기본값이 없다 — 이 셸은 us-equity·kr-equity·crypto
     * 페이지 전부에서 렌더되므로, 기본값을 두면 KR·crypto 페이지가 "미국 장마감
     * 기준"으로 잘못 캡션된다.
     */
    marketProfile: MarketProfileId;
    /**
     * 스냅샷 행의 `generatedAt`. 있으면 h2 옆에 "지난 AI 분석" 배지를 렌더하고
     * 캡션에 실제 기준일을 노출한다. 없으면 시장별 고정 캡션으로 폴백한다(배지
     * 없음) — `AS_OF_CAPTION_KEY[marketProfile].fallback`.
     */
    asOf?: Date;
    /**
     * 스냅샷 `content`에서 읽은 데이터 기준(`readSnapshotBasis` — 부모 렌더러가 계산한다).
     * 있으면 캡션 날짜를 행의 `generatedAt`이 아니라 글이 실제로 쓴 **데이터 기준**
     * (`dataAsOf.barTime` → `analyzedAt`)에서 만든다(`resolveSnapshotAsOf`). 없거나 그
     * 필드가 비어 있으면 `asOf`(`generatedAt`)로 폴백한다. 실제 분석 시각을 싣는 탭(차트)만
     * 넘기면 된다.
     */
    basis?: SnapshotBasis;
    /**
     * 프리웜이 함께 구워 둔 평이화("쉽게보기") 산문. 있으면 이 셸이 토글을
     * 띄우고 산문/원문을 갈아 끼운다.
     *
     * 여섯 탭은 스냅샷이 있으면 클라이언트 AI 위젯을 마운트하지 않으므로
     * (XOR 게이팅), 토글이 붙을 자리가 여기밖에 없다.
     */
    plain?: string | null;
    /** 주제별로 나눈 쉬운 글(`PlainAnalysisSwitch`의 `sections`). 긴 종합 분석만 넘긴다. */
    plainSections?: readonly PlainSection[] | null;
    /**
     * 같은 화면에 라이브 AI 위젯이 따로 있는가.
     *
     * 두 곳에서 참이다. 차트 탭은 `AnalysisPanel`이 스트림으로 평이화를 받아 토글까지 소유하고, 종합 탭은 저장된 같은
     * 분석이 바로 아래 위젯에 쉬운 글과 함께 뜰 때다. 이 섹션은 그 위젯과 같은 내용을 SSR로 한 번 더 내는
     * 자리이고, 존재 이유는 **크롤러에게 본문을 실어 보내는 것**이다.
     *
     * 참이면 두 가지가 달라진다.
     *  - 자체 토글을 그리지 않는다(한 화면에 쉽게보기 두 개 방지)
     *  - 본문을 `SnapshotProseDisclosure`(`<details>`)로 감싸고 식별용
     *    `data-snapshot-prose` 표식을 단다. 접기는 그 컴포넌트가 루트의
     *    `data-analysis-view`를 관찰해 하는 것이라(표식 자체엔 CSS 규칙이
     *    없다) 라이브 위젯의 평이화가 뜨는 순간 **접힌다**(숨지 않는다).
     *    봇은 그 위젯의 평이화를 받지 못하므로(봇 가드) 접히지도 않는다.
     */
    duplicatesLiveWidget?: boolean;
    /**
     * 펼쳐 두는 결론 문장. 주면 산문과 출처 고지를 "자세히 보기"로 접는다(HTML에는 그대로 있다). 뉴스 탭처럼 산문보다
     * 그 아래 목록을 보러 오는 화면이 쓴다.
     */
    lead?: string;
    children: ReactNode;
}

/**
 * 기준일 캡션의 시장별 문구 — **카탈로그 키**로 들고 있는다.
 *
 * `fallback`은 기준 시각이 없을 때 쓰는 완결된 문장, `suffix`는 포맷한 날짜 뒤에 붙는
 * 접미사다. crypto는 정규장 마감이 없는 24/7 시장이라 "장마감" 대신 "UTC 기준"을 쓴다.
 * 날짜만 로케일화하고 접미사를 한국어로 두면 `/en/AAPL`이 `August 18, 2026 미국 장마감
 * 기준`처럼 반쪽 번역이 된다. `Record<MarketProfileId, …>`라 세 값을 모두 채우지 않으면
 * 컴파일이 막힌다.
 */
const AS_OF_CAPTION_KEY: Record<
    MarketProfileId,
    { fallback: string; suffix: string }
> = {
    'us-equity': {
        fallback: 'SnapshotSummarySection.asOfUsEquityFallback',
        suffix: 'SnapshotSummarySection.asOfUsEquity',
    },
    'kr-equity': {
        fallback: 'SnapshotSummarySection.asOfKrEquityFallback',
        suffix: 'SnapshotSummarySection.asOfKrEquity',
    },
    crypto: {
        fallback: 'SnapshotSummarySection.asOfCryptoFallback',
        suffix: 'SnapshotSummarySection.asOfCrypto',
    },
};

/**
 * pre-warm된 SEO 분석 스냅샷의 프로즈 콘텐츠를 감싸는 재사용 셸.
 *
 * 카드 셸은 이 섹션들이 실제로 나란히 놓이는 제품 전역 패턴(`SURFACE_CARD` + `p-6`)을 따른다.
 * 순수 프레젠테이션 서버 컴포넌트다 — 'use client' 없음, 데이터 페칭 없음, request context
 * 접근 없음.
 *
 * 프레임은 항상 그린다: 스냅샷·프로즈 존재 여부 판단은 호출부 책임이다. 프로즈가 없을 때
 * 빈 셸을 렌더하지 않으려면 호출부가 이 컴포넌트를 아예 마운트하지 않아야 한다(예:
 * `TechnicalSnapshotProse`가 summary 부재 시 `null`을 반환하는 것과 같은 계약).
 *
 * 캡션은 데이터 기준일을 노출한다 — `basis`(content)의 `dataAsOf.barTime` → `analyzedAt` →
 * `asOf`(행의 `generatedAt`) 순으로 기준 시각을 고르고, 주식은 그 시장의 **직전 완료 세션
 * 날짜**, 크립토는 UTC 시각까지 낸다(`resolveSnapshotAsOf`). 기준이 하나도 없으면 시장별 고정
 * 캡션으로 폴백한다. 두 경로 모두 렌더 중 `new Date()`를 호출하지 않는다 — 같은 캐시 엔트리가
 * 재검증 시점과 무관하게 항상 같은 문자열을 렌더한다(결정적 출력, cold-gen dynamic API 회피).
 *
 * `formatSnapshotAsOf`는 Invalid Date에 `null`을 반환한다(throw하지 않음). 배지("지난 AI 분석")와
 * 캡션 문구는 반드시 같은 조건에서 갈려야 하므로, 포맷된 문자열을 먼저 계산해 `null`을 기준
 * 시각 없음과 똑같이 취급한다.
 */
export function SnapshotSummarySection({
    title,
    displayName,
    marketProfile,
    asOf,
    basis,
    plain,
    plainSections,
    duplicatesLiveWidget = false,
    lead,
    children,
}: SnapshotSummarySectionProps) {
    const t = useTranslations('views.symbol');
    // 기본값을 파라미터 자리에 둘 수 없다 — 컴포넌트 본문 밖이라 훅이 아직 없다.
    const tMisc = useTranslations('shared.ui.misc');
    const resolvedTitle = title ?? tMisc('recentSummary');
    const locale = useResolvedLocale();
    const headingId = useId();
    // 배지와 캡션이 같은 조건에서 갈리도록 해석 결과(null 포함)에서 한 번에 만든다.
    const resolvedAsOf = resolveSnapshotAsOf(
        {
            barTimeMs: basis?.barTimeMs,
            analyzedAtMs: basis?.analyzedAtMs,
            generatedAtMs: asOf?.getTime(),
        },
        marketProfile
    );
    const formattedAsOf =
        resolvedAsOf === null
            ? null
            : formatSnapshotAsOf(resolvedAsOf.instant, marketProfile, locale, {
                  withTime: resolvedAsOf.withTime,
              });
    const captionKey = AS_OF_CAPTION_KEY[marketProfile];
    const caption =
        formattedAsOf === null
            ? `${displayName} | ${t(captionKey.fallback)}`
            : `${displayName} | ${formattedAsOf} ${t(captionKey.suffix)}`;

    const prose = (
        <>
            {/*
                `renderToggle`을 넘기지 않는다 — 이 컴포넌트는 서버 컴포넌트라
                함수 prop이 클라이언트 경계를 넘지 못한다("Functions cannot be
                passed directly to Client Components"). 기본 레이아웃이 이미
                토글을 우측 정렬로 올리므로 결과도 같다.
            */}
            {/*
                `keepRawCollapsed` — 쉽게보기가 기본이라도 전문가 분석 원문을 닫힌
                `<details>`로 DOM에 남긴다. 이 섹션은 크롤러에게 본문을 싣는 자리라 원문(지표·
                패턴 고유명)이 SSR HTML에서 빠지면 안 되고, 사람도 같은 토글로 펼쳐 볼 수
                있어 클로킹이 아니다(`PlainAnalysisSwitch` JSDoc).
            */}
            <PlainAnalysisSwitch
                plain={plain}
                sections={plainSections}
                hideToggle={duplicatesLiveWidget}
                hasLockedDetails={false}
                keepRawCollapsed
            >
                {children}
            </PlainAnalysisSwitch>
            {/*
                출처 고지는 이 셸이 **한 번만** 그린다 — 일곱 개 산문 렌더러가 모두
                이 셸을 감싸므로 렌더러마다 넣으면 일곱 곳을 고쳐야 하고 하나를
                빠뜨리면 그 탭만 고지 없이 나간다. `body` 안이라 `duplicatesLiveWidget`일
                때는 접히는 `<details>` 안에 들어간다(고지는 산문에 딸린 것이다).
            */}
            <AnalysisProvenanceNote marketProfile={marketProfile} />
        </>
    );

    const body = (
        <>
            <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                    <h2 id={headingId} className={HEADING_SECTION}>
                        {resolvedTitle}
                    </h2>
                    {/* 배지 앞 공백은 실제 텍스트다 — `gap-2`만 두면 섹션 textContent가
                        `최근 분석 요약지난 AI 분석`으로 붙는다(flex라 공백 노드는 화면에 안 보인다). */}
                    {formattedAsOf !== null && (
                        <>
                            {' '}
                            <span className="rounded-full border border-secondary-600 bg-secondary-900/60 px-2 py-0.5 text-xs font-medium text-secondary-300">
                                {t('SnapshotSummarySection.220156')}
                            </span>
                        </>
                    )}
                </div>
                {/* 기준일 캡션은 `<time dateTime>`으로 감싼다 — 사람이 읽는 날짜(시장 타임존·로케일
                    포맷)와 별개로 기계가 읽는 기준 시각을 함께 준다. `dateTime`이 있으면 `<time>`의
                    내용은 자유 텍스트라 캡션 문장을 통째로 담는다(문장을 쪼개지 않는다). */}
                <p className="text-xs text-secondary-400">
                    {resolvedAsOf === null || formattedAsOf === null ? (
                        caption
                    ) : (
                        <time dateTime={resolvedAsOf.instant.toISOString()}>
                            {caption}
                        </time>
                    )}
                </p>
            </div>
            {lead === undefined ? (
                prose
            ) : (
                <>
                    <p className="text-base leading-relaxed text-secondary-200">
                        {lead}
                    </p>
                    <MoreDetails>{prose}</MoreDetails>
                </>
            )}
        </>
    );

    return (
        <section
            aria-labelledby={headingId}
            /*
             * `data-snapshot-prose`는 이 섹션을 접지 않는다 — 식별/테스트용 표식일
             * 뿐이다. 실제 접기는 `SnapshotProseDisclosure`가 루트의
             * `data-analysis-view`를 `MutationObserver`로 관찰해 `<details>`의
             * `open`을 토글하는 방식으로 한다(CSS 규칙 없음).
             *
             * 이 섹션은 크롤러에게 본문을 노출하려고 넣은 SSR 형제 노드라
             * **DOM에서 지우면 안 된다.** `display: none`으로 감추면 구글이 그 텍스트를
             * 감가하지만 접힌 `<details>` 안의 텍스트는 동등하게 취급한다 — 그래서 숨김이
             * 아니라 아코디언이다(`SnapshotProseDisclosure`).
             *
             * 자기 평이화를 가진 섹션(나머지 다섯 탭)은 표식도 접기도 없다 —
             * 달면 쉽게보기일 때 스스로를 접어 토글째 사라진다. 표식은 "쉽게보기
             * 위젯이 따로 있고 이 섹션은 같은 내용을 중복 노출한다"는 뜻이다(차트 탭).
             */
            {...(duplicatesLiveWidget ? { 'data-snapshot-prose': '' } : {})}
            className={cn(SURFACE_CARD, 'flex flex-col gap-4 p-6')}
        >
            {duplicatesLiveWidget ? (
                <SnapshotProseDisclosure
                    summaryLabel={`${t('SnapshotSummarySection.disclosureSummary')} | ${caption}`}
                >
                    {body}
                </SnapshotProseDisclosure>
            ) : (
                body
            )}
        </section>
    );
}
