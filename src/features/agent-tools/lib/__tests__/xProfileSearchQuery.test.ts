import { describe, expect, it } from 'vitest';
import { xProfileSearchQuery } from '../xProfileSearchQuery';

describe('xProfileSearchQuery', () => {
    it('미국 종목: 영문 이름을 구로 묶고 X로 범위를 좁힌다', () => {
        expect(
            xProfileSearchQuery({
                companyName: 'Rigetti Computing, Inc.',
                koreanName: null,
            })
        ).toBe('"Rigetti Computing" site:x.com');
    });

    it('한글 이름이 있으면 한글·영문 이름을 함께 싣는다', () => {
        expect(
            xProfileSearchQuery({
                companyName: 'SK hynix Inc.',
                koreanName: 'SK하이닉스',
            })
        ).toBe('SK하이닉스 SK hynix site:x.com');
        // 영문 이름을 쓸 수 없으면 한글 이름만.
        expect(
            xProfileSearchQuery({ companyName: '', koreanName: '에코프로' })
        ).toBe('에코프로 site:x.com');
    });

    it('쓸 이름이 없으면 null', () => {
        expect(
            xProfileSearchQuery({ companyName: ' ', koreanName: null })
        ).toBeNull();
        expect(
            xProfileSearchQuery({ companyName: 'A', koreanName: ' ' })
        ).toBeNull();
        // 법인 표기만 남는 이름.
        expect(
            xProfileSearchQuery({ companyName: 'X Inc.', koreanName: null })
        ).toBeNull();
    });
});
