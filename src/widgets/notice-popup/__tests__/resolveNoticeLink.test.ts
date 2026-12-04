import { resolveNoticeLink } from '../utils/resolveNoticeLink';

describe('resolveNoticeLink', () => {
    it('URL이 없으면 링크를 그리지 않는다', () => {
        expect(resolveNoticeLink(null, '자세히')).toBeNull();
    });

    it('http(s)가 아닌 URL은 링크를 그리지 않는다', () => {
        expect(resolveNoticeLink('javascript:alert(1)', '클릭')).toBeNull();
    });

    it('라벨이 있으면 그 라벨을 쓴다', () => {
        expect(resolveNoticeLink('https://x.io/a', '자세히 보기')).toEqual({
            href: 'https://x.io/a',
            label: '자세히 보기',
            external: true,
        });
    });

    it('라벨이 null이면 URL을 라벨로 쓴다', () => {
        expect(resolveNoticeLink('https://x.io/b', null)).toEqual({
            href: 'https://x.io/b',
            label: 'https://x.io/b',
            external: true,
        });
    });

    it.each(['', '   '])(
        '라벨이 빈 문자열(%j)이면 URL을 라벨로 쓴다 — 이름 없는 빈 버튼을 막는다',
        blank => {
            expect(resolveNoticeLink('https://x.io/c', blank)).toEqual({
                href: 'https://x.io/c',
                label: 'https://x.io/c',
                external: true,
            });
        }
    );

    it('같은 사이트 경로(/로 시작)는 지금 탭에서 여는 내부 링크로 받는다', () => {
        expect(resolveNoticeLink('/about', '자세히 보기')).toEqual({
            href: '/about',
            label: '자세히 보기',
            external: false,
        });
    });

    it.each([
        '//evil.example/a',
        '//x',
        '/\\x',
        '/\\evil.example',
        '/\t/evil.example',
        '/\n/evil.example',
        '/\r/evil.example',
        '/ma rket',
        'about',
    ])('프로토콜 상대 URL·역슬래시·상대 경로(%j)는 받지 않는다', url => {
        expect(resolveNoticeLink(url, '클릭')).toBeNull();
    });

    it('라벨 앞뒤 공백은 걷어낸다', () => {
        expect(resolveNoticeLink('https://x.io/d', '  공지 원문  ')).toEqual({
            href: 'https://x.io/d',
            label: '공지 원문',
            external: true,
        });
    });
});
