import 'server-only';
import { notFound } from 'next/navigation';
import { shortenRevalidateForMissingPage } from '@/shared/cache/buildDegradedRevalidate';

/**
 * 엣지가 짧게만(`MISSING_PAGE_REVALIDATE_SECONDS`) 보관하는 404. 발행 뒤에 생기는 주소(날짜 글, 이슈 슬러그,
 * 아카이브 달)의 `notFound()`는 이걸 쓴다 — 그대로 던지면 라우트 revalidate가 `s-maxage`가 되어 발행 전에 열린
 * 주소가 발행 뒤에도 그만큼 404로 남는다.
 *
 * 핀은 `notFound()`가 던지기 **전에** 걸려야 이 렌더의 `s-maxage`에 들어간다. 호출부는 `return notFoundShortLived()`로
 * 써서 타입 좁히기를 유지한다.
 */
export async function notFoundShortLived(): Promise<never> {
    await shortenRevalidateForMissingPage();
    notFound();
}
