/** 읽기가 실패한 동안 클라이언트가 다시 시도하기까지 기다릴 초. */
export const DEGRADED_OG_IMAGE_RETRY_AFTER_SECONDS = 300;

/**
 * 공유 카드를 그릴 데이터를 읽지 못했을 때의 응답. 대체 이미지를 그리면 그 이미지가 재생성 주기(24시간) 동안 CDN과 ISR에
 * 굳는다. 던지면 500 오류 페이지로 보이므로, 일시적인 실패임을 `503`과 `Retry-After`로 알리고 `no-store`로 어디에도
 * 저장되지 않게 한다. 다음 요청이 다시 읽는다.
 */
export function degradedOgImageResponse(): Response {
    return new Response(null, {
        status: 503,
        headers: {
            'retry-after': String(DEGRADED_OG_IMAGE_RETRY_AFTER_SECONDS),
            'cache-control': 'no-store',
        },
    });
}
