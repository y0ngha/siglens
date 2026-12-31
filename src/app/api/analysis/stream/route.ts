import { isBot } from '@/shared/api/isBot';
import { toCacheOnlyBody } from './_lib/botCacheOnly';
import { handleDispatchedStream } from './_lib/handleDispatchedStream';
import { handleTechnicalStream } from './_lib/handleTechnicalStream';
import { parseStreamBody } from './_lib/parseStreamBody';

/**
 * 불변식: **캐시에 있는 분석은 User-Agent와 무관하게 같은 본문이다.** 봇과 사람은 같은 요청에 같은
 * 본문(원문 + 저장된 평이화)을 받는다. 평이화가 아직 저장돼 있지 않으면 봇에게는 원문만 간다
 * (`_lib/readerViews.ts`).
 *
 * 다만 **종목 분석 생성은 봇이 절대 트리거하지 않는다.** `isBot`이 잡는 모든 요청 — 검색 크롤러(Googlebot·
 * Bingbot·Yeti·Daumoa)를 주장하는 것까지 — 은 캐시 전용으로 바꿔(`_lib/botCacheOnly.ts`), 적중이면
 * 평소대로 내주고 미스면 생성 없이 `miss_no_trigger`로 끝낸다. 클라이언트는 비색인 종목의 사람 방문자가
 * 보는 것과 같은 평범한 "AI 분석 시작" 대기 화면을 그린다(예전 "봇 트래픽으로 보여 표시하지 않았어요"
 * 안내문이 아니다).
 *
 * 허브 콘텐츠 셋(시장 브리핑·거시 브리핑·뉴스 다이제스트)은 저장된 것(지금 캐시, 없으면 마지막 생성본이나 페이지 seed)을
 * 주고 다시 만들지 않는다. 저장된 것이 **아무것도 없을 때만** 사람과 같은 일반 경로(기존 생성 슬롯 안)로 만든다 — 방문이
 * 드문 로케일의 허브가 크롤러에게 계속 빈 채로 남지 않게 하려는 예외다.
 *
 * 이유는 2026-12-17 비용 결정이다. 프리웜의 technical 굽기를 멈췄으므로(`PREWARM_TABS`), 검색 크롤러의
 * 페이지 렌더가 캐시 미스에서 생성을 트리거하면 프리웜 비용을 피크 요금으로 되살리는 셈이다. 그 전(2026-12
 * 초)에는 검색 크롤러를 주장하지 않는 봇만 캐시 전용이었는데, 이 라우트 호출의 대부분이 그 봇들이었다.
 *
 * 동시성 상한에도 봇 배수를 두지 않는다 — `isBot`은 순수 UA 문자열 매칭이라
 * curl/python-requests/axios 같은 일반 스크립트 클라이언트까지 "봇"으로 잡히는데, 거기에 더 높은 천장을
 * 얹는 건 판별 불가능한 신호에 의존하는 남용 경로다(상한 근거는 `shared/lib/sse/activeStreams.ts`의
 * `canAcceptAnalysisStream` 주석).
 *
 * **UA를 읽는 곳은 둘이다: 위의 봇 캐시 전용, 그리고 검색 크롤러 검증.** 크롤러 검증에서 UA는 검색
 * 크롤러(Googlebot·Bingbot·Yeti·Daumoa)를 *주장할 때* DNS 검증을 **시도할지**만 정한다. 검증은 역방향(PTR)
 * → 크롤러 도메인 접미사 → 순방향 조회가 원래 IP와 맞물릴 때만 통과한다(`shared/api/verifiedCrawler.ts`).
 * 검증하는 IP는 Cloudflare가 덮어쓰는 `cf-connecting-ip`뿐이다(위조 가능한 `X-Forwarded-For` 폴백은 안
 * 쓴다 — `generationQuota.ts`의 `isVerifiedCrawlerRequest`). 크롤러를 주장하지 않는 UA는 DNS 조회조차
 * 하지 않는다.
 *
 * 생성 한도의 크롤러 면제(`reserveGenerationGate`)는 이제 이 라우트에서 사실상 도달하지 않는다 — 호출처가
 * `handleDispatchedStream` 하나뿐이고, 봇 요청은 위에서 캐시 전용이 돼 생성 한도 판정 자체가 `exempt`다.
 * 살아 있는 크롤러 판정은 비회원 하루 무료 전체 공개 미터(`meteredRevealGate.ts`)다. DNS로 검증된 크롤러는
 * 미터를 건너뛰어 항상 현행 free 마스킹을 받는다. 갈리는 기준은 UA가 아니라 검증 결과이고, 미터 대상
 * 방문자가 공개 본문을 받아도 색인되는 SEO 스냅샷(`peekAnalysisStatic`, tier free 고정)은 변하지 않는다.
 */
export const dynamic = 'force-dynamic';

/**
 * `POST /api/analysis/stream` — 인증 없는 공개 SSE 라우트. 인증·tier·한도 판정은 핸들러와 위임받은
 * 액션이 맡는다.
 *
 * 브라우저의 분석 요청은 서버 액션이 아니라 이 라우트를 거쳐야 한다. 서버 액션은 단일 POST라 서버가 LLM을
 * 기다리는 동안 바이트를 보내지 않아 엣지가 유휴 연결을 끊는다(프로덕션 실측: ALB 경유 61.1초, 2026-08
 * 이전 뒤 cloudflared 경유 125.9초, 25초 heartbeat가 있으면 600초 완주). 서버 측 호출자(크론·SSR·봇)는
 * 영향이 없고 `run*`을 직접 불러도 된다.
 *
 * 본문: `{ type: AnalysisType; params: <종류별 모양> }`. `technical`은 전용 핸들러, 나머지는 `DISPATCH`
 * 표로 위임한다.
 */
export async function POST(request: Request): Promise<Response> {
    const parsed = await parseStreamBody(request);
    if (!parsed.ok) return parsed.response;
    const body = isBot(request.headers)
        ? toCacheOnlyBody(parsed.body)
        : parsed.body;
    return body.kind === 'technical'
        ? handleTechnicalStream(request, body.params)
        : handleDispatchedStream(request, body.type, body.params);
}
