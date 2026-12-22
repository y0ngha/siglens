'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useRef, useState } from 'react';
import { BUTTON_PRIMARY, TOUCH_TARGET_44 } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { LINK_ACCENT } from '@/shared/lib/linkStyles';
import { preferredScrollBehavior } from '@/shared/lib/scrollBehavior';
import {
    HEADING_SECTION,
    HEADING_SUBSECTION,
} from '@/shared/lib/typographyStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { usePortfolioSection } from '../hooks/usePortfolioSection';
import { ACTION_BUTTON } from '../lib/holdingStyles';
import { HoldingForm } from './HoldingForm';
import { HoldingRow } from './HoldingRow';
import { HoldingsSkeleton } from './HoldingsSkeleton';

const EMPTY_PANEL =
    'rounded-lg border border-dashed border-secondary-700 px-4 py-6 text-center text-sm text-secondary-400';

interface PortfolioSectionProps {
    /**
     * 추가 폼의 시작 심볼. `/portfolio`가 `/[symbol]/position`의 CTA에서 넘어온
     * `?symbol=` 쿼리를 그대로 넘긴다.
     */
    defaultSymbol?: string;
    /**
     * 저장·삭제 성공 직후 호출된다. `/portfolio`는 같은 보유종목을 서버에서 읽어
     * 위치 카드를 그리므로, 여기서 `router.refresh()`를 걸어 카드를 다시 맞춘다.
     */
    onHoldingsChange?: () => void;
}

/** Section for managing the member's portfolio holdings: list + inline edit + inline delete confirm + add form. */
export function PortfolioSection({
    defaultSymbol,
    onHoldingsChange,
}: PortfolioSectionProps = {}) {
    const t = useTranslations('features.portfolio-management');
    const {
        holdings,
        listView,
        refetch,
        headingRef,
        statusMessage,
        offersMailReport,
        editingSymbol,
        confirmingDeleteSymbol,
        deletingSymbol,
        deleteError,
        startEdit,
        cancelEdit,
        saveEdit,
        requestDelete,
        cancelDelete,
        confirmDelete,
        addHolding,
    } = usePortfolioSection({ onHoldingsChange });
    // 보유종목이 없으면 추가 폼을 접어 두고 빈 상자의 "종목 추가하기"(채움)를 이 화면의 주 버튼으로 둔다.
    // 누르면 폼이 열리고 버튼은 사라져, 폼의 "추가"가 하나 남은 채움 버튼이 된다(DESIGN.md#DS-20). 종목
    // 화면의 CTA에서 `?symbol=`을 들고 왔으면 이미 추가하러 온 것이라 처음부터 연다.
    // 한 번 열린 폼은 접지 않는다 — 목록이 있어 보이던 폼이 마지막 종목을 지운 순간 사라지면 쓰던 자리가
    // 없어진다. 목록이 보이면 연 것으로 친다(렌더 중 조정, REACT.md#EF-1).
    const isListSettled = listView === 'empty' || listView === 'list';
    const [isAddFormOpen, setIsAddFormOpen] = useState(false);
    if (listView === 'list' && !isAddFormOpen) setIsAddFormOpen(true);
    const showsAddForm =
        isListSettled && (isAddFormOpen || defaultSymbol !== undefined);
    const focusOnMountRef = useRef(false);
    // 폼이 버튼 누름으로 열렸을 때만 첫 입력칸으로 보낸다. 칸은 자동완성·칩으로 모양이 바뀌어 특정 ref 대신
    // 영역 안의 첫 입력을 찾는다(종목이 이미 골라져 있으면 수량 칸이다).
    const attachAddSection = useCallback((section: HTMLDivElement | null) => {
        if (section === null || !focusOnMountRef.current) return;
        focusOnMountRef.current = false;
        section
            .querySelector<HTMLInputElement>('input:not([type="hidden"])')
            ?.focus({ preventScroll: true });
        section.scrollIntoView({
            block: 'center',
            behavior: preferredScrollBehavior(),
        });
    }, []);
    const openAddForm = (): void => {
        focusOnMountRef.current = true;
        setIsAddFormOpen(true);
    };

    return (
        <div className="space-y-4">
            <div>
                <h2
                    ref={headingRef}
                    tabIndex={-1}
                    className={cn(
                        HEADING_SECTION,
                        'rounded focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none'
                    )}
                >
                    {t('PortfolioSection.cae421')}
                </h2>
                <p className="mt-1 text-sm text-secondary-400">
                    {t('PortfolioSection.060e90')}
                </p>
            </div>

            <div role="status" aria-live="polite" className="min-h-5 text-sm">
                {statusMessage && (
                    <span className="text-ui-success-text">
                        {statusMessage}
                    </span>
                )}
                {offersMailReport && (
                    <>
                        {' '}
                        <Link
                            href="/email-report"
                            prefetch={false}
                            className={cn(LINK_ACCENT, TOUCH_TARGET_44)}
                        >
                            {t('PortfolioSection.mailReport')}
                        </Link>
                    </>
                )}
            </div>

            {listView === 'loading' && <HoldingsSkeleton />}

            {listView === 'error' && (
                <div role="alert" className={EMPTY_PANEL}>
                    <p>{t('PortfolioSection.4e29b2')}</p>
                    <button
                        type="button"
                        onClick={refetch}
                        className={cn(ACTION_BUTTON, 'mt-3')}
                    >
                        {t('PortfolioSection.0c767c')}
                    </button>
                </div>
            )}

            {/* 처음 온 회원이 할 일은 첫 종목을 등록하는 것이라 빈 상자 안의 "종목 추가하기"가 이 화면의 채움
                주 버튼이다. 폼이 열리면 사라진다(위 `showsAddForm`). */}
            {listView === 'empty' && (
                <div className={EMPTY_PANEL}>
                    <p>{t('PortfolioSection.20b566')}</p>
                    {!showsAddForm && (
                        <button
                            type="button"
                            onClick={openAddForm}
                            className={cn(
                                BUTTON_PRIMARY,
                                'mt-3 h-11 px-5 text-sm'
                            )}
                        >
                            {t('PortfolioSection.addFirst')}
                        </button>
                    )}
                </div>
            )}

            {listView === 'list' && (
                <ul className="space-y-2">
                    {holdings.map(holding => (
                        <HoldingRow
                            key={holding.symbol}
                            holding={holding}
                            isEditing={editingSymbol === holding.symbol}
                            isConfirmingDelete={
                                confirmingDeleteSymbol === holding.symbol
                            }
                            isDeleting={deletingSymbol === holding.symbol}
                            deleteError={
                                deleteError?.symbol === holding.symbol
                                    ? deleteError.message
                                    : null
                            }
                            onStartEdit={startEdit}
                            onCancelEdit={cancelEdit}
                            onSaveEdit={saveEdit}
                            onRequestDelete={requestDelete}
                            onCancelDelete={cancelDelete}
                            onConfirmDelete={confirmDelete}
                        />
                    ))}
                </ul>
            )}

            {showsAddForm && (
                <div
                    ref={attachAddSection}
                    className="space-y-2 border-t border-secondary-700 pt-4"
                >
                    <h3 className={HEADING_SUBSECTION}>
                        {t('PortfolioSection.0a4e7f')}
                    </h3>
                    <HoldingForm
                        defaultSymbol={defaultSymbol}
                        onSubmit={addHolding}
                    />
                </div>
            )}
        </div>
    );
}
