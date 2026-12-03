// @vitest-environment jsdom
import {
    beginGestureDelivery,
    createDeferred,
    deliverShare,
    deliverShareByIntent,
    type PendingShareLink,
} from '@/features/share/lib/deliverShare';

const PAYLOAD = {
    title: 'AAPL',
    text: 'AAPL analysis',
    url: 'https://siglens.io/share/x',
};

function stubDevice(share: unknown, coarsePointer: boolean): void {
    vi.stubGlobal('navigator', { ...navigator, share });
    vi.stubGlobal(
        'matchMedia',
        vi.fn().mockReturnValue({ matches: coarsePointer })
    );
}

describe('deliverShare', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('네이티브 공유가 없으면 시트를 요구한다', async () => {
        stubDevice(undefined, true);
        await expect(deliverShare(PAYLOAD)).resolves.toBe('sheet');
    });

    it('데스크톱(정밀 포인터)에서는 navigator.share를 부르지 않고 시트를 요구한다', async () => {
        const share = vi.fn();
        stubDevice(share, false);
        await expect(deliverShare(PAYLOAD)).resolves.toBe('sheet');
        expect(share).not.toHaveBeenCalled();
    });

    it('네이티브 공유가 끝나면 done이고 payload를 그대로 넘긴다', async () => {
        const share = vi.fn().mockResolvedValue(undefined);
        stubDevice(share, true);
        await expect(deliverShare(PAYLOAD)).resolves.toBe('done');
        expect(share).toHaveBeenCalledWith(PAYLOAD);
    });

    it('사용자가 OS 시트를 닫으면(AbortError) done이다', async () => {
        stubDevice(
            vi.fn().mockRejectedValue(new DOMException('x', 'AbortError')),
            true
        );
        await expect(deliverShare(PAYLOAD)).resolves.toBe('done');
    });

    it('그 밖의 네이티브 공유 실패는 시트로 넘긴다', async () => {
        stubDevice(vi.fn().mockRejectedValue(new Error('boom')), true);
        await expect(deliverShare(PAYLOAD)).resolves.toBe('sheet');
    });
});

describe('deliverShareByIntent', () => {
    const TWEET_URL = 'https://twitter.com/intent/tweet?text=t&url=u';

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('native는 deliverShare와 같다(데스크톱은 시트)', async () => {
        stubDevice(undefined, false);
        await expect(
            deliverShareByIntent('native', PAYLOAD, TWEET_URL)
        ).resolves.toBe('sheet');
    });

    it('copy는 링크를 클립보드에 쓰고 copied를 돌려준다', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
        await expect(
            deliverShareByIntent('copy', PAYLOAD, TWEET_URL)
        ).resolves.toBe('copied');
        expect(writeText).toHaveBeenCalledWith(PAYLOAD.url);
    });

    it('copy가 막히면(사용자 동작 밖 쓰기 거부) 시트로 넘긴다', async () => {
        const writeText = vi
            .fn()
            .mockRejectedValue(new DOMException('x', 'NotAllowedError'));
        vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
        await expect(
            deliverShareByIntent('copy', PAYLOAD, TWEET_URL)
        ).resolves.toBe('sheet');
    });

    it('클립보드 API가 없으면(비보안 컨텍스트) 시트로 넘긴다', async () => {
        vi.stubGlobal('navigator', { ...navigator, clipboard: undefined });
        await expect(
            deliverShareByIntent('copy', PAYLOAD, TWEET_URL)
        ).resolves.toBe('sheet');
    });

    it('x는 X 게시 화면을 새 창으로 열고 opener를 끊는다', async () => {
        // `Window`는 수백 개 멤버라 가짜를 다 채우지 않는다. 코드가 읽고 쓰는 것은 `opener`뿐이다.
        const opened = { opener: 'parent' };
        const open = vi
            .spyOn(window, 'open')
            .mockReturnValue(opened as unknown as Window);
        await expect(
            deliverShareByIntent('x', PAYLOAD, TWEET_URL)
        ).resolves.toBe('done');
        expect(open).toHaveBeenCalledWith(TWEET_URL, '_blank');
        expect(opened.opener).toBeNull();
    });

    it('x 새 창이 막히면 시트로 넘긴다', async () => {
        vi.spyOn(window, 'open').mockReturnValue(null);
        await expect(
            deliverShareByIntent('x', PAYLOAD, TWEET_URL)
        ).resolves.toBe('sheet');
    });
});

describe('beginGestureDelivery — 누른 동작 안에서 시작(iOS Safari)', () => {
    const LINK: PendingShareLink = {
        url: 'https://siglens.io/share/abc',
        tweetUrl: 'https://twitter.com/intent/tweet?url=abc',
    };

    /** 넘겨받은 항목을 그대로 들고 있는 `ClipboardItem` 대역. */
    class FakeClipboardItem {
        constructor(readonly items: Record<string, Promise<Blob>>) {}
    }

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('copy: 링크가 오기 전에 clipboard.write를 부르고, 링크가 오면 그 글자를 담은 Blob을 쓴다', async () => {
        const write = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal('ClipboardItem', FakeClipboardItem);
        vi.stubGlobal('navigator', { ...navigator, clipboard: { write } });
        const link = createDeferred<PendingShareLink>();

        const delivery = beginGestureDelivery('copy', link.promise);

        // 동작 안(동기)에서 이미 불렀다 — 링크는 아직 없다.
        expect(write).toHaveBeenCalledTimes(1);
        const [items] = (write.mock.lastCall ?? []) as [FakeClipboardItem[]];
        link.resolve(LINK);
        const blob = await items[0].items['text/plain'];
        await expect(blob.text()).resolves.toBe(LINK.url);
        await expect(delivery).resolves.toBe('copied');
    });

    it('copy: 쓰기가 거부되면 시트로 넘긴다', async () => {
        vi.stubGlobal('ClipboardItem', FakeClipboardItem);
        vi.stubGlobal('navigator', {
            ...navigator,
            clipboard: { write: vi.fn().mockRejectedValue(new Error('x')) },
        });
        const link = createDeferred<PendingShareLink>();
        link.resolve(LINK);
        await expect(beginGestureDelivery('copy', link.promise)).resolves.toBe(
            'sheet'
        );
    });

    it('copy: ClipboardItem이 없으면 null — 스냅샷 뒤 writeText 길로 넘어간다', () => {
        vi.stubGlobal('ClipboardItem', undefined);
        const link = createDeferred<PendingShareLink>();
        expect(beginGestureDelivery('copy', link.promise)).toBeNull();
    });

    it('x: 빈 창을 동작 안에서 열고 opener를 끊은 뒤, 링크가 오면 X 게시 화면으로 보낸다', async () => {
        // `Window`는 수백 개 멤버라 가짜를 다 채우지 않는다. 코드가 쓰는 것은 opener·location·close뿐이다.
        const opened = {
            opener: 'parent',
            location: { href: '' },
            close: vi.fn(),
        };
        const open = vi
            .spyOn(window, 'open')
            .mockReturnValue(opened as unknown as Window);
        const link = createDeferred<PendingShareLink>();

        const delivery = beginGestureDelivery('x', link.promise);

        expect(open).toHaveBeenCalledWith('about:blank', '_blank');
        expect(opened.opener).toBeNull();
        expect(opened.location.href).toBe('');
        link.resolve(LINK);
        await expect(delivery).resolves.toBe('done');
        expect(opened.location.href).toBe(LINK.tweetUrl);
        expect(opened.close).not.toHaveBeenCalled();
    });

    it('x: 스냅샷이 실패하면 열어 둔 빈 창을 닫는다', async () => {
        const opened = { opener: null, location: { href: '' }, close: vi.fn() };
        // 위와 같은 이유로 쓰는 멤버만 채운다.
        vi.spyOn(window, 'open').mockReturnValue(opened as unknown as Window);
        const link = createDeferred<PendingShareLink>();

        const delivery = beginGestureDelivery('x', link.promise);
        link.reject(new Error('persist_failed'));

        await expect(delivery).resolves.toBe('done');
        expect(opened.close).toHaveBeenCalledTimes(1);
        expect(opened.location.href).toBe('');
    });

    it('x: 창이 막히면 null — 스냅샷 뒤 시트 대비책으로 넘어간다', () => {
        vi.spyOn(window, 'open').mockReturnValue(null);
        const link = createDeferred<PendingShareLink>();
        expect(beginGestureDelivery('x', link.promise)).toBeNull();
    });
});
