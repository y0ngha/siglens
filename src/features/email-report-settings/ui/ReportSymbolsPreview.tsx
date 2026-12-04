/**
 * @file 리포트 대상 종목 미리보기(서버 컴포넌트)와 그 데이터 모양. 데이터는 `/email-report`의
 * `loadReportPreview`가 만든다.
 */

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import {
    type ReportPreviewSummary,
    summarizeReportPreview,
} from '../lib/reportPreviewSummary';
import {
    REPORT_SYMBOLS_HEADING_ID,
    REPORT_SYMBOLS_PREVIEW_ID,
} from '../lib/reportSymbolsPreviewIds';
import {
    ReportSymbolChip,
    type ReportSymbolChipMode,
} from './ReportSymbolChip';
import { ReportSymbolRow } from './ReportSymbolRow';

/** 미리보기 종목 하나의 데이터. 서버(`loadReportPreview`)가 만든다. */
export interface ReportPreviewChip {
    symbol: string;
    /** 보유·관심종목 행의 표시명. 없으면 심볼만 보인다. */
    name: string | null;
}

/** 미리보기 전체 — 배치의 `selectReportSymbols`와 같은 선택을 서버가 계산한 결과. */
export interface ReportSymbolsPreviewData {
    full: ReportPreviewChip[];
    brief: ReportPreviewChip[];
    /** 회원이 리포트에서 뺀 종목 중 보유·관심종목에 아직 있는 것(다시 넣을 수 있다). */
    excluded: ReportPreviewChip[];
    /**
     * 뺀 종목 중 보유·관심종목에서 이미 사라진 것. 리포트엔 영향이 없지만 제외 상한을 차지하므로
     * 기록을 지울 수 있게 따로 보여 준다. 이름은 알 수 없어 `name`은 늘 `null`이다.
     */
    staleExcluded: ReportPreviewChip[];
}

interface ReportSymbolsPreviewProps {
    /** `null`이면 조회 실패 — 안내만 그린다. */
    preview: ReportSymbolsPreviewData | null;
    /** 상세로 받을 수 있는 종목 수 상한 — 안내 문장에 넣는다. 선택이 쓰는 상수를 호출 측(app)이 넘긴다. */
    detailLimit: number;
    /**
     * 지운 종목의 제외 기록 안내에 보이는 한도 — 기록이 이 상한을 차지한다는 것을 알려 지우게
     * 한다. 액션이 막는 상수를 호출 측(app)이 넘긴다.
     */
    excludedLimit: number;
}

interface ChipGroupProps {
    /** 묶음 이름 — 보이는 라벨이자 `role="group"`의 이름. */
    label: string;
    chips: ReportPreviewChip[];
    mode: ReportSymbolChipMode;
    /** 묶음 아래 한 줄 설명(버튼을 누르면 어떻게 되는지). */
    hint?: string;
}

/** 미리보기가 그리는 칩 묶음 하나 — `id`는 목록 key다. */
interface ChipGroupEntry extends ChipGroupProps {
    id: 'excluded' | 'staleExcluded';
}

function ChipGroup({ label, chips, mode, hint }: ChipGroupProps) {
    if (chips.length === 0) return null;
    return (
        <div role="group" aria-label={label} className="space-y-2">
            <p className="text-xs font-medium text-secondary-400">{label}</p>
            {hint && (
                <p className="text-xs leading-relaxed text-secondary-400">
                    {hint}
                </p>
            )}
            <ul className="flex flex-wrap gap-2">
                {chips.map(chip => (
                    <ReportSymbolChip
                        key={chip.symbol}
                        symbol={chip.symbol}
                        name={chip.name}
                        mode={mode}
                    />
                ))}
            </ul>
        </div>
    );
}

interface PreviewContainerProps {
    children: ReactNode;
}

/**
 * 포커스 복귀 지점. 종목을 빼거나 다시 넣어 목록이 바뀌면 눌렀던 버튼이 사라지므로, 훅이 성공 후 이 컨테이너로
 * 포커스를 옮긴다(`tabIndex={-1}`은 프로그램 포커스만 허용). 섹션 제목을 이름으로 쓴다.
 */
function PreviewContainer({ children }: PreviewContainerProps) {
    return (
        <div
            id={REPORT_SYMBOLS_PREVIEW_ID}
            role="group"
            aria-labelledby={REPORT_SYMBOLS_HEADING_ID}
            tabIndex={-1}
            className="space-y-4 rounded-lg focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
        >
            {children}
        </div>
    );
}

interface PreviewSummaryTextProps {
    summary: ReportPreviewSummary;
    detailLimit: number;
}

/** 목록 위 한 줄 — 상세 상한 안내, 모두 뺀 상태, 빈 상태 중 하나. */
function PreviewSummaryText({ summary, detailLimit }: PreviewSummaryTextProps) {
    const t = useTranslations('features.email-report-settings');
    switch (summary.kind) {
        case 'counts':
            return (
                <p className="text-sm leading-relaxed text-secondary-400">
                    {t('ReportSymbolsPreview.detailHint', { v0: detailLimit })}
                </p>
            );
        case 'allExcluded':
            return (
                <p className="text-sm leading-relaxed text-secondary-300">
                    {t('ReportSymbolsPreview.allExcluded')}
                </p>
            );
        case 'empty':
            return (
                // 두 문장을 코드에서 이어 붙이지 않고 문단을 나눈다 — 문장 간격·어순은 로케일마다 다르다.
                <div className="text-sm text-secondary-400">
                    <p className="text-secondary-300">
                        {t('ReportSymbolsPreview.d406d7')}
                    </p>
                    <p className="mt-1">
                        {t('ReportSymbolsPreview.emptyBriefing')}
                    </p>
                    {/* 홈의 검색 상자(`#search`)로 간다. */}
                    <Link href="/#search" className={LINK_ACTION}>
                        {t('ReportSymbolsPreview.searchLink')}{' '}
                        <span aria-hidden="true">→</span>
                    </Link>
                </div>
            );
    }
}

/**
 * 설정 페이지의 "리포트에 담기는 종목" — 배치가 쓰는 `selectReportSymbols`와 같은 선택을 서버에서 한 번 계산해
 * 받는다. 담기는 종목은 한 줄씩(상세 먼저, 그다음 요약) "상세" 스위치와 "빼기"를 달고, 그 아래에 뺀 종목과 목록에서
 * 지운 종목의 제외 기록 묶음이 온다. 이 컴포넌트는 서버 컴포넌트로 렌더되고, 줄의 스위치·버튼(`ReportSymbolRow`)과
 * 칩의 다시 넣기 버튼(`ReportSymbolChip`)만 클라이언트 컴포넌트다.
 */
export function ReportSymbolsPreview({
    preview,
    detailLimit,
    excludedLimit,
}: ReportSymbolsPreviewProps) {
    const t = useTranslations('features.email-report-settings');
    if (preview === null) {
        return (
            <PreviewContainer>
                <p className="text-sm text-secondary-400">
                    {t('ReportSymbolsPreview.2f3e5b')}
                </p>
            </PreviewContainer>
        );
    }
    const summary = summarizeReportPreview({
        full: preview.full.length,
        brief: preview.brief.length,
        excluded: preview.excluded.length,
    });
    const rows = [
        ...preview.full.map(chip => ({ ...chip, isDetail: true })),
        ...preview.brief.map(chip => ({ ...chip, isDetail: false })),
    ];
    const groups: readonly ChipGroupEntry[] = [
        {
            id: 'excluded',
            label: t('ReportSymbolsPreview.excludedGroup'),
            chips: preview.excluded,
            mode: 'include',
        },
        {
            id: 'staleExcluded',
            label: t('ReportSymbolsPreview.staleExcludedGroup'),
            hint: t('ReportSymbolsPreview.staleExcludedHint', {
                v0: excludedLimit,
            }),
            chips: preview.staleExcluded,
            mode: 'clear',
        },
    ];
    return (
        <PreviewContainer>
            <PreviewSummaryText summary={summary} detailLimit={detailLimit} />
            {rows.length > 0 && (
                <ul className="divide-y divide-secondary-700">
                    {rows.map(row => (
                        <ReportSymbolRow
                            key={row.symbol}
                            symbol={row.symbol}
                            name={row.name}
                            isDetail={row.isDetail}
                        />
                    ))}
                </ul>
            )}
            {groups.map(({ id, ...group }) => (
                <ChipGroup key={id} {...group} />
            ))}
        </PreviewContainer>
    );
}
