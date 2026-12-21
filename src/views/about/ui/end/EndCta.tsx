/** The `/about` closing call-to-action card. */
import { SymbolSearchPanel } from '@/features/ticker-search/ui/SymbolSearchPanel';
import { cn } from '@/shared/lib/cn';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';

interface EndCtaProps {
    readonly title: string;
    readonly body: string;
}

/**
 * A centred h2, one line of copy and the ticker search. The copy asks for a
 * name or ticker, so the card holds the search itself rather than a button to
 * one fixed ticker. Search is this page's main action, so the mobile trigger
 * carries the filled "검색" hint (DESIGN.md#DS-20). Keep one search panel per
 * page: it is the page's only one.
 */
export function EndCta({ title, body }: EndCtaProps) {
    return (
        <section className={cn(SURFACE_CARD, 'mt-12 px-6 py-9 text-center')}>
            <h2 className={HEADING_SECTION}>{title}</h2>
            <p className="mt-2 text-sm text-secondary-400">{body}</p>
            <SymbolSearchPanel
                className="mx-auto mt-5 max-w-md text-left"
                showSubmitHint
            />
        </section>
    );
}
