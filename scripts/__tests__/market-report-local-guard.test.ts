import { describe, expect, it } from 'vitest';
import {
    assertLocalDatabaseUrl,
    assertLocalRedisUrl,
    interpolate,
    parseReportKind,
} from '../market-report/localGuard';

describe('assertLocalDatabaseUrl', () => {
    it.each([
        'postgres://u:p@localhost:5435/siglens_dev',
        'postgres://u:p@127.0.0.1:5435/siglens_dev',
    ])('%s는 통과한다', url => {
        expect(() => assertLocalDatabaseUrl(url)).not.toThrow();
    });

    it.each([
        'postgres://u:p@db.example.com:5435/siglens_dev',
        'postgres://u:p@localhost/siglens_dev',
        'postgres://u:p@localhost:5432/siglens_dev',
        'postgres://u:p@localhost:6543/siglens_dev',
        'postgres://u:p@localhost:5435/siglens',
        'postgres://u:p@localhost:5435/',
        'postgres://u:p@localhost.evil.example.com:5432/x',
        'postgres://localhost@remote.example.com:5432/x',
        'postgres://u:p@postgres:5432/x',
        'postgres://u:p@host.docker.internal:5432/x',
        'postgres://u:p@db.localhost:5432/x',
    ])('%s는 거부한다', url => {
        expect(() => assertLocalDatabaseUrl(url)).toThrow(/refusing to run/);
    });

    it.each([undefined, ''])('값이 %j이면 거부한다', value => {
        expect(() => assertLocalDatabaseUrl(value)).toThrow(/required/);
    });

    it('깨진 URL은 거부한다', () => {
        expect(() => assertLocalDatabaseUrl('not a url')).toThrow(
            /not a parseable URL/
        );
    });

    it('오류 문구에 자격증명을 싣지 않는다', () => {
        let message = '';
        try {
            assertLocalDatabaseUrl(
                'postgres://user:s3cret@db.example.com:5435/x'
            );
        } catch (error) {
            message = error instanceof Error ? error.message : '';
        }

        expect({
            hasHost: message.includes('db.example.com'),
            leaksSecret: message.includes('s3cret'),
        }).toEqual({ hasHost: true, leaksSecret: false });
    });
});

describe('assertLocalRedisUrl', () => {
    it.each([undefined, '', 'http://localhost:8079', 'http://127.0.0.1:8079'])(
        '%j는 통과한다',
        url => {
            expect(() => assertLocalRedisUrl(url)).not.toThrow();
        }
    );

    it.each([
        'https://example.upstash.io',
        'http://redis:8079',
        'http://localhost.evil.example.com:8079',
        'http://host.docker.internal:8079',
    ])('%s는 거부한다', url => {
        expect(() => assertLocalRedisUrl(url)).toThrow(/refusing to run/);
    });

    it('깨진 URL은 거부한다', () => {
        expect(() => assertLocalRedisUrl('not a url')).toThrow(
            /not a parseable URL/
        );
    });
});

describe('interpolate', () => {
    it('{name} 자리를 채우고 모르는 자리는 둔다', () => {
        expect(
            interpolate('{month}월 {day}일 {x}', { month: 12, day: 9 })
        ).toBe('12월 9일 {x}');
    });
});

describe('parseReportKind', () => {
    it('옵션이 없으면 마감 글이다', () => {
        expect(parseReportKind([])).toBe('close');
        expect(parseReportKind(['--other'])).toBe('close');
    });

    it.each([
        [['--kind', 'preopen'], 'preopen'],
        [['--kind=preopen'], 'preopen'],
        [['--kind', 'close'], 'close'],
        [['--kind=close'], 'close'],
        [['x', '--kind', 'preopen', 'y'], 'preopen'],
    ] as const)('%j는 %s다', (argv, expected) => {
        expect(parseReportKind(argv)).toBe(expected);
    });

    it.each([
        [['--kind']],
        [['--kind', '--other']],
        [['--kind=']],
        [['--kind', 'Preopen']],
        [['--kind=issue']],
    ] as const)('잘못된 %j는 던진다(오타가 마감 글을 만들지 않게)', argv => {
        expect(() => parseReportKind(argv)).toThrow(/--kind must be/);
    });
});
