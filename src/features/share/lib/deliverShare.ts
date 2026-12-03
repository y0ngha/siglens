import { canShareNatively, isShareAbort } from '@/shared/lib/share';

/** What the caller must still show after `deliverShare` settles. */
export type ShareDelivery = 'done' | 'sheet';

/** Text and link handed to the OS share sheet (or the fallback sheet). */
export interface SharePayload {
    title: string;
    text: string;
    url: string;
}

/**
 * Hands the link to the OS share sheet on touch devices and reports whether
 * the in-app ShareSheet is still needed: always on desktop, and after a native
 * share that failed for any reason other than the user dismissing it
 * (`AbortError`), so the link is never lost.
 */
export async function deliverShare(
    payload: SharePayload
): Promise<ShareDelivery> {
    if (!canShareNatively()) return 'sheet';
    try {
        await navigator.share(payload);
        return 'done';
    } catch (error) {
        return isShareAbort(error) ? 'done' : 'sheet';
    }
}

/**
 * 공유를 시작한 자리가 정한 전달 방식. `native`는 공유 버튼(OS 공유 시트, 데스크톱은 앱 시트), `copy`·`x`는
 * 모바일 종목 헤더 "더보기" 메뉴의 "링크 복사"·"X에 공유"다.
 */
export type ShareIntent = 'native' | 'copy' | 'x';

/** `deliverShareByIntent`의 결과. `copied`면 호출부가 복사했다고 알린다. */
export type IntentDelivery = ShareDelivery | 'copied';

/**
 * 메뉴 항목이 고른 방식으로 링크를 전달한다(스냅샷을 만든 **뒤** 부르는 길). 사용자 동작 밖이라 브라우저가
 * 클립보드 쓰기·새 창을 막을 수 있다(iOS Safari). 그때는 앱 시트(`sheet`)로 넘겨 사용자가 시트의 "링크 복사"·
 * "X에 공유"를 직접 누르게 한다. 링크를 잃는 길은 없다. 누른 순간에 이미 분석이 있으면 먼저
 * `beginGestureDelivery`로 동작 안에서 시작하고, 이 함수는 그 길을 못 쓸 때의 대비책이다.
 */
export async function deliverShareByIntent(
    intent: ShareIntent,
    payload: SharePayload,
    tweetUrl: string
): Promise<IntentDelivery> {
    if (intent === 'native') return deliverShare(payload);
    if (intent === 'copy') {
        const copied = await Promise.resolve()
            .then(
                () =>
                    navigator.clipboard?.writeText(payload.url) ??
                    Promise.reject()
            )
            .then(
                () => true,
                () => false
            );
        return copied ? 'copied' : 'sheet';
    }
    // `noopener`를 창 기능 문자열로 주면 성공해도 null이 와 막힘을 알 수 없다. 열린 뒤 opener를 끊는다.
    const opened = window.open(tweetUrl, '_blank');
    if (opened === null) return 'sheet';
    opened.opener = null;
    return 'done';
}

/** 누른 순간에는 아직 없고 스냅샷이 만들어지면 채워지는 링크. */
export interface PendingShareLink {
    url: string;
    tweetUrl: string;
}

/**
 * "링크 복사"·"X에 공유"를 누른 **그 동작 안에서** 전달을 시작한다. iOS Safari는 사용자 동작이 끝난 뒤의
 * `clipboard.writeText`와 `window.open`을 거부하는데, 링크는 스냅샷을 만든 뒤(서버 왕복)에야 생긴다. 그래서
 * 동작 안에서 자리를 먼저 잡고 링크가 오면 채운다.
 *
 * - 복사: `ClipboardItem`에 링크 대신 **링크를 줄 프로미스**를 넣어 바로 `clipboard.write`한다. Safari는 대기 중인
 *   프로미스를 받아 주고, 프로미스가 풀릴 때 쓴다.
 * - X: 빈 창(`about:blank`)을 바로 열고, 링크가 오면 그 창을 X 게시 화면으로 보낸다. 실패하면 창을 닫는다.
 *
 * 동작 안에서 시작할 수 없으면(`ClipboardItem` 없음, 창이 막힘) `null`을 돌려준다 — 호출부는 스냅샷 뒤
 * `deliverShareByIntent`로 넘어간다. 결과 프로미스는 링크가 실패해도 거부되지 않는다(`sheet`/`done`).
 */
export function beginGestureDelivery(
    intent: Exclude<ShareIntent, 'native'>,
    link: Promise<PendingShareLink>
): Promise<IntentDelivery> | null {
    if (intent === 'copy') {
        if (
            typeof ClipboardItem === 'undefined' ||
            typeof navigator.clipboard?.write !== 'function'
        ) {
            return null;
        }
        const blob = link.then(
            ({ url }) => new Blob([url], { type: 'text/plain' })
        );
        // 스냅샷이 실패하면 이 프로미스도 거부된다. 쓰기 결과는 아래에서 받으므로 처리되지 않은 거부로 남기지 않는다.
        blob.catch(() => undefined);
        return navigator.clipboard
            .write([new ClipboardItem({ 'text/plain': blob })])
            .then(
                (): IntentDelivery => 'copied',
                (): IntentDelivery => 'sheet'
            );
    }
    const opened = window.open('about:blank', '_blank');
    if (opened === null) return null;
    // 빈 창을 열 때 `noopener`를 주면 핸들이 null이라 나중에 주소를 넣을 수 없다. 열자마자 opener를 끊는다.
    opened.opener = null;
    return link.then(
        ({ tweetUrl }): IntentDelivery => {
            opened.location.href = tweetUrl;
            return 'done';
        },
        (): IntentDelivery => {
            opened.close();
            return 'done';
        }
    );
}

/** 밖에서 풀고 거부하는 프로미스. 누른 순간에 만든 자리를 스냅샷 결과로 채울 때 쓴다. */
export interface Deferred<T> {
    promise: Promise<T>;
    resolve: (value: T) => void;
    reject: (reason: unknown) => void;
}

export function createDeferred<T>(): Deferred<T> {
    const handlers: Pick<Deferred<T>, 'resolve' | 'reject'> = {
        resolve: () => undefined,
        reject: () => undefined,
    };
    const promise = new Promise<T>((resolve, reject) => {
        handlers.resolve = resolve;
        handlers.reject = reject;
    });
    return { promise, ...handlers };
}
