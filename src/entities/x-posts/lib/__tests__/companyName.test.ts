import { describe, expect, it } from 'vitest';
import { brandNameOf, displayNameMatchesCompany } from '../companyName';

describe('brandNameOf', () => {
    it('끝의 법인 형태 표기를 뗀다(겹쳐 있어도)', () => {
        expect(brandNameOf('Rigetti Computing, Inc.')).toBe(
            'Rigetti Computing'
        );
        expect(brandNameOf('Samsung Electronics Co., Ltd.')).toBe(
            'Samsung Electronics'
        );
        expect(brandNameOf('Arm Holdings plc')).toBe('Arm Holdings');
        expect(brandNameOf('ASML Holding N.V.')).toBe('ASML Holding');
        expect(brandNameOf('Toyota Motor Corporation')).toBe('Toyota Motor');
        expect(brandNameOf('  Acme Corp  ')).toBe('Acme');
    });

    it('이름의 일부인 낱말은 떼지 않는다', () => {
        expect(brandNameOf('Booking Holdings')).toBe('Booking Holdings');
        expect(brandNameOf('Carlyle Group')).toBe('Carlyle Group');
        // 법인 표기와 같은 글자로 끝나도 낱말의 일부면 그대로다.
        expect(brandNameOf('Costco')).toBe('Costco');
        expect(brandNameOf('Cisco')).toBe('Cisco');
        // 이름이 법인 표기뿐이면 그대로 둔다(뗄 앞부분이 없다).
        expect(brandNameOf('Inc')).toBe('Inc');
    });

    it('따옴표는 뺀다(검색 연산자로 읽히지 않게)', () => {
        expect(brandNameOf('The "Best" Company, Inc.')).toBe('The  Best');
    });
});

describe('displayNameMatchesCompany', () => {
    it('표시 이름의 낱말이 전부 회사 이름의 낱말이고 첫 낱말을 포함하면 참', () => {
        expect(
            displayNameMatchesCompany('Rigetti Computing', [
                'Rigetti Computing',
            ])
        ).toBe(true);
        // 대소문자·문장부호·법인 표기는 견주지 않는다.
        expect(
            displayNameMatchesCompany('NVIDIA', ['NVIDIA Corporation'])
        ).toBe(true);
        expect(
            displayNameMatchesCompany('acme robotics, inc.', ['Acme Robotics'])
        ).toBe(true);
        // 표시 이름이 더 짧다.
        expect(
            displayNameMatchesCompany('Meta', ['Meta Platforms, Inc.'])
        ).toBe(true);
        // "공식" 같은 표시는 견주지 않는다.
        expect(
            displayNameMatchesCompany('Acme Robotics (Official)', [
                'Acme Robotics',
            ])
        ).toBe(true);
        expect(
            displayNameMatchesCompany('The Acme Robotics Global', [
                'Acme Robotics',
            ])
        ).toBe(true);
        expect(
            displayNameMatchesCompany('Salesforce', ['Salesforce.com, Inc.'])
        ).toBe(true);
    });

    it('이름들 가운데 하나만 맞아도 참이다(영문·한글)', () => {
        expect(
            displayNameMatchesCompany('삼성전자', [
                'Samsung Electronics',
                '삼성전자',
            ])
        ).toBe(true);
        expect(
            displayNameMatchesCompany('SK hynix', ['SK hynix', 'SK하이닉스'])
        ).toBe(true);
        // 한글 법인 표기도 뗀다.
        expect(displayNameMatchesCompany('㈜에코프로', ['에코프로'])).toBe(
            true
        );
        expect(
            displayNameMatchesCompany('주식회사 에코프로 공식', ['에코프로'])
        ).toBe(true);
    });

    it('사람 이름을 쓰는 계정은 거짓이다(창업자·임원의 개인 계정)', () => {
        expect(
            displayNameMatchesCompany('Chad Rigetti', ['Rigetti Computing'])
        ).toBe(false);
        expect(displayNameMatchesCompany('Jane Doe', ['Acme Robotics'])).toBe(
            false
        );
        expect(
            displayNameMatchesCompany('Jane Doe, CEO of Acme', [
                'Acme Robotics',
            ])
        ).toBe(false);
        expect(displayNameMatchesCompany('김철수', ['에코프로'])).toBe(false);
        // 회사 이름을 덧붙인 개인 계정 — 회사 이름에 없는 낱말이 있다.
        expect(displayNameMatchesCompany('Jane Doe | Acme', ['Acme'])).toBe(
            false
        );
        expect(
            displayNameMatchesCompany('Jane Doe, CEO of Acme', ['Acme'])
        ).toBe(false);
    });

    it('회사 이름의 뒤쪽 낱말만 쓰는 이름은 거짓이다', () => {
        expect(
            displayNameMatchesCompany('Computing', ['Rigetti Computing'])
        ).toBe(false);
        expect(
            displayNameMatchesCompany('Electronics', ['Samsung Electronics'])
        ).toBe(false);
    });

    it('견줄 낱말이 없으면 거짓이다', () => {
        expect(displayNameMatchesCompany('', ['Acme'])).toBe(false);
        expect(displayNameMatchesCompany('🚀', ['Acme'])).toBe(false);
        expect(displayNameMatchesCompany('The Official', ['Acme'])).toBe(false);
        expect(displayNameMatchesCompany('Acme', [])).toBe(false);
        // 법인 표기뿐인 회사 이름은 무엇과도 맞지 않는다.
        expect(displayNameMatchesCompany('Inc', ['Inc.'])).toBe(false);
    });
});
