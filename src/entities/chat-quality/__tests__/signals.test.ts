import { hasComplaint, hasProfanity, normalizeQuestion } from '../lib/signals';

describe('욕설·불만 신호', () => {
    it('욕설 목록에 걸리면 true, 대소문자는 가리지 않는다', () => {
        expect(hasProfanity('이거 FUCK 뭐냐')).toBe(true);
        expect(hasProfanity('삼성전자 전망 알려줘')).toBe(false);
    });

    it('불만 표현에 걸리면 true다', () => {
        expect(hasComplaint('답이 틀렸어')).toBe(true);
        expect(hasComplaint('this is wrong')).toBe(true);
        expect(hasComplaint('삼성전자 전망 알려줘')).toBe(false);
    });

    it('불만과 욕설은 서로 다른 목록이다', () => {
        expect(hasProfanity('답이 틀렸어')).toBe(false);
        expect(hasComplaint('씨발')).toBe(false);
    });
});

describe('normalizeQuestion', () => {
    it('공백·구두점·대소문자 차이를 접는다', () => {
        expect(normalizeQuestion('AAPL 전망?  ')).toBe(
            normalizeQuestion('aapl전망')
        );
    });

    it('글자가 없으면 빈 문자열이다', () => {
        expect(normalizeQuestion(' ?!. ')).toBe('');
    });
});
