import {
    isReferredFrom,
    withoutArrivalAsk,
} from '@/widgets/agent-chat/utils/sendOnArrival';

describe('withoutArrivalAsk', () => {
    it('ask=1이 없으면 null — ?q=만 있는 진입 링크는 주소를 건드리지 않는다', () => {
        expect(withoutArrivalAsk('/?q=hi')).toBeNull();
        expect(withoutArrivalAsk('/?q=hi&ask=0')).toBeNull();
        expect(withoutArrivalAsk('/')).toBeNull();
    });

    it('ask=1이면 q와 ask를 지우고 다른 파라미터와 해시는 원문 그대로 둔다', () => {
        expect(
            withoutArrivalAsk(
                'https://ai.siglens.io/en?q=NVDA%20%EC%96%B4%EB%95%8C&ask=1&gclid=G1#x'
            )
        ).toBe('/en?gclid=G1#x');
    });

    it('q와 ask뿐이면 물음표도 남기지 않는다', () => {
        expect(withoutArrivalAsk('/?ask=1&q=hi')).toBe('/');
    });
});

describe('isReferredFrom', () => {
    const SITE = 'https://siglens.io';

    it('메인 사이트 출처면 참이다(경로·쿼리는 보지 않는다)', () => {
        expect(isReferredFrom('https://siglens.io/', SITE)).toBe(true);
        expect(isReferredFrom('https://siglens.io/AAPL?tab=x', SITE)).toBe(
            true
        );
    });

    it.each([
        ['빈 referrer', ''],
        ['다른 사이트', 'https://evil.example/'],
        ['ai 호스트 자신', 'https://ai.siglens.io/'],
        ['출처를 흉내 낸 하위 도메인', 'https://siglens.io.evil.example/'],
        ['주소가 아닌 값', 'not a url'],
    ])('%s는 아니다', (_name, referrer) => {
        expect(isReferredFrom(referrer, SITE)).toBe(false);
    });
});
