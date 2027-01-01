'use client';

/**
 * Client container for `/[symbol]/options`: owns the expiration selection and
 * the client-only staleness evaluation, and drills derived view models down.
 */

import { isEtRegularSessionOpen, type SlotMapping } from '@y0ngha/siglens-core';
import { startTransition, useEffect, useEffectEvent, useState } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import type { ClientOptionsSnapshot } from '@/entities/options-chain/lib/clientOptionsSnapshot';
import { AdSlot } from '@/features/ad-slot/ui/AdSlot';
import { useAnalysisSettingsHydrated } from '@/features/symbol-model/hooks/useAnalysisSettingsHydrated';
import { useSymbolModel } from '@/features/symbol-model/model/SymbolModelContext';
import type { TabKey } from '@/shared/config/marketProfile/types';
import { isOpenInterestSnapshotStale } from '@/shared/lib/options/openInterestStale';
import type { OptionsExpirationSelector } from '@/shared/lib/types';
import { CrossLinkCards } from '@/shared/ui/CrossLinkCards';
import { ExpirationSelector } from './ExpirationSelector';
import { useOptionsChainMetrics } from './hooks/useOptionsChainMetrics';
import { OpenInterestChart } from './OpenInterestChart';
import { OptionsAiAnalysis } from './OptionsAiAnalysis';
import { OptionsAiAnalysisError } from './OptionsAiAnalysisError';
import { OptionsAiAnalysisStaleNotice } from './OptionsAiAnalysisStaleNotice';
import { OptionsChainTable } from './OptionsChainTable';
import { OptionsMetricsRow } from './OptionsMetricsRow';
import { OptionsStaleDataBanner } from './OptionsStaleDataBanner';
import { StrikeVolumeChart } from './StrikeVolumeChart';

interface OptionsPageClientProps {
    symbol: string;
    /**
     * 이 종목의 탭 레일 탭 키(`symbolTabKeys`). 하단 `CrossLinkCards`가 레일에 없는 탭(ETF의 재무제표)을
     * 가리키지 않게 페이지가 넘긴다. 생략하면 미국 주식 프로필의 탭 전체다.
     */
    tabKeys?: readonly TabKey[];
    /** 펀드(ETF, ETN)인지. 하단 `CrossLinkCards`의 문구를 고른다. */
    isFund: boolean;
    companyName: string;
    /** 클라이언트가 읽는 필드만 남긴 스냅샷(`toClientOptionsSnapshot`). */
    snapshot: ClientOptionsSnapshot;
    slots: ReadonlyArray<SlotMapping | null>;
    /**
     * `true` when the SSR-persistent `<OptionsSnapshotProse>` (rendered by
     * `options/page.tsx` above this component) is already showing the same AI
     * conclusion.
     *
     * Hides the client widget's **view** (`hideView`) and its stale-data notice
     * so summary/perExpiration/signals are not rendered twice — but the widget
     * itself stays mounted, because it is the only caller of
     * `useRegisterShareable` on this tab and unmounting it means the header's
     * Share button never gets this tab's analysis data on exactly the symbols
     * that DO have a finished analysis.
     *
     * So this is no longer a true XOR: it selects which of {prose, live view} is
     * visible, not whether the widget runs. Defaults to `false` so callers that
     * don't pass it keep the live-view behavior.
     */
    hasSnapshotProse?: boolean;
}

const isSlotMapping = (s: SlotMapping | null): s is SlotMapping => s !== null;

/**
 * `/[symbol]/options` 페이지의 클라이언트 컨테이너.
 *
 * AI 분석 카드만 ErrorBoundary로 격리한다. yfinance 데이터 fetch는 RSC에서
 * 끝난 상태이므로 metrics/chart/table은 별도 fallback이 필요 없다.
 */
export function OptionsPageClient({
    symbol,
    companyName,
    snapshot,
    slots,
    hasSnapshotProse = false,
    tabKeys,
    isFund,
}: OptionsPageClientProps) {
    // 훅 선언 순서(REACT.md#HK-1):
    //   useState/useRef → 사용자 정의 훅 → useMemo/useCallback → derived → handlers → useEffect.
    // useEffectEvent 는 effect 가 deps 없이 최신 값을 읽는 stable handler 이므로
    // "handlers" 구간(useEffect 직전)에 둔다 — `AnalysisPanel.tsx` 의 canonical
    // 위치와 동일.
    const [expirationDate, setExpirationDate] =
        useState<OptionsExpirationSelector>(
            () => slots.find(isSlotMapping)?.expirationDate ?? 'all'
        );
    // oiStale 평가는 client-only.
    //   SSR(또는 initial client render)에서 `new Date()`로 평가하면 정규장
    //   boundary를 가로지르는 사용자에게 서버/클라이언트 결과가 어긋나
    //   hydration mismatch 경고가 발생한다. `now`를 useState(null)로 두고
    //   useEffect로 mount 직후 한 번만 채워 SSR 마크업은 항상 banner 없음
    //   상태로 통일한다. snapshot 참조가 갱신되면 자동으로 재평가된다.
    const [now, setNow] = useState<Date | null>(null);
    const { modelId, reasoning } = useSymbolModel();
    const isSettingsHydrated = useAnalysisSettingsHydrated();
    const validSlots = slots.filter(isSlotMapping);
    // (chain, metrics, oiByStrike)를 한 번 산출해 지표 행·차트·표에 prop-drill 한다.
    // 자식이 각자 pickActiveChain·summarizeChainForLlm·aggregateOpenInterest를
    // 돌리면 칩 전환마다 같은 계산이 반복된다.
    const chainMetrics = useOptionsChainMetrics(snapshot, expirationDate);
    // 마운트 이후 + 미국 정규장 밖. 서버·첫 렌더는 항상 false.
    const afterHours = now !== null && !isEtRegularSessionOpen(now);
    const oiStale = afterHours && isOpenInterestSnapshotStale(snapshot);
    const nearestExpiry = snapshot.chains[0]?.expirationDate ?? '';
    // `cacheOnly`(=oiStale)는 마운트 이후에야 확정된다. 그 전에 분석 쿼리가 돌면
    // stale OI로 생성 모드 요청이 나가므로, 평가가 끝나기 전에는 쿼리를 켜지 않는다.
    const analysisReady = isSettingsHydrated && now !== null;
    // handlers — useEffectEvent 는 stable reference 이므로 deps 에 넣지 않는다
    // (REACT.md#EF-2). 다만 useEffectEvent 자체는 react/set-state-in-effect
    // lint 를 피하게 해주지 않는다(oxlint 가 그 본문의 setState 도 추적한다). lint
    // 를 만족시키는 것은 startTransition 래핑이다 — 그 콜백 안의 setState 는 effect
    // 본문의 동기 호출로 취급되지 않는다.
    const captureNow = useEffectEvent((): void => {
        startTransition(() => {
            setNow(new Date());
        });
    });
    useEffect(() => {
        captureNow();
    }, []);

    return (
        // page.tsx가 이미 <main> landmark로 감싸므로 여기는 일반 컨테이너만.
        // 중첩 <main>은 invalid HTML이고 screen reader landmark navigation을
        // 깬다.
        // 가로 폭·inset은 page.tsx의 <main>이 단일 소스로 정한다. 여기서 다시
        // 적용하면 이중 inset이 걸려 위쪽 OptionsSnapshotProse 카드와 폭이 어긋나므로,
        // 이 컨테이너 고유 관심사인 세로 간격/패딩만 둔다.
        <div className="space-y-6 py-6">
            <ExpirationSelector
                slots={validSlots}
                value={expirationDate}
                onChange={setExpirationDate}
            />

            {oiStale && <OptionsStaleDataBanner />}

            {/* OptionsAiAnalysis(클라 위젯)와 OptionsSnapshotProse(page.tsx가
                위에 렌더하는 SSR 프로즈)는 같은 AI 결론(summary/perExpiration/
                signals)을 그린다. 둘 다 보이면 사용자·스크린리더에 중복이고
                중복 콘텐츠 SEO 리스크라, 프로즈가 있으면 위젯은 `hideView`로
                **뷰만** 끈다. 마운트는 유지한다 — 이 탭에서 useRegisterShareable을
                호출하는 곳이 여기뿐이라, 언마운트하면 완료된 분석이 있는 종목일수록
                헤더 공유 버튼이 데이터를 등록받지 못한다.

                OI/호가가 stale하면(정규장 밖 + 스냅샷 stale) 핵심 지표(Max Pain,
                P/C, top OI/IV/mid·spread)가 무력화되므로 그 입력으로 **새** 분석을
                만들지는 않는다. 대신 프로즈가 보이는 상황이면 장중에 만들어둔 캐시가
                있다는 뜻이므로 `cacheOnly`로 그것만 읽어 공유 데이터를 채운다(미스면
                아무것도 만들지 않는다).

                따라서 안내 카드는 "stale인데 보여줄 프로즈도 없는" 경우에만 띄운다.
                ErrorBoundary 분기는 위젯이 실제로 도는 경로에만 필요하다. */}
            {oiStale && !hasSnapshotProse && <OptionsAiAnalysisStaleNotice />}
            {(!oiStale || hasSnapshotProse) && (
                <ErrorBoundary FallbackComponent={OptionsAiAnalysisError}>
                    <OptionsAiAnalysis
                        symbol={symbol}
                        companyName={companyName}
                        expirationDate={expirationDate}
                        modelId={modelId}
                        reasoning={reasoning}
                        isSettingsHydrated={analysisReady}
                        hideView={hasSnapshotProse}
                        cacheOnly={oiStale}
                        snapshotCapturedAt={snapshot.capturedAt}
                        showSnapshotBasis={afterHours && !oiStale}
                    />
                </ErrorBoundary>
            )}

            <OptionsMetricsRow
                expirationDate={expirationDate}
                metrics={chainMetrics.metrics}
                nearestExpiry={nearestExpiry}
                oiStale={oiStale}
                capturedAt={snapshot.capturedAt}
                showCapturedCaption={afterHours && !oiStale}
            />

            {/* 광고 — 핵심 지표를 본 뒤, 행사가별 차트 앞. 위쪽 AI 카드는 상태에 따라 높이가 바뀌지만, 그 카드의 버튼과 광고
                사이에는 지표 행 전체가 있다. 지표 카드의 ⓘ 버튼은 이름 줄에 있어 아래의 값 줄과 여백이 광고와 떼어 놓는다. */}
            <AdSlot placement="symbol-content" />

            <div className="space-y-4">
                <OpenInterestChart
                    underlyingPrice={snapshot.underlyingPrice}
                    oiByStrike={chainMetrics.oiByStrike}
                    maxPain={chainMetrics.metrics?.maxPain ?? null}
                    oiStale={oiStale}
                />

                <StrikeVolumeChart
                    underlyingPrice={snapshot.underlyingPrice}
                    chain={chainMetrics.chain}
                />
            </div>

            <OptionsChainTable
                symbol={symbol}
                expirationDate={expirationDate}
                underlyingPrice={snapshot.underlyingPrice}
                chain={chainMetrics.chain}
                oiByStrike={chainMetrics.oiByStrike}
                metrics={chainMetrics.metrics}
                oiStale={oiStale}
                nearestExpiry={nearestExpiry}
            />

            <CrossLinkCards
                symbol={symbol}
                current="options"
                tabKeys={tabKeys}
                isFund={isFund}
            />
        </div>
    );
}
