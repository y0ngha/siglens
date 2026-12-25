vi.mock('server-only', () => ({}));

import { revalidate } from '@/app/[locale]/(home)/page';

describe('홈 라우트 설정', () => {
    it('revalidate는 300초 ISR 리터럴이다(발행이 엣지를 비우지 못해 새 글이 몇 분 안에 보여야 한다)', () => {
        expect(revalidate).toBe(300);
    });
});
