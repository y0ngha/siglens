import type { FundamentalPeerInput } from '@y0ngha/siglens-core';
/**
 * 동종 업체 표 — 심볼·회사명·시가총액. 링크 여부 판정은 `utils/peerRows`가 한다.
 */
import { useTranslations } from 'next-intl';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { cn } from '@/shared/lib/cn';
import { formatCompactCurrency } from '@/shared/lib/priceFormat';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { EmptySectionCard } from '@/shared/ui/EmptySectionCard';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { MISSING_VALUE } from '@/widgets/fundamental/utils/displayConstants';
import { buildPeerRows } from '@/widgets/fundamental/utils/peerRows';

const HEADING_ID = 'peers-heading';
const HEADING_CLASS_NAME = cn('mb-4', HEADING_SECTION);

interface PeersTableProps {
    peers: FundamentalPeerInput[];
    /** 비슷한 펀드 표로 그린다: 제목과 이름 열이 바뀌고 0 이하인 시가총액은 `-`다. `false`면 동종 업체 표다. */
    isFund: boolean;
}

/** 동종 업체 표. peer가 없으면 빈 카드를 그린다. */
export function PeersTable({ peers, isFund }: PeersTableProps) {
    const t = useTranslations('widgets.fundamental');
    const locale = useResolvedLocale();
    const rows = buildPeerRows(peers);
    const heading = isFund ? t('fund.peers.heading') : t('PeersTable.0f2e1e');
    if (rows.length === 0) {
        return (
            <EmptySectionCard
                headingId={HEADING_ID}
                title={heading}
                headingClassName={HEADING_CLASS_NAME}
            />
        );
    }

    return (
        <section
            aria-labelledby={HEADING_ID}
            className={cn(SURFACE_CARD, 'p-6')}
        >
            <h2 id={HEADING_ID} className={HEADING_CLASS_NAME}>
                {heading}
            </h2>
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-secondary-700 text-left text-xs tracking-[0.01em] text-secondary-400">
                            <th scope="col" className="pb-2 font-medium">
                                {t('PeersTable.c141c2')}
                            </th>
                            <th scope="col" className="pb-2 font-medium">
                                {isFund
                                    ? t('fund.peers.name')
                                    : t('PeersTable.5e86bf')}
                            </th>
                            <th
                                scope="col"
                                className="pb-2 text-right font-medium"
                            >
                                {t('PeersTable.cf643b')}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map(peer => (
                            <tr
                                key={peer.symbol}
                                className="border-b border-secondary-700/50 transition-colors last:border-b-0 hover:bg-secondary-800/40"
                            >
                                <td className="py-2.5 pr-4">
                                    {/* 큐레이션 밖 티커는 링크 없는 텍스트다 — 그 페이지는 항상
                                        noindex라 링크는 크롤 예산만 쓴다(`linkable`). 큐레이션
                                        peer는 색인되는 차트 `/{peer}`로 보낸다(이 표가 있는
                                        펀더멘털 탭은 항상 noindex라 `/{peer}/fundamental`은 막다른
                                        길이었다). */}
                                    {peer.linkable ? (
                                        <Link
                                            href={`/${peer.symbol}`}
                                            // 표로 다수 렌더 — 행마다 prefetch하면 요청이 쏠린다
                                            prefetch={false}
                                            className="rounded font-mono font-medium text-primary-400 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:ring-offset-secondary-800 focus-visible:outline-none"
                                            translate="no"
                                        >
                                            {peer.symbol}
                                        </Link>
                                    ) : (
                                        <span
                                            className="font-mono font-medium text-secondary-300"
                                            translate="no"
                                        >
                                            {peer.symbol}
                                        </span>
                                    )}
                                </td>
                                <td className="py-2.5 pr-4 text-secondary-400">
                                    {peer.companyName}
                                </td>
                                <td className="py-2.5 text-right font-mono tabular-nums">
                                    {isFund && peer.marketCap <= 0
                                        ? MISSING_VALUE
                                        : formatCompactCurrency(
                                              peer.marketCap,
                                              peer.symbol,
                                              locale
                                          )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}
