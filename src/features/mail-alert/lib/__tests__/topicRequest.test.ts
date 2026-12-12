import { parseTopicsInput, topicToRow } from '@/entities/mail-alert/lib/topics';
import {
    requestFormFields,
    requestPayload,
    requestQueryParts,
    topicsOfRequest,
    type MailAlertTopicRequest,
} from '@/features/mail-alert/lib/topicRequest';

const US_KR: MailAlertTopicRequest = {
    kind: 'fear_greed_markets',
    markets: ['us', 'kr'],
};
const SINGLE: MailAlertTopicRequest = { kind: 'symbol', symbol: 'AAPL' };

describe('topicRequest', () => {
    it('시장 여럿은 시장 순서대로 공포 탐욕 항목이 되고, 항목 하나는 그대로다', () => {
        expect(topicsOfRequest(US_KR)).toEqual([
            { kind: 'fear_greed', market: 'us' },
            { kind: 'fear_greed', market: 'kr' },
        ]);
        expect(topicsOfRequest(SINGLE)).toEqual([SINGLE]);
    });

    it('서버 액션에는 항목 하나는 그대로, 시장 여럿은 fear_greed와 markets로 싣는다', () => {
        expect(requestPayload(SINGLE)).toBe(SINGLE);
        expect(requestPayload(US_KR)).toEqual({
            kind: 'fear_greed',
            markets: ['us', 'kr'],
        });
    });

    it('쿼리 키 조각은 항목 하나면 그 행 그대로, 시장 여럿이면 키를 쉼표로 잇는다', () => {
        expect(requestQueryParts(SINGLE)).toEqual(topicToRow(SINGLE));
        expect(requestQueryParts(US_KR)).toEqual({
            kind: 'fear_greed',
            key: 'us,kr',
        });
        expect(
            requestQueryParts({
                kind: 'fear_greed_markets',
                markets: ['kr', 'us'],
            }).key
        ).toBe('kr,us');
    });

    it('폼 필드는 서버의 parseTopicsInput이 같은 항목들로 되읽는다', () => {
        [US_KR, SINGLE].forEach(request => {
            const form = new FormData();
            requestFormFields(request).forEach(([name, value]) =>
                form.set(name, value)
            );
            expect(parseTopicsInput(form)).toEqual(topicsOfRequest(request));
        });
    });

    it('시장 여럿의 폼 필드는 kind와 markets 두 개뿐이다', () => {
        expect(requestFormFields(US_KR)).toEqual([
            ['kind', 'fear_greed'],
            ['markets', 'us,kr'],
        ]);
    });
});
