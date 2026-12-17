vi.mock('server-only', () => ({}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchFedRemarks, parseFedRemarkFeed } from '../fedRemarksClient';

/** Deny-by-default fetch: any request not stubbed by the test fails it. */
const fetchSpy = vi.fn(
    async (input: unknown, _init?: RequestInit): Promise<Response> => {
        throw new Error(`unexpected fetch: ${String(input)}`);
    }
);

beforeEach(() => {
    fetchSpy.mockClear();
    vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

interface ItemFields {
    title: string;
    link: string;
    description: string;
    pubDate: string;
}

const item = (fields: Partial<ItemFields> = {}): string => {
    const value: ItemFields = {
        title: 'Bowman, Cross Currents in the U.S. Economy',
        link: 'https://www.federalreserve.gov/newsevents/speech/bowman20261216a.htm',
        description: 'Speech At Yale CEO Summit, New York, New York',
        pubDate: 'Wed, 16 Dec 2026 14:00:00 GMT',
        ...fields,
    };
    return [
        '<item>',
        `<title><![CDATA[${value.title}]]></title>`,
        `<link><![CDATA[${value.link}]]></link>`,
        `<guid isPermaLink="true"><![CDATA[${value.link}]]></guid>`,
        `<description><![CDATA[${value.description}]]></description>`,
        '<category>Speech</category>',
        `<pubDate><![CDATA[${value.pubDate}]]></pubDate>`,
        '</item>',
    ].join('\n');
};

const feed = (...items: string[]): string =>
    [
        '<?xml version="1.0" encoding="utf-8"?>',
        '<rss version="2.0"><channel>',
        '<title>FRB: Speeches</title>',
        ...items,
        '</channel></rss>',
    ].join('\n');

describe('parseFedRemarkFeed', () => {
    it('항목을 성·제목·자리·주소·ISO 시각으로 읽는다', () => {
        expect(parseFedRemarkFeed(feed(item()), 'speech')).toEqual({
            ok: true,
            data: [
                {
                    kind: 'speech',
                    surname: 'Bowman',
                    title: 'Cross Currents in the U.S. Economy',
                    venue: 'Speech At Yale CEO Summit, New York, New York',
                    url: 'https://www.federalreserve.gov/newsevents/speech/bowman20261216a.htm',
                    publishedAt: '2026-12-16T14:00:00.000Z',
                },
            ],
        });
    });

    it('CDATA가 아닌 값은 XML 엔티티를 풀고 공백을 하나로 접는다', () => {
        const plain = [
            '<item>',
            '<title>Jefferson, Risks &amp; Rewards   of &#8220;AI&#x201D;</title>',
            '<link>https://www.federalreserve.gov/newsevents/speech/jefferson20261210a.htm</link>',
            '<description>Speech At the Brookings  Institution &lt;online&gt; &bogus; &#x110000;</description>',
            '<pubDate>Thu, 10 Dec 2026 15:30:00 GMT</pubDate>',
            '</item>',
        ].join('\n');
        const result = parseFedRemarkFeed(feed(plain), 'speech');

        expect(result.ok && result.data[0].title).toBe(
            'Risks & Rewards of \u201cAI\u201d'
        );
        expect(result.ok && result.data[0].venue).toBe(
            'Speech At the Brookings Institution <online> &bogus; &#x110000;'
        );
    });

    it('자리가 없으면 빈 문자열이다', () => {
        const noDescription = item().replace(/<description>.*\n/, '');
        const result = parseFedRemarkFeed(feed(noDescription), 'testimony');

        expect(result.ok && result.data[0]).toMatchObject({
            kind: 'testimony',
            venue: '',
        });
    });

    it('모양이 어긋난 항목만 건너뛴다', () => {
        const result = parseFedRemarkFeed(
            feed(
                item({ title: 'No speaker in this title' }),
                item({ pubDate: 'not a date' }),
                item({ link: 'https://evil.example.com/speech.htm' }),
                item({ link: 'not a url' }),
                item({ title: 'Waller, Outlook' })
            ),
            'speech'
        );

        const surnames = result.ok
            ? result.data.map(remark => remark.surname)
            : [];
        expect(surnames).toEqual(['Waller']);
    });

    it('채널이 없으면 parse, 항목이 없으면 empty, 하나도 못 읽으면 parse다', () => {
        const html = parseFedRemarkFeed('<html>down</html>', 'speech');
        const noItems = parseFedRemarkFeed(feed(), 'speech');
        const unreadable = parseFedRemarkFeed(
            feed(item({ title: 'bad' })),
            'speech'
        );

        expect(html).toEqual({ ok: false, reason: 'parse' });
        expect(noItems).toEqual({ ok: false, reason: 'empty' });
        expect(unreadable).toEqual({ ok: false, reason: 'parse' });
    });
});

describe('fetchFedRemarks', () => {
    it('연설·증언 피드를 함께 읽어 합친다', async () => {
        fetchSpy.mockImplementation(async (input: unknown) => {
            const url = String(input);
            if (url === 'https://www.federalreserve.gov/feeds/speeches.xml')
                return new Response(feed(item()));
            if (url === 'https://www.federalreserve.gov/feeds/testimony.xml')
                return new Response(
                    feed(
                        item({
                            title: 'Warsh, Semiannual Monetary Policy Report',
                            description:
                                'Testimony Before the Committee on Financial Services',
                        })
                    )
                );
            throw new Error(`unexpected fetch: ${url}`);
        });

        const remarks = await fetchFedRemarks();

        const labels = remarks.map(remark => [remark.kind, remark.surname]);
        expect(labels).toEqual([
            ['speech', 'Bowman'],
            ['testimony', 'Warsh'],
        ]);
        expect(fetchSpy).toHaveBeenCalledTimes(2);
        expect(fetchSpy).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                headers: {
                    accept: 'application/rss+xml, application/xml, text/xml',
                },
            })
        );
    });

    it('한 피드를 못 읽으면 그 피드만 빠지고 사유를 남긴다', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        fetchSpy.mockImplementation(async (input: unknown) =>
            String(input).endsWith('/speeches.xml')
                ? new Response(feed(item()))
                : new Response('down', { status: 503 })
        );

        const remarks = await fetchFedRemarks();

        expect(remarks.map(remark => remark.kind)).toEqual(['speech']);
        expect(warn).toHaveBeenCalledWith(
            '[fed-remarks] testimony feed unavailable:',
            'http'
        );
        warn.mockRestore();
    });

    it('오프라인 빌드에서는 요청하지 않는다', async () => {
        vi.stubEnv('SIGLENS_OFFLINE_BUILD', '1');
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        expect(await fetchFedRemarks()).toEqual([]);
        expect(fetchSpy).not.toHaveBeenCalled();
        warn.mockRestore();
    });
});
