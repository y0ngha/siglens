import { readBodyWithinLimit } from '@/app/api/v1/readBodyWithinLimit';

const MAX_CHARS = 10;
const URL = 'https://siglens.io/api/v1/probe';
const post = (body: string, headers: Record<string, string> = {}): Request =>
    new Request(URL, { method: 'POST', body, headers });

describe('readBodyWithinLimit', () => {
    it('상한과 같은 길이는 그대로 돌려준다', async () => {
        await expect(
            readBodyWithinLimit(post('a'.repeat(MAX_CHARS)), MAX_CHARS)
        ).resolves.toBe('aaaaaaaaaa');
    });

    it('상한을 한 글자 넘으면 null이다', async () => {
        await expect(
            readBodyWithinLimit(post('a'.repeat(MAX_CHARS + 1)), MAX_CHARS)
        ).resolves.toBeNull();
    });

    it('상한은 바이트가 아니라 문자로 센다', async () => {
        const korean = '가'.repeat(MAX_CHARS);
        await expect(
            readBodyWithinLimit(post(korean), MAX_CHARS)
        ).resolves.toBe(korean);
    });

    it('본문이 없으면 빈 문자열이다', async () => {
        await expect(
            readBodyWithinLimit(new Request(URL), MAX_CHARS)
        ).resolves.toBe('');
    });

    it('선언한 Content-Length가 상한의 최대 바이트를 넘으면 본문을 읽지 않고 거절한다', async () => {
        const request = post('a', {
            'content-length': String(MAX_CHARS * 4 + 1),
        });
        await expect(
            readBodyWithinLimit(request, MAX_CHARS)
        ).resolves.toBeNull();
        expect(request.bodyUsed).toBe(false);
    });

    it('선언한 Content-Length가 상한의 최대 바이트와 같으면 읽는다', async () => {
        await expect(
            readBodyWithinLimit(
                post('a', { 'content-length': String(MAX_CHARS * 4) }),
                MAX_CHARS
            )
        ).resolves.toBe('a');
    });

    it('끝이 잘린 문자도 한 글자로 세어 상한을 넘으면 null이다', async () => {
        const truncated = new Uint8Array([
            ...new TextEncoder().encode('a'.repeat(MAX_CHARS)),
            0xe0,
        ]);
        await expect(
            readBodyWithinLimit(
                new Request(URL, { method: 'POST', body: truncated }),
                MAX_CHARS
            )
        ).resolves.toBeNull();
    });

    it('길이를 알 수 없는 본문은 상한을 넘는 순간 나머지를 읽지 않고 취소한다', async () => {
        const cancelled = vi.fn();
        const chunk = new TextEncoder().encode('aaaaaa');
        const body = new ReadableStream<Uint8Array>({
            pull: controller => controller.enqueue(chunk),
            cancel: cancelled,
        });
        // `duplex`는 스트림 본문에 fetch 명세가 요구하지만 DOM의 `RequestInit` 타입에는 없다.
        const init: RequestInit & { duplex: 'half' } = {
            method: 'POST',
            body,
            duplex: 'half',
        };
        await expect(
            readBodyWithinLimit(new Request(URL, init), MAX_CHARS)
        ).resolves.toBeNull();
        expect(cancelled).toHaveBeenCalledTimes(1);
    });
});
