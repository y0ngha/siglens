import { classifyGuestTool } from '../lib/classifyTool';

describe('classifyGuestTool', () => {
    it('tool_end 상태가 error면 오류다', () => {
        expect(classifyGuestTool('get_quote', 'error', 'boom').outcome).toBe(
            'error'
        );
    });

    it('요약에 결과 없음 표현이 있으면 빈 결과다', () => {
        expect(
            classifyGuestTool('get_quote', 'ok', 'found false for XYZ').outcome
        ).toBe('empty');
    });

    it('나머지는 정상이다', () => {
        expect(
            classifyGuestTool('get_quote', 'ok', 'AAPL 1 item').outcome
        ).toBe('ok');
    });

    it('상태를 알 수 없는 도구(unknown)는 오류로 세지 않는다', () => {
        expect(classifyGuestTool('get_quote', 'unknown', '').outcome).toBe(
            'ok'
        );
    });
});
