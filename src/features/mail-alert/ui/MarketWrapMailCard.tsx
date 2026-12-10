'use client';

import { useMarketWrapMailOpen } from '../hooks/useMarketWrapMailOpen';
import { MailAlertCard } from './MailAlertCard';

/**
 * 시장 글 화면(`/market/daily`, `/market/daily/us/[date]`)의 아침 메일 카드. 닫혀 있으면 아무것도 그리지 않는다.
 *
 * 열림 여부(방침 시행일을 지났고 킬 스위치가 꺼지지 않았는가)는 시각에 따라 바뀌는데 이 화면들은 정적(ISR)이다. 서버가
 * 렌더 때 읽으면 시행일 전의 "닫힘"이 캐시에 굳어 시행일이 지나도 카드가 안 뜬다. 그래서 렌더 중에는 읽지 않고 하이드레이션
 * 뒤에 GET 라우트로 묻는다(`useMarketWrapMailOpen`)(신청 흐름이 보는 것과 같은 함수). 읽지 못하면(실패·로딩) 닫힘으로 둔다.
 *
 * 한국어 메일 항목이라 한국어 화면에서만 쓴다: 호출하는 쪽이 로케일을 보고 이 카드를 아예 두지 않는다.
 */
export function MarketWrapMailCard() {
    const isOpen = useMarketWrapMailOpen();
    if (isOpen !== true) return null;
    return <MailAlertCard target={{ kind: 'market_wrap', market: 'us' }} />;
}
