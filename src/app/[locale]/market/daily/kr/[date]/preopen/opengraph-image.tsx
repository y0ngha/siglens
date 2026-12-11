import { renderArticleOgImage } from '@/app/[locale]/market/daily/_lib/articleOgImage';
import { resolveKrPreopenArticle } from '@/app/[locale]/market/daily/_lib/resolveArticle';
import { degradedOgImageResponse } from '@/entities/og-image/server/degradedOgImageResponse';
import { OG_IMAGE_HEIGHT, OG_IMAGE_WIDTH } from '@/shared/lib/og';

/**
 * 글의 공유 카드. 글이 발행된 뒤 바뀌지 않아(표 스냅샷 갱신은 숫자 한두 칸이다) `force-static`으로 굽고 하루마다 다시 만든다.
 * 읽기에 실패하면 503(`Retry-After`, `no-store`)을 낸다 — 대체 이미지를 만들면 그 이미지가 재생성 주기 동안 굳는다. 날짜가 틀렸거나 글이 없으면 404다.
 */
export const dynamic = 'force-static';
export const revalidate = 86400; // 24h

export const size = { width: OG_IMAGE_WIDTH, height: OG_IMAGE_HEIGHT };
export const contentType = 'image/png';
/** Next가 모듈 스코프 상수로 요구해 로케일별로 낼 수 없다. 본문은 한국어 전용이라 영어 한 줄만 둔다. */
export const alt = 'SIGLENS KOSPI pre-open';

interface Props {
    params: Promise<{ locale: string; date: string }>;
}

export default async function Image({ params }: Props) {
    const { date } = await params;
    const resolved = await resolveKrPreopenArticle(date);
    if (resolved.kind === 'degraded') return degradedOgImageResponse();
    return renderArticleOgImage(resolved.article);
}
