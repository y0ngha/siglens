import { BENCHMARK_PATH, BENCHMARK_PUBLISHED } from './benchmark';

/** Hosts served by the SIGLENS AI subtree. Port-suffixed dev host is stripped before matching. */
const AI_HOSTS: ReadonlySet<string> = new Set([
    'ai.siglens.io',
    'ai.localhost',
]);
/**
 * Public, indexable pages of the ai host: the sitemap (`proxy.ts`) and the
 * page metadata (`app/ai/[locale]/_lib/aiSeo.ts`) both read this list, so a page
 * cannot be indexable without being in the sitemap or the other way round.
 * Conversations (`/c/*`) are never here.
 *
 * `/benchmark` is listed only while `BENCHMARK_PUBLISHED` — before that the route is a
 * 404, so it must not be in the sitemap. The type always names it so metadata code
 * type-checks either way.
 */
export type AiIndexablePath = '/' | '/about' | typeof BENCHMARK_PATH;
export const AI_INDEXABLE_PATHS: readonly AiIndexablePath[] =
    BENCHMARK_PUBLISHED ? ['/', '/about', BENCHMARK_PATH] : ['/', '/about'];

export const AI_SITE_URL =
    process.env.NEXT_PUBLIC_AI_SITE_URL || 'https://ai.siglens.io';

/**
 * Main site origin for the edge `proxy.ts`. `shared/lib/seo`'s `SITE_URL` is the
 * same value but lives in a module with a build-time production guard and a large
 * import graph, which the edge runtime should not pull in — this file has zero
 * dependencies (same reason `AI_SITE_URL` is defined here).
 */
export const MAIN_SITE_URL =
    process.env.NEXT_PUBLIC_SITE_URL || 'https://siglens.io';

/** Title, description and OG label for an ai-host page's metadata. */
export interface AiSeoCopy {
    readonly title: string;
    readonly description: string;
    readonly ogLabel: string;
}

interface AiAskUrlOptions {
    /**
     * `ask=1`을 붙여 도착하자마자 질문을 보내게 한다. 사용자가 누를 때만 열리는 링크(떠 있는 버튼,
     * 차트의 AI 링크, 질문 칩)만 켠다 — 방금 누른 질문을 다시 보내라고 시키지 않으려는 것이다.
     */
    readonly sendOnArrival?: boolean;
}

/**
 * SIGLENS AI home for a locale, optionally with a question prefilled in the
 * composer (`?q=`). By default the question is only prefilled — the user still
 * presses send. With `sendOnArrival` the link adds `ask=1` and the AI home sends
 * it once on arrival, but only when the visit really came from a click on the
 * main site (`useSendOnArrival`: main-site referrer, a fresh `navigate`, an
 * empty idle conversation). A reload, a back step or a shared link only
 * prefills, so an entry link still can't spend anyone's daily turns on its own.
 */
export function aiAskUrl(
    localePrefixPath: string,
    question?: string,
    { sendOnArrival = false }: AiAskUrlOptions = {}
): string {
    const base = `${AI_SITE_URL}${localePrefixPath}`;
    if (!question) return base;
    const ask = sendOnArrival ? '&ask=1' : '';
    return `${base}?q=${encodeURIComponent(question)}${ask}`;
}

export function isAiHost(hostHeader: string | null): boolean {
    if (!hostHeader) return false;
    const host = hostHeader.toLowerCase().split(':')[0] ?? '';
    return AI_HOSTS.has(host);
}
