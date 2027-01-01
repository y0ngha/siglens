import type { MarketProfileId } from '@/shared/config/marketProfile/types';

/**
 * 이 시장에 상장된 펀드의 구성, 보수, 규모를 주는 공급자가 있는가. 한국 상장 펀드는 두 공급자(FMP의 ETF 프로필, Yahoo의 상위
 * 보유 종목)가 모두 다루지 않는다.
 *
 * 펀드 데이터를 읽는 곳(`loadFundSources`)과 펀드 화면으로 이끄는 곳(탭 목록 `tabsFor`, 재무제표 탭의 안내, 펀드 화면의 제목과
 * 메타데이터)이 모두 이 함수로 가른다. 갈리면 데이터가 없는 화면으로 탭과 링크가 이끈다. 한국 상장 펀드의 공급자가 생기면
 * 여기를 바꾼다.
 */
export function listingHasFundData(profile: MarketProfileId): boolean {
    return profile !== 'kr-equity';
}
