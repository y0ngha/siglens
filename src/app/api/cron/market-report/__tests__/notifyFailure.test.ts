import {
    buildFailureMail,
    notifyFailureOnce,
    type FailureNotice,
} from '../notifyFailure';

const NOTICE: FailureNotice = {
    kind: 'run_failed',
    sessionDate: '2026-12-09',
    detail: '시도 1/2: Error',
};

describe('buildFailureMail', () => {
    it('제목에 날짜와 상황을, 본문에 사유와 로그 접두를 싣는다', () => {
        const mail = buildFailureMail(NOTICE);

        expect(mail).toEqual({
            subject: '[siglens] 2026-12-09 시장 글을 만들다 실패했어요',
            text: [
                '2026-12-09 미국 장 마감 글: 시장 글을 만들다 실패했어요.',
                '시도 1/2: Error',
                '로그에서 [market-report]를 찾아 보세요.',
            ].join('\n'),
            html: [
                '<p>2026-12-09 미국 장 마감 글: 시장 글을 만들다 실패했어요.</p>',
                '<p>시도 1/2: Error</p>',
                '<p>로그에서 [market-report]를 찾아 보세요.</p>',
            ].join(''),
        });
    });

    it('종류마다 다른 제목을 쓴다', () => {
        expect([
            buildFailureMail({ ...NOTICE, kind: 'no_row' }).subject,
            buildFailureMail({ ...NOTICE, kind: 'data_only_streak' }).subject,
        ]).toEqual([
            '[siglens] 2026-12-09 시장 글이 아직 없어요',
            '[siglens] 2026-12-09 표만 나간 날이 이틀 이어졌어요',
        ]);
    });

    it('색인 제외와 마감 지연 알림도 제목을 따로 가진다', () => {
        expect([
            buildFailureMail({ ...NOTICE, kind: 'seo_noindex' }).subject,
            buildFailureMail({ ...NOTICE, kind: 'late_close' }).subject,
        ]).toEqual([
            '[siglens] 2026-12-09 검색에 노출하지 않고 발행했어요',
            '[siglens] 2026-12-09 장이 끝난 지 한 시간이 넘었는데 글이 없어요',
        ]);
    });

    it('장 시작 전 글이면 본문에 그 글이라고 밝힌다(제목은 같다)', () => {
        const mail = buildFailureMail({ ...NOTICE, article: 'preopen' });

        expect(mail.text.split('\n')[0]).toBe(
            '2026-12-09 미국 장 시작 전 글: 시장 글을 만들다 실패했어요.'
        );
        expect(mail.subject).toBe(buildFailureMail(NOTICE).subject);
    });

    it('HTML에서는 사유를 이스케이프한다', () => {
        const mail = buildFailureMail({ ...NOTICE, detail: '<b>x</b>' });

        expect(mail.html).toContain('&lt;b&gt;x&lt;/b&gt;');
    });
});

describe('buildFailureMail: 한국 글', () => {
    it('한국 마감 글은 한국 이름과 한국 로그 접두를 쓴다', () => {
        const mail = buildFailureMail({ ...NOTICE, market: 'kr' });

        expect(mail.text).toBe(
            [
                '2026-12-09 한국 장 마감 글: 시장 글을 만들다 실패했어요.',
                '시도 1/2: Error',
                '로그에서 [market-report-kr]를 찾아 보세요.',
            ].join('\n')
        );
    });

    it('한국 장 시작 전 글은 한국 장 시작 전 글이라고 쓴다', () => {
        const mail = buildFailureMail({
            ...NOTICE,
            market: 'kr',
            article: 'preopen',
        });

        expect(mail.text).toContain('2026-12-09 한국 장 시작 전 글:');
    });

    it('시장을 생략하면 미국 글로 쓴다', () => {
        expect(buildFailureMail(NOTICE).text).toContain('미국 장 마감 글');
    });
});

describe('notifyFailureOnce', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('아직 알리지 않았으면 보내고 수락 여부를 돌려준다', async () => {
        const notifier = vi.fn().mockResolvedValue(true);

        const sent = await notifyFailureOnce(notifier, NOTICE, false);

        expect(sent).toBe(true);
        expect(notifier).toHaveBeenCalledWith(
            expect.objectContaining({
                subject: '[siglens] 2026-12-09 시장 글을 만들다 실패했어요',
            })
        );
    });

    it('이미 알렸으면 보내지 않는다', async () => {
        const notifier = vi.fn().mockResolvedValue(true);

        const sent = await notifyFailureOnce(notifier, NOTICE, true);

        expect({ sent, calls: notifier.mock.calls.length }).toEqual({
            sent: false,
            calls: 0,
        });
    });

    it('수신 주소가 없어 거절되면 false다', async () => {
        const notifier = vi.fn().mockResolvedValue(false);

        expect(await notifyFailureOnce(notifier, NOTICE, false)).toBe(false);
    });

    it('전송이 던져도 던지지 않고 false다', async () => {
        const notifier = vi.fn().mockRejectedValue(new Error('smtp down'));

        expect(await notifyFailureOnce(notifier, NOTICE, false)).toBe(false);
    });
});
