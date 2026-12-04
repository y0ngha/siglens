import type { Bar, IndicatorResult } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { type MarketProfileId } from '@/shared/config/marketProfile/types';
import { guideCategoryPath, guideEntryPath } from '@/shared/lib/guidePaths';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import {
    buildTechnicalFactsSummaryModel,
    technicalFactsMacdMomentumLabel,
    technicalFactsRsiZone,
    DIRECTION_LABEL_KEY,
    RSI_ZONE_LABEL_KEY,
} from './utils/technicalFacts';

/** `TechnicalFactsSummary`가 그려지는 자리(`placement` JSDoc). */
export type TechnicalFactsPlacement = 'panel' | 'page';

interface TechnicalFactsSummaryProps {
    symbol: string;
    /**
     * 서술 문장·소제목의 주어(`애플(AAPL)`). 생략하면 티커(`symbol`)를 쓴다.
     * 첫 문장이 검색 스니펫으로 쓰이므로 호출부가 `symbolFactsSubject`로 만들어 넘긴다.
     */
    subject?: string;
    bars: readonly Bar[];
    indicators: IndicatorResult;
    /**
     * Market profile id — drives price formatting.
     * Defaults to 'us-equity' (fixed 2dp) for backward compatibility.
     * Pass 'crypto' to enable dynamic-by-magnitude precision for sub-cent tokens.
     */
    marketProfile?: MarketProfileId;
    /**
     * 어디에 그려지는 사본인가(기본 `panel`). `data-technical-facts`로 나가며,
     * `globals.css`가 이 값으로 중복을 정리한다.
     *
     * - `panel`: 차트 탭 AI 패널(`ChartContent`) 안의 라이브 사본. 사용자가 보는 자리다.
     * - `page`: `[symbol]/page.tsx`의 영구 서버 sibling. 패널 사본은 차트의 Suspense
     *   경계 안이라, 그 경계가 React의 progressive chunk(약 12.8KB)를 넘으면 raw HTML의
     *   `<div hidden id="S:n">` 숨김 청크로 밀린다 — JS를 실행하지 않는 크롤러(Naver
     *   Yeti·Daumoa)는 거기 든 사실 요약을 못 본다. 이 사본은 경계 밖에 인라인으로 남아
     *   그 크롤러들의 몫이고, 패널 사본이 DOM에 있으면 CSS로 감춘다(`body:has(...)`) —
     *   사람이 보는 화면은 예전과 같다.
     */
    placement?: TechnicalFactsPlacement;
}

/**
 * AI 서사가 없을 때(cold-miss) AI 패널 슬롯을 채우는 결정적 사실 층.
 * 차트가 시각화하는 것과 동일한 실측 데이터를 크롤 가능한 텍스트로 노출한다
 * (클로킹 아님 — 사용자에게도 동일하게 보임). LLM 비용 0.
 */
export function TechnicalFactsSummary({
    symbol,
    subject = symbol,
    bars,
    indicators,
    marketProfile = 'us-equity',
    placement = 'panel',
}: TechnicalFactsSummaryProps) {
    const t = useTranslations('views.symbol');
    // extract.mjs의 동적 키 탐지는 "이 파일 안에서 번역자를 직접 호출하는 패턴"만
    // 본다 — 아래 `tLabel(RSI_ZONE_LABEL_KEY[...])`/`tLabel(DIRECTION_LABEL_KEY[...])`
    // 직접 호출이 있어야 `shared.enumLabel`이 이 라우트의 클라이언트 번들에 실린다
    // (fearGreedLabels.ts의 SENTIMENT_LABEL_KEY export 주석 참고).
    const tLabel = useTranslations('shared.enumLabel');
    const headingId = useId();
    const tFacts = useTranslations('views.symbol.technicalFacts');
    // `if (!model) return null`보다 **위**여야 한다. 아래에 두면 지표가 없는
    // 종목에서만 훅이 하나 줄어 훅 순서가 깨진다.
    const tMisc = useTranslations('shared.ui.misc');
    const model = buildTechnicalFactsSummaryModel(
        bars,
        indicators,
        subject,
        marketProfile,
        tFacts
    );
    if (!model) return null;
    const { facts, change } = model;
    // 번역자를 키 리터럴로 직접 부른다 — extract.mjs가 이 호출만 보고 키를 라우트 번들에 싣는다.
    const guideLinks = [
        {
            href: guideEntryPath('indicators', 'rsi'),
            label: t('TechnicalFactsSummary.guideRsi'),
        },
        {
            href: guideEntryPath('indicators', 'macd'),
            label: t('TechnicalFactsSummary.guideMacd'),
        },
        {
            href: guideCategoryPath('indicators'),
            label: t('TechnicalFactsSummary.guideIndicators'),
        },
    ];

    return (
        <section
            aria-labelledby={headingId}
            data-technical-facts={placement}
            className="flex flex-col gap-3 rounded-lg bg-secondary-800 p-4"
        >
            <h2
                id={headingId}
                className="text-sm font-semibold text-secondary-200"
            >
                {t('TechnicalFactsSummary.170a59', { v0: subject })}
            </h2>
            {/* 서술 문장이 표(`<dl>`)보다 **DOM에서 앞서야** 한다 — 네이버는 본문
                첫 텍스트로 스니펫을 만들므로, 표가 앞서면 스니펫이 숫자 나열이 된다. */}
            <div className="space-y-1 text-sm leading-6 text-secondary-300">
                {model.narrative.map(line => (
                    <p key={line}>{line}</p>
                ))}
            </div>
            <dl className="grid grid-cols-1 gap-2 text-sm text-secondary-300">
                <div className="flex justify-between gap-4">
                    <dt className="text-secondary-400">
                        {t('TechnicalFactsSummary.497d1e')}
                        {/* 지연 시세를 실시간으로 오독하지 않도록 라벨에 바로 붙인다.
                            값 옆이 아니라 라벨에 두는 이유: 가격·등락률과 한 줄에 섞이면
                            숫자의 일부처럼 읽힌다. */}
                        {model.quoteDelayMinutes > 0 && (
                            <span className="ml-1 text-xs font-normal text-secondary-500">
                                {/* 괄호를 메시지 안에 둔다 — 로케일마다
                                    괄호 문자가 다르다(zh는 전각). */}
                                {t('TechnicalFactsSummary.e532e4', {
                                    v0: model.quoteDelayMinutes,
                                })}
                            </span>
                        )}
                    </dt>
                    <dd>
                        {model.priceText}{' '}
                        <span className={change.colorClass}>
                            {change.text ?? tMisc('flatChange')}
                        </span>
                    </dd>
                </div>
                {facts.rsi !== null && (
                    <div className="flex justify-between gap-4">
                        <dt className="text-secondary-400">RSI</dt>
                        {/* 괄호를 메시지 안에 둔다 — 로케일마다 괄호 문자가 다르다(zh는 전각). */}
                        <dd>
                            {t('TechnicalFactsSummary.rsiValue', {
                                v0: facts.rsi.toFixed(1),
                                v1: tLabel(
                                    RSI_ZONE_LABEL_KEY[
                                        technicalFactsRsiZone(facts.rsi)
                                    ]
                                ),
                            })}
                        </dd>
                    </div>
                )}
                {facts.macdHistogram !== null && (
                    <div className="flex justify-between gap-4">
                        <dt className="text-secondary-400">
                            {t('TechnicalFactsSummary.d8446c')}
                        </dt>
                        <dd>
                            {tLabel(
                                DIRECTION_LABEL_KEY[
                                    technicalFactsMacdMomentumLabel(
                                        facts.macdHistogram
                                    )
                                ]
                            )}
                        </dd>
                    </div>
                )}
                <div className="flex justify-between gap-4">
                    <dt className="text-secondary-400">
                        {t('TechnicalFactsSummary.recentBarsPosition', {
                            v0: model.recentBarsWindow,
                        })}
                    </dt>
                    {/* `%`를 JSX에 따로 두지 않는다 — 기호 위치가 로케일마다 달라
                        메시지 안에 둬야 번역자가 정한다. */}
                    <dd>
                        {t('TechnicalFactsSummary.269f7b', {
                            v0: facts.pctFrom52wHigh.toFixed(1),
                            v1: facts.pctAbove52wLow.toFixed(1),
                        })}
                    </dd>
                </div>
            </dl>
            {/* 표의 지표를 설명하는 가이드로 보내는 보조 내비. 색인 차트 탭(sitemap 전체)이
                가이드로 내부 링크를 보내는 자리다. 대상은 4개 로케일 모두 있는 항목만 —
                howto는 ko 전용이라 넣지 않는다. 사본이 panel·page 두 개라 prefetch를 끈다. */}
            <nav
                aria-label={t('TechnicalFactsSummary.guideLinksLabel')}
                className="flex flex-wrap gap-x-4 text-xs"
            >
                {guideLinks.map(({ href, label }) => (
                    <Link
                        key={href}
                        href={href}
                        prefetch={false}
                        // 상자 자체를 44px로 둔다. 링크가 두 줄로 감기면(en·ja) 보이지 않는 누름 영역(`TOUCH_TARGET_44`)은
                        // 위아래 줄의 영역과 겹쳐 엉뚱한 링크가 눌린다(DESIGN.md#DS-23).
                        className="inline-flex min-h-11 items-center rounded text-primary-400 hover:text-primary-300 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
                    >
                        {label}
                    </Link>
                ))}
            </nav>
            <p className="text-xs text-secondary-400">
                {t('TechnicalFactsSummary.beae1d')}
            </p>
        </section>
    );
}
