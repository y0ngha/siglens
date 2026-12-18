import {
    decodeDocument,
    parseAmount,
    parseProvisionalDocument,
} from '../lib/parseProvisionalDocument';

/** DART XML 서식 견본: 항목 이름이 두 줄(당해실적·누계실적)에 걸친다. */
const DART_XML = `<?xml version="1.0" encoding="utf-8"?>
<DOCUMENT>
<TABLE>
<TR><TD>1. 연결실적내용</TD><TD>(단위 : 백만원, %)</TD></TR>
<TR><TH ROWSPAN="2">구분</TH><TH></TH><TH>당기실적</TH><TH>전기실적</TH><TH>전기대비증감율(%)</TH><TH>전년동기실적</TH><TH>전년동기대비증감율(%)</TH></TR>
<TR><TE>(2026.4Q)</TE><TE>(2026.3Q)</TE><TE></TE><TE>(2025.4Q)</TE><TE></TE></TR>
<TR><TD ROWSPAN="2">매출액</TD><TD>당해실적</TD><TD>79,140,000</TD><TD>74,000,000</TD><TD>6.9</TD><TD>75,800,000</TD><TD>4.4</TD></TR>
<TR><TD>누계실적</TD><TD>300,000,000</TD><TD>-</TD><TD>-</TD><TD>280,000,000</TD><TD>7.1</TD></TR>
<TR><TD ROWSPAN="2">영업이익</TD><TD>당해실적</TD><TD>(1,200)</TD><TD>500</TD><TD>-</TD><TD>800</TD><TD>적자전환</TD></TR>
<TR><TD>누계실적</TD><TD>9,000</TD><TD>-</TD><TD>-</TD><TD>8,000</TD><TD>12.5</TD></TR>
<TR><TD ROWSPAN="2">법인세비용차감전계속사업이익</TD><TD>당해실적</TD><TD>1,000</TD><TD>1,000</TD><TD>0.0</TD><TD>1,000</TD><TD>0.0</TD></TR>
<TR><TD>누계실적</TD><TD>1,000</TD><TD>-</TD><TD>-</TD><TD>1,000</TD><TD>0.0</TD></TR>
<TR><TD ROWSPAN="2">당기순이익</TD><TD>당해실적</TD><TD>△2,000</TD><TD>100</TD><TD>-</TD><TD>-3,000</TD><TD>적자지속</TD></TR>
<TR><TD>누계실적</TD><TD>5,000</TD><TD>-</TD><TD>-</TD><TD>4,000</TD><TD>25.0</TD></TR>
<TR><TD ROWSPAN="2">지배기업 소유주지분 순이익</TD><TD>당해실적</TD><TD>9,999</TD><TD>-</TD><TD>-</TD><TD>-</TD><TD>-</TD></TR>
</TABLE>
</DOCUMENT>`;

/** KRX 원문 HTML 꼴: 두 줄 구분이 없고 단위가 억원, 열 순서가 다르다. */
const KRX_HTML = `<html><head><meta charset="utf-8"></head><body>
<p>(단위: 억원)</p>
<table>
<tr><th>구분</th><th>당기실적</th><th>전년동기실적</th><th>전년동기대비증감율</th></tr>
<tr><td>2026년 4분기</td><td></td><td></td><td></td></tr>
<tr><td>매출액(영업수익)</td><td>1,250</td><td>1,000</td><td>25.0%</td></tr>
<tr><td>영업이익(손실)</td><td>-50</td><td>-20</td><td>적자 지속</td></tr>
<tr><td>당기순이익(손실)</td><td>&nbsp;-&nbsp;</td><td>-</td><td>-</td></tr>
</table></body></html>`;

describe('parseProvisionalDocument', () => {
    it('DART 서식의 당해실적 줄을 원 단위로 읽고 누계실적 줄은 읽지 않는다', () => {
        expect(parseProvisionalDocument(DART_XML)).toEqual({
            periodLabel: '2026년 4분기',
            revenue: { value: 79_140_000e6, yoyPct: 4.4, yoyTurn: null },
            operatingIncome: {
                value: -1_200e6,
                yoyPct: null,
                yoyTurn: 'to_loss',
            },
            netIncome: {
                value: -2_000e6,
                yoyPct: null,
                yoyTurn: 'loss_continued',
            },
        });
    });

    it('두 줄 구분이 없는 표는 항목 이름 뒤 칸을 머리 행의 열 순서대로 읽는다', () => {
        expect(parseProvisionalDocument(KRX_HTML)).toEqual({
            periodLabel: '2026년 4분기',
            revenue: { value: 1_250e8, yoyPct: 25, yoyTurn: null },
            operatingIncome: {
                value: -50e8,
                yoyPct: null,
                yoyTurn: 'loss_continued',
            },
            netIncome: null,
        });
    });

    it('머리 행이 없으면 표준 서식 열 순서(당기·전기·전기대비·전년동기·전년동기대비)로 읽는다', () => {
        const document = `(단위 : 천원)<table>
<tr><td>매출액</td><td>당해실적</td><td>3,000</td><td>2,000</td><td>50.0</td><td>2,500</td><td>20.0</td></tr>
</table>`;

        expect(parseProvisionalDocument(document)).toEqual({
            periodLabel: null,
            revenue: { value: 3_000e3, yoyPct: 20, yoyTurn: null },
            operatingIncome: null,
            netIncome: null,
        });
    });

    it('전년 동기 대비 칸이 없는 표는 금액만 읽는다', () => {
        const document = `(단위 : 원)<table>
<tr><th>구분</th><th>당기실적</th><th>전년동기실적</th></tr>
<tr><td>영업이익</td><td>700</td><td>600</td></tr>
</table>`;

        expect(parseProvisionalDocument(document)?.operatingIncome).toEqual({
            value: 700,
            yoyPct: null,
            yoyTurn: null,
        });
    });

    it('금액은 비었어도 증감 말이 있으면 그 항목을 남긴다', () => {
        const document = `(단위 : 십억원)<table>
<tr><td>당기순이익</td><td>당해실적</td><td>-</td><td>-</td><td>-</td><td>-</td><td>흑자전환</td></tr>
</table>`;

        expect(parseProvisionalDocument(document)?.netIncome).toEqual({
            value: null,
            yoyPct: null,
            yoyTurn: 'to_profit',
        });
    });

    it('같은 항목이 두 번 나오면 처음 것을 쓴다', () => {
        const document = `(단위 : 원)<table>
<tr><td>매출액</td><td>당해실적</td><td>10</td><td>-</td><td>-</td><td>-</td><td>1.0</td></tr>
<tr><td>매출액</td><td>당해실적</td><td>20</td><td>-</td><td>-</td><td>-</td><td>2.0</td></tr>
</table>`;

        expect(parseProvisionalDocument(document)?.revenue?.value).toBe(10);
    });

    it('단위 줄이 없으면 원으로 바꿀 수 없어 null이다', () => {
        expect(
            parseProvisionalDocument(
                '<table><tr><td>매출액</td><td>당해실적</td><td>10</td></tr></table>'
            )
        ).toBeNull();
    });

    it('매출·영업이익·순이익을 하나도 못 찾으면 null이다', () => {
        expect(
            parseProvisionalDocument(
                '(단위 : 백만원)<table><tr><td>자산총계</td><td>10</td></tr></table>'
            )
        ).toBeNull();
    });

    it('칸 안의 태그·줄바꿈·숫자 엔티티를 걷어 읽는다', () => {
        const document = `(단위 : 원)<table>
<tr><td><span>매출</span>&#50529;</td><td>당해실적</td><td>1,<br/>000</td><td>-</td><td>-</td><td>-</td><td>&lt;5.0</td></tr>
</table>`;

        expect(parseProvisionalDocument(document)?.revenue).toEqual({
            value: 1_000,
            yoyPct: null,
            yoyTurn: null,
        });
    });
});

describe('parseAmount', () => {
    it.each([
        ['1,234', 1234],
        ['(1,234)', -1234],
        ['-1,234', -1234],
        ['△1,234', -1234],
        ['12.5', 12.5],
        [' 7 ', 7],
    ])('%j → %d', (text, expected) => {
        expect(parseAmount(text)).toBe(expected);
    });

    it.each(['', '-', '–', '—', '▲10', 'N/A', '1.2.3'])(
        '%j는 읽지 않는다',
        text => {
            expect(parseAmount(text)).toBeNull();
        }
    );
});

describe('decodeDocument', () => {
    const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);

    it('선언이 없으면 UTF-8로 읽는다', () => {
        expect(decodeDocument(utf8('<a>매출</a>'))).toBe('<a>매출</a>');
    });

    it('XML 선언이 UTF-8이면 UTF-8로 읽는다', () => {
        const text = '<?xml version="1.0" encoding="UTF-8"?><a>매출</a>';

        expect(decodeDocument(utf8(text))).toBe(text);
    });

    it.each(['euc-kr', 'EUC-KR', 'ks_c_5601-1987', 'cp949'])(
        '%s 선언은 EUC-KR로 읽는다',
        label => {
            // `매출`의 EUC-KR 바이트(B8C5 C3E2).
            const head = new TextEncoder().encode(
                `<?xml version="1.0" encoding="${label}"?><a>`
            );
            const bytes = new Uint8Array([
                ...head,
                0xb8,
                0xc5,
                0xc3,
                0xe2,
                ...new TextEncoder().encode('</a>'),
            ]);

            expect(decodeDocument(bytes)).toContain('<a>매출</a>');
        }
    );

    it('HTML charset 선언도 본다', () => {
        const head = new TextEncoder().encode(
            '<html><meta http-equiv="Content-Type" content="text/html; charset=euc-kr"><p>'
        );
        const bytes = new Uint8Array([...head, 0xb8, 0xc5, 0xc3, 0xe2]);

        expect(decodeDocument(bytes)).toContain('<p>매출');
    });
});
