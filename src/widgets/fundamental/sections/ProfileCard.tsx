import type { FundamentalProfile } from '@y0ngha/siglens-core';
/**
 * 기업 프로필 카드 — 회사명·섹터·시가총액과 CEO·웹사이트 행. 외부 값 정규화는 `utils/profileLinks`.
 */
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { cn } from '@/shared/lib/cn';
import { formatCompactCurrency } from '@/shared/lib/priceFormat';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { EmptySectionCard } from '@/shared/ui/EmptySectionCard';
import {
    normalizeCeo,
    normalizeWebsite,
} from '@/widgets/fundamental/utils/profileLinks';

const HEADING_ID = 'profile-heading';
const HEADING_CLASS_NAME = HEADING_SECTION;

interface ProfileCardProps {
    profile: FundamentalProfile | null;
    descriptionSlot: ReactNode;
    /** 펀드 소개로 그린다: 값이 0 이하인 시가총액과 CEO 줄을 뺀다. `false`면 회사 프로필이다. */
    isFund: boolean;
}

/** 기업 프로필 카드. 프로필이 없으면 설명 슬롯만 담은 빈 카드를 그린다. */
export function ProfileCard({
    profile,
    descriptionSlot,
    isFund,
}: ProfileCardProps) {
    const t = useTranslations('widgets.fundamental');
    const locale = useResolvedLocale();
    if (profile === null) {
        return (
            <EmptySectionCard
                headingId={HEADING_ID}
                title={t('ProfileCard.56679f')}
                headingClassName={HEADING_CLASS_NAME}
            >
                {descriptionSlot}
            </EmptySectionCard>
        );
    }

    const formattedMarketCap = formatCompactCurrency(
        profile.marketCap,
        profile.symbol,
        locale
    );

    // 공급자는 펀드의 시가총액을 모르면 0으로 준다.
    const showsMarketCap = !isFund || profile.marketCap > 0;
    const ceo = isFund ? null : normalizeCeo(profile.ceo);
    const website = normalizeWebsite(profile.website);

    return (
        <section
            aria-labelledby={HEADING_ID}
            className={cn(SURFACE_CARD, 'p-6')}
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 id={HEADING_ID} className={HEADING_CLASS_NAME}>
                        {profile.companyName}
                        <span className="ml-2 text-base font-normal text-secondary-400">
                            ({profile.symbol})
                        </span>
                    </h2>
                    <p className="mt-1 text-sm text-secondary-400">
                        {profile.sector}
                        {profile.industry ? ` / ${profile.industry}` : ''}
                    </p>
                </div>
                {showsMarketCap && (
                    <div className="text-right">
                        <span className="text-xs tracking-[0.01em] text-secondary-400">
                            {t('ProfileCard.cf643b')}
                        </span>
                        <p className="font-mono text-lg font-medium tabular-nums">
                            {formattedMarketCap}
                        </p>
                    </div>
                )}
            </div>

            <dl className="mt-4 grid grid-cols-1 gap-y-2 sm:grid-cols-2">
                {ceo !== null && (
                    <div className="flex gap-2">
                        <dt className="w-10 shrink-0 text-sm text-secondary-400">
                            CEO
                        </dt>
                        <dd className="text-sm">{ceo}</dd>
                    </div>
                )}
                {website !== null && (
                    <div className="flex gap-2">
                        <dt className="w-10 shrink-0 text-sm text-secondary-400">
                            {t('ProfileCard.9f451a')}
                        </dt>
                        {/* 긴 주소(ETF 운용사의 상품 페이지 등)는 슬래시마다 끊을 곳이 없어 카드 밖으로 나갔다(390px 실측). */}
                        <dd className="min-w-0 text-sm break-all">
                            <a
                                href={website.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded text-secondary-400 underline underline-offset-2 transition-colors hover:text-secondary-100 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:ring-offset-secondary-800 focus-visible:outline-none"
                                translate="no"
                            >
                                {website.label}
                            </a>
                        </dd>
                    </div>
                )}
            </dl>

            {descriptionSlot}
        </section>
    );
}
