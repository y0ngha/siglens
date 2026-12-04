import { describe, expect, it } from 'vitest';
import {
    companyDomainOf,
    isSameRegistrableDomain,
    isUrlOnDomain,
} from '../companyDomain';

describe('companyDomainOf', () => {
    it('웹사이트의 호스트를 소문자로, www 없이 돌려준다', () => {
        expect(companyDomainOf('https://www.Rigetti.com/')).toBe('rigetti.com');
        expect(companyDomainOf('http://ir.example.co.kr/kor/main.do')).toBe(
            'ir.example.co.kr'
        );
        // 스킴이 없는 값도 읽는다.
        expect(companyDomainOf('www.example.com')).toBe('example.com');
        expect(companyDomainOf(' example.com. ')).toBe('example.com');
    });

    it('웹사이트가 없거나 읽을 수 없으면 null', () => {
        for (const website of [
            null,
            undefined,
            '',
            '   ',
            'not a url',
            'ftp://example.com',
            'mailto:ir@example.com',
            'https://localhost',
            'https://203.0.113.7/',
            'https://[2001:db8::1]/',
        ])
            expect(companyDomainOf(website), String(website)).toBeNull();
    });

    it('누구나 페이지를 만들 수 있는 호스트는 회사 도메인이 아니다(하위 호스트 포함)', () => {
        for (const website of [
            'https://x.com/acme',
            'https://www.facebook.com/acme',
            'https://m.facebook.com/acme',
            'https://linktr.ee/acme',
            'https://acme.github.io',
            'https://blog.naver.com/acme',
            'https://sites.google.com/view/acme',
        ])
            expect(companyDomainOf(website), website).toBeNull();
        // 그 회사 자신의 도메인은 막지 않는다.
        expect(companyDomainOf('https://www.navercorp.com')).toBe(
            'navercorp.com'
        );
    });
});

describe('isUrlOnDomain', () => {
    it('같은 호스트이거나 그 하위 호스트면 참', () => {
        expect(isUrlOnDomain('https://rigetti.com', 'rigetti.com')).toBe(true);
        expect(
            isUrlOnDomain('https://www.rigetti.com/about', 'rigetti.com')
        ).toBe(true);
        expect(
            isUrlOnDomain('http://investors.rigetti.com', 'rigetti.com')
        ).toBe(true);
        expect(isUrlOnDomain('RIGETTI.COM', 'rigetti.com')).toBe(true);
    });

    it('다른 도메인, 이름만 닮은 도메인, 링크 없음은 거짓', () => {
        expect(isUrlOnDomain(null, 'rigetti.com')).toBe(false);
        expect(isUrlOnDomain('https://t.co/abc', 'rigetti.com')).toBe(false);
        expect(isUrlOnDomain('https://notrigetti.com', 'rigetti.com')).toBe(
            false
        );
        expect(
            isUrlOnDomain('https://rigetti.com.evil.example', 'rigetti.com')
        ).toBe(false);
        // 주소에 도메인이 경로·질의로만 들어 있다.
        expect(
            isUrlOnDomain('https://evil.example/rigetti.com', 'rigetti.com')
        ).toBe(false);
        expect(
            isUrlOnDomain('https://evil.example/?u=rigetti.com', 'rigetti.com')
        ).toBe(false);
    });

    it('회사 웹사이트가 하위 호스트일 때 상위 도메인을 가리키는 링크는 받지 않는다(공용 접미사를 통과시키지 않는다)', () => {
        expect(isUrlOnDomain('https://example.co.kr', 'ir.example.co.kr')).toBe(
            false
        );
        expect(isUrlOnDomain('https://co.kr', 'example.co.kr')).toBe(false);
    });
});

describe('isSameRegistrableDomain', () => {
    it('같은 등록 도메인 안의 호스트끼리는 참(하위 호스트 ↔ 대표 주소, 어느 방향이든)', () => {
        expect(
            isSameRegistrableDomain('https://ir.acme.com/', 'https://acme.com/')
        ).toBe(true);
        expect(
            isSameRegistrableDomain(
                'https://www.acme.com/en/',
                'https://ir.acme.com'
            )
        ).toBe(true);
        expect(
            isSameRegistrableDomain(
                'https://global.acme.com/',
                'https://investors.acme.com/'
            )
        ).toBe(true);
        expect(
            isSameRegistrableDomain('https://acme.com', 'https://acme.com/')
        ).toBe(true);
    });

    it('나라 코드 도메인의 공용 둘째 단계 아래에서는 세 라벨을 견준다', () => {
        expect(
            isSameRegistrableDomain(
                'https://ir.acme.co.kr/',
                'https://www.acme.co.kr/'
            )
        ).toBe(true);
        // 끝의 두 라벨(`co.kr`)만 같은 다른 회사.
        expect(
            isSameRegistrableDomain(
                'https://acme.co.kr/',
                'https://other.co.kr/'
            )
        ).toBe(false);
        expect(
            isSameRegistrableDomain(
                'https://acme.com.au/',
                'https://other.com.au/'
            )
        ).toBe(false);
        expect(
            isSameRegistrableDomain('https://acme.ac.uk/', 'https://b.ac.uk/')
        ).toBe(false);
        // 공용 접미사 자체는 등록 도메인이 아니다.
        expect(
            isSameRegistrableDomain('https://co.kr/', 'https://co.kr/')
        ).toBe(false);
    });

    it('다른 등록 도메인, 이름만 닮은 도메인, 읽을 수 없는 주소는 거짓', () => {
        expect(
            isSameRegistrableDomain(
                'https://acme.com/',
                'https://parked-domains.example/acme'
            )
        ).toBe(false);
        expect(
            isSameRegistrableDomain(
                'https://acme.com/',
                'https://acme.com.evil.example/'
            )
        ).toBe(false);
        expect(
            isSameRegistrableDomain('https://acme.com/', 'https://acme.net/')
        ).toBe(false);
        expect(isSameRegistrableDomain('https://acme.com/', 'not a url')).toBe(
            false
        );
        expect(isSameRegistrableDomain('', '')).toBe(false);
    });
});
