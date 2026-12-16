import { describe, expect, it } from 'vitest';
import {
    commitFollowUpLine,
    createFollowUpTextFilter,
    followUpLine,
    shownLineLength,
    withFollowUpLine,
} from '@/app/api/ai/chat/followUps';

/** 조각들을 필터에 차례로 넣고, 클라이언트가 받게 될 조각들을 돌려준다. */
function run(deltas: readonly string[]): string[] {
    const filter = createFollowUpTextFilter();
    return deltas.map(delta => filter.push(delta));
}

describe('createFollowUpTextFilter', () => {
    it('평범한 답변은 받은 그대로 흘려보낸다', () => {
        expect(run(['안녕', '하세요.\n', '둘째 줄'])).toEqual([
            '안녕',
            '하세요.\n',
            '둘째 줄',
        ]);
    });

    it('완성된 줄과 같은 조각에 온 다음 줄의 마커 앞부분은 보류한다', () => {
        expect(run(['첫 줄\n끝 [[fol'])).toEqual(['첫 줄\n끝 ']);
        expect(run(['첫 줄\n', '끝 [[fol', 'lowups]] A'])).toEqual([
            '첫 줄\n',
            '끝 ',
            '',
        ]);
    });

    it('마커 줄은 쪼개져 와도 한 글자도 내보내지 않는다', () => {
        const out = run(['본문.\n', '[', '[foll', 'owups]] A', ' | B']).join(
            ''
        );
        expect(out).toBe('본문.\n');
        expect(out).not.toContain('[');
    });

    it('`[`로 시작했지만 마커가 아니면 확정되는 순간 보류분까지 내보낸다', () => {
        const out = run(['본문\n', '[', '1] 출처']);
        expect(out).toEqual(['본문\n', '', '[1] 출처']);
        expect(out.join('')).toBe('본문\n[1] 출처');
    });

    it('마커 줄 앞의 빈 줄이 잘려 본문이 짧아져도 이미 보낸 글을 되돌리지 않는다', () => {
        const out = run(['본문.\n\n', '[[followups]] A']);
        // 끝 공백(`\n\n`)은 이미 나갔다 — 남는 건 공백뿐이고 `done`의 body가 덮는다.
        expect(out).toEqual(['본문.\n\n', '']);
    });

    it('문장과 같은 줄에 이어 쓴 마커는 마커부터 내보내지 않는다', () => {
        expect(run(['앞 [[followups]] A | B'])).toEqual(['앞 ']);
        expect(run(['앞 ', '[', '[follo', 'wups]] A']).join('')).toBe('앞 ');
    });

    it('마커 뒤에 줄이 이어져도 마커 줄은 끝까지 내보내지 않는다', () => {
        const out = run([
            '본문.\n\n',
            '[[followups]] A | B',
            '\n\n(출처: ',
            'SIGLENS)',
        ]).join('');
        expect(out).toBe('본문.\n\n\n(출처: SIGLENS)');
        expect(out).not.toContain('followups');
    });

    it('목록 기호로 시작한 마커 줄은 기호까지 내보내지 않는다', () => {
        const out = run(['본문\n', '- ', '[[followups]] A', '\n다음']).join('');
        expect(out).toBe('본문\n다음');
    });

    it('목록 기호 뒤에 글이 오면 보류분까지 내보낸다', () => {
        expect(run(['본문\n', '- ', '항목'])).toEqual(['본문\n', '', '- 항목']);
    });

    it('reset 뒤에는 보류분을 잊고 새 답변을 처음부터 판정한다', () => {
        const filter = createFollowUpTextFilter();
        expect(filter.push('나레이션\n[')).toBe('나레이션');
        filter.reset();
        expect(filter.push('새 답변')).toBe('새 답변');
    });
});

/**
 * 증분 없는 정의 — 매 조각 누적 원문 전체를 줄로 나눠 완성된 줄은 마커 부분을 빼고, 쓰는 중인 줄은 보여도
 * 되는 만큼만 붙인 글을 구하고, 이미 보낸 접두사를 그 글이 이어 쓸 때만 늘어난 만큼 내보낸다.
 */
function reference(deltas: readonly string[]): string[] {
    let raw = '';
    let sent = '';
    return deltas.map(delta => {
        raw += delta;
        const lines = raw.split('\n');
        const current = lines.pop() ?? '';
        const committed = lines.map(commitFollowUpLine).join('');
        const shown = shownLineLength(current);
        const visible =
            shown === -1
                ? committed.trimEnd()
                : committed + current.slice(0, shown);
        if (visible.length <= sent.length) return '';
        expect(visible.startsWith(sent)).toBe(true);
        const next = visible.slice(sent.length);
        sent = visible;
        return next;
    });
}

/** 시드 고정 의사난수 — 실패를 재현할 수 있게. */
function seeded(seed: number): () => number {
    let x = seed;
    return () => {
        x = (x * 1103515245 + 12345) % 2147483648;
        return x / 2147483648;
    };
}

describe('commitFollowUpLine', () => {
    it('마커 없는 줄은 줄바꿈만 붙인다', () => {
        expect(commitFollowUpLine('본문 [1] 출처')).toBe('본문 [1] 출처\n');
    });

    it('마커 앞에 글이 있으면 그 글만 남기고, 꾸밈뿐이면 줄째로 뺀다', () => {
        expect(commitFollowUpLine('끝 문장. [[followups]] A | B')).toBe(
            '끝 문장. \n'
        );
        expect(commitFollowUpLine('- [[FOLLOWUPS]] A')).toBe('');
        expect(commitFollowUpLine('**[[followups]]** A')).toBe('');
        expect(commitFollowUpLine('[[followups]]')).toBe('');
    });
});

describe('shownLineLength', () => {
    it('마커가 없고 마커 앞부분으로 끝나지도 않으면 줄 전체를 보인다', () => {
        expect(shownLineLength('평범한 줄')).toBe(5);
        expect(shownLineLength('')).toBe(0);
        expect(shownLineLength('[1] 출처')).toBe(6);
    });

    it('줄 끝이 마커의 앞부분이면 그 앞까지만 보인다', () => {
        expect(shownLineLength('끝 [')).toBe(2);
        expect(shownLineLength('끝 [[FOLL')).toBe(2);
        expect(shownLineLength('끝 [[followups]] A')).toBe(2);
    });

    it('꾸밈뿐인 줄이나 꾸밈 뒤의 마커는 줄 전체를 보류한다', () => {
        expect(shownLineLength('- ')).toBe(-1);
        expect(shownLineLength('  ')).toBe(-1);
        expect(shownLineLength('**[[foll')).toBe(-1);
        expect(shownLineLength('[')).toBe(-1);
    });
});

describe('createFollowUpTextFilter — 증분 처리', () => {
    const SAMPLES = [
        '본문입니다.\n\n[[followups]] 실적은? | 뉴스는?',
        '본문\n  [[followups]] A | B  \n\n',
        '본문\n[[followups]]\n',
        '본문\n[[followups]] | | ',
        '앞\n[[followups]] 중간\n뒤에 이어지는 문장',
        '끝 문장. [[followups]] A | B\n\n(출처: SIGLENS)',
        '본문\n- [[followups]] A\n**[[FOLLOWUPS]]** B\n- 진짜 목록',
        '[[followups]] 앞\n본문\n[[followups]] 뒤',
        '[1] 출처 표기로 시작하는 줄\n다음 줄',
        '[',
        '\n\n   \n',
        '문단\n\n- 목록\n[[foll',
        '탭\t뒤\r\n[[followups]] A\r\n',
        '[[followups]] 첫 줄부터 마커',
        '😀 이모지\n[[followups]] 😀',
    ];

    it('어떤 조각 나누기에서도 증분 없는 정의와 같은 조각을 내보내고, 마커는 비치지 않는다', () => {
        const random = seeded(42);
        for (const sample of SAMPLES) {
            for (let trial = 0; trial < 50; trial++) {
                const deltas: string[] = [];
                let at = 0;
                while (at < sample.length) {
                    const size = 1 + Math.floor(random() * 6);
                    deltas.push(sample.slice(at, at + size));
                    at += size;
                }
                const out = run(deltas);
                expect(out, `${JSON.stringify(deltas)}`).toEqual(
                    reference(deltas)
                );
                expect(out.join('').toLowerCase()).not.toContain('[[followups');
            }
        }
    });
});

describe('withFollowUpLine', () => {
    it('본문 뒤에 빈 줄과 마커 줄을 붙인다', () => {
        expect(withFollowUpLine('본문', ['A', 'B'])).toBe(
            '본문\n\n[[followups]] A | B'
        );
    });

    it('항목의 구분자·줄바꿈은 공백으로 바꾸고 빈 항목은 버린다', () => {
        expect(withFollowUpLine('본문', ['A|B', ' ', '줄\n바꿈'])).toBe(
            '본문\n\n[[followups]] A B | 줄 바꿈'
        );
    });

    it('core 파서처럼 먼저 3개로 자른 뒤 다듬는다 (빈 항목이 뒤 항목을 끌어올리지 않는다)', () => {
        expect(withFollowUpLine('본문', [' ', 'A', 'B', 'C', 'D'])).toBe(
            '본문\n\n[[followups]] A | B'
        );
    });

    it('항목마다 60자(코드 포인트)로 자른다', () => {
        const long = '가'.repeat(59) + '😀😀';
        expect(followUpLine([long])).toBe(
            `\n\n[[followups]] ${'가'.repeat(59)}😀`
        );
    });

    it('남는 항목이 없으면 본문 그대로다', () => {
        expect(withFollowUpLine('본문', [])).toBe('본문');
        expect(withFollowUpLine('본문', ['  ', '|'])).toBe('본문');
    });
});
