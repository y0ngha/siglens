import { htmlToText } from '../lib/htmlToText';
import { BLS_CPI_PAGE as BLS_PAGE } from './fixtures/blsCpiPage';

describe('htmlToText', () => {
    it('제목은 title 태그에서 엔티티를 풀어 읽는다', () => {
        expect(htmlToText(BLS_PAGE).title).toBe(
            'Consumer Price Index (CPI) & Overview : U.S. Bureau of Labor Statistics'
        );
    });

    it('main 안쪽만 본문으로 읽고 스크립트·스타일·메뉴·푸터·주석은 버린다', () => {
        const { text } = htmlToText(BLS_PAGE);

        expect(text).toContain('Consumer Price Index');
        expect(text).toContain('average change over time in the prices paid');
        for (const dropped of [
            'The CPI is a lie',
            'color: red',
            'Menu item that must not appear',
            'Skip to content',
            'Footer links',
            'internal comment',
            'tracker inside main',
        ])
            expect(text).not.toContain(dropped);
    });

    it('블록 태그와 br은 줄바꿈이 되어 문장이 줄 단위로 나뉜다', () => {
        const lines = htmlToText(BLS_PAGE).text.split('\n');

        expect(lines).toContain('Consumer Price Index');
        expect(lines).toContain(
            'Indexes are available for the U.S. and various geographic areas.'
        );
        expect(lines).toContain(
            'Average price data for select utility, automotive fuel, and food items are also available.'
        );
        expect(lines.every(line => line === line.trim() && line !== '')).toBe(
            true
        );
    });

    it('소스에서 접힌 줄(문장 중간 줄바꿈·들여쓰기)은 한 문장으로 잇는다', () => {
        const { text } = htmlToText(
            '<p>The Consumer Price Index\n   (CPI) is a measure of\n\t the average change.</p>\n<p>Second\r\nparagraph.</p>'
        );

        expect(text).toBe(
            'The Consumer Price Index (CPI) is a measure of the average change.\nSecond paragraph.'
        );
    });

    it('이름 있는 엔티티와 숫자 엔티티를 푼다', () => {
        const { text } = htmlToText(BLS_PAGE);

        expect(text).toContain('(CPI-U) - covers about 93 percent');
        expect(text).toContain('(CPI-W) covers 29 percent.');
        expect(text).toContain('Weights updated');
        expect(text).toContain('2025');
    });

    it('범위를 벗어난 숫자 엔티티는 던지지 않고 공백이 된다', () => {
        expect(htmlToText('<p>a&#99999999999;b &#0; c</p>').text).toBe('a b c');
    });

    it('main이 없으면 article, 그것도 없으면 body 전체를 읽는다', () => {
        expect(
            htmlToText(
                '<html><body><article><p>안쪽</p></article><p>바깥</p></body></html>'
            ).text
        ).toBe('안쪽');
        expect(
            htmlToText('<html><body><p>하나</p><p>둘</p></body></html>').text
        ).toBe('하나\n둘');
    });

    it('title이 없으면 빈 제목이다', () => {
        expect(htmlToText('<p>본문</p>').title).toBe('');
    });

    it('빈 입력도 던지지 않는다', () => {
        expect(htmlToText('')).toEqual({ title: '', text: '' });
    });
});
