# Changelog

## [0.142.3](https://github.com/y0ngha/siglens/compare/v0.142.2...v0.142.3) (2027-01-02)

### Bug Fixes

* 티커가 바뀐 회사의 수급 데이터를 새 티커로 옮긴다 ([#1785](https://github.com/y0ngha/siglens/issues/1785)) ([c97b101](https://github.com/y0ngha/siglens/commit/c97b1014beb1c6681109f3d75ab39aabd7104ba0))

## [0.142.2](https://github.com/y0ngha/siglens/compare/v0.142.1...v0.142.2) (2027-01-02)

### Bug Fixes

* 티커가 바뀐 회사와 클래스 주식의 SEC 공시를 찾는다 ([#1784](https://github.com/y0ngha/siglens/issues/1784)) ([91d2a44](https://github.com/y0ngha/siglens/commit/91d2a446184f71d68675ae792e3b4629b71cb172))

## [0.142.1](https://github.com/y0ngha/siglens/compare/v0.142.0...v0.142.1) (2027-01-02)

### Bug Fixes

* ETF 뉴스 탭이 렌더마다 공시 조회 실패를 기록하지 않게 한다 ([#1781](https://github.com/y0ngha/siglens/issues/1781)) ([3a66aa7](https://github.com/y0ngha/siglens/commit/3a66aa7b3e443b3bb209dcf02a09b826ab7fa9bf)), closes [#1780](https://github.com/y0ngha/siglens/issues/1780)

# [0.142.0](https://github.com/y0ngha/siglens/compare/v0.141.11...v0.142.0) (2027-01-01)

### Bug Fixes

* 가이드 글의 시그렌즈 동작 설명을 정비된 스킬과 엔진에 맞춘다 ([#1741](https://github.com/y0ngha/siglens/issues/1741)) ([a8ffb0e](https://github.com/y0ngha/siglens/commit/a8ffb0eeb8009bd39a5afa9578cc2c1ccefd7a55))
* 분석 본문에 프롬프트 용어가 새지 않게 스킬 문구를 고친다 ([#1749](https://github.com/y0ngha/siglens/issues/1749)) ([a5e415c](https://github.com/y0ngha/siglens/commit/a5e415cbebaf0163816bd35672a4e048abf6207c))
* 스킬 문구를 siglens-core 3.29.0이 찍는 줄과 캔들 판정에 맞춘다 ([#1771](https://github.com/y0ngha/siglens/issues/1771)) ([d3b3b91](https://github.com/y0ngha/siglens/commit/d3b3b910577a148d3e7b9a2a0c09658311845e99)), closes [#1759](https://github.com/y0ngha/siglens/issues/1759)
* 야후의 CME 선물 응답 변경에 맞춰 연방기금 선물 수집과 선물 등락률을 되살린다 ([#1762](https://github.com/y0ngha/siglens/issues/1762)) ([eb8b737](https://github.com/y0ngha/siglens/commit/eb8b7378ac0fff453ff07b435b21b651f33a8a6e))
* 에이전트 도구의 시장 판정, 진행 중인 봉 표시, 공개 API 분석 필드와 평가 스크립트를 보완한다 ([#1763](https://github.com/y0ngha/siglens/issues/1763)) ([fce75eb](https://github.com/y0ngha/siglens/commit/fce75ebb79304edc18ed69fa18e3be492e43b7b1)), closes [#1756](https://github.com/y0ngha/siglens/issues/1756)
* 에이전트가 순현금 기업을 순부채라고 답하지 않게 한다 ([#1751](https://github.com/y0ngha/siglens/issues/1751)) ([df6e114](https://github.com/y0ngha/siglens/commit/df6e114e15974140e329c05fc4ee275b91f45ffe))
* 에이전트가 여섯 종목 이상을 한 번에 비교하게 하고 siglens-core 3.28.1을 반영한다 ([#1752](https://github.com/y0ngha/siglens/issues/1752)) ([8d22e46](https://github.com/y0ngha/siglens/commit/8d22e461cf0620411a6cd79b6e2196c5595f1a4e))
* 옵션 도움말의 한쪽 해석과 재무제표의 발생액 비율 라벨을 고친다 ([#1760](https://github.com/y0ngha/siglens/issues/1760)) ([c153401](https://github.com/y0ngha/siglens/commit/c153401f3e92ff079bce36fbb04f81a32bfe8535))
* 옵션·재무 도움말의 사실 오류를 고치고 siglens-core 3.28.0을 반영한다 ([#1747](https://github.com/y0ngha/siglens/issues/1747)) ([8fffda9](https://github.com/y0ngha/siglens/commit/8fffda9b951b5c959a12618be8765d396e21828f))
* 테스트 검증 리뷰가 저장소 가드 때문에 결과를 내지 못하던 문제를 고친다 ([#1766](https://github.com/y0ngha/siglens/issues/1766)) ([72f1061](https://github.com/y0ngha/siglens/commit/72f10619e665720d74614226fa18ad30733add04)), closes [#1720](https://github.com/y0ngha/siglens/issues/1720)
* 한국 마감 직후 캐시 수명, 쓸 수 없는 모델 응답의 재시도, 빈 렌더 표식을 바로잡는다 ([#1765](https://github.com/y0ngha/siglens/issues/1765)) ([016897f](https://github.com/y0ngha/siglens/commit/016897f18f8b0031ba5354b75302ec5a4dedd4f5)), closes [#1757](https://github.com/y0ngha/siglens/issues/1757)

### Features

* 보탬이 되지 않는 AI 호출을 줄인다 ([#1733](https://github.com/y0ngha/siglens/issues/1733)) ([57d6064](https://github.com/y0ngha/siglens/commit/57d6064864cc27baf93e34dc7c9269208b73e826))
* 에이전트 도구 결과에 계산된 관계 값을 싣는다 ([#1743](https://github.com/y0ngha/siglens/issues/1743)) ([e33145e](https://github.com/y0ngha/siglens/commit/e33145ee58448f035b03efe19bee51adbde3be8f))
* 에이전트 도구 문구 정리, 가이드·뉴스 조회 개선 ([#1740](https://github.com/y0ngha/siglens/issues/1740)) ([00d1dea](https://github.com/y0ngha/siglens/commit/00d1dea081d849ce70195a306e038f914f6c79c6))
* 에이전트에 ETF 프로필·급등락·일정·시간 구간·계산기 도구를 더한다 ([#1745](https://github.com/y0ngha/siglens/issues/1745)) ([dcee773](https://github.com/y0ngha/siglens/commit/dcee77319b44ada6e58a3d3c06e5edc04ca0c26b))
* 전략·펀더멘털·뉴스 스킬 정비와 새 스킬 8개 ([#1738](https://github.com/y0ngha/siglens/issues/1738)) ([5f6d6c4](https://github.com/y0ngha/siglens/commit/5f6d6c41b8b9daaed9276d6f2d94f6218d59dc00))
* 지표 스킬을 엔진 출력에 맞게 정비 ([#1735](https://github.com/y0ngha/siglens/issues/1735)) ([fa23e5e](https://github.com/y0ngha/siglens/commit/fa23e5e5c488748fc2152613a37d3fbf7eb1050d))
* 차트 분석에 뉴스 제목·최신 뉴스·상품 종류를 전달하고 ETF 안내를 보여 준다 ([#1739](https://github.com/y0ngha/siglens/issues/1739)) ([8ae4fe4](https://github.com/y0ngha/siglens/commit/8ae4fe4c84ad05a66f9a8d3f44b75cee824240ec))
* 패턴·캔들 스킬을 엔진 판정에 맞게 정비 ([#1737](https://github.com/y0ngha/siglens/issues/1737)) ([b88e633](https://github.com/y0ngha/siglens/commit/b88e6334aac60df6fdca7dbb87036a4d46574500))
* ETF와 ETN의 펀더멘털 탭을 펀드 화면으로 바꾸고 회사용 분석을 펀드에서 돌리지 않는다 ([#1768](https://github.com/y0ngha/siglens/issues/1768)) ([b595134](https://github.com/y0ngha/siglens/commit/b595134d4c00a966586030e2ff8daeeff74590b5)), closes [#1754](https://github.com/y0ngha/siglens/issues/1754)
* siglens-core 3.27.0 반영과 공통 준비 ([#1734](https://github.com/y0ngha/siglens/issues/1734)) ([8ffeb82](https://github.com/y0ngha/siglens/commit/8ffeb8272c9cf8714a44b3753e4770f3ec66ded8))
* siglens-core 3.29.0을 적용하고 에이전트 도구, 순부채 줄, 종합 분석 입력을 맞춘다 ([#1769](https://github.com/y0ngha/siglens/issues/1769)) ([7375ba5](https://github.com/y0ngha/siglens/commit/7375ba55775e598615ea5b344378173924f140e4)), closes [#1758](https://github.com/y0ngha/siglens/issues/1758)
* siglens-core 3.30.0을 적용하고 펀드의 종합 분석에서 회사용 펀더멘털 축을 뺀다 ([#1774](https://github.com/y0ngha/siglens/issues/1774)) ([8bb2b6d](https://github.com/y0ngha/siglens/commit/8bb2b6da5b56191309b9ba9747c4c15081e93795)), closes [#1764](https://github.com/y0ngha/siglens/issues/1764)
* siglens-core 3.31.0을 적용하고 분봉이 마감 전에 끝나는 종목을 화면과 에이전트 결과에 알린다 ([#1779](https://github.com/y0ngha/siglens/issues/1779)) ([95c988c](https://github.com/y0ngha/siglens/commit/95c988c936dbf4cc22479660a16d1794f7ad2d5a)), closes [#1777](https://github.com/y0ngha/siglens/issues/1777)

## [0.141.11](https://github.com/y0ngha/siglens/compare/v0.141.10...v0.141.11) (2026-12-30)

### Bug Fixes

* 에이전트가 데이장 시세를 답하게 한다 ([#1718](https://github.com/y0ngha/siglens/issues/1718)) ([b419a61](https://github.com/y0ngha/siglens/commit/b419a619549a6e4170773aa3ec4b27d3fb8df4b3))
* 주말과 미국 휴장일에도 코인 당일 봉을 붙인다 ([#1717](https://github.com/y0ngha/siglens/issues/1717)) ([6f4ea9f](https://github.com/y0ngha/siglens/commit/6f4ea9fb63bfa6d59a56f2c11f49a01c0d44530f))
* siglens-core 3.26.7을 적용해 데이장 시간을 정규장으로 답하지 않게 한다 ([#1719](https://github.com/y0ngha/siglens/issues/1719)) ([7fa12f1](https://github.com/y0ngha/siglens/commit/7fa12f18d68b455866524691148778a9167def77))

## [0.141.10](https://github.com/y0ngha/siglens/compare/v0.141.9...v0.141.10) (2026-12-30)

### Bug Fixes

* PER 등 주가 배수의 기준 주가를 FMP 시세로 바꾼다 ([#1716](https://github.com/y0ngha/siglens/issues/1716)) ([fd7068a](https://github.com/y0ngha/siglens/commit/fd7068a49bfc8b5bdc654b52b90ae3195f4c9681))

## [0.141.9](https://github.com/y0ngha/siglens/compare/v0.141.8...v0.141.9) (2026-12-30)

### Bug Fixes

* 재무제표 캐시를 최대 7일로 늘려 FMP 호출을 줄인다 ([#1713](https://github.com/y0ngha/siglens/issues/1713)) ([24cc66c](https://github.com/y0ngha/siglens/commit/24cc66cc1fc9d08e0c5d8264e1789a902ce6eea7))
* FMP 호출에 앱 전체가 함께 쓰는 분당 제한을 건다 ([#1714](https://github.com/y0ngha/siglens/issues/1714)) ([5a23e72](https://github.com/y0ngha/siglens/commit/5a23e7200b2bb46b68dcadcbbae14e68f9fea860))
* PER과 시가총액을 읽을 때마다 지금 주가로 맞춘다 ([#1715](https://github.com/y0ngha/siglens/issues/1715)) ([a763846](https://github.com/y0ngha/siglens/commit/a763846a5e51d897bde293d7cc51f61352d0fb04))

## [0.141.8](https://github.com/y0ngha/siglens/compare/v0.141.7...v0.141.8) (2026-12-25)

### Bug Fixes

* 한국 마감 글과 시장 화면이 코스피와 코스닥의 확정 종가를 쓰게 한다 ([#1712](https://github.com/y0ngha/siglens/issues/1712)) ([76c1b06](https://github.com/y0ngha/siglens/commit/76c1b06bec918e1d8b643fb4b5eda3581fcf5e13))

## [0.141.7](https://github.com/y0ngha/siglens/compare/v0.141.6...v0.141.7) (2026-12-25)

### Bug Fixes

* 시황 글과 시장 화면이 확정 종가와 바로 앞 거래일 값을 쓰게 한다 ([#1711](https://github.com/y0ngha/siglens/issues/1711)) ([795c4ec](https://github.com/y0ngha/siglens/commit/795c4ecbbaba9bcf73850a8a3d6f724a27680835))
* 한국 증시 2027년 휴장일을 추가하고 잘못된 하루를 뺀다 ([#1710](https://github.com/y0ngha/siglens/issues/1710)) ([07420f3](https://github.com/y0ngha/siglens/commit/07420f38809231af38fdbb38d1dd5775d6295319))

## [0.141.6](https://github.com/y0ngha/siglens/compare/v0.141.5...v0.141.6) (2026-12-25)

### Bug Fixes

* 새 시황 글이 목록에 늦게 보이던 문제와 뉴스 요약, 매체 이름 표기를 고친다 ([#1708](https://github.com/y0ngha/siglens/issues/1708)) ([c32796a](https://github.com/y0ngha/siglens/commit/c32796a0d6d88ed98a3553f9b74412757be337bf))
* 선물과 환율의 당일 등락률이 다른 월물이나 다른 날과 비교되지 않게 한다 ([#1709](https://github.com/y0ngha/siglens/issues/1709)) ([e830550](https://github.com/y0ngha/siglens/commit/e8305504488e4d64269393511e4d40a5b866f633))

## [0.141.5](https://github.com/y0ngha/siglens/compare/v0.141.4...v0.141.5) (2026-12-24)

### Bug Fixes

* 시황 글의 빠진 문장과 어색한 이름을 바로잡는다 ([#1706](https://github.com/y0ngha/siglens/issues/1706)) ([bbb15e0](https://github.com/y0ngha/siglens/commit/bbb15e0e302a3cca6d8edc166d0cc12e988ea765))
* AI 채팅이 시황 글과 같은 지수 이름을 쓰게 한다 ([#1707](https://github.com/y0ngha/siglens/issues/1707)) ([005065c](https://github.com/y0ngha/siglens/commit/005065ca6a705102fb837d88f259bdf3a9aa1a46))

## [0.141.4](https://github.com/y0ngha/siglens/compare/v0.141.3...v0.141.4) (2026-12-24)

### Bug Fixes

* 네이버 검색 API의 새 한도에 맞춰 뉴스를 나눠 받는다 ([#1704](https://github.com/y0ngha/siglens/issues/1704)) ([e6da74c](https://github.com/y0ngha/siglens/commit/e6da74c20538cfe184903a129a644763c1644d7a))
* 운영을 끝낸 종목 레이더의 링크와 서버 설정을 지운다 ([#1705](https://github.com/y0ngha/siglens/issues/1705)) ([46b9be3](https://github.com/y0ngha/siglens/commit/46b9be342357778d20e81ec277630cdc3a40bbd0))

## [0.141.3](https://github.com/y0ngha/siglens/compare/v0.141.2...v0.141.3) (2026-12-24)

### Bug Fixes

* 시황 글이 지적 한 문장 때문에 표만 나가지 않게 한다 ([#1703](https://github.com/y0ngha/siglens/issues/1703)) ([0e695d7](https://github.com/y0ngha/siglens/commit/0e695d772e666448bc392f7b0d94824b2481eb02))

## [0.141.2](https://github.com/y0ngha/siglens/compare/v0.141.1...v0.141.2) (2026-12-23)

### Bug Fixes

* 잘린 한국어 기사 요약이 뒷말을 지어내지 않게 core를 올린다 ([#1702](https://github.com/y0ngha/siglens/issues/1702)) ([e174ac4](https://github.com/y0ngha/siglens/commit/e174ac4ed2653c4b017e294c08170af3313771fc))

## [0.141.1](https://github.com/y0ngha/siglens/compare/v0.141.0...v0.141.1) (2026-12-23)

### Bug Fixes

* 한국 시황 글 입력에 기사 발행 시각과 장중 기사 표시를 싣는다 ([#1699](https://github.com/y0ngha/siglens/issues/1699)) ([418baba](https://github.com/y0ngha/siglens/commit/418baba1b52f1955aaffa277242142588681cdd7))

# [0.141.0](https://github.com/y0ngha/siglens/compare/v0.140.0...v0.141.0) (2026-12-23)

### Features

* 긴 종목 탭에 광고 자리를 더하고 차트 안내를 정규장 기준으로 변경 ([#1701](https://github.com/y0ngha/siglens/issues/1701)) ([5f46eec](https://github.com/y0ngha/siglens/commit/5f46eec9da5605959746d499bcf25d6232667fe2))

# [0.140.0](https://github.com/y0ngha/siglens/compare/v0.139.0...v0.140.0) (2026-12-23)

### Bug Fixes

* 재무 점수표에서 자료 없는 항목을 F 대신 데이터 부족으로 보여 준다 ([#1698](https://github.com/y0ngha/siglens/issues/1698)) ([54560b0](https://github.com/y0ngha/siglens/commit/54560b002fe35499895cf80047932c1100db9c99))
* 한국 종목 재무제표의 비어 있던 매출을 되살린다 ([#1696](https://github.com/y0ngha/siglens/issues/1696)) ([9d7d2d4](https://github.com/y0ngha/siglens/commit/9d7d2d4b22b5f48238aadfd57588a8ef990b8b04))

### Features

* 지정 회원 전용 MCP에 에이전트 도구 11개를 연다 ([#1695](https://github.com/y0ngha/siglens/issues/1695)) ([3cb6bb1](https://github.com/y0ngha/siglens/commit/3cb6bb1fdb347c1efe4688b366d6c73c1ca8c5a1))
* MCP 클라이언트가 직접 기술적 분석을 쓰는 도구 추가 ([#1694](https://github.com/y0ngha/siglens/issues/1694)) ([34db18f](https://github.com/y0ngha/siglens/commit/34db18fb723071ecc72f4435db9b2dd5f1250d9a))
* MCP에서 분석 8종을 직접 쓰고 새 기사를 가져오게 한다 ([#1697](https://github.com/y0ngha/siglens/issues/1697)) ([82f6900](https://github.com/y0ngha/siglens/commit/82f69006400e477ae64799f0c9e4e3c03081216c))

# [0.139.0](https://github.com/y0ngha/siglens/compare/v0.138.2...v0.139.0) (2026-12-23)

### Features

* 공개 API 도구 설명을 외부용으로 쓰고 주봉 분석을 연다 ([#1692](https://github.com/y0ngha/siglens/issues/1692)) ([d8686e7](https://github.com/y0ngha/siglens/commit/d8686e7d2cb137e3bca3f7b0b299f49334811d97))
* 공개 API 도구를 MCP로 부르는 엔드포인트 추가 ([#1693](https://github.com/y0ngha/siglens/issues/1693)) ([4771cfe](https://github.com/y0ngha/siglens/commit/4771cfee5d67ef7bda385b0c589d22b2cd7fb7cf))
* 공개 API를 지정한 회원만 쓰게 여는 설정 추가 ([#1691](https://github.com/y0ngha/siglens/issues/1691)) ([a97ece7](https://github.com/y0ngha/siglens/commit/a97ece79e26140d83811c73b0fecb3527c5e2892))

## [0.138.2](https://github.com/y0ngha/siglens/compare/v0.138.1...v0.138.2) (2026-12-23)

### Bug Fixes

* siglens-core 3.21.1 적용, 한국 시황 작성 지시의 어긋난 예시 제거 ([#1689](https://github.com/y0ngha/siglens/issues/1689)) ([0f491b2](https://github.com/y0ngha/siglens/commit/0f491b2851690a7943ac9e58ac07885953676afd))

## [0.138.1](https://github.com/y0ngha/siglens/compare/v0.138.0...v0.138.1) (2026-12-23)

### Bug Fixes

* 한국 시황 입력에 실적·배당락을 못 모음으로 적지 않고 core 3.20.1을 적용한다 ([#1688](https://github.com/y0ngha/siglens/issues/1688)) ([7414976](https://github.com/y0ngha/siglens/commit/7414976adbd068d900c292e642f874a2bc99f5e7))

# [0.138.0](https://github.com/y0ngha/siglens/compare/v0.137.6...v0.138.0) (2026-12-22)

### Bug Fixes

* 종료 신호 훅을 고치고 에이전트 지시를 현재 코드에 맞춘다 ([#1683](https://github.com/y0ngha/siglens/issues/1683)) ([359d2c1](https://github.com/y0ngha/siglens/commit/359d2c15985a2d5d857d60ed71c2e1e6e02ca2dd))

### Features

* 비회원 글에서 잠긴 가격 문장을 빼고 결론에 제목 붙이기 ([#1686](https://github.com/y0ngha/siglens/issues/1686)) ([39a400c](https://github.com/y0ngha/siglens/commit/39a400cc1f1b277b0f4e8c0ca955668059765502))
* 종목, 홈, AI 화면에서 답이 먼저 보이게 동선 정리 ([#1685](https://github.com/y0ngha/siglens/issues/1685)) ([02dfb39](https://github.com/y0ngha/siglens/commit/02dfb3945419645a4a8c7a47a092cd6df6dbae3d))
* siglens-core 3.19.0 적용, iOS 16.3 이하 화면 멈춤 해결 ([#1687](https://github.com/y0ngha/siglens/issues/1687)) ([f49bda5](https://github.com/y0ngha/siglens/commit/f49bda5d98583c9abff4ba888a4ce74e5adabc93))

## [0.137.6](https://github.com/y0ngha/siglens/compare/v0.137.5...v0.137.6) (2026-12-22)

### Bug Fixes

* 종목 검색에서 상장 폐지 종목을 빼고 PC 검색 행 호버를 별표까지 넓힌다 ([#1682](https://github.com/y0ngha/siglens/issues/1682)) ([281cf90](https://github.com/y0ngha/siglens/commit/281cf90aff82ab45f36811984883490bd54f2a65))

## [0.137.5](https://github.com/y0ngha/siglens/compare/v0.137.4...v0.137.5) (2026-12-21)

### Bug Fixes

* AI 작도를 정규장 봉 기준으로 그리고 시간외 봉은 기본으로 숨긴다 ([#1681](https://github.com/y0ngha/siglens/issues/1681)) ([ff1507d](https://github.com/y0ngha/siglens/commit/ff1507d0817715156902a346d0f0b59b0439e768))

## [0.137.4](https://github.com/y0ngha/siglens/compare/v0.137.3...v0.137.4) (2026-12-21)

## [0.137.3](https://github.com/y0ngha/siglens/compare/v0.137.2...v0.137.3) (2026-12-21)

## [0.137.2](https://github.com/y0ngha/siglens/compare/v0.137.1...v0.137.2) (2026-12-21)

### Bug Fixes

* FRED를 공식 키 API로 받고 알림은 빠진 시리즈만 적는다 ([#1676](https://github.com/y0ngha/siglens/issues/1676)) ([1b38112](https://github.com/y0ngha/siglens/commit/1b38112e61dba69ab08bb0fcdb314e4ce7c219ec)), closes [#1663](https://github.com/y0ngha/siglens/issues/1663)

## [0.137.1](https://github.com/y0ngha/siglens/compare/v0.137.0...v0.137.1) (2026-12-21)

### Bug Fixes

* 개인정보처리방침 v19 시행일을 12월 22일로 앞당긴다 ([#1674](https://github.com/y0ngha/siglens/issues/1674)) ([df6c11a](https://github.com/y0ngha/siglens/commit/df6c11a49a4eb508c30b4950f5f4ba5d1f3b12b3))
* 시그렌즈 AI 첫 화면을 질문 카드 아래 입력창 배치로 되돌린다 ([#1675](https://github.com/y0ngha/siglens/issues/1675)) ([5909a53](https://github.com/y0ngha/siglens/commit/5909a5396e87443c2431947f134109b2cb380dd2))
* 옆으로 밀리는 탭 줄에 더 있다는 표시로 가장자리를 흐린다 ([#1677](https://github.com/y0ngha/siglens/issues/1677)) ([8fdc884](https://github.com/y0ngha/siglens/commit/8fdc8842b9e7981e864f515cc0295c86ee6d5439))
* 지난 분석을 먼저 보이며 새로 분석할 때 지금 보이는 게 지난 분석이라고 알린다 ([#1678](https://github.com/y0ngha/siglens/issues/1678)) ([d276c7c](https://github.com/y0ngha/siglens/commit/d276c7cb79721eb572323ae151d9e824f8966b25))

# [0.137.0](https://github.com/y0ngha/siglens/compare/v0.136.2...v0.137.0) (2026-12-21)

### Features

* 모바일 헤더에 시그렌즈 AI로 한 번에 가는 아이콘을 둔다 ([#1672](https://github.com/y0ngha/siglens/issues/1672)) ([c1048c5](https://github.com/y0ngha/siglens/commit/c1048c585a1e1b1e39983e4b6b96ea9b32cfc4a7))
* 분석 결과 노출과 화면 이동을 재고, 끊긴 길 네 곳을 고친다 (처리방침 v19) ([#1664](https://github.com/y0ngha/siglens/issues/1664)) ([2d7bdef](https://github.com/y0ngha/siglens/commit/2d7bdefc1e6beb43356b15bcfe2fec02e76396af))
* 분석 카드에 지난 분석 이후 달라진 점, 가격대 알림, 이어서 물어볼 질문을 둔다 ([#1671](https://github.com/y0ngha/siglens/issues/1671)) ([1e26acb](https://github.com/y0ngha/siglens/commit/1e26acb933b175750f49a55a1c50153a9f3f24cf))
* 시그렌즈 AI 첫 화면을 할 수 있는 일로 정리하고, 누른 질문은 바로 보낸다 ([#1665](https://github.com/y0ngha/siglens/issues/1665)) ([326af2a](https://github.com/y0ngha/siglens/commit/326af2a9f410eb0a8c1ae9753b27745d22cfa9eb))
* 시장 화면을 하나의 구역 줄로 잇고 이름과 브레드크럼을 맞춘다 ([#1668](https://github.com/y0ngha/siglens/issues/1668)) ([d0f18b6](https://github.com/y0ngha/siglens/commit/d0f18b6d7f66f65f4ddff40e193f78934ab584d5))
* 종목 탭을 여섯 묶음으로 줄이고, 탭 화면에 차트 분석 결론 띠를 둔다 ([#1667](https://github.com/y0ngha/siglens/issues/1667)) ([000c8c3](https://github.com/y0ngha/siglens/commit/000c8c3e74dec8665d90ec73a74d7ecc9d71732f))
* 종목 화면 첫 화면에 판정과 가격 3개를 기다림 없이 보인다 ([#1669](https://github.com/y0ngha/siglens/issues/1669)) ([fca011f](https://github.com/y0ngha/siglens/commit/fca011ffafbf72b8c10cc32d3c3a88950d6ffab0))
* 헤더를 하려는 일 다섯 갈래로 줄이고 내 종목, 메일과 알림을 한 이름으로 모은다 ([#1670](https://github.com/y0ngha/siglens/issues/1670)) ([742e80a](https://github.com/y0ngha/siglens/commit/742e80ab1ec5f38840fe4963a7a2c53635838ac4))
* 홈을 다시 온 사람의 화면으로 바꾸고, 첫 화면에 인기 종목과 실제 분석을 둔다 ([#1666](https://github.com/y0ngha/siglens/issues/1666)) ([32dfc1f](https://github.com/y0ngha/siglens/commit/32dfc1f495a9d24d3cd0732877bc57355332c773))

## [0.136.2](https://github.com/y0ngha/siglens/compare/v0.136.1...v0.136.2) (2026-12-20)

### Bug Fixes

* FRED 수집이 일부 시리즈 실패에 통째로 막히지 않게 한다 ([#1663](https://github.com/y0ngha/siglens/issues/1663)) ([a84514c](https://github.com/y0ngha/siglens/commit/a84514ceaf51b76a1f8528af183de9c9d0070a93))

## [0.136.1](https://github.com/y0ngha/siglens/compare/v0.136.0...v0.136.1) (2026-12-19)

### Bug Fixes

* 채팅 컴포저 비회원 대화 보관 안내 제거 ([#1662](https://github.com/y0ngha/siglens/issues/1662)) ([959c6f7](https://github.com/y0ngha/siglens/commit/959c6f764bedf4bcf67d145297b96370aeb4d897))

# [0.136.0](https://github.com/y0ngha/siglens/compare/v0.135.0...v0.136.0) (2026-12-18)

### Bug Fixes

* 시황 글 작성기가 시도마다 검사·검토 이슈를 로그에 남긴다 ([#1659](https://github.com/y0ngha/siglens/issues/1659)) ([e7be752](https://github.com/y0ngha/siglens/commit/e7be752ad0aab353d3547ce9b2d1cdafbac66943))

### Features

* 재무 탭을 재무제표가 있을 때만 색인한다 ([#1661](https://github.com/y0ngha/siglens/issues/1661)) ([c6dd8c7](https://github.com/y0ngha/siglens/commit/c6dd8c779a4908e4aaeb7157812986bb7ad00f69))

# [0.135.0](https://github.com/y0ngha/siglens/compare/v0.134.4...v0.135.0) (2026-12-18)

### Bug Fixes

* AI 챗 입력창 버튼을 입력칸 아래 줄로 옮긴다 ([#1657](https://github.com/y0ngha/siglens/issues/1657)) ([629df6f](https://github.com/y0ngha/siglens/commit/629df6f5908686fc99bacac00cd5cf66d14353d4))

### Features

* 경제지표에 예상 대비 상회·하회와 강세·약세 표시 ([#1655](https://github.com/y0ngha/siglens/issues/1655)) ([bfa997b](https://github.com/y0ngha/siglens/commit/bfa997bfb85a60d8342d4c2d70db642c26b61425))
* 시황 글 발언 요지에 연준 공식 연설·증언을 더한다 ([#1653](https://github.com/y0ngha/siglens/issues/1653)) ([593362a](https://github.com/y0ngha/siglens/commit/593362ac893c3f023fabfe2fdf6d7d3cd7e9475a))
* 시황 글에 국고채·아시아 증시·금리 곡선을 싣는다 ([#1652](https://github.com/y0ngha/siglens/issues/1652)) ([8181cd4](https://github.com/y0ngha/siglens/commit/8181cd47f89024c419761e4ee2edea9840c2b9a1))
* 시황 글에 옵션 만기일(월물·분기)과 VIX 기간구조를 싣는다 ([#1656](https://github.com/y0ngha/siglens/issues/1656)) ([03f22dc](https://github.com/y0ngha/siglens/commit/03f22dcd73e41ba325493be4dde2da9159fa34f7))
* 시황 마감 글에 대형주 종가·등락을 싣는다 ([#1654](https://github.com/y0ngha/siglens/issues/1654)) ([235dfd2](https://github.com/y0ngha/siglens/commit/235dfd2aa8e1726bebd77a9a95e7976bdebedf55)), closes [#477](https://github.com/y0ngha/siglens/issues/477)
* 한국 시황 글에 DART 잠정 실적을 싣는다 ([#1650](https://github.com/y0ngha/siglens/issues/1650)) ([9101f55](https://github.com/y0ngha/siglens/commit/9101f552ed9240f0e6141a26c0f7af07593df8ff)), closes [#1641](https://github.com/y0ngha/siglens/issues/1641)
* AI 챗 연결이 끊겨도 답변을 끝까지 만들어 다시 보여 준다 (비회원 포함, 처리방침 v18) ([#1658](https://github.com/y0ngha/siglens/issues/1658)) ([4d78889](https://github.com/y0ngha/siglens/commit/4d788891a324c21b029d4fea1c91af028d35718c))

## [0.134.4](https://github.com/y0ngha/siglens/compare/v0.134.3...v0.134.4) (2026-12-16)

### Bug Fixes

* 시황 글 404가 엣지에 하루 동안 남지 않게 수명을 60초로 낮춘다 ([#1643](https://github.com/y0ngha/siglens/issues/1643)) ([573359e](https://github.com/y0ngha/siglens/commit/573359e3fbba8e7dde56b680a2d0ea2da3f5aa1e))
* 시황 기사 고르기와 한국 섹터·미국 지수 보강 ([#1644](https://github.com/y0ngha/siglens/issues/1644)) ([4b1e237](https://github.com/y0ngha/siglens/commit/4b1e23769b48f01f0fad4c0638803849ce2c0880))
* AI 답변에 후속 질문 마커가 보이는 문제 ([#1647](https://github.com/y0ngha/siglens/issues/1647)) ([cd09134](https://github.com/y0ngha/siglens/commit/cd0913416b2be323520e3b21455f039f7a66df4d))
* AI 대화 로그의 근거 없는 숫자 오탐을 줄이고 빈 도구 결과를 표시한다 ([#1646](https://github.com/y0ngha/siglens/issues/1646)) ([134b121](https://github.com/y0ngha/siglens/commit/134b1218d49fb57827600229c75445c6f2358c11))

### Features

* 마감 글에 마켓 페이지 섹터 ETF로 센 장 흐름을 넘긴다 ([#1649](https://github.com/y0ngha/siglens/issues/1649)) ([f9087d5](https://github.com/y0ngha/siglens/commit/f9087d58413e88cd010278cc74820ef199b6689b))
* 시황 글 재료를 새로 읽고 전날 장후 실적과 간밤 반도체 시세를 싣는다 ([#1648](https://github.com/y0ngha/siglens/issues/1648)) ([a1ab7e9](https://github.com/y0ngha/siglens/commit/a1ab7e9a102c76853210a815b4dfd6cd542a8b5c))
* AI 증자 뉴스·현금 조회·무데이터 검색 ([#1645](https://github.com/y0ngha/siglens/issues/1645)) ([a010284](https://github.com/y0ngha/siglens/commit/a01028477b59045fcb4e2516c3d32d4c7b9dbd72))

## [0.134.3](https://github.com/y0ngha/siglens/compare/v0.134.2...v0.134.3) (2026-12-13)

### Bug Fixes

* 낡은 스냅샷 경고가 차트·뉴스 탭 행만 세게 한다 ([#1642](https://github.com/y0ngha/siglens/issues/1642)) ([ac18018](https://github.com/y0ngha/siglens/commit/ac180184065552efbd01107ed77ff845eed6c15e))
* 시장 변화 알림 메일을 장별 회차로 나누고 새 세션만 보낸다 ([#1641](https://github.com/y0ngha/siglens/issues/1641)) ([d9952c7](https://github.com/y0ngha/siglens/commit/d9952c7637e69dda96d276cf4e9b01be1b261479))

## [0.134.2](https://github.com/y0ngha/siglens/compare/v0.134.1...v0.134.2) (2026-12-12)

### Bug Fixes

* 모달 안에서 드래그하다 바깥에서 떼면 닫히던 문제와 종목 알림 인증 뒤 주소 칸으로 되돌아가던 문제를 고친다 ([#1637](https://github.com/y0ngha/siglens/issues/1637)) ([c5160a3](https://github.com/y0ngha/siglens/commit/c5160a3e969488fe2bf4e86071236ce93217bbba))

### Features

* 시장 공포 탐욕 알림을 시장별로 켜고 받을 구간을 고르게 함 ([#1638](https://github.com/y0ngha/siglens/issues/1638)) ([900bff9](https://github.com/y0ngha/siglens/commit/900bff953a7a878c378eecddc286d17324867e49))

## [0.134.1](https://github.com/y0ngha/siglens/compare/v0.134.0...v0.134.1) (2026-12-12)

### Bug Fixes

* 검색 크롤러가 아닌 봇은 분석 캐시만 읽게 함 ([#1635](https://github.com/y0ngha/siglens/issues/1635)) ([b616a46](https://github.com/y0ngha/siglens/commit/b616a465cbeaca7a3be69964c0ac879eff5e61e0))
* 검색엔진 외 봇은 뉴스 카드 분석을 건너뜀 ([#1636](https://github.com/y0ngha/siglens/issues/1636)) ([0a86be2](https://github.com/y0ngha/siglens/commit/0a86be2e941417175a6d980c4726907e1b3b065b))

# [0.134.0](https://github.com/y0ngha/siglens/compare/v0.133.0...v0.134.0) (2026-12-12)

### Bug Fixes

* 뮤테이션 검사에서 파일 감시 네이티브 모듈을 빈 모듈로 바꾼다 ([#1632](https://github.com/y0ngha/siglens/issues/1632)) ([a64f7d4](https://github.com/y0ngha/siglens/commit/a64f7d474fc92854d73eda0296ece10e76d712b0))

### Features

* 메인 공포 탐욕 알림을 미국과 한국 함께 받게 하고 종목별 알림 길을 안내한다 ([#1630](https://github.com/y0ngha/siglens/issues/1630)) ([82c5a9e](https://github.com/y0ngha/siglens/commit/82c5a9e73c01a7752dce8a853fdc2c4983c63991))
* 메인 히어로 바로가기 줄을 빼고 가격대 지도 그림에 선 이름표를 단다 ([#1629](https://github.com/y0ngha/siglens/issues/1629)) ([93607e5](https://github.com/y0ngha/siglens/commit/93607e5519de338319d5cd66e076c35e94681996))
* 시황 글과 주요 이슈 허브를 미국과 한국 탭으로 나누고 빈 화면에 한국 시장 링크를 더한다 ([#1631](https://github.com/y0ngha/siglens/issues/1631)) ([58f09ea](https://github.com/y0ngha/siglens/commit/58f09ea5fba5b198ddfa868bddc63906fd6be3a1))
* 종목 알림을 추세, 가격대, 계획 구간, 매수 신호, 매도 신호, 공포 탐욕 구간별로 골라 받는다 ([#1634](https://github.com/y0ngha/siglens/issues/1634)) ([c72887b](https://github.com/y0ngha/siglens/commit/c72887b78c2544f89d133d95c5b0ccfce3be437f))

# [0.133.0](https://github.com/y0ngha/siglens/compare/v0.132.0...v0.133.0) (2026-12-12)

### Bug Fixes

* 실적 시점을 알 때만 그 세션 반응을 붙이고 발언은 화자가 주어인 기사만 고른다 ([#1628](https://github.com/y0ngha/siglens/issues/1628)) ([795657a](https://github.com/y0ngha/siglens/commit/795657a6e4987043251055cf88b5fc0fe1465b37))

### Features

* 메인 시황에 세션마다 장 시작 전·장 마감 글을 모두 싣고 종목 레이더를 메뉴로 옮긴다 ([#1627](https://github.com/y0ngha/siglens/issues/1627)) ([f221906](https://github.com/y0ngha/siglens/commit/f221906bb20f3b12cd6aa87e9868617d4796cdcb))

# [0.132.0](https://github.com/y0ngha/siglens/compare/v0.131.1...v0.132.0) (2026-12-12)

### Features

* 메뉴에 시황(시황 글·주요 이슈·시장 기대)을 더하고 차트 가이드를 가이드로 부른다 ([#1625](https://github.com/y0ngha/siglens/issues/1625)) ([874de91](https://github.com/y0ngha/siglens/commit/874de912bba8882c5061d35319083b3b5e05561e))
* 메인에 미국·한국 최근 3일치 장 시작 전·장 마감 글을 반반으로 싣는다 ([#1624](https://github.com/y0ngha/siglens/issues/1624)) ([5537ac3](https://github.com/y0ngha/siglens/commit/5537ac3a33896960b0ae34ffcb139a6a3703d861))
* 시그렌즈 AI가 시황 글과 주요 이슈를 직접 읽는 get_market_report·get_market_issue를 더한다 ([#1626](https://github.com/y0ngha/siglens/issues/1626)) ([484a932](https://github.com/y0ngha/siglens/commit/484a9321db8629acd512db33356eba61e8f617da))
* 시장 글과 아침 메일에 그날 실적 결과와 연준·트럼프 발언 요지를 싣는다 ([#1623](https://github.com/y0ngha/siglens/issues/1623)) ([ce35a49](https://github.com/y0ngha/siglens/commit/ce35a498b66e78d2feaa964e93fefd92c30ab96c))

## [0.131.1](https://github.com/y0ngha/siglens/compare/v0.131.0...v0.131.1) (2026-12-11)

### Bug Fixes

* **deploy:** 배포 이미지 빌드가 테스트 설정 파일을 타입 검사하다 멈추지 않게 한다 ([#1621](https://github.com/y0ngha/siglens/issues/1621)) ([358105a](https://github.com/y0ngha/siglens/commit/358105a40aec522456a56752d85b0f72e3619677)), closes [#1555](https://github.com/y0ngha/siglens/issues/1555)

# [0.131.0](https://github.com/y0ngha/siglens/compare/v0.130.0...v0.131.0) (2026-12-11)

### Bug Fixes

* 2차 로컬 QA에서 남은 시그렌즈 AI 시장 요약·가이드·메일·이슈 페이지 문제를 고친다 ([#1591](https://github.com/y0ngha/siglens/issues/1591)) ([7ccdd49](https://github.com/y0ngha/siglens/commit/7ccdd49299a3b3554ebc37fd277fc1eb06eab913))
* 3차 로컬 QA에서 나온 시장 글 단위·출처·공유 이미지·메일·제목 문제를 고치고 core를 3.13.0으로 올린다 ([#1618](https://github.com/y0ngha/siglens/issues/1618)) ([146e98e](https://github.com/y0ngha/siglens/commit/146e98e94bca38038660a9495f5effc889ed5024))
* 4차 QA에서 나온 한국 갭하락 이슈 판정·뉴스 화면 밀림·매체 라벨·한국 이슈 구독 카드를 고치고 core를 3.13.1로 올린다 ([#1620](https://github.com/y0ngha/siglens/issues/1620)) ([671fa0e](https://github.com/y0ngha/siglens/commit/671fa0e886aa8ffd94323e79ab3b14f5d298e55b))
* 로컬 QA에서 나온 메일·시장 글·가이드 문제를 고친다 ([#1588](https://github.com/y0ngha/siglens/issues/1588)) ([ccfe833](https://github.com/y0ngha/siglens/commit/ccfe833708c8a81b8292f45dbd151c1b71158122))
* 별점을 이미 남긴 회원에게는 시크릿 창에서도 별점 요청을 다시 띄우지 않는다 ([#1551](https://github.com/y0ngha/siglens/issues/1551)) ([8712ea2](https://github.com/y0ngha/siglens/commit/8712ea20769cc0b2741a1a8f633eb0e1307ec16a))
* 비회원 로그인 버튼 위계를 낮추고 경제 페이지 밀림과 AI 답변을 가리는 버튼을 고친다 ([#1592](https://github.com/y0ngha/siglens/issues/1592)) ([442a5be](https://github.com/y0ngha/siglens/commit/442a5be7330493c7eef0ae2449b89416ae8bd431))
* 시그렌즈 AI 대화 감사에서 나온 차트·대체 분석·도구 안내 문제를 고친다 ([#1548](https://github.com/y0ngha/siglens/issues/1548)) ([d4cbf6d](https://github.com/y0ngha/siglens/commit/d4cbf6dc4f9b65f529eba7bacbdb6cfa4a7fd380))
* 시그렌즈 AI 미국 시장 요약 아래에 그날 글과 이슈 링크를 코드로 붙이고 기대 인플레이션 표기를 바로잡는다 ([#1594](https://github.com/y0ngha/siglens/issues/1594)) ([5e5f9dd](https://github.com/y0ngha/siglens/commit/5e5f9dd03973d4da787ff7ef5fe4d1468e43c230))
* 시장 기대 페이지를 접어 보이고 구간 표시·문구를 바로잡으며 도구 결과에 뜻을 싣는다 ([#1590](https://github.com/y0ngha/siglens/issues/1590)) ([ecf9fb6](https://github.com/y0ngha/siglens/commit/ecf9fb613eb2c70813da7b6f88b96a72db9e8d20))
* 시장 맥박 스위치를 기본 꺼짐으로 바꿔 배포 뒤 뉴스 적재가 멈추지 않게 한다 ([#1611](https://github.com/y0ngha/siglens/issues/1611)) ([0733a93](https://github.com/y0ngha/siglens/commit/0733a9373ab600be1a601bfcd9f2f38557df45d8))
* 약관상 게시할 수 없는 코인 파생 데이터(DVOL·펀딩비)의 수집과 사용을 멈춘다 ([#1603](https://github.com/y0ngha/siglens/issues/1603)) ([1c0e163](https://github.com/y0ngha/siglens/commit/1c0e16390103199f5283f56a33de803d96874325))
* 이슈 페이지에 관련 확률·용어 해설·기사 링크를 싣고 시그렌즈 AI 시장 요약이 그날 글을 잇게 한다 ([#1589](https://github.com/y0ngha/siglens/issues/1589)) ([808f853](https://github.com/y0ngha/siglens/commit/808f8539c790b6a6e8c365ecda635583ae58856a))
* KRX 상장정보 V2 전환과 크롤러 폭주·알람 정리 ([#1605](https://github.com/y0ngha/siglens/issues/1605)) ([8f2d127](https://github.com/y0ngha/siglens/commit/8f2d127e3749468ab4f51002c7e95880000b33d6))
* QA에서 나온 공유 이미지, 한국 선물 표시, 표 단위, 출처명, 금액 표기, 미래 글 노출을 고친다 ([#1616](https://github.com/y0ngha/siglens/issues/1616)) ([607015a](https://github.com/y0ngha/siglens/commit/607015a51db5f53e63b2f6965041c8f1b56d45a1))
* QA에서 나온 연준 인사 번역, 결론 난 기대 카드, 메일 형식, Kalshi 재시도를 고친다 ([#1615](https://github.com/y0ngha/siglens/issues/1615)) ([05c2d82](https://github.com/y0ngha/siglens/commit/05c2d82b08b294d115ea668aa5676f8087d2e010))

### Features

* 15분마다 시장 시세를 담을 테이블과 macro-snapshot entity를 더한다 ([#1561](https://github.com/y0ngha/siglens/issues/1561)) ([748717b](https://github.com/y0ngha/siglens/commit/748717b1c8c771a0710f0b016bbbab0810e35d48))
* 15분마다 시장 시세와 뉴스를 모으는 market-pulse 크론을 더한다 ([#1564](https://github.com/y0ngha/siglens/issues/1564)) ([cfddaa7](https://github.com/y0ngha/siglens/commit/cfddaa799dfbc6d869d7e86ca10a563671378121))
* 거시 용어 해설을 한 번에 쓰는 배치로 바꾸고 해설 페이지에 광고와 관련 해설을 단다 ([#1617](https://github.com/y0ngha/siglens/issues/1617)) ([678ed3a](https://github.com/y0ngha/siglens/commit/678ed3a76e4d483bcdb98b07262cb93296c91fa3))
* 거시 용어 해설의 읽기 감사를 Gemini에서 DeepSeek로 바꾼다 ([#1595](https://github.com/y0ngha/siglens/issues/1595)) ([d8f687e](https://github.com/y0ngha/siglens/commit/d8f687e26d03da106f32882e9a78509ea0da2e67))
* 공식 문서로 거시 용어 해설을 쓰고 감사를 통과한 글만 가이드에 싣는다 ([#1585](https://github.com/y0ngha/siglens/issues/1585)) ([d7b559b](https://github.com/y0ngha/siglens/commit/d7b559be1e2a6fa8a1e2a2f728d802b11de06119))
* 뉴스 카드의 사건 키를 저장하고 15분마다 주요 이슈를 판정한다 ([#1577](https://github.com/y0ngha/siglens/issues/1577)) ([bec5159](https://github.com/y0ngha/siglens/commit/bec51597b266e14e64241951d77dc429c5810563))
* 매일 미국 장 마감 글 페이지와 목록 페이지를 더한다 ([#1563](https://github.com/y0ngha/siglens/issues/1563)) ([6f78d5d](https://github.com/y0ngha/siglens/commit/6f78d5d953b85eb80c20a845e59268a6607c903b))
* 매일 시장 글을 담을 테이블과 시장 일정·시장 글 entity를 더한다 ([#1552](https://github.com/y0ngha/siglens/issues/1552)) ([cc03dd8](https://github.com/y0ngha/siglens/commit/cc03dd8ad106cddb6a3025e2959c6f9ee797e7a1))
* 미국 장 마감 뒤 시장 글을 만드는 크론을 더한다 ([#1557](https://github.com/y0ngha/siglens/issues/1557)) ([5c6d026](https://github.com/y0ngha/siglens/commit/5c6d026613f4bb06242b7adc0a0d6ce004a84e3a))
* 미국 장 시작 전 글을 매일 발행한다 ([#1586](https://github.com/y0ngha/siglens/issues/1586)) ([57399c3](https://github.com/y0ngha/siglens/commit/57399c30d942a3a0c0507a8aec7c04dd6a20ce6c))
* 비회원 대화를 90일 동안 저장해 답변 품질 개선에 쓰고 처리방침 v17에 적는다 ([#1567](https://github.com/y0ngha/siglens/issues/1567)) ([984d8e2](https://github.com/y0ngha/siglens/commit/984d8e2940cb76fb1b4233d924dbff6181f149f7))
* 시그렌즈 AI가 시장 기대를 스스로 찾아 쓰게 get_market_expectations를 더한다 ([#1581](https://github.com/y0ngha/siglens/issues/1581)) ([f500936](https://github.com/y0ngha/siglens/commit/f5009364b1537f762f45c061423988c5de5a742f))
* 시그렌즈 AI가 여러 종목을 한 번에 훑는 scan_symbols 도구를 더한다 ([#1578](https://github.com/y0ngha/siglens/issues/1578)) ([7f97ac6](https://github.com/y0ngha/siglens/commit/7f97ac6c216162094e875140ecc705ea6c2d51ec))
* 시그렌즈 AI가 장중 15분 흐름과 경제 일정의 이슈를 보고 해설 주제 수요를 모은다 ([#1599](https://github.com/y0ngha/siglens/issues/1599)) ([633b31d](https://github.com/y0ngha/siglens/commit/633b31de5a10424c2bc864dd281fad500a8d47fc))
* 시장 글 화면에서 아침 시장 요약 메일을 구독할 수 있게 한다 ([#1568](https://github.com/y0ngha/siglens/issues/1568)) ([998466e](https://github.com/y0ngha/siglens/commit/998466e1157fa07d735bb77cd15c711745e72c8e))
* 시장 글·이슈 보관함과 이전·다음 글, 시장 전용 RSS·사이트맵을 더한다 ([#1608](https://github.com/y0ngha/siglens/issues/1608)) ([a9de9c3](https://github.com/y0ngha/siglens/commit/a9de9c330339a7d1411d00b5a094b6b9e44e7147))
* 시장 글·이슈·해설의 구조화 데이터와 공유 이미지를 다듬고 겹치는 글을 시장을 넘어 잡는다 ([#1606](https://github.com/y0ngha/siglens/issues/1606)) ([a3ed561](https://github.com/y0ngha/siglens/commit/a3ed5612bfd6ac347ac08755337326a5b6b15c17))
* 시장 글에 용어 해설 링크·AI 질문·프리마켓 특징 종목을 싣고 아침 메일 전에 국채 표를 갱신한다 ([#1598](https://github.com/y0ngha/siglens/issues/1598)) ([1f7eba8](https://github.com/y0ngha/siglens/commit/1f7eba84016a5232b91dcf6e1ae0a7f43b22247e))
* 시장 기대 값을 매시 모으고 매일 저장하며 결과가 나오면 적중을 기록한다 ([#1572](https://github.com/y0ngha/siglens/issues/1572)) ([1353c2c](https://github.com/y0ngha/siglens/commit/1353c2caf5bc95dc1397230536c613146c3ad158))
* 시장 기대 데이터 출처 7곳의 클라이언트와 확률 매핑을 더한다 ([#1553](https://github.com/y0ngha/siglens/issues/1553)) ([da74f5e](https://github.com/y0ngha/siglens/commit/da74f5ea192725ad7d8f1ced41a2e1c85aee2152))
* 시장 기대 페이지를 연다 ([#1576](https://github.com/y0ngha/siglens/issues/1576)) ([10dbd98](https://github.com/y0ngha/siglens/commit/10dbd986c144c2a72d118d7e65324c0c6e729223))
* 시장 기대에 한국은행·BOJ·ECB 금리와 사건 확률을 더하고 이슈·경제 캘린더와 잇는다 ([#1597](https://github.com/y0ngha/siglens/issues/1597)) ([299282a](https://github.com/y0ngha/siglens/commit/299282abbdba5cb8ea38ebfd0a480498911601af))
* 시장 주요 이슈를 담을 테이블과 market-issue entity를 더한다 ([#1569](https://github.com/y0ngha/siglens/issues/1569)) ([8bd9349](https://github.com/y0ngha/siglens/commit/8bd9349d8ce32b9a8427bd9d00d1bd2a48ce6d4e))
* 아침 메일에 미국 장 마감 요약 주제를 더한다(구독 화면은 다음 PR) ([#1566](https://github.com/y0ngha/siglens/issues/1566)) ([5f3ac1f](https://github.com/y0ngha/siglens/commit/5f3ac1f22ed21dfec35e45ddf36d0c3472d72b88))
* 자동 글 SEO 자가 점검 결과를 운영자에게 알리고 주간 메일에 발행 현황을 싣는다 ([#1596](https://github.com/y0ngha/siglens/issues/1596)) ([d11c5cf](https://github.com/y0ngha/siglens/commit/d11c5cf46b40ae31f70db91cf8459ae8eb055cec))
* 장 마감 글과 아침 메일에 그날의 주요 이슈를 싣는다 ([#1584](https://github.com/y0ngha/siglens/issues/1584)) ([c0383d1](https://github.com/y0ngha/siglens/commit/c0383d1256b52e55339b8498cecf3ac63f773686))
* 장 마감 글과 아침 메일에 시장 기대를 더하고 결정이 난 FOMC를 다음 회의로 치지 않는다 ([#1580](https://github.com/y0ngha/siglens/issues/1580)) ([c0b1c4b](https://github.com/y0ngha/siglens/commit/c0b1c4b00214d0c397f89d34c2f7255d47aa9058))
* 장 마감 글에 주요 자산과 전 거래일 같은 시각 대비를 더하고 장 마감 뒤 /market에 그 글을 띄운다 ([#1573](https://github.com/y0ngha/siglens/issues/1573)) ([b2e394f](https://github.com/y0ngha/siglens/commit/b2e394f3a879010d5cfe47134e93e7bb7c4a7526))
* 장 마감 글을 core 작성기로 쓰고 core를 3.7.0으로 올린다 ([#1575](https://github.com/y0ngha/siglens/issues/1575)) ([476aeaa](https://github.com/y0ngha/siglens/commit/476aeaa0ed9f948159897ceba4720e9ed47cff88))
* 장 마감·장 시작 전 글의 본문이 그날의 주요 이슈를 요약 범위 안에서 다룬다 ([#1587](https://github.com/y0ngha/siglens/issues/1587)) ([be58497](https://github.com/y0ngha/siglens/commit/be5849799886801529e20670b104b14f16d7f8c8))
* 종목·뉴스 분석에 시장 기대를 맥락으로 넣고 core를 3.7.1로 올린다 ([#1583](https://github.com/y0ngha/siglens/issues/1583)) ([065c26f](https://github.com/y0ngha/siglens/commit/065c26ff6eddc95c46c22fe605aa5da817f2adfd))
* 주간 운영 메일에 비회원 대화 품질 점검을 더한다 ([#1574](https://github.com/y0ngha/siglens/issues/1574)) ([c95bd6b](https://github.com/y0ngha/siglens/commit/c95bd6b05f8b170191422e374171e30c389a0f04))
* 주요 이슈 요약을 만들고 이슈 페이지와 활성 이슈 띠를 연다 ([#1582](https://github.com/y0ngha/siglens/issues/1582)) ([7ef0d66](https://github.com/y0ngha/siglens/commit/7ef0d66bed767c37c3b2b595b341846631c7f4a9))
* 한국 시장 주요 이슈를 판정하고 이슈 읽기 경로를 시장별로 나눈다 ([#1604](https://github.com/y0ngha/siglens/issues/1604)) ([cd95307](https://github.com/y0ngha/siglens/commit/cd95307059fdab19cb70f7e7249626de46a6b4ff))
* 한국 증시 장 마감·장 시작 전 글을 매일 발행한다 ([#1601](https://github.com/y0ngha/siglens/issues/1601)) ([7881697](https://github.com/y0ngha/siglens/commit/78816978b441430f90e0ca39f1c405aa00f667f0))
* core 3.10.0으로 올리고 이슈의 한국 투자자 의미·공식 문서 해설과 브리핑 시장 기대를 잇는다 ([#1600](https://github.com/y0ngha/siglens/issues/1600)) ([930b934](https://github.com/y0ngha/siglens/commit/930b934b5f82f13868ad7837ae31a2e1cb3dafc1))
* core 3.11.0으로 올리고 한국 이슈 묶기에 새 규칙과 합치기를 쓴다 ([#1607](https://github.com/y0ngha/siglens/issues/1607)) ([f01e623](https://github.com/y0ngha/siglens/commit/f01e623d8367c05ad95499e3fd7b9ec9b36aeb6d)), closes [siglens-core#454](https://github.com/siglens-core/issues/454)
* core 3.12.0으로 올리고 한국 투자자 의미를 미국 시장 제도 변화 이슈에만 보인다 ([#1614](https://github.com/y0ngha/siglens/issues/1614)) ([077dbb0](https://github.com/y0ngha/siglens/commit/077dbb09f3152fbc980aff32a92b0cee3b9e8ec4)), closes [siglens-core#458](https://github.com/siglens-core/issues/458)

# [0.130.0](https://github.com/y0ngha/siglens/compare/v0.129.1...v0.130.0) (2026-12-05)

### Bug Fixes

* 관심종목 담기를 페이지 이동에도 끝까지 보내고 재무 지표를 core 고정 id로 번역한다 ([#1542](https://github.com/y0ngha/siglens/issues/1542)) ([6178b49](https://github.com/y0ngha/siglens/commit/6178b49028cd47e47b42225156bb97573251f17e))
* 메인 헤더 sticky 복구 및 모바일 스크롤 숨김 ([#1528](https://github.com/y0ngha/siglens/issues/1528)) ([fe0b45d](https://github.com/y0ngha/siglens/commit/fe0b45d05f1f2bb61df7712aa20b7e5cbe58af5e))
* 모바일 분석 시트 스크롤과 팝오버 재열림 수정 ([#1527](https://github.com/y0ngha/siglens/issues/1527)) ([0a3f892](https://github.com/y0ngha/siglens/commit/0a3f892a7661b7ea1ee6cde1cfbd17074ed50434))
* 모바일 헤더 탭 유실과 메뉴·검색 동작 수정 ([#1526](https://github.com/y0ngha/siglens/issues/1526)) ([71adb9a](https://github.com/y0ngha/siglens/commit/71adb9ac7d9e347da6c7b6295ef9e1d5535fe72f))
* 에이전트 타임프레임 분석 오응답과 무효화 기준 표시 수정 ([#1524](https://github.com/y0ngha/siglens/issues/1524)) ([e7fb174](https://github.com/y0ngha/siglens/commit/e7fb174fb671be158a6986c632f41adb5c5f5b66))
* 최종 QA에서 찾은 반복 분석, 약세 매매선, 가림, 문구 문제를 고친다 ([#1536](https://github.com/y0ngha/siglens/issues/1536)) ([7a3a062](https://github.com/y0ngha/siglens/commit/7a3a06214fd577f2da640f9ec0ed9f384a0583aa))
* **symbol:** 종목 화면 점검 결과를 반영한다 ([#1541](https://github.com/y0ngha/siglens/issues/1541)) ([8b004e0](https://github.com/y0ngha/siglens/commit/8b004e0705d93b199284e25ebedd7ff41143c557))
* **ux:** 계정·메일·관심종목·보유종목·시그렌즈 AI 화면 점검 결과를 반영한다 ([#1540](https://github.com/y0ngha/siglens/issues/1540)) ([46f94d7](https://github.com/y0ngha/siglens/commit/46f94d7e4fd0e76f31b0bf3fff6c6960b867be4c))
* **ux:** 탐색·콘텐츠 화면 점검 결과를 반영한다 ([#1538](https://github.com/y0ngha/siglens/issues/1538)) ([c4e9548](https://github.com/y0ngha/siglens/commit/c4e954873cc2099006fe26e7287013554706946e))

### Features

* 심볼 헤더 모바일 정리와 공용 버튼 스타일 도입 ([#1529](https://github.com/y0ngha/siglens/issues/1529)) ([5fd6fac](https://github.com/y0ngha/siglens/commit/5fd6fac2f99c73fe906ca182a7f5aa23c67b0fbf))
* 차트 탭 분석 요약 우선 노출과 다음 행동 정리 ([#1531](https://github.com/y0ngha/siglens/issues/1531)) ([581d248](https://github.com/y0ngha/siglens/commit/581d248f9466684a1e0f97ca0d7d0372abf7883e))
* **mail:** 메일 리포트와 알림 설정을 한 화면으로 합치고 종목별 상세·요약과 공포 탐욕 알림을 추가한다 ([#1533](https://github.com/y0ngha/siglens/issues/1533)) ([f9ce06b](https://github.com/y0ngha/siglens/commit/f9ce06b7d5ed21e7fc8e3a971b1edb6c8d431296))
* **overall:** 종합 탭에서 저장된 분석을 바로 보여 주고 결론을 먼저 보여 준다 ([#1534](https://github.com/y0ngha/siglens/issues/1534)) ([f4ed904](https://github.com/y0ngha/siglens/commit/f4ed904054c6367b19728896751f58f16fddba68))
* siglens-core 3.5.0으로 올려 AI 한국어 출력을 해요체로 맞추고 스킬 템플릿의 가운데 점과 줄표를 뺀다 ([#1537](https://github.com/y0ngha/siglens/issues/1537)) ([9bd6921](https://github.com/y0ngha/siglens/commit/9bd692151e152274697a2b76982a5e33a65827e3))
* SiglensAI X 계정 커버리지 11 → 476개 검증 기업 ([#1530](https://github.com/y0ngha/siglens/issues/1530)) ([e51edde](https://github.com/y0ngha/siglens/commit/e51edde6d48b792fa67fea3e8da0812939ddc38c))
* **ux:** 계정·로그인·백테스트·벤치마크·시그렌즈 AI에서 화면마다 기대하는 행동을 주 버튼으로 둔다 ([#1535](https://github.com/y0ngha/siglens/issues/1535)) ([add6923](https://github.com/y0ngha/siglens/commit/add69239f633ffeee8eb6884f2bbaf15195ad768))
* **ux:** 버튼을 프라이머리·세컨더리·고스트로 나누고 관심종목 안내를 툴팁으로 바꾼다 ([#1539](https://github.com/y0ngha/siglens/issues/1539)) ([d7d5986](https://github.com/y0ngha/siglens/commit/d7d5986c73e5391ad22c7e7618e6aed4ecdcdd84))
* **ux:** 화면별 기대 행동을 주 버튼으로 부각 ([#1532](https://github.com/y0ngha/siglens/issues/1532)) ([461d100](https://github.com/y0ngha/siglens/commit/461d100217a992415e1e79ba9e50586a6a59a2b4))

## [0.129.1](https://github.com/y0ngha/siglens/compare/v0.129.0...v0.129.1) (2026-11-29)

### Features

* SiglensAI 차트에 종목·봉 주기 제목과 차트만 나온 답의 분석 칩 ([#1523](https://github.com/y0ngha/siglens/issues/1523)) ([4073b74](https://github.com/y0ngha/siglens/commit/4073b74e02b6e6e43c07646ffb42affb5a4c4dad))

# [0.129.0](https://github.com/y0ngha/siglens/compare/v0.128.0...v0.129.0) (2026-11-29)

### Bug Fixes

* 알아보기 어려운 화면·메일 문구를 쉬운 말로 ([#1518](https://github.com/y0ngha/siglens/issues/1518)) ([2686531](https://github.com/y0ngha/siglens/commit/2686531bbabf6af594f8685d7d9a15bf203355c3))
* **seo:** 한글명 오매핑을 고친 MICR·VIDTUSD를 프리웜 대상에 다시 넣는다 ([#1522](https://github.com/y0ngha/siglens/issues/1522)) ([054cf36](https://github.com/y0ngha/siglens/commit/054cf36c4dfca9171dbae2b7638eb2fa6f10d609))

### Features

* **seo:** 사람이 열어 본 noindex 종목 242개를 프리웜·색인 대상에 넣는다 ([#1521](https://github.com/y0ngha/siglens/issues/1521)) ([6946422](https://github.com/y0ngha/siglens/commit/694642268b4ca8570e2534eb5d106eca57beaf59))
* **seo:** GSC 16개월 실적으로 고른 127종목을 프리웜·색인 대상에 넣는다 ([#1520](https://github.com/y0ngha/siglens/issues/1520)) ([1fb7ccc](https://github.com/y0ngha/siglens/commit/1fb7cccb17325836fa0ebb32c4bfa8089bf8a67b))

# [0.128.0](https://github.com/y0ngha/siglens/compare/v0.127.0...v0.128.0) (2026-11-29)

### Bug Fixes

* 가입 "인증됨" 표시를 인증한 브라우저에 묶기 ([#1404](https://github.com/y0ngha/siglens/issues/1404)) ([55c8eef](https://github.com/y0ngha/siglens/commit/55c8eef22ba672226c0a99968b2b7e36e0e98f04))
* 가입 이메일 코드 요청·확인에 횟수 제한 ([#1400](https://github.com/y0ngha/siglens/issues/1400)) ([4d4a018](https://github.com/y0ngha/siglens/commit/4d4a0185405bcd2eff8b6da6e205ede97a345f2c)), closes [CONVENTIONS.md#CS-14](https://github.com/CONVENTIONS.md/issues/CS-14)
* 가입 코드 메일 발송이 실패하면 실패라고 안내 ([#1402](https://github.com/y0ngha/siglens/issues/1402)) ([c525ac6](https://github.com/y0ngha/siglens/commit/c525ac689d21d229445fd79a2a1d83bb36c36d7f)), closes [#1400](https://github.com/y0ngha/siglens/issues/1400)
* 공포탐욕 극단 구간 문구·일본어/중국어 줄바꿈 ([#1414](https://github.com/y0ngha/siglens/issues/1414)) ([5738ea2](https://github.com/y0ngha/siglens/commit/5738ea2f1fd38bd2f27463524f2244c5b6e0eb60))
* 리포트 메일이 종목명 대신 심볼(000660.KS)을 보여 줌 ([#1450](https://github.com/y0ngha/siglens/issues/1450)) ([e07e44c](https://github.com/y0ngha/siglens/commit/e07e44c730b52ad8853987f7134bc7fa38a46aee))
* 모바일에서 차트 오류 화면이 떠도 시트에 차트 내용이 남음 ([#1461](https://github.com/y0ngha/siglens/issues/1461)) ([1165b02](https://github.com/y0ngha/siglens/commit/1165b02e8fbc6a26936af23e826cd1b02edf7bb7))
* 번역 스크립트의 지원 종료 Gemini 모델 교체 ([#1341](https://github.com/y0ngha/siglens/issues/1341)) ([e72f5aa](https://github.com/y0ngha/siglens/commit/e72f5aaa6cc1f48ef17a5df3546607bb417b9cfa)), closes [#1339](https://github.com/y0ngha/siglens/issues/1339)
* 벤치마크 manifest.sha256 404와 .ots 파일 MIME ([#1425](https://github.com/y0ngha/siglens/issues/1425)) ([4f7bea2](https://github.com/y0ngha/siglens/commit/4f7bea2e14c360bc366e2c3d090b7ed38e13d51e))
* 보유 맞춤 분석이 다른 사람의 이전 분석에 섞이지 않게 ([#1447](https://github.com/y0ngha/siglens/issues/1447)) ([22834b8](https://github.com/y0ngha/siglens/commit/22834b8677a01666de9e485c1b6cfa62c941345d))
* 분석 패널의 오래된 분석 안내가 늦게 끼어들고 좁은 폭에서 배지가 넘침 ([#1462](https://github.com/y0ngha/siglens/issues/1462)) ([906494b](https://github.com/y0ngha/siglens/commit/906494bab50f9eb8fed03dc90d72760d711e5f4e))
* 분석의 한국 peer PER을 DART 기준으로 ([#1456](https://github.com/y0ngha/siglens/issues/1456)) ([0362fdd](https://github.com/y0ngha/siglens/commit/0362fdde90bdbe29a3f1447c2cd1ec29cfc0131f))
* 비교 결과 안내가 지지선 이탈과 현재 판정을 구분하게 한다 ([#1505](https://github.com/y0ngha/siglens/issues/1505)) ([c9c93a6](https://github.com/y0ngha/siglens/commit/c9c93a6a76d7cdfef8a54f4ec4453f97c4442611))
* 비밀번호 재설정 응답 시간을 맞추고 재설정하면 기존 세션을 끊기 ([#1410](https://github.com/y0ngha/siglens/issues/1410)) ([ec869f9](https://github.com/y0ngha/siglens/commit/ec869f941cb4d9d2b4a9a8e98e62983db4eea149))
* 비밀번호 재설정·이메일 로그인에 시도 횟수 제한 ([#1406](https://github.com/y0ngha/siglens/issues/1406)) ([98c7e0a](https://github.com/y0ngha/siglens/commit/98c7e0a0e718ef3d5cc0570c85f3c900d92d418d))
* 새 콘텐츠 스탬프 직후 RSS 항목이 빠지고 줄어든 피드가 오래 캐시됨 ([#1448](https://github.com/y0ngha/siglens/issues/1448)) ([f0384c1](https://github.com/y0ngha/siglens/commit/f0384c161db02d4433f2d2defc29d6cd27c22d8e))
* 손절 없는 계획은 모델 손절가로 되돌아가지 않게, OpenAI 캐시 쓰기 토큰 집계 ([#1480](https://github.com/y0ngha/siglens/issues/1480)) ([2e94790](https://github.com/y0ngha/siglens/commit/2e94790f5d2a489a85674b590e73373026d31ead))
* 손절가를 깬 기록이 있으면 플랜 위치 항목에도 날짜를 붙여 '지켰다'로 읽히지 않게 한다 ([#1508](https://github.com/y0ngha/siglens/issues/1508)) ([1f685b4](https://github.com/y0ngha/siglens/commit/1f685b469cd0cb62f53f1fabd44835378b21fb64))
* 스킬의 문헌 수치를 측정값처럼 쓰지 않게 하고 달라진 점 질문을 분석 도구로 보낸다 ([#1497](https://github.com/y0ngha/siglens/issues/1497)) ([737703d](https://github.com/y0ngha/siglens/commit/737703db27eb95e98aadc34665a7459e9aa934f0))
* 시간 초과한 종합 분석 사전 생성이 옛 결과를 새 결과로 오인함 ([#1458](https://github.com/y0ngha/siglens/issues/1458)) ([d69111f](https://github.com/y0ngha/siglens/commit/d69111fc4d0f52dafaf7dbfce90cde6cf6974688))
* 야후 한국 일봉에서 종가가 고가·저가 범위 밖인 봉 정규화 ([#1422](https://github.com/y0ngha/siglens/issues/1422)) ([b5b125f](https://github.com/y0ngha/siglens/commit/b5b125f1e121cb62f6e11016e5c4007d6bb071f6))
* 저장된 도구 결과의 현지 시각을 읽어 대화 재열람 카드를 살리고 백테스트 기간 대시를 없앤다 ([#1502](https://github.com/y0ngha/siglens/issues/1502)) ([4e1607f](https://github.com/y0ngha/siglens/commit/4e1607fa8ec77f7927313c8ec9dc30990ecc222a))
* 종목 화면 하단 겹침 정리와 AI 링크 본문 배치 ([#1338](https://github.com/y0ngha/siglens/issues/1338)) ([e8f40d4](https://github.com/y0ngha/siglens/commit/e8f40d4d3541d5a3c12760c088ed7e64099fdbb7)), closes [#1337](https://github.com/y0ngha/siglens/issues/1337)
* 죽은 알람 필터 수정과 필터 문구 가드 추가 ([#1328](https://github.com/y0ngha/siglens/issues/1328)) ([177a908](https://github.com/y0ngha/siglens/commit/177a90810dbe45e64370a9bd55ece581fcdd900b)), closes [#1325](https://github.com/y0ngha/siglens/issues/1325) [#1325](https://github.com/y0ngha/siglens/issues/1325)
* 채워지지 않은 광고 빈 iframe 숨김 ([#1514](https://github.com/y0ngha/siglens/issues/1514)) ([062eb27](https://github.com/y0ngha/siglens/commit/062eb27a895f3d2faa878c32ab126cd7be96360f))
* 채팅 카드 종목 표기를 메일·알림 화면과 같은 이름 (코드)로 맞춘다 ([#1506](https://github.com/y0ngha/siglens/issues/1506)) ([98d90f1](https://github.com/y0ngha/siglens/commit/98d90f1662253ad92442bb42b0fc41b37b450c44))
* 챗 랜딩·소개 페이지의 재생 화면이 지어낸 예시 수치를 보여 줌 ([#1442](https://github.com/y0ngha/siglens/issues/1442)) ([6a32747](https://github.com/y0ngha/siglens/commit/6a3274735d8691f1b710c46e3c44df9c2c74946f))
* 첫 방문 화면 문제 묶음 수정 ([#1324](https://github.com/y0ngha/siglens/issues/1324)) ([14ca800](https://github.com/y0ngha/siglens/commit/14ca800fa4a3b8c55a2b2971c04476465048bd24)), closes [#1323](https://github.com/y0ngha/siglens/issues/1323) [#1323](https://github.com/y0ngha/siglens/issues/1323)
* 한국 시장 요약이 yahoo 장애에서 0원으로 굳고 알람이 울리지 않음 ([#1459](https://github.com/y0ngha/siglens/issues/1459)) ([a150168](https://github.com/y0ngha/siglens/commit/a1501681bb237c1a736e3cc824929373261ba963))
* 한국 PER·PBR 주식수를 분기 표와 KRX 상장주식수로 갱신 ([#1457](https://github.com/y0ngha/siglens/issues/1457)) ([89df678](https://github.com/y0ngha/siglens/commit/89df678c344d2b92ceca8ea44aba89ca28bfb5f5))
* DB 오류 로그와 저장 문구의 쿼리 파라미터 제거 ([#1335](https://github.com/y0ngha/siglens/issues/1335)) ([203d3e2](https://github.com/y0ngha/siglens/commit/203d3e250a9c690ee45288c0ffb53b6e3b183cb4)), closes [#1333](https://github.com/y0ngha/siglens/issues/1333) [#1333](https://github.com/y0ngha/siglens/issues/1333)
* FMP 표기 종목 주소(/BRK-B)를 정식 주소(/BRK.B)로 한 번에 301 ([#1439](https://github.com/y0ngha/siglens/issues/1439)) ([0d4187c](https://github.com/y0ngha/siglens/commit/0d4187cbbffaac69899c8b6c818b477492da8518))
* Google 로그인에서 이메일 인증 여부 확인 ([#1358](https://github.com/y0ngha/siglens/issues/1358)) ([643841d](https://github.com/y0ngha/siglens/commit/643841d5963a941f19f5db52c33fb3cf2a2454f2))
* Next가 찍는 DB 오류 로그에서 쿼리 파라미터를 가린다 ([#1460](https://github.com/y0ngha/siglens/issues/1460)) ([ac3d50d](https://github.com/y0ngha/siglens/commit/ac3d50dea818d13cfc605d3c0c8e5e4a59d03424))
* OAuth 로그인 이메일을 소문자로 정규화 ([#1360](https://github.com/y0ngha/siglens/issues/1360)) ([6be1b65](https://github.com/y0ngha/siglens/commit/6be1b6500581fc3873c0745941e71af23ad10685))
* OG 이미지 한글 폰트 URL 404로 공유 카드 한글이 깨질 수 있음 ([#1434](https://github.com/y0ngha/siglens/issues/1434)) ([35ed4e4](https://github.com/y0ngha/siglens/commit/35ed4e4905d5f10d80695675bf8e7d6d0b5f075a))

### Features

* 가격대 알림 테이블과 저장소 ([#1444](https://github.com/y0ngha/siglens/issues/1444)) ([b42c990](https://github.com/y0ngha/siglens/commit/b42c9901118d5d617611cc575bad6a7ef60471bb))
* 가격대 알림과 아침 메일의 달라진 점 줄 ([#1481](https://github.com/y0ngha/siglens/issues/1481)) ([d7b8c93](https://github.com/y0ngha/siglens/commit/d7b8c939bd0dbf32e9e851d8b9d923183e3405a1))
* 가이드 신호 종목 블록을 신호 기록으로 ([#1396](https://github.com/y0ngha/siglens/issues/1396)) ([44e272f](https://github.com/y0ngha/siglens/commit/44e272fb072e6c34a5a1d24af71b3deff507c7c3)), closes [TESTING.md#TE-55](https://github.com/TESTING.md/issues/TE-55)
* 가입 때 신청한 회원에게 첫 리포트 메일 ([#1364](https://github.com/y0ngha/siglens/issues/1364)) ([7556a2e](https://github.com/y0ngha/siglens/commit/7556a2ecbf09f123f87b4bbf576862a733456d26))
* 가입 화면 혜택 안내와 메일 리포트 수신 동의 ([#1362](https://github.com/y0ngha/siglens/issues/1362)) ([b241f87](https://github.com/y0ngha/siglens/commit/b241f876af3d0d6f79187077b84ecb6e7b0d7a77))
* 골든크로스 50/200과 단기 이동평균선 교차를 가이드·허브 문구에 반영 ([#1467](https://github.com/y0ngha/siglens/issues/1467)) ([1297c9f](https://github.com/y0ngha/siglens/commit/1297c9f1c344e05c0f1b734ff3ee7650f452b539)), closes [#1382](https://github.com/y0ngha/siglens/issues/1382)
* 공포탐욕 이력 데이터 내려받기와 Dataset 연결 ([#1350](https://github.com/y0ngha/siglens/issues/1350)) ([aff6819](https://github.com/y0ngha/siglens/commit/aff681940d9fabec25f9b79aa7f15aab548cfd7d))
* 공포탐욕 허브에 지난 점수 기록 표시 ([#1354](https://github.com/y0ngha/siglens/issues/1354)) ([048fabf](https://github.com/y0ngha/siglens/commit/048fabf230a3ebf3b2fee5b240a7567aefa01657))
* 광고 랜딩 예시를 실제 캐시 분석으로 교체 ([#1351](https://github.com/y0ngha/siglens/issues/1351)) ([fdd13ac](https://github.com/y0ngha/siglens/commit/fdd13acbc847db5efc2f106dc07bc51fc4a71703))
* 두 호스트에 llms.txt 게시 ([#1356](https://github.com/y0ngha/siglens/issues/1356)) ([59c974d](https://github.com/y0ngha/siglens/commit/59c974dc980a2523274772131f1582e7983f1433))
* 리포트 메일 차트에 분석 작도를 그린다 ([#1452](https://github.com/y0ngha/siglens/issues/1452)) ([6b076f1](https://github.com/y0ngha/siglens/commit/6b076f1450642ff107394952b4d7b1effa2a4aac))
* 마이그레이션 누락 시 배포 차단 ([#1370](https://github.com/y0ngha/siglens/issues/1370)) ([f40e928](https://github.com/y0ngha/siglens/commit/f40e9286091afd1990acf0552a0561f57cec13dd))
* 마이그레이션 대기 목록 점검 명령 ([#1367](https://github.com/y0ngha/siglens/issues/1367)) ([289498b](https://github.com/y0ngha/siglens/commit/289498b3c9af0d9d32407dda2352b6a87536201e))
* 메일 알림 구독자·구독 대상·발송 기록 데이터 모델 ([#1380](https://github.com/y0ngha/siglens/issues/1380)) ([3ce1209](https://github.com/y0ngha/siglens/commit/3ce12090c5662ec3741e8853ecb8ddc607513776))
* 메일로 받기 구독 흐름(출시 플래그 꺼짐) ([#1381](https://github.com/y0ngha/siglens/issues/1381)) ([c144771](https://github.com/y0ngha/siglens/commit/c144771aea15dd9f764b1f72c5a4c419db416a72))
* 백테스트 페이지에 보유 기준선과 진입 시점 비교 다시 넣기 ([#1475](https://github.com/y0ngha/siglens/issues/1475)) ([5a8134f](https://github.com/y0ngha/siglens/commit/5a8134f1415abda6d749e27f4b995f7f4729523d))
* 분석 도구 설명에 baseRate 뜻을 적고 라우팅 문구를 바로잡는다 ([#1495](https://github.com/y0ngha/siglens/issues/1495)) ([24e7f0a](https://github.com/y0ngha/siglens/commit/24e7f0a6e9dd71a725c5a799f247e20cd1b43b6d))
* 분석 사후 결과 저장과 라벨링 ([#1348](https://github.com/y0ngha/siglens/issues/1348)) ([e35d69f](https://github.com/y0ngha/siglens/commit/e35d69fde31bea877578dcb65a5125e777b51110))
* 분석 패널에 계획 상태 배지와 변동성 라벨 ([#1476](https://github.com/y0ngha/siglens/issues/1476)) ([fe3189e](https://github.com/y0ngha/siglens/commit/fe3189e9773943dc806182b6cc17adfb898aef88))
* 비회원 가입 안내를 재방문일부터 한 번씩만 ([#1363](https://github.com/y0ngha/siglens/issues/1363)) ([ff2314e](https://github.com/y0ngha/siglens/commit/ff2314e6f4026467b4f8dd42d6a0a0bc75920843))
* 새 신호와 공포탐욕 극단 진입 알림 메일 발송 ([#1477](https://github.com/y0ngha/siglens/issues/1477)) ([9e0e62e](https://github.com/y0ngha/siglens/commit/9e0e62e057c7d1c30b89b7f0737a5627a4d2ca94))
* 신호 기록기를 종목별 스캔과 골든크로스 50/200 재라벨로 바꾼다 ([#1466](https://github.com/y0ngha/siglens/issues/1466)) ([0d937c4](https://github.com/y0ngha/siglens/commit/0d937c441d2d0c63c7d6935154e5761ffae9e88e))
* 신호 탐지 가격과 분석 생성 티어 저장 ([#1336](https://github.com/y0ngha/siglens/issues/1336)) ([67c3680](https://github.com/y0ngha/siglens/commit/67c36807996aad13db127aa3b6a5093d18a58ce1)), closes [#1334](https://github.com/y0ngha/siglens/issues/1334)
* 신호 허브 스캔 대상 목록과 기록 상태 테이블, 허브 행 상한 ([#1383](https://github.com/y0ngha/siglens/issues/1383)) ([b457da1](https://github.com/y0ngha/siglens/commit/b457da1a143654cec91e1fc5c73c9af576fb9da9))
* 신호 허브·가이드에 신호별 과거 기록 표 추가 ([#1469](https://github.com/y0ngha/siglens/issues/1469)) ([bfed366](https://github.com/y0ngha/siglens/commit/bfed3664f20245e369d98dbad00377b59fe1f706))
* 알림 관리 화면에 종목 이름을 함께 보여 준다 ([#1504](https://github.com/y0ngha/siglens/issues/1504)) ([28b5a45](https://github.com/y0ngha/siglens/commit/28b5a4585644c5d392a3e94fd906d8550ab00fa7))
* 알림 메일과 관심종목 가격대 알림 공개 ([#1517](https://github.com/y0ngha/siglens/issues/1517)) ([525625d](https://github.com/y0ngha/siglens/commit/525625dc2f71322ae8e8bbfa66f9f72b562f661a))
* 앱 설치 안내를 재방문일부터 표시 ([#1346](https://github.com/y0ngha/siglens/issues/1346)) ([f4d9129](https://github.com/y0ngha/siglens/commit/f4d9129e9dbf178ba3886af8b86cc01e4c41400b)), closes [#1337](https://github.com/y0ngha/siglens/issues/1337)
* 에이전트 턴이 새 분석을 기다리는 동안 슬롯을 비우고 짧게 줄 세우기 ([#1390](https://github.com/y0ngha/siglens/issues/1390)) ([652d1fd](https://github.com/y0ngha/siglens/commit/652d1fd179f1c0f21c8c4ef990648bf16dcd8dcf))
* 유입 채널과 재방문 측정 보강 ([#1332](https://github.com/y0ngha/siglens/issues/1332)) ([e17ebcc](https://github.com/y0ngha/siglens/commit/e17ebcc39c2a43b19c867edd396015d4175315e0)), closes [#1330](https://github.com/y0ngha/siglens/issues/1330) [#1330](https://github.com/y0ngha/siglens/issues/1330)
* 종목 분석 패널 맨 위 한눈에 보기 카드 ([#1345](https://github.com/y0ngha/siglens/issues/1345)) ([ef0a2c8](https://github.com/y0ngha/siglens/commit/ef0a2c820e439b450c6c7b3ac503b2700bf2d16c)), closes [#1337](https://github.com/y0ngha/siglens/issues/1337)
* 종합 탭 순서 조정과 프리웜 조회 기반 축소 ([#1342](https://github.com/y0ngha/siglens/issues/1342)) ([331304b](https://github.com/y0ngha/siglens/commit/331304bc73a18707cbb9f2a623f8765d56089a5e)), closes [#1337](https://github.com/y0ngha/siglens/issues/1337)
* 주봉 차트·분석 공개, 상위 시간대와 시장 배경 블록 ([#1482](https://github.com/y0ngha/siglens/issues/1482)) ([b901488](https://github.com/y0ngha/siglens/commit/b9014886169a25df9f18f7c160514ab6249a8f26))
* 지표 카드를 core 판독값으로 렌더링 ([#1478](https://github.com/y0ngha/siglens/issues/1478)) ([4a2cf24](https://github.com/y0ngha/siglens/commit/4a2cf2448492d402b24dee67c5ec14c0c17c7655))
* 패턴 카드 적중률·참고 거리 목표선·진입 구간 바로 위 상태·백테스트 측정 기록 ([#1479](https://github.com/y0ngha/siglens/issues/1479)) ([7497353](https://github.com/y0ngha/siglens/commit/7497353b4d097e91cb404a74d17e2993c6ce61b4))
* 한국 종목 PER·PBR을 DART 연결 기준으로 ([#1389](https://github.com/y0ngha/siglens/issues/1389)) ([c5c8f48](https://github.com/y0ngha/siglens/commit/c5c8f48d05bac11917dbd0bd434bd8ab7708ed1b))
* 한국 특수 거래일 개장·마감, 차트 MA50, 백테스트 거래당 기준선 값 ([#1483](https://github.com/y0ngha/siglens/issues/1483)) ([9031ba4](https://github.com/y0ngha/siglens/commit/9031ba4e6657eb2fbe0fe3b7604ac2a40096665b))
* 홈 공유 카드 이미지를 새 문구로 ([#1387](https://github.com/y0ngha/siglens/issues/1387)) ([74edda9](https://github.com/y0ngha/siglens/commit/74edda967b0f85a79b2be7942a03895d01c06da2))
* 홈 섹션 정리로 길이 줄이기 ([#1386](https://github.com/y0ngha/siglens/issues/1386)) ([b5d2d02](https://github.com/y0ngha/siglens/commit/b5d2d0207f5746f20cb3737e6923f664f0bbb5c1))
* 홈 포지셔닝을 가격대 지도로, 히어로 그림 교체 ([#1385](https://github.com/y0ngha/siglens/issues/1385)) ([56ee84f](https://github.com/y0ngha/siglens/commit/56ee84fc4b388b594ab2410223061d468582367f))
* AdSense 광고 자리 4곳과 개인정보처리방침 광고 고지 ([#1510](https://github.com/y0ngha/siglens/issues/1510)) ([5fcd22f](https://github.com/y0ngha/siglens/commit/5fcd22f4f821c73f7a604f09b1c635e89c949858))
* AI 첫 방문의 불필요한 로그인 왕복 제거 ([#1352](https://github.com/y0ngha/siglens/issues/1352)) ([d4a3429](https://github.com/y0ngha/siglens/commit/d4a3429e8a08061ff7ca7b2c4d6639e47b38b449))
* core 3.2.0의 기준선 현재 위치와 예전 플랜 교차를 비교 결과와 카드에 싣는다 ([#1507](https://github.com/y0ngha/siglens/issues/1507)) ([09f8a9d](https://github.com/y0ngha/siglens/commit/09f8a9d17d3244b8ac5d4f9a4f1bbbf1d0cf5e62))
* SiglensAI 대화를 다시 열면 지난 분석 이후 달라진 점을 보여 준다 ([#1486](https://github.com/y0ngha/siglens/issues/1486)) ([589a814](https://github.com/y0ngha/siglens/commit/589a8144c95278181a62902f8777f12fd5507cd4))
* SiglensAI 도구에 계산된 해석 사실 추가 ([#1468](https://github.com/y0ngha/siglens/issues/1468)) ([3a1bc7d](https://github.com/y0ngha/siglens/commit/3a1bc7db124f3b35c0352c87facb99ca8ace3adf))
* SiglensAI 오실레이터 구간 전달과 이력 캐시 적중 ([#1331](https://github.com/y0ngha/siglens/issues/1331)) ([3f516b7](https://github.com/y0ngha/siglens/commit/3f516b784c20940fb620de15e786a17a804c5e97)), closes [#1327](https://github.com/y0ngha/siglens/issues/1327) [#1327](https://github.com/y0ngha/siglens/issues/1327)
* SiglensAI 웹 검색을 네이버 우선·캐시·본문 발췌로, 7일 뒤 검색 본문 정리 ([#1474](https://github.com/y0ngha/siglens/issues/1474)) ([2df0dd0](https://github.com/y0ngha/siglens/commit/2df0dd0ba3ec713d20a70e216e515f0e3bead1bf))
* SiglensAI가 관심종목 가격대 알림을 제안하고 만든다 ([#1485](https://github.com/y0ngha/siglens/issues/1485)) ([a95597d](https://github.com/y0ngha/siglens/commit/a95597d6005fe5837f6a02a94860624f77d42b31))
* SiglensAI에 기간별 가격 통계 도구 추가 ([#1471](https://github.com/y0ngha/siglens/issues/1471)) ([a254b72](https://github.com/y0ngha/siglens/commit/a254b727f6f9a59546b0035274f88454b11dee61))

### Performance Improvements

* 뉴스 탭이 12시간 대신 1시간마다 다시 만들어지던 캐시를 바로잡는다 ([#1465](https://github.com/y0ngha/siglens/issues/1465)) ([90d43b7](https://github.com/y0ngha/siglens/commit/90d43b7dd042503131bd33b2f627ed850d85c73f))
* 코드 규칙 가드 스캔을 40% 줄여 CI 시간 초과를 막는다 ([#1472](https://github.com/y0ngha/siglens/issues/1472)) ([4298f8c](https://github.com/y0ngha/siglens/commit/4298f8c6d19a6efb62b1f7d0dae8a9be3f4c5467))

# [0.127.0](https://github.com/y0ngha/siglens/compare/v0.126.0...v0.127.0) (2026-11-19)

### Features

* SiglensAI 이미지 첨부 분석과 답변 시각화 블록(show_chart) 추가 ([#1321](https://github.com/y0ngha/siglens/issues/1321)) ([6973950](https://github.com/y0ngha/siglens/commit/69739508373d1b51259fe185dc90e23d4b07f684))

# [0.126.0](https://github.com/y0ngha/siglens/compare/v0.125.0...v0.126.0) (2026-11-18)

### Features

* 헤더 언어·테마 설정을 계정 영역으로 이동 ([#1320](https://github.com/y0ngha/siglens/issues/1320)) ([253d0ee](https://github.com/y0ngha/siglens/commit/253d0ee7cf5d5fd1547c18b3fc120fddf2db9547))

# [0.125.0](https://github.com/y0ngha/siglens/compare/v0.124.0...v0.125.0) (2026-11-17)

### Features

* SiglensAI 답변에 분석 차트를 그리고 대화에 저장 ([#1319](https://github.com/y0ngha/siglens/issues/1319)) ([233041c](https://github.com/y0ngha/siglens/commit/233041c94b3497b485974316997dcd101c2f3ef5))

# [0.124.0](https://github.com/y0ngha/siglens/compare/v0.123.0...v0.124.0) (2026-11-16)

### Features

* SiglensAI 조정·상승 구간 통계 도구 실행기 추가 ([#1318](https://github.com/y0ngha/siglens/issues/1318)) ([de6eac0](https://github.com/y0ngha/siglens/commit/de6eac04fc35f104c856f058acfedbe258194299))

# [0.123.0](https://github.com/y0ngha/siglens/compare/v0.122.0...v0.123.0) (2026-11-16)

### Features

* SiglensAI가 한 회사의 "요즘 소식"에도 X 게시물을 함께 보고, X 하루 읽기 상한을 400으로 ([#1317](https://github.com/y0ngha/siglens/issues/1317)) ([cce6ef7](https://github.com/y0ngha/siglens/commit/cce6ef776ed63554f70c27d6ceb7180a4f51d044)), closes [#1316](https://github.com/y0ngha/siglens/issues/1316)

# [0.122.0](https://github.com/y0ngha/siglens/compare/v0.121.0...v0.122.0) (2026-11-16)

### Bug Fixes

* 해외 발행사(6-K)·보도자료 공시 제목 추출 정확도 개선 ([#1313](https://github.com/y0ngha/siglens/issues/1313)) ([883b277](https://github.com/y0ngha/siglens/commit/883b277fd6e07e390b6f90c010a67d65f33a9c06))

### Features

* 뉴스 탭에 애널리스트 목표가 변화와 최근 공시 섹션 추가 ([#1310](https://github.com/y0ngha/siglens/issues/1310)) ([e7bcfdc](https://github.com/y0ngha/siglens/commit/e7bcfdcc88d9e73f1966c8c9c7e65ae58cb9e696))
* 다음 실적일을 Yahoo 확정 정보로 대조해 뉴스 탭·AI 분석에도 반영 ([#1314](https://github.com/y0ngha/siglens/issues/1314)) ([d49dabe](https://github.com/y0ngha/siglens/commit/d49dabe23f464fbef28c3aba9c70de92b9c8c52b))
* 애널리스트 뷰·매크로 시세 도구와 펀더멘털 확장 ([#1306](https://github.com/y0ngha/siglens/issues/1306)) ([fd3e66c](https://github.com/y0ngha/siglens/commit/fd3e66cf84ff3f6a792c43b088bf30aa1828c15a))
* 애널리스트 현행 분포와 미래 방향 카드 보정 ([#1307](https://github.com/y0ngha/siglens/issues/1307)) ([6c08443](https://github.com/y0ngha/siglens/commit/6c08443320dc8bd334067eb1230cbbe8a1005514))
* 펀더멘털 탭에 실적 추정치 변화(30·90일) 섹션 추가 ([#1315](https://github.com/y0ngha/siglens/issues/1315)) ([db503a7](https://github.com/y0ngha/siglens/commit/db503a76e40e339d7e9e4c14afb1448c125fe91c)), closes [I18N.md#I18-16](https://github.com/I18N.md/issues/I18-16)
* SiglensAI 기업 공시 조회 도구 추가 ([#1308](https://github.com/y0ngha/siglens/issues/1308)) ([bdea904](https://github.com/y0ngha/siglens/commit/bdea9046a7275daf38bfabce1ab7cabae0b7ec33))
* SiglensAI 애널리스트 도구에 실적 추정치 추이, 수급 도구에 기관·내부자 보유 비율 추가 ([#1312](https://github.com/y0ngha/siglens/issues/1312)) ([c6a6f67](https://github.com/y0ngha/siglens/commit/c6a6f6785fa9fc5d6045cf06706d1e027c2ccf84))
* SiglensAI 테마 동향·지수 장기 통계 도구 실행기 추가 ([#1311](https://github.com/y0ngha/siglens/issues/1311)) ([50a11cc](https://github.com/y0ngha/siglens/commit/50a11cc8b4d8499aa5efccdc3b23b6cf1fa06865))
* SiglensAI X 공식 계정 글 조회 도구(get_x_posts) 실행기 추가 ([#1309](https://github.com/y0ngha/siglens/issues/1309)) ([503a486](https://github.com/y0ngha/siglens/commit/503a486567036dff4b9762d73e4083e13a7dd7a5))

# [0.121.0](https://github.com/y0ngha/siglens/compare/v0.120.0...v0.121.0) (2026-11-15)

### Features

* 관심종목이 없는 메일 리포트 회원에게 시장 신호 브리핑을 보낸다 ([#1305](https://github.com/y0ngha/siglens/issues/1305)) ([a909377](https://github.com/y0ngha/siglens/commit/a909377eae704e10cbaa1291cce80f438ed7e02b))
* 신호별 종목 페이지(/market/signals/*)를 연다 ([#1303](https://github.com/y0ngha/siglens/issues/1303)) ([8771024](https://github.com/y0ngha/siglens/commit/87710248ccb60a522aaaae1a5330df783d702499)), closes [#1299](https://github.com/y0ngha/siglens/issues/1299) [#1299](https://github.com/y0ngha/siglens/issues/1299)

# [0.120.0](https://github.com/y0ngha/siglens/compare/v0.119.0...v0.120.0) (2026-11-15)

### Features

* 가이드 지표·전략에서 실제 신호 종목으로 잇는다 ([#1295](https://github.com/y0ngha/siglens/issues/1295)) ([605a46c](https://github.com/y0ngha/siglens/commit/605a46c7faacd710cf180c45e20167ce5feac479))
* 잠긴 시간 프레임 안내와 가입 뒤 보던 분석 복귀 ([#1296](https://github.com/y0ngha/siglens/issues/1296)) ([f43c750](https://github.com/y0ngha/siglens/commit/f43c7504e917592cb5b435296f01a931e4ca30f6))
* 장 마감 뒤 신호 발생 이력을 세션별로 쌓는다 ([#1300](https://github.com/y0ngha/siglens/issues/1300)) ([d54c9d7](https://github.com/y0ngha/siglens/commit/d54c9d7d17aad2c9e3f1be8a2f258f6190743534))
* 홈에 매일 바뀌는 오늘의 시장을 싣는다 ([#1298](https://github.com/y0ngha/siglens/issues/1298)) ([843b736](https://github.com/y0ngha/siglens/commit/843b7368ae985513b18e534399165d098af242b5))

# [0.119.0](https://github.com/y0ngha/siglens/compare/v0.118.1...v0.119.0) (2026-11-14)

### Bug Fixes

* **seo:** 감사 후속 — degrade noindex 사본 stale 서빙 차단, 별점 모달 노출 조건, 모바일 헤더 폭, 메타 설명 절단 ([#1291](https://github.com/y0ngha/siglens/issues/1291)) ([e9ff488](https://github.com/y0ngha/siglens/commit/e9ff488649868d2eccd47af0b1c8cc8178769834))

### Features

* 별점 모달을 첫 이용 직후가 아니라 쓸모를 느낀 뒤에 묻는다 ([#1292](https://github.com/y0ngha/siglens/issues/1292)) ([1e7d25d](https://github.com/y0ngha/siglens/commit/1e7d25dd890cd7c3fe7a1c92f14bd8906ba8466f))
* **agent:** siglens-core 2.33.0 — 이어지는 대화는 짧게 답하고, 차트 도구가 주봉·월봉을 낸다 ([d8dc775](https://github.com/y0ngha/siglens/commit/d8dc7754739252d03e8aaae2c544a77723ebc7ac))

## [0.118.1](https://github.com/y0ngha/siglens/compare/v0.118.0...v0.118.1) (2026-11-13)

# [0.118.0](https://github.com/y0ngha/siglens/compare/v0.117.1...v0.118.0) (2026-11-12)

### Features

* **home:** 홈과 푸터에 종목 레이더(BETA) 진입점과 종목 요청 모달을 둔다 ([#1286](https://github.com/y0ngha/siglens/issues/1286)) ([80277c4](https://github.com/y0ngha/siglens/commit/80277c4863b14cef1b54d9beff4ce9751153f979))
* **news:** siglens-core 2.32.0 — 미확정 실적일과 ETF 구분을 뉴스 분석에 넘긴다 ([#1288](https://github.com/y0ngha/siglens/issues/1288)) ([6148d0c](https://github.com/y0ngha/siglens/commit/6148d0c30662089dc6ddcac58d88c1d9c9a4b14d))
* VOC 별점 모달과 AI 응답 👍/👎 피드백, 문의 운영자 메일 알림 ([#1285](https://github.com/y0ngha/siglens/issues/1285)) ([#1287](https://github.com/y0ngha/siglens/issues/1287)) ([b9fbf55](https://github.com/y0ngha/siglens/commit/b9fbf55ca23576a76e32ca684f39d55a86831d01))

## [0.117.1](https://github.com/y0ngha/siglens/compare/v0.117.0...v0.117.1) (2026-11-08)

### Bug Fixes

* **seo:** 펀더멘털 증자 공시 사실은 희석 신호 종류만 센다 ([#1283](https://github.com/y0ngha/siglens/issues/1283)) ([fd735f7](https://github.com/y0ngha/siglens/commit/fd735f72ae80f2d070b514221d0659eebd5e91e6))

# [0.117.0](https://github.com/y0ngha/siglens/compare/v0.116.2...v0.117.0) (2026-11-07)

### Features

* **seo:** 펀더멘털 탭에 재무·수급 사실 블록을 싣고 사실이 3개 이상이면 색인한다 ([#1282](https://github.com/y0ngha/siglens/issues/1282)) ([14b26d6](https://github.com/y0ngha/siglens/commit/14b26d61e70b0603c7a34a25c9cc4e353628b11c))

## [0.116.2](https://github.com/y0ngha/siglens/compare/v0.116.1...v0.116.2) (2026-11-07)

## [0.116.1](https://github.com/y0ngha/siglens/compare/v0.116.0...v0.116.1) (2026-11-07)

### Bug Fixes

* **seo:** 공포탐욕 허브 제목·답 문장·Dataset의 점수를 정수로 반올림한다 ([#1278](https://github.com/y0ngha/siglens/issues/1278)) ([b948b13](https://github.com/y0ngha/siglens/commit/b948b133efa723d6d3a5e625c4d1c27ef536373a))

# [0.116.0](https://github.com/y0ngha/siglens/compare/v0.115.1...v0.116.0) (2026-11-07)

### Bug Fixes

* **i18n:** 바뀐 한국어 문구의 번역 해시를 갱신해 기존 번역 재번역을 막는다 ([#1277](https://github.com/y0ngha/siglens/issues/1277)) ([3d9450f](https://github.com/y0ngha/siglens/commit/3d9450fcdd461aa6584d3abca06fc24e82ead67f))

### Features

* 차트 탭 기술 요약에 보조지표 가이드 링크 추가 ([#1272](https://github.com/y0ngha/siglens/issues/1272)) ([46e7d62](https://github.com/y0ngha/siglens/commit/46e7d62e53359111fc8be169a47f8c1f1330c2eb))
* **metrics:** AI 답변 서비스 유입을 첫 진입 출처 분류로 집계한다 ([#1274](https://github.com/y0ngha/siglens/issues/1274)) ([bd9fc30](https://github.com/y0ngha/siglens/commit/bd9fc30c9ad00e70e0709ba726e29887ac95c45b))
* **seo:** 공포탐욕 허브 제목에 오늘 점수와 기준일을 싣고 점수의 이유를 말한다 ([#1276](https://github.com/y0ngha/siglens/issues/1276)) ([d30fab1](https://github.com/y0ngha/siglens/commit/d30fab10aec1c48a4468370753c9d45843108481))
* **seo:** AI 검색 크롤러가 noindex 유틸리티 페이지에 쓰는 수집량을 줄인다 ([#1275](https://github.com/y0ngha/siglens/issues/1275)) ([9d2679f](https://github.com/y0ngha/siglens/commit/9d2679f2d5a2384c85b0e6f8434c077515827fe7))
* **seo:** AI 검색이 인용할 답 문장과 조언 없는 산문으로 GEO를 보강한다 ([#1273](https://github.com/y0ngha/siglens/issues/1273)) ([1b71d43](https://github.com/y0ngha/siglens/commit/1b71d435068dc17cc55a6d9ddb0d4b05a7cde917))

## [0.115.1](https://github.com/y0ngha/siglens/compare/v0.115.0...v0.115.1) (2026-11-06)

### Bug Fixes

* 뉴스 폴링이 이동 중 버전 차이 새로고침을 일으키지 않게 한다 ([#1267](https://github.com/y0ngha/siglens/issues/1267)) ([11d94ed](https://github.com/y0ngha/siglens/commit/11d94edc85da549a9ddbd4b7bc790ff6a9e63e31))
* SIGLENS AI 모바일 입력 줌·터치 사용성 개선 ([#1270](https://github.com/y0ngha/siglens/issues/1270)) ([c83a3d1](https://github.com/y0ngha/siglens/commit/c83a3d1072d7ba2826bf3ac8ae6b9f972f83dbb6))

# [0.115.0](https://github.com/y0ngha/siglens/compare/v0.114.1...v0.115.0) (2026-11-04)

### Bug Fixes

* 백테스트 청산 경로 라벨을 "손절선"으로 바꿔 손익을 단정하지 않는다 ([#1262](https://github.com/y0ngha/siglens/issues/1262)) ([f6359a4](https://github.com/y0ngha/siglens/commit/f6359a458961a393f78f6405b095d1cf46fdb7b7))
* 백테스팅 페이지 크기 줄이고 보유 비교 제거, OG 문구 정리 ([#1263](https://github.com/y0ngha/siglens/issues/1263)) ([4abcce8](https://github.com/y0ngha/siglens/commit/4abcce8da4fb4b980dcc180b26adb0f5813dd478))

### Features

* 백테스팅 페이지를 일일 AI 분석 백테스트(v8) 결과로 교체 ([#1261](https://github.com/y0ngha/siglens/issues/1261)) ([0becf26](https://github.com/y0ngha/siglens/commit/0becf2654835c9460938196d481662aea5581cf7))

## [0.114.1](https://github.com/y0ngha/siglens/compare/v0.114.0...v0.114.1) (2026-11-01)

### Bug Fixes

* 수신 거부 처리 중 확인 버튼 포커스 유지 ([#1161](https://github.com/y0ngha/siglens/issues/1161)) ([edf7761](https://github.com/y0ngha/siglens/commit/edf7761c7c6387bc450a27cc39441019c5f2c40a))
* 재분석 쿨다운이 AI 패널을 매초 다시 그리지 않게 한다 ([#1121](https://github.com/y0ngha/siglens/issues/1121)) ([adc23e0](https://github.com/y0ngha/siglens/commit/adc23e05df748eccca91a6b34cb7aae91e61b17b))
* **entities/news-article:** 소문자 심볼 덮어쓰기 수정·I/O를 server로 ([#1245](https://github.com/y0ngha/siglens/issues/1245)) ([dc1ec33](https://github.com/y0ngha/siglens/commit/dc1ec33b2ebe835a5187e7cfa0332cc224c02bec))
* **entities/shared-analysis:** 입력 검증·로그 누출 수정 ([#1229](https://github.com/y0ngha/siglens/issues/1229)) ([ca3f2ad](https://github.com/y0ngha/siglens/commit/ca3f2add74f38ecb1855ac00b9dfba203aa5f5d7))
* **entities/siglens-api-key:** DB 오류 로그 노출 수정·분리 ([#1236](https://github.com/y0ngha/siglens/issues/1236)) ([eb334d4](https://github.com/y0ngha/siglens/commit/eb334d4ef207d0b58cdbed913623f4785440e824))
* **entities/watchlist:** 병합 시 회원 행 잠금으로 한도 보장 ([#1226](https://github.com/y0ngha/siglens/issues/1226)) ([641a2a5](https://github.com/y0ngha/siglens/commit/641a2a513999163e2d46084eb515505d3fc99b07))
* **entities:** agent-suggestions 캐시 값 타입 가드와 순수 로직 분리 ([#1216](https://github.com/y0ngha/siglens/issues/1216)) ([3a426d4](https://github.com/y0ngha/siglens/commit/3a426d46307de8de65b1ef8aad30deead05acf82))
* **entities:** backtest-case 검증을 타입 가드로 나누고 null 케이스 크래시 수정 ([#1206](https://github.com/y0ngha/siglens/issues/1206)) ([f1ace2e](https://github.com/y0ngha/siglens/commit/f1ace2e7d5db6ff5ed0ca19eac22106810358c8a))
* **entities:** chat-conversation 세션 조회 실패를 action 실패 형태로, supersede 조회 축소 ([#1220](https://github.com/y0ngha/siglens/issues/1220)) ([4c7547c](https://github.com/y0ngha/siglens/commit/4c7547c3c600a1c28becbcb377283053b166866f))
* **entities:** inquiry 저장 실패 로그의 개인정보 유출과 이메일 길이 검증 누락 수정 ([#1209](https://github.com/y0ngha/siglens/issues/1209)) ([61710a6](https://github.com/y0ngha/siglens/commit/61710a65bc595bc7a4845898f8ad261b3ad4400c))
* **entities:** oauth-account 토큰 폐기를 본문 전송으로, Redis 읽기를 타입 가드로 ([#1205](https://github.com/y0ngha/siglens/issues/1205)) ([35ec890](https://github.com/y0ngha/siglens/commit/35ec890b0a09cc1bbef7bfee36d8fcc6d449fdbc))
* **features/auth-email-verification:** 인증 코드 오류 번역, 이메일 형식 검사 ([#1171](https://github.com/y0ngha/siglens/issues/1171)) ([14f9ead](https://github.com/y0ngha/siglens/commit/14f9eada3ea59513cf5b76ffbb54b40f6a7766d2))
* **features/auth-password-reset:** 서버 오류 표시, 이메일 입력 유지 ([#1174](https://github.com/y0ngha/siglens/issues/1174)) ([857f40c](https://github.com/y0ngha/siglens/commit/857f40cc5b5264a48d09f9eeb2aea3b32eed6169))
* **shared/api:** 실패 응답 본문 취소·시세 캐시와 DART 가드 분리 ([#1254](https://github.com/y0ngha/siglens/issues/1254)) ([f6527bc](https://github.com/y0ngha/siglens/commit/f6527bc3bd0d153b18c64a0732a8e5a039706ba2))
* **shared/hooks:** 탭 간 clear·복사 타이머 수정, 단일 소비 hook 이동 ([#1251](https://github.com/y0ngha/siglens/issues/1251)) ([f325f76](https://github.com/y0ngha/siglens/commit/f325f761977ef9095aa62ed10e393d34774dccef))
* **shared/test-utils:** 미지원 로케일의 ko 대체 제거·카탈로그 표 통합 ([#1252](https://github.com/y0ngha/siglens/issues/1252)) ([505206c](https://github.com/y0ngha/siglens/commit/505206c46e58f460f05c5b8392ab0a6246208fa1))

# [0.114.0](https://github.com/y0ngha/siglens/compare/v0.113.0...v0.114.0) (2026-10-26)

### Features

* 서버 키 provider 킬스위치와 꺼진 모델의 기본 모델 대체 ([#1120](https://github.com/y0ngha/siglens/issues/1120)) ([8bb6e7a](https://github.com/y0ngha/siglens/commit/8bb6e7a4472509a4e3b469d18b3c297bfbdf5a50))

# [0.113.0](https://github.com/y0ngha/siglens/compare/v0.112.0...v0.113.0) (2026-10-26)

### Bug Fixes

* 사용자 노출 문구 감사와 가운뎃점, 엠대시 제거 ([#1119](https://github.com/y0ngha/siglens/issues/1119)) ([07b505b](https://github.com/y0ngha/siglens/commit/07b505bf6d9cc885e50322ef773f766ac8fca51e))

### Features

* 실전 가이드 14편 추가와 제품 설명 바로잡기 ([#1118](https://github.com/y0ngha/siglens/issues/1118)) ([6cc4a3d](https://github.com/y0ngha/siglens/commit/6cc4a3ded766222abb56e17b2ca8c88b88b0ca52))

# [0.112.0](https://github.com/y0ngha/siglens/compare/v0.111.0...v0.112.0) (2026-10-25)

### Bug Fixes

* 벤치마크 문항 판정을 점수 기준으로 바로잡고 전체 점수 행 추가 ([#1114](https://github.com/y0ngha/siglens/issues/1114)) ([55fa028](https://github.com/y0ngha/siglens/commit/55fa028d185104f864045f83ee8c0dbd82507112))
* 종합 분석 누락 시 같은 주기 기술적 분석으로 대체 ([#1115](https://github.com/y0ngha/siglens/issues/1115)) ([473a98b](https://github.com/y0ngha/siglens/commit/473a98b2f35139a74b9069e5172c1db89ba223a9))

### Features

* 가이드 실전 가이드 후속 — 종목명 표시·패턴 라벨·본문 기준 ([#1117](https://github.com/y0ngha/siglens/issues/1117)) ([8f13ccb](https://github.com/y0ngha/siglens/commit/8f13ccbefbdbdd90b191cb5d042f16b5b4e00e43))
* 가이드 howto 카테고리와 라이브 종목 모듈 ([#1116](https://github.com/y0ngha/siglens/issues/1116)) ([3cd0846](https://github.com/y0ngha/siglens/commit/3cd0846d2365226975513abb580b97a5ba33c10c))

# [0.111.0](https://github.com/y0ngha/siglens/compare/v0.110.0...v0.111.0) (2026-10-25)

### Bug Fixes

* 보안 취약점 해소 및 의존성 업데이트 ([#1113](https://github.com/y0ngha/siglens/issues/1113)) ([a556c53](https://github.com/y0ngha/siglens/commit/a556c53fe69669eba77f51656221cb6d0783ff37))

### Features

* SiglensAI 벤치마크 결과 공개 ([#1112](https://github.com/y0ngha/siglens/issues/1112)) ([1809deb](https://github.com/y0ngha/siglens/commit/1809deb6e128e03eb100a1d37c905a644b65f50d))

# [0.110.0](https://github.com/y0ngha/siglens/compare/v0.109.2...v0.110.0) (2026-10-24)

### Bug Fixes

* [Bug] 한국 경제 캘린더 수집이 FMP 90일 제한으로 과거 이력을 약 60일만 받는다 ([#1097](https://github.com/y0ngha/siglens/issues/1097)) ([5d07a99](https://github.com/y0ngha/siglens/commit/5d07a990e3d4d049df7f323b94df78126eb99cc9))
* 크립토 검색어의 LIKE 와일드카드를 이스케이프 ([#1109](https://github.com/y0ngha/siglens/issues/1109)) ([892be36](https://github.com/y0ngha/siglens/commit/892be367ef7c9c0caa4a7fe97e8cfc085d418443))
* dom-fast 레인 파일마다 모듈 캐시 리셋 (vitest 5.0.5 flaky) ([#1096](https://github.com/y0ngha/siglens/issues/1096)) ([80e8d3c](https://github.com/y0ngha/siglens/commit/80e8d3cae86b358e1b461d739600d77f06d12fd1))
* get_economy 다음 FOMC 누락 수정 — 중요도 선별과 기간 조회 ([#1093](https://github.com/y0ngha/siglens/issues/1093)) ([674096e](https://github.com/y0ngha/siglens/commit/674096efef4b863f3964a6dd5dba242cf6d05d4a))
* SiglensAI 데이터 정확도 — 한국 시가총액·PER·PBR KRX 상장주식수 기준, 지수 공식 종가, 한국 종목 줄임말 ([#1102](https://github.com/y0ngha/siglens/issues/1102)) ([699762b](https://github.com/y0ngha/siglens/commit/699762b5a5056da4177cb978d384ea6889db40a9))

### Features

* 메인 사이트 카드·헤더를 테두리 없는 표면으로 전환 ([#1092](https://github.com/y0ngha/siglens/issues/1092)) ([7544740](https://github.com/y0ngha/siglens/commit/7544740c34037bafad1eb41e3e273dad288fb81c))
* 시그렌즈 AI PWA 및 테두리 없는 표면 디자인 ([#1091](https://github.com/y0ngha/siglens/issues/1091)) ([2aeb56c](https://github.com/y0ngha/siglens/commit/2aeb56ce33c830eed386292460312f5b349aad7b))
* 최근 분기 — SEC XBRL 원문 EPS·매출·제출 양식(sec) ([#1105](https://github.com/y0ngha/siglens/issues/1105)) ([4a5e815](https://github.com/y0ngha/siglens/commit/4a5e8150447b4042b3ab495b04dd9d1006c8cf69))
* 한국 배당 — DART 사업보고서 연간 배당수익률(annualReported) ([#1104](https://github.com/y0ngha/siglens/issues/1104)) ([e76c383](https://github.com/y0ngha/siglens/commit/e76c383dbdced9a58fbfd14e015b5870a2af6c62))
* SiglensAI 도구에 계산값 제공 — 연속 상승·하락일, 종가 기준 고저점, Form 144 기간 건수, 10-Q 구분·분기 매출 YoY ([#1100](https://github.com/y0ngha/siglens/issues/1100)) ([778c20b](https://github.com/y0ngha/siglens/commit/778c20bfd7f6b123aa2cd61b051f66d5b3163162))
* SiglensAI 배당 데이터 제공 (미국 FMP, 한국 Yahoo) ([#1101](https://github.com/y0ngha/siglens/issues/1101)) ([0899b6a](https://github.com/y0ngha/siglens/commit/0899b6ab883ca7926b9d427d07bf362718e2e9df))
* SiglensAI 지수 편입 여부 — 위키백과 구성종목(S&P 500·나스닥100·다우) ([#1103](https://github.com/y0ngha/siglens/issues/1103)) ([dc93e41](https://github.com/y0ngha/siglens/commit/dc93e416c6cf3de5e833279ddbfa952f5a631017))
* SiglensAI get_economy 한국 경제 지원 — country 'kr' 실행기 ([#1099](https://github.com/y0ngha/siglens/issues/1099)) ([7e9cab0](https://github.com/y0ngha/siglens/commit/7e9cab0aa5e9a6bfb788951fff77c1c3f791d421)), closes [#1098](https://github.com/y0ngha/siglens/issues/1098)

## [0.109.2](https://github.com/y0ngha/siglens/compare/v0.109.1...v0.109.2) (2026-10-23)

### Bug Fixes

* 국채 금리 — 재무부 공식 CSV를 FMP와 비교해 최신 값 사용 (FMP 이틀 지연) ([#1087](https://github.com/y0ngha/siglens/issues/1087)) ([3233cc5](https://github.com/y0ngha/siglens/commit/3233cc5461a02b4b4b5a90949f8a540d15d053c3))

## [0.109.1](https://github.com/y0ngha/siglens/compare/v0.109.0...v0.109.1) (2026-10-23)

### Bug Fixes

* SiglensAI 봉 도구 — 장중 진행 봉 표시(lastBarInProgress)와 직전 확정 종가(lastCompletedClose), core 2.25.2 ([#1086](https://github.com/y0ngha/siglens/issues/1086)) ([014ef8e](https://github.com/y0ngha/siglens/commit/014ef8ea9c34a291dd7060854f6615417238e322))

# [0.109.0](https://github.com/y0ngha/siglens/compare/v0.108.2...v0.109.0) (2026-10-22)

### Bug Fixes

* 모바일 분석 시트가 터치 전까지 안 뜨는 문제, 가이드 차트 제목 태그 중복, AI 챗 모바일 대화 목록 개선 ([#1080](https://github.com/y0ngha/siglens/issues/1080)) ([e2f00d9](https://github.com/y0ngha/siglens/commit/e2f00d9298f9307787842b8b4cf801622844b10a))
* 미국 종목 동종 업체 중 한국 종목 PER·PSR을 yahoo로 조회 ([#1082](https://github.com/y0ngha/siglens/issues/1082)) ([ca2af71](https://github.com/y0ngha/siglens/commit/ca2af71564454899ee9cc6acfb335448a8c5b381))
* 시그렌즈 AI — 회원 분석이 없으면 비회원 공용 분석 대신 회원 분석을 새로 만든다 ([#1081](https://github.com/y0ngha/siglens/issues/1081)) ([4b250c8](https://github.com/y0ngha/siglens/commit/4b250c8ed38896d97962cc7137b03ef6dc1005b2))
* SiglensAI 데이터 정확성 — VIX 등 잘못된 종목 매핑, 낡은 실적 예정일, 국채 신선도, 한국 PER·접미사, 대량보유 증감 ([#1084](https://github.com/y0ngha/siglens/issues/1084)) ([3cdcef5](https://github.com/y0ngha/siglens/commit/3cdcef505e0fb563f82eef6778709fbb27071def))
* SiglensAI 도구 출력 — 1년·달력 기간 변화, 고저점 날짜, 50/200 교차, 분기 실적·실적 반응, 옵션 IV 정규화, core 2.25.1 ([#1085](https://github.com/y0ngha/siglens/issues/1085)) ([99d5120](https://github.com/y0ngha/siglens/commit/99d51206e89bc3ccaf077ca0527efdb223d3be5f))

### Features

* SiglensAI 공용 웹 검색 예산을 환경변수로 덮어쓰기(측정 창 전용), core 2.24.0 ([#1083](https://github.com/y0ngha/siglens/issues/1083)) ([8409083](https://github.com/y0ngha/siglens/commit/84090831af423672459eab7e5efa028591712b73))

## [0.108.2](https://github.com/y0ngha/siglens/compare/v0.108.1...v0.108.2) (2026-10-18)

### Bug Fixes

* AI 챗 공포·탐욕 — 단계 표시, 화면과 같은 그룹 이름, 과거 기록 전달 ([#1078](https://github.com/y0ngha/siglens/issues/1078)) ([dfa65aa](https://github.com/y0ngha/siglens/commit/dfa65aaf0c2c06f18912ba8184b8ec239799cff5))
* core 2.23.3 반영, 한국 종목 소유 보고 건수에 하루 일괄 보고 안내 ([#1079](https://github.com/y0ngha/siglens/issues/1079)) ([1aca90c](https://github.com/y0ngha/siglens/commit/1aca90c91b215fa94b59f104c17fd78bf41fd417))

## [0.108.1](https://github.com/y0ngha/siglens/compare/v0.108.0...v0.108.1) (2026-10-18)

### Bug Fixes

* 데이터보다 과장된 화면 용어 정리, 공포·탐욕 차트 x축 눈금 ([#1076](https://github.com/y0ngha/siglens/issues/1076)) ([9d479cd](https://github.com/y0ngha/siglens/commit/9d479cde153684c2aab89137495a3bb71f983b6d))
* 종목·공유 페이지 정적 렌더에서 호가표 판정이 Redis를 직접 부르던 문제 ([#1075](https://github.com/y0ngha/siglens/issues/1075)) ([903808e](https://github.com/y0ngha/siglens/commit/903808e8fb7e9ebe69b3fed477ac397feaeeaec6))
* core 2.23.2 반영 — 분석에 실제 실적일 전달, AI 챗 눌림 단서, 옵션 만기 칩 고정, 공포·탐욕 200일선 표시 ([#1077](https://github.com/y0ngha/siglens/issues/1077)) ([e60f8fe](https://github.com/y0ngha/siglens/commit/e60f8fe27149f6957cdc328e1a63fe2d711d8029))

# [0.108.0](https://github.com/y0ngha/siglens/compare/v0.107.3...v0.108.0) (2026-10-18)

### Bug Fixes

* '차트 작도' 팝오버를 다른 헤더 메뉴처럼 버튼 바로 아래로 ([#1067](https://github.com/y0ngha/siglens/issues/1067)) ([50de2b2](https://github.com/y0ngha/siglens/commit/50de2b2d533e6fd8141ea0685eee286615720b13))
* 공포·탐욕 차트를 최근 1년만 표시 ([#1072](https://github.com/y0ngha/siglens/issues/1072)) ([ea638ac](https://github.com/y0ngha/siglens/commit/ea638ac558b57dcc9e83140f5abbd348500c9be2))
* 서비스 velog([@siglens](https://github.com/siglens))를 Organization sameAs·푸터에 추가, 운영자 개인 velog 제거 ([#1069](https://github.com/y0ngha/siglens/issues/1069)) ([44250af](https://github.com/y0ngha/siglens/commit/44250af622999eb342c9e614e39324330ee463d3))
* 영어 페이지의 한국어 누수 — 이전 분석 본문, 관련 종목명, 챗 종목 버튼, 옵션 만기 칩 ([#1073](https://github.com/y0ngha/siglens/issues/1073)) ([7948574](https://github.com/y0ngha/siglens/commit/7948574298babb8347fbe53bf4b6b4ce699f6c2b))
* 지나간 목표선은 흐리게 '도달' 표기, 끝난 엘리어트 카운트 수평선 제거 ([#1066](https://github.com/y0ngha/siglens/issues/1066)) ([bcc45d7](https://github.com/y0ngha/siglens/commit/bcc45d78a8b91cc09bd9ec8498d4fb72da6c6f38))
* 차트·범례·옵션 체인 가격에 천 단위 구분자(원화·달러) ([#1068](https://github.com/y0ngha/siglens/issues/1068)) ([4c2231f](https://github.com/y0ngha/siglens/commit/4c2231f93dd09028ba37af25f48bac3b64056a28))
* 한국 종목 분석 가격을 호가 단위 정수로 표시, core 2.22.3 반영 ([#1065](https://github.com/y0ngha/siglens/issues/1065)) ([03122ab](https://github.com/y0ngha/siglens/commit/03122ab568ff12fe0d67dbb36a03c9f8fcbe66ac))
* AI 챗 옵션·RSI 문장 오류 — core 2.23.1 반영, 도구 결과에 rsiZone·센트 단위 프리미엄 ([#1074](https://github.com/y0ngha/siglens/issues/1074)) ([6fe06a1](https://github.com/y0ngha/siglens/commit/6fe06a1fab72fa9bb07440833a4b253b5a528b9f))

### Features

* 국내 ETF·ETN 호가표(etp) 반영 — core 2.23.0, 종목별 호가표 판정을 모든 분석 경로·표시에 공유 ([#1071](https://github.com/y0ngha/siglens/issues/1071)) ([f5149c2](https://github.com/y0ngha/siglens/commit/f5149c25e0eeeb543fa31b1621dc3b7136cd4885))

## [0.107.3](https://github.com/y0ngha/siglens/compare/v0.107.2...v0.107.3) (2026-10-17)

### Bug Fixes

* 수급 후속 — cusip-map FMP 페이싱, 공매도 수집 중 판정, FMP 일시 장애 스냅샷 단기 캐시, core 2.22.2 반영 ([#1064](https://github.com/y0ngha/siglens/issues/1064)) ([57f3107](https://github.com/y0ngha/siglens/commit/57f31079a8031a979315dc7f43f77ceab3debc04))

## [0.107.2](https://github.com/y0ngha/siglens/compare/v0.107.1...v0.107.2) (2026-10-16)

### Bug Fixes

* 일괄 upsert 중복 키 정리 — cusip-map 21000 장애(같은 CUSIP 두 종목) ([#1063](https://github.com/y0ngha/siglens/issues/1063)) ([af11fd8](https://github.com/y0ngha/siglens/commit/af11fd87cbea98c5dd737798b8dec57e9a7ed63b))

## [0.107.1](https://github.com/y0ngha/siglens/compare/v0.107.0...v0.107.1) (2026-10-16)

### Bug Fixes

* AWS RDS CA 번들 갱신에 맞춰 Dockerfile 체크섬 교체 ([#1062](https://github.com/y0ngha/siglens/issues/1062)) ([9d655bd](https://github.com/y0ngha/siglens/commit/9d655bd5c8261f16494405838e5bdaff344fb7cc))

# [0.107.0](https://github.com/y0ngha/siglens/compare/v0.106.0...v0.107.0) (2026-10-16)

### Bug Fixes

* 개발자 문서 가독성·SEO, 시간외 시세 표기, 차트 팝오버, 수급 탭 AI 우선 ([#1048](https://github.com/y0ngha/siglens/issues/1048)) ([5c7b509](https://github.com/y0ngha/siglens/commit/5c7b5091727a51101316462897e7ee164de31625))
* 모달 시트 열림 중 PWA 배너 탭 가로채기 수정 외 2건 ([#1033](https://github.com/y0ngha/siglens/issues/1033)) ([ed18128](https://github.com/y0ngha/siglens/commit/ed18128403996918ca4f496927a9480483ef5349))
* 실데이터 리허설 반영 — DART 공시 유형 필터·커서, 13F 백필 중 공시 수집, 13F 수집 중 표시, 한국 상장주식수(0051), FINRA 최신순, core 2.22.1 ([#1061](https://github.com/y0ngha/siglens/issues/1061)) ([dcdc2a5](https://github.com/y0ngha/siglens/commit/dcdc2a55a8bd7bfe9341d873844f0d1a4c066d40))
* 에이전트 종합 분석 결과에 수급·재무 요약 포함, 매수 판단 질문 수급 호출(core 2.21.1), 수급 화면 표기 다듬기 ([#1060](https://github.com/y0ngha/siglens/issues/1060)) ([55f1d97](https://github.com/y0ngha/siglens/commit/55f1d973e13d1cf1ffd00abc6e1e690656f68d94))
* 한글·영문 혼합 종목 질의 검색 및 0건 힌트 추가 ([#1032](https://github.com/y0ngha/siglens/issues/1032)) ([e19dfbb](https://github.com/y0ngha/siglens/commit/e19dfbb4d14fe3633a3def3126797ef6903d77c3))

### Features

* 개발자 API 문서 페이지와 OpenAPI 스펙 추가 ([#1043](https://github.com/y0ngha/siglens/issues/1043)) ([cebf3ed](https://github.com/y0ngha/siglens/commit/cebf3edcdb7b0da31adbf3f79e33520dbe9d7113))
* 공개 API 2단계 — BYOK 전용 AI 분석과 API 기본 모델 설정 ([#1038](https://github.com/y0ngha/siglens/issues/1038)) ([8bd9405](https://github.com/y0ngha/siglens/commit/8bd940598e20c8e99b3c7e8104f3f19ee6b5243c))
* 공개 API 출시 스위치(PUBLIC_API_ENABLED, 기본 꺼짐)로 개발자 페이지·API·계정 섹션 숨김 ([#1052](https://github.com/y0ngha/siglens/issues/1052)) ([2a25032](https://github.com/y0ngha/siglens/commit/2a2503265bfd5321dd39797cffc2d93dd4abb5ec)), closes [#1053](https://github.com/y0ngha/siglens/issues/1053)
* 공개 API get_chart_data — 주가와 보조지표를 한 번에 ([#1049](https://github.com/y0ngha/siglens/issues/1049)) ([e566e1d](https://github.com/y0ngha/siglens/commit/e566e1d174051c3f50bbd0ba4c0af58a95cc2f41))
* 공개 API를 core byok-only 키 정책으로 전환 (모든 모델 사용자 키 생성) ([#1045](https://github.com/y0ngha/siglens/issues/1045)) ([ab22c8b](https://github.com/y0ngha/siglens/commit/ab22c8ba87befb7330009e63d78158740653732c))
* 미국 수급 탭 확장 — 숏스퀴즈 점수·결제 불이행·Form 144·증자·희석 공시·13F 옵션·Reg SHO 배지 (core 2.19.0) ([1126693](https://github.com/y0ngha/siglens/commit/1126693085891b044761bb8acb994c464a2c6866))
* 미국 종목 차트에 프리·애프터마켓 봉 표시 ([#1044](https://github.com/y0ngha/siglens/issues/1044)) ([97df412](https://github.com/y0ngha/siglens/commit/97df41276f845a06664c1c73a99a185fc8d3f1d6))
* 미국 종목 프리마켓·애프터마켓 시세 표시 ([#1041](https://github.com/y0ngha/siglens/issues/1041)) ([e2ba7d5](https://github.com/y0ngha/siglens/commit/e2ba7d5ff14d58003aee9a902aa69fdf64eb4b86))
* 비회원용 메일 리포트 샘플 미리보기 추가 ([#1035](https://github.com/y0ngha/siglens/issues/1035)) ([ba26a7e](https://github.com/y0ngha/siglens/commit/ba26a7e9eb5a19b01817772ac2fe608f012585bd))
* 수급 탭 데이터 수집 중 안내(13F·FINRA 초기 적재 동안) ([#1054](https://github.com/y0ngha/siglens/issues/1054)) ([0b644c7](https://github.com/y0ngha/siglens/commit/0b644c7e390360b3195f2f46107775a12a581f02))
* 수급 탭·에이전트 도구·종합 분석 연동 ([#1047](https://github.com/y0ngha/siglens/issues/1047)) ([a883f62](https://github.com/y0ngha/siglens/commit/a883f62068cd0a3f6b978d1d24bd3a470089102a))
* 수급 확장 데이터 수집 — SEC FTD·Form 144·증자 공시·13F 옵션·Reg SHO 과열 목록 (마이그레이션 0049) ([#1055](https://github.com/y0ngha/siglens/issues/1055)) ([2cd11cc](https://github.com/y0ngha/siglens/commit/2cd11cc5482adffb1d19feb914f00486e04f6b0f))
* 수급(기관 13F·FINRA 공매도) 데이터 적재 파이프라인 ([#1046](https://github.com/y0ngha/siglens/issues/1046)) ([b52467b](https://github.com/y0ngha/siglens/commit/b52467ba371c50f8b5a1f930944e154af23da96c))
* 시그렌즈 공개 API 1단계 (API 키·Bearer 인증·rate limit) ([#1037](https://github.com/y0ngha/siglens/issues/1037)) ([c3fc36d](https://github.com/y0ngha/siglens/commit/c3fc36d37d2bc872958f050420326ad0d4691c2d))
* 차트 헤더 메뉴 재구성(보조지표 분리, 톱니바퀴=차트 설정), FMP 출처 표기 ([#1051](https://github.com/y0ngha/siglens/issues/1051)) ([47a2721](https://github.com/y0ngha/siglens/commit/47a2721b72bfaa7cb8388c51395400e73fbf09fd))
* 차트 화면 희석 위험 배지 — 최근 90일 ATM·공모 공시 ([#1059](https://github.com/y0ngha/siglens/issues/1059)) ([2fb8bf2](https://github.com/y0ngha/siglens/commit/2fb8bf2b474ac7935941fd43c174be1a65c47112))
* 한국 우선주·영문 단축코드 종목 수집 및 페이지 지원 ([#1039](https://github.com/y0ngha/siglens/issues/1039)) ([6dcb635](https://github.com/y0ngha/siglens/commit/6dcb635b6205235301d57e1d1c54624b395be3f2))
* 한국 종목 수급 탭 — DART 대량보유·임원 소유·거래계획, AI 해석·에이전트 도구 연동 (core 2.21.0, 마이그레이션 0050) ([#1058](https://github.com/y0ngha/siglens/issues/1058)) ([f0a972f](https://github.com/y0ngha/siglens/commit/f0a972f86e4d4330a980f147ef574826028370f0))
* API 기본 모델을 ModelListbox로, API 키 발급 전 BYOK 등록 안내 ([#1050](https://github.com/y0ngha/siglens/issues/1050)) ([adad9fe](https://github.com/y0ngha/siglens/commit/adad9fe9ecedd9d402b7f47dc5f937f1f8cf10b9))
* DART 지분공시 수집 — 대량보유·임원 소유보고·거래계획 크론과 클라이언트 ([8db9e7b](https://github.com/y0ngha/siglens/commit/8db9e7b5f0315b597da1d568d622d17c07c699f1))
* siglens-core 2.17.0 모델 7종 추가 및 구모델 교체 ([#1036](https://github.com/y0ngha/siglens/issues/1036)) ([5872e34](https://github.com/y0ngha/siglens/commit/5872e344973cbbad62529a13f5877e7931a8427c))

# [0.106.0](https://github.com/y0ngha/siglens/compare/v0.105.4...v0.106.0) (2026-10-11)

### Features

* 관심종목 네비게이션과 /watchlist 페이지 추가 ([#1030](https://github.com/y0ngha/siglens/issues/1030)) ([caed967](https://github.com/y0ngha/siglens/commit/caed96788015d75f44b62bd7b1d7b6f9a5be1cef))
* 메일 리포트 종목 개별 제외 ([#1031](https://github.com/y0ngha/siglens/issues/1031)) ([2a692a2](https://github.com/y0ngha/siglens/commit/2a692a28e7e6170d5ca0301094d5516e085b640a))

## [0.105.4](https://github.com/y0ngha/siglens/compare/v0.105.3...v0.105.4) (2026-10-11)

## [0.105.3](https://github.com/y0ngha/siglens/compare/v0.105.2...v0.105.3) (2026-10-11)

### Bug Fixes

* 장외 시세가 마감 직후 값으로 다음 개장까지 굳지 않게 하고, 늦게 반영된 액면분할을 하루 안에 바로잡는다 ([#1029](https://github.com/y0ngha/siglens/issues/1029)) ([ef8eeb5](https://github.com/y0ngha/siglens/commit/ef8eeb5840bf2de9c951dca7da78e24dbdb990cd))

## [0.105.2](https://github.com/y0ngha/siglens/compare/v0.105.1...v0.105.2) (2026-10-11)

### Bug Fixes

* 공포·탐욕 지수 캐시 키에 마감일을 넣어 재요청을 줄인다 ([#1024](https://github.com/y0ngha/siglens/issues/1024)) ([d50bb4f](https://github.com/y0ngha/siglens/commit/d50bb4fed5a18b6db282568134e55dd8e9692dbb))
* 구버전 엔진에서 compact 통화 표기가 달라 하이드레이션이 깨지던 문제를 고친다 ([#1019](https://github.com/y0ngha/siglens/issues/1019)) ([f8d77f2](https://github.com/y0ngha/siglens/commit/f8d77f2130b53665b974b29c2c16ac214cb1a754))
* 봉 히스토리를 고정 창으로 받아 캐시 적중시킨다 ([#1021](https://github.com/y0ngha/siglens/issues/1021)) ([b67bb72](https://github.com/y0ngha/siglens/commit/b67bb724e33564fb849fab0baa9e7eb6b8f2e5f1))
* 시세와 오늘 봉을 FMP quote 한 번으로 받아 같은 종목의 중복 호출을 없앤다 ([#1025](https://github.com/y0ngha/siglens/issues/1025)) ([a8272c7](https://github.com/y0ngha/siglens/commit/a8272c7d046e4b1ec17172b6ff7f5dfe6f24f635))
* 점 표기 종목의 실적이 매번 다시 조회되던 문제를 고치고 다음 실적 일정 조회를 캐싱한다 ([#1026](https://github.com/y0ngha/siglens/issues/1026)) ([e38ba6e](https://github.com/y0ngha/siglens/commit/e38ba6ecd9dc1a2b714359abc712910273e83410))
* 펀더멘털 탭 FMP 중복 호출을 재무제표 캐시로 제거 ([#1020](https://github.com/y0ngha/siglens/issues/1020)) ([dca6073](https://github.com/y0ngha/siglens/commit/dca607369ca8f89dabafab57a666ab329bc96dd7))
* FMP 펀더멘털 쌍 호출 결과를 두 캐시 키에 함께 저장 ([#1023](https://github.com/y0ngha/siglens/issues/1023)) ([464bd50](https://github.com/y0ngha/siglens/commit/464bd50d8ab069a74fddce566f0dc1d9a3e2c285))
* Gemini 호출에서 sampling 파라미터를 빼고 gemini-3.7-flash 선택값을 3.8로 옮긴다 ([#1022](https://github.com/y0ngha/siglens/issues/1022)) ([530563f](https://github.com/y0ngha/siglens/commit/530563f8bb1e71a968b70b9749b6323ed31f6f94))

### Performance Improvements

* 일봉 히스토리를 세션마다 5년치 통째로 받지 않고 새 봉만 이어 받는다 ([#1027](https://github.com/y0ngha/siglens/issues/1027)) ([6265ad1](https://github.com/y0ngha/siglens/commit/6265ad1ea4d4f0c9dd63bad2e9795db49a3b4188)), closes [#1025](https://github.com/y0ngha/siglens/issues/1025)

## [0.105.1](https://github.com/y0ngha/siglens/compare/v0.105.0...v0.105.1) (2026-10-10)

# [0.105.0](https://github.com/y0ngha/siglens/compare/v0.104.0...v0.105.0) (2026-10-10)

### Bug Fixes

* 가이드 감사 반영과 개인정보처리방침 v9를 v8로 병합 ([#1016](https://github.com/y0ngha/siglens/issues/1016)) ([e708eb3](https://github.com/y0ngha/siglens/commit/e708eb3f884d38d1db14c6dbaa06a5b306a973ad))
* 브랜드 표기를 로케일별로 통일한다(시그렌즈/SIGLENS) ([#1017](https://github.com/y0ngha/siglens/issues/1017)) ([3727334](https://github.com/y0ngha/siglens/commit/3727334e5f1d0bc54de9042d7bed8b141198a0a0))

### Features

* 비회원 하루 첫 종목 전체 공개 미터와 개인정보처리방침 v9를 추가한다 ([#1014](https://github.com/y0ngha/siglens/issues/1014)) ([e5e4cd5](https://github.com/y0ngha/siglens/commit/e5e4cd5b591b2f3796d57876b89d21f5cdb62415))
* 패턴·캔들·지표·전략 차트 가이드를 추가한다 ([#1015](https://github.com/y0ngha/siglens/issues/1015)) ([9c4029d](https://github.com/y0ngha/siglens/commit/9c4029dac2a611051742571b313b7a3199ede994))

# [0.104.0](https://github.com/y0ngha/siglens/compare/v0.103.0...v0.104.0) (2026-10-09)

### Bug Fixes

* 구형 브라우저(Chrome 109·iOS 15)에 없는 배열·문자열 메서드를 폴리필해 클라이언트 오류를 없앤다 ([#1009](https://github.com/y0ngha/siglens/issues/1009)) ([a4f7920](https://github.com/y0ngha/siglens/commit/a4f7920f75cb5d7c19870deb4490abcf8991a3b5)), closes [TOOLCHAIN.md#TC-36](https://github.com/TOOLCHAIN.md/issues/TC-36)
* 병합 후 실측에서 나온 퍼널·관심종목·메일 문구 결함을 고친다 ([#1012](https://github.com/y0ngha/siglens/issues/1012)) ([ae71590](https://github.com/y0ngha/siglens/commit/ae71590391355230ec9d82fdf7293fdedd5813c2))
* 티커 이름 재대조가 첫 누적분에 가드가 걸려 매일 건너뛰던 문제를 고치고 옛 korean:tickers 정리 코드를 제거한다 ([#1006](https://github.com/y0ngha/siglens/issues/1006)) ([e134767](https://github.com/y0ngha/siglens/commit/e134767b42166d70339ed6555a4b04cae6a1edc7))
* FMP 응답을 Redis 아래 Next 데이터 캐시에 겹쳐 두지 않아 경제 캘린더 발표값이 늦게 들어오던 문제를 고친다 ([#1005](https://github.com/y0ngha/siglens/issues/1005)) ([204dc7f](https://github.com/y0ngha/siglens/commit/204dc7f09fa3850acb1e2975356279fbc2b1957e))

### Features

* 가입 퍼널 이벤트를 자체 테이블로 측정한다 ([#1008](https://github.com/y0ngha/siglens/issues/1008)) ([5d78441](https://github.com/y0ngha/siglens/commit/5d784417d724079ec34a962fcb7a106bfa6fe8aa))
* 관심종목과 홈 온보딩, 내 종목 페이지 비회원 개방 ([#1010](https://github.com/y0ngha/siglens/issues/1010)) ([beeedc7](https://github.com/y0ngha/siglens/commit/beeedc73c2895d1ecf9534ac005bc01d04790a5c))
* 메일 리포트에 관심종목과 신호 요약을 싣는다 ([#1011](https://github.com/y0ngha/siglens/issues/1011)) ([06f05a2](https://github.com/y0ngha/siglens/commit/06f05a2544407bdd7e375f584ca1c593a310ed38))

# [0.103.0](https://github.com/y0ngha/siglens/compare/v0.102.1...v0.103.0) (2026-10-08)

### Bug Fixes

* 긴 분석의 쉽게보기 글이 출력 상한에서 잘리지 않게 한다 ([#994](https://github.com/y0ngha/siglens/issues/994)) ([f4b9c8e](https://github.com/y0ngha/siglens/commit/f4b9c8e371cabe5a5a9ca677b2d99533c07b9072))
* 엘리엇 카드가 목표가 공백을 처리 과정이 아니라 다음으로 볼 가격으로 채우게 한다 ([#1003](https://github.com/y0ngha/siglens/issues/1003)) ([8b4adf8](https://github.com/y0ngha/siglens/commit/8b4adf8a62721e71a5757aee1287463c71170d83))

### Features

* 메일 리포트를 알리는 비회원·회원 넛지와 메일 리포트 설정 페이지를 추가한다 ([#1002](https://github.com/y0ngha/siglens/issues/1002)) ([172193a](https://github.com/y0ngha/siglens/commit/172193a4bed767eb4b394eb8ce223df5c0d56956)), closes [#999](https://github.com/y0ngha/siglens/issues/999) [y0ngha/siglens#999](https://github.com/y0ngha/siglens/issues/999) [account#email-report](https://github.com/account/issues/email-report)
* 티커 재할당 시 한글명을 다시 번역하고 korean:tickers Redis 사본을 없앤다 ([#995](https://github.com/y0ngha/siglens/issues/995)) ([95a8875](https://github.com/y0ngha/siglens/commit/95a8875004113970e6870ff7e4b52188b66def14))
* 회원 정기 메일 리포트(일봉 차트·쉽게보기·뉴스·옵션)와 수신 설정·수신거부를 추가한다 ([#1000](https://github.com/y0ngha/siglens/issues/1000)) ([471e42a](https://github.com/y0ngha/siglens/commit/471e42a2ffa78e6a7d9e58cd00fa12cd18e613c4)), closes [#999](https://github.com/y0ngha/siglens/issues/999) [y0ngha/siglens#999](https://github.com/y0ngha/siglens/issues/999)
* siglens-core 2.14.1로 올리고 패턴 스킬 문서를 새 작도 자격 규칙에 맞춘다 ([#997](https://github.com/y0ngha/siglens/issues/997)) ([b1895a1](https://github.com/y0ngha/siglens/commit/b1895a1dfd55b44e3d99c7b689fd758b2fe2bbf0))
* siglens-core 2.15.0로 올리고 패턴 스킬·쉽게보기 호출 마감을 후속 정리한다 ([#1001](https://github.com/y0ngha/siglens/issues/1001)) ([1b2b723](https://github.com/y0ngha/siglens/commit/1b2b723e309783b98588818c1dcc38055d000246))

## [0.102.1](https://github.com/y0ngha/siglens/compare/v0.102.0...v0.102.1) (2026-10-07)

### Bug Fixes

* 봉 조회가 실패한 공포·탐욕 탭이 서버 렌더에서 500이 나지 않게 한다 ([#992](https://github.com/y0ngha/siglens/issues/992)) ([a6d39d8](https://github.com/y0ngha/siglens/commit/a6d39d81eeb3661e1ee0452fab9efcc9c2d9d864))

# [0.102.0](https://github.com/y0ngha/siglens/compare/v0.101.1...v0.102.0) (2026-10-06)

### Bug Fixes

* 브랜드 표기 통일 및 차트 UX 개선 ([#987](https://github.com/y0ngha/siglens/issues/987)) ([4225219](https://github.com/y0ngha/siglens/commit/42252190428bb710ade5ae5e47b0eb67488eca52))
* 세션이 만료된 탭의 서버 액션이 로그인 리다이렉트로 페이지를 새로고침시키지 않게 한다 ([#986](https://github.com/y0ngha/siglens/issues/986)) ([1cc35a9](https://github.com/y0ngha/siglens/commit/1cc35a98fa672d311a7a1621cc20b3af5811b010))
* 쉬운 설명 생성의 중복·재과금·장시간 대기를 막는다 ([#980](https://github.com/y0ngha/siglens/issues/980)) ([e11db0f](https://github.com/y0ngha/siglens/commit/e11db0f4358edd8771233adcf24865106f891c45))
* 장중 시세 변동으로 AI 생성 캐시 키가 갈리는 비용 누수를 막는다 ([#971](https://github.com/y0ngha/siglens/issues/971)) ([56a4199](https://github.com/y0ngha/siglens/commit/56a4199257c116e65a1c21a53606ef4300ae76fc))
* AI 분석 생성 남용을 막는 한도와 뉴스·지표·클라이언트 오류 경로 보호를 추가한다 ([#982](https://github.com/y0ngha/siglens/issues/982)) ([8b5ebce](https://github.com/y0ngha/siglens/commit/8b5ebce31757ce681279a9fbdd52a74ea6cd766d))
* **seo:** 차단·404 경로의 메타데이터와 시맨틱 마크업을 페이지 실제와 맞춘다 ([#976](https://github.com/y0ngha/siglens/issues/976)) ([b5357a1](https://github.com/y0ngha/siglens/commit/b5357a135ec89137563589cfe43973d5e72bd39c))

### Features

* 검증된 검색엔진 크롤러는 AI 분석 생성 한도에서 제외한다 ([#989](https://github.com/y0ngha/siglens/issues/989)) ([853874d](https://github.com/y0ngha/siglens/commit/853874d6ab5098ad0e5308fbe13583f4aebbff71))

### Performance Improvements

* 렌더 경로의 외부 호출 대기를 줄이고 캐시 키를 공유한다 ([#981](https://github.com/y0ngha/siglens/issues/981)) ([3abf9a4](https://github.com/y0ngha/siglens/commit/3abf9a4c2a2e10e2341e0efee397ee4a02408215))
* 배포마다 CDN·데이터 캐시를 통째로 비우지 않는다 ([#979](https://github.com/y0ngha/siglens/issues/979)) ([46fbe6d](https://github.com/y0ngha/siglens/commit/46fbe6d6b25d3d3d8c5262a78ae9ac2e59ace53d))
* 봉·옵션·섹터 시그널·공지 데이터 캐시의 반복 쓰기와 재조회를 줄인다 ([#975](https://github.com/y0ngha/siglens/issues/975)) ([e346625](https://github.com/y0ngha/siglens/commit/e346625c499aa2af9bc9e683206aa9884a6d509a))
* 전역 셸의 서비스워커·폰트·PWA 배너·링크 리렌더를 정리한다 ([#974](https://github.com/y0ngha/siglens/issues/974)) ([eb259ef](https://github.com/y0ngha/siglens/commit/eb259efdf43b105ab10728c8ac1f8a9a3f880794))
* 종목 탭의 ISR 주기가 짧은 캐시 읽기에 끌려 내려가지 않게 한다 ([#973](https://github.com/y0ngha/siglens/issues/973)) ([807b158](https://github.com/y0ngha/siglens/commit/807b158d68c7c1edb618ddf767bfb2fb04a8cd25))
* 종목 페이지 클라이언트의 폴링·페이로드·하이드레이션 비용을 줄인다 ([#984](https://github.com/y0ngha/siglens/issues/984)) ([c374758](https://github.com/y0ngha/siglens/commit/c374758a78ff48f69a658e72fd2a082d106b2569))
* 차트 탭 전용 i18n 메시지를 종목 레이아웃 페이로드에서 분리한다 ([#990](https://github.com/y0ngha/siglens/issues/990)) ([709a792](https://github.com/y0ngha/siglens/commit/709a792b1db85c53b89bd411ba43e2a12fd4adc3))
* 차트·공포탐욕·섹터 패널을 서버에서 렌더하고 레이아웃 이동을 줄인다 ([#988](https://github.com/y0ngha/siglens/issues/988)) ([35dcf68](https://github.com/y0ngha/siglens/commit/35dcf68fe2a8691dff46b8fb679c0ca26aac7ec2))
* **ai:** 채팅 첫 로드에서 core·마크다운·드로어를 빼고 스트리밍 렌더를 줄인다 ([#978](https://github.com/y0ngha/siglens/issues/978)) ([1b6c89f](https://github.com/y0ngha/siglens/commit/1b6c89fddb37db4f822cc3c00540c36da394eedf)), closes [#17](https://github.com/y0ngha/siglens/issues/17)
* ISR 캐시 핸들러의 태그 무효화를 SWR로 바꾸고 응답 경로에서 S3 대기를 뺀다 ([#972](https://github.com/y0ngha/siglens/issues/972)) ([b0a339c](https://github.com/y0ngha/siglens/commit/b0a339cf7cc461c0e11c81689a129e664239e33b))

## [0.101.1](https://github.com/y0ngha/siglens/compare/v0.101.0...v0.101.1) (2026-10-06)

### Bug Fixes

* 장중 한국 종목 페이지의 "최근 종가"가 두 세션 전 값으로 나오던 문제를 고친다 ([#970](https://github.com/y0ngha/siglens/issues/970)) ([930d113](https://github.com/y0ngha/siglens/commit/930d113eb01f13a83818be2e5c253c2ca7346167))
* **seo:** 크립토 스냅샷 기준일 판정이 자정 직후 완료 일봉을 stale로 보지 않게 한다 ([#969](https://github.com/y0ngha/siglens/issues/969)) ([3d882a4](https://github.com/y0ngha/siglens/commit/3d882a40a2a1bf9f5b7181645c475344c4475ca8))

# [0.101.0](https://github.com/y0ngha/siglens/compare/v0.100.0...v0.101.0) (2026-10-06)

### Bug Fixes

* 시장 이벤트 조회 창을 UTC 일 단위로 고정하고 core 2.13.1을 반영해 분석 캐시 키를 안정시킨다 ([#968](https://github.com/y0ngha/siglens/issues/968)) ([01cb95b](https://github.com/y0ngha/siglens/commit/01cb95beade333e46fb71128bf6209d1f4eee007)), closes [#260](https://github.com/y0ngha/siglens/issues/260)
* 현행 개인정보처리방침·이용약관 본문의 조사 표기 오타를 바로잡는다 ([#965](https://github.com/y0ngha/siglens/issues/965)) ([693d54b](https://github.com/y0ngha/siglens/commit/693d54b410ad7f89d62e796fb9f76e4871b10beb)), closes [#964](https://github.com/y0ngha/siglens/issues/964)
* SiglensAI 채팅의 "최신 메시지로 이동" 버튼이 스트리밍 중엔 계속 따라가고 포커스를 잃지 않게 한다 ([#966](https://github.com/y0ngha/siglens/issues/966)) ([11f74fd](https://github.com/y0ngha/siglens/commit/11f74fd5a235bbb22601782c688c96aaafd51168))

### Features

* 미국 장 마감 뒤 인기 종목의 옵션 직전 정규장 스냅샷을 미리 확보한다 ([#967](https://github.com/y0ngha/siglens/issues/967)) ([e3badd4](https://github.com/y0ngha/siglens/commit/e3badd43cb47ebaf673e4fc3aba4e84e2000a1cf))

# [0.100.0](https://github.com/y0ngha/siglens/compare/v0.99.0...v0.100.0) (2026-10-06)

### Bug Fixes

* 404·약관·SiglensAI·스킬 쇼케이스 등 전역 UX 개선 ([#961](https://github.com/y0ngha/siglens/issues/961)) ([5e27f90](https://github.com/y0ngha/siglens/commit/5e27f903dc4defbaa132609f67e1c48307b7b808))
* 루트 404 제목·광고 랜딩 리다이렉트가 e2e에서 깨지는 문제를 고친다 ([#964](https://github.com/y0ngha/siglens/issues/964)) ([9fefb6c](https://github.com/y0ngha/siglens/commit/9fefb6caedd36f2943f9d75c8ad71501ed6fb40e)), closes [#961](https://github.com/y0ngha/siglens/issues/961)
* 시장·경제·뉴스·백테스트 허브 UX 개선 ([#959](https://github.com/y0ngha/siglens/issues/959)) ([040ee46](https://github.com/y0ngha/siglens/commit/040ee466192728259b13aa72c60b5cb95c3cc808))
* 종목 탭 문구·데이터 UX 개선(공포탐욕·옵션·스킬 수·지연 안내) ([#962](https://github.com/y0ngha/siglens/issues/962)) ([7c78500](https://github.com/y0ngha/siglens/commit/7c78500b7e802af0a4d4dc06857a9163b4b62ee6))
* 종목 페이지 레이아웃 UX 개선 ([#956](https://github.com/y0ngha/siglens/issues/956)) ([325f54a](https://github.com/y0ngha/siglens/commit/325f54a954f4123eaf7ea363008c363eb1e65699))
* **seo:** 검색 결과 문구·구조화 데이터·RSS를 페이지 실제와 맞춘다 ([#955](https://github.com/y0ngha/siglens/issues/955)) ([7ef8a73](https://github.com/y0ngha/siglens/commit/7ef8a731399809be5a1fe0695d08ff7841672c40))
* **seo:** 스냅샷 기준일을 데이터 기준으로 바로잡고, IndexNow 제출을 큐로 보강한다 ([#954](https://github.com/y0ngha/siglens/issues/954)) ([2ece952](https://github.com/y0ngha/siglens/commit/2ece952ba7c843cffd45d35ce3a89feed45f9911))
* **seo:** 일시 장애가 noindex로 굳지 않게 하고, 산문 없는 종목 탭은 색인하지 않는다 ([#958](https://github.com/y0ngha/siglens/issues/958)) ([b6e0a25](https://github.com/y0ngha/siglens/commit/b6e0a2587c7112a00a10307792f1da13db3b7412))
* **seo:** 크롤 경로를 색인 페이지 쪽으로 모으고, 종목 탭을 숨김 청크 없이 렌더한다 ([#957](https://github.com/y0ngha/siglens/issues/957)) ([c715f08](https://github.com/y0ngha/siglens/commit/c715f08b5349607c8421717b55cf00e1978f24c1))
* siglens-core 2.12.0 — 분석 캐시가 종목의 시장 세션 마감에 맞춰 만료되도록 session을 넘긴다 ([#960](https://github.com/y0ngha/siglens/issues/960)) ([95d8a28](https://github.com/y0ngha/siglens/commit/95d8a28b89e29c7026ecd64b148f00a32f04c854))

### Features

* 브리핑 생성 시각·쉬운 설명 기준 시각·후속 질문 칩(core 2.13.0 반영) ([#963](https://github.com/y0ngha/siglens/issues/963)) ([a5e65d6](https://github.com/y0ngha/siglens/commit/a5e65d6ceb448b305379f1c51a94f49ff122c7c7))

# [0.99.0](https://github.com/y0ngha/siglens/compare/v0.98.0...v0.99.0) (2026-10-05)

### Bug Fixes

* 대기 버튼을 "AI 분석 시작"으로 바꾸고, 게이트가 닫힌 차트의 가짜 진행 화면을 없앤다 ([#950](https://github.com/y0ngha/siglens/issues/950)) ([93c9f20](https://github.com/y0ngha/siglens/commit/93c9f2011db9805c2384d0c8fe924ddf88705672))
* 종목 페이지 섹션 간격 정렬 ([#952](https://github.com/y0ngha/siglens/issues/952)) ([04cadce](https://github.com/y0ngha/siglens/commit/04cadce4c6584415fee3ec8a9077982e86867ff8))
* **seo:** noindex 공포탐욕 페이지가 차트 탭과 같은 title을 쓰지 않게 한다 ([#949](https://github.com/y0ngha/siglens/issues/949)) ([8b855c4](https://github.com/y0ngha/siglens/commit/8b855c40a3783d3f89968e9ca71ac26dbcb4b496))

### Features

* 종목 공포·탐욕 페이지의 극단 구간 표를 진입 이후 수익률 대신 머문 기록으로 바꾼다 ([#953](https://github.com/y0ngha/siglens/issues/953)) ([978104c](https://github.com/y0ngha/siglens/commit/978104c3431fb47098d7f643571cda812039ded6))
* 종목·시장 공포·탐욕 지수를 최근 5년 일봉으로 계산한다 ([#951](https://github.com/y0ngha/siglens/issues/951)) ([3b0ab1c](https://github.com/y0ngha/siglens/commit/3b0ab1cf1877ca4d442849bfe0e908ee1642c4db)), closes [254/#255](https://github.com/y0ngha/siglens/issues/255)

# [0.98.0](https://github.com/y0ngha/siglens/compare/v0.97.0...v0.98.0) (2026-10-04)

### Bug Fixes

* /market/kr 서버 하이드레이션 스코프 시드 누락으로 인한 CLS 개선 ([#944](https://github.com/y0ngha/siglens/issues/944)) ([7bc3d26](https://github.com/y0ngha/siglens/commit/7bc3d26e0d302d39cd4eee80a28547af267f7433))
* 허브·소개 페이지의 검색 미리보기 지시를 되살리고, AI 글 출처 고지에 자동 검사 내용을 밝힌다 ([#940](https://github.com/y0ngha/siglens/issues/940)) ([fda48b1](https://github.com/y0ngha/siglens/commit/fda48b10a26d8ceca013a9b863e9f25f145c84cf))
* 헤더와 정책 페이지 CLS 개선 ([#942](https://github.com/y0ngha/siglens/issues/942)) ([252b36a](https://github.com/y0ngha/siglens/commit/252b36a5ba8722b44e3e8329b83f47c0d049f113))

### Features

* 라우트 펜딩 skeleton을 모든 라우트로 확장 ([#943](https://github.com/y0ngha/siglens/issues/943)) ([93198c2](https://github.com/y0ngha/siglens/commit/93198c2cec6e13b2ca48f559b1d1e2d1e993dc76))
* 종목 공포·탐욕 페이지에 구간 전환 기록·극단 구간 사후 집계·시장 대비 차이를 보인다 ([#948](https://github.com/y0ngha/siglens/issues/948)) ([114ce5a](https://github.com/y0ngha/siglens/commit/114ce5a917a631e25d49940328cd0c6f98f9a4ba))
* **seo:** 한국 브랜드명 "시그렌즈" SEO 최적화 ([#939](https://github.com/y0ngha/siglens/issues/939)) ([97c7d28](https://github.com/y0ngha/siglens/commit/97c7d286451e34075e879cba0c0f4f6edadd4661))

### Performance Improvements

* 서버 요청 중복 제거 ([#946](https://github.com/y0ngha/siglens/issues/946)) ([a8490f5](https://github.com/y0ngha/siglens/commit/a8490f5a22da10cb3be6b04e4ec1505f906e28e3))
* 심볼 페이지 하이드레이션 Server Actions 순서 최적화 ([#945](https://github.com/y0ngha/siglens/issues/945)) ([7da1d47](https://github.com/y0ngha/siglens/commit/7da1d47d686abaef768b7f63f5ab76a3a0b03165))
* 초기 로드 JS 감량으로 페이지 성능 개선 ([#947](https://github.com/y0ngha/siglens/issues/947)) ([f5954f5](https://github.com/y0ngha/siglens/commit/f5954f5c0c48994deb07abda44c8d5cbe0bd22f1))
* **ai:** 큐레이션 밖 종목의 AI 분석 생성을 첫 신뢰 입력 뒤로 미룬다 ([#941](https://github.com/y0ngha/siglens/issues/941)) ([6330b5c](https://github.com/y0ngha/siglens/commit/6330b5c3b09c4a172fb8747b6bb9dbc83309ebef))

# [0.97.0](https://github.com/y0ngha/siglens/compare/v0.96.3...v0.97.0) (2026-10-04)

### Bug Fixes

* **analysis-plain:** 쉬운 설명 프롬프트의 예시 문장 누출과 조언 문구를 막는다 ([#932](https://github.com/y0ngha/siglens/issues/932)) ([a0fdd77](https://github.com/y0ngha/siglens/commit/a0fdd7769f0131dbfa0cb9e78e616bd3fb72537c))
* **seo:** 크롤러가 읽는 신호를 페이지 실제와 맞춘다 — sameAs·뉴스 JSON-LD·공포탐욕 색인·description·sitemap lastmod·예열 범위 ([#933](https://github.com/y0ngha/siglens/issues/933)) ([629506b](https://github.com/y0ngha/siglens/commit/629506b5712269889c2b51a34bb647062f8ff37c))

### Features

* **seo:** 분석 방법 페이지(/methodology)와 AI 분석 출처 고지, 푸터 X 링크 ([#935](https://github.com/y0ngha/siglens/issues/935)) ([b2c384f](https://github.com/y0ngha/siglens/commit/b2c384fc9711134a8e765d1e8d863cd459d877ad))
* **seo:** 프리웜이 바뀐 색인 URL을 IndexNow로 알리고, 허브 브리핑 RSS(/rss.xml)를 연다 ([#934](https://github.com/y0ngha/siglens/issues/934)) ([4cdf6ff](https://github.com/y0ngha/siglens/commit/4cdf6ff7c11784ea38d1982cc02e208400dae75d))

### Performance Improvements

* ISR FETCH in-memory cache 크기 조정 기본값 ([#930](https://github.com/y0ngha/siglens/issues/930)) ([d7e4ee6](https://github.com/y0ngha/siglens/commit/d7e4ee627bee43f8f25ad0d02f0613487ce97c21))
* plain-language 재분석 비용 절감 ([#931](https://github.com/y0ngha/siglens/issues/931)) ([60a6182](https://github.com/y0ngha/siglens/commit/60a6182c6ebef62c3ec871eb71c199370181291b))

## [0.96.3](https://github.com/y0ngha/siglens/compare/v0.96.2...v0.96.3) (2026-10-04)

## [0.96.2](https://github.com/y0ngha/siglens/compare/v0.96.1...v0.96.2) (2026-10-03)

### Performance Improvements

* **cache:** bars:eodhist TTL을 7일 고정에서 다음 세션 롤까지로 — 넘어간 날짜 키가 쌓이지 않게 ([#926](https://github.com/y0ngha/siglens/issues/926)) ([fb55002](https://github.com/y0ngha/siglens/commit/fb550029c08be3152e641c40f34979c6b28bbaa1))

## [0.96.1](https://github.com/y0ngha/siglens/compare/v0.96.0...v0.96.1) (2026-10-03)

### Bug Fixes

* v0.96.0 ISR 재생성 500 — 약관 DB 조회를 캐시 안으로, SSR miss 표시를 전역 fetch 밖으로 ([#925](https://github.com/y0ngha/siglens/issues/925)) ([6871986](https://github.com/y0ngha/siglens/commit/68719867f46014388ff87bdc4626525584fbd78a)), closes [#920](https://github.com/y0ngha/siglens/issues/920)

# [0.96.0](https://github.com/y0ngha/siglens/compare/v0.95.1...v0.96.0) (2026-10-03)

### Bug Fixes

* getBarsIndicators 도구에서 confluence.entryRuleMet/exitRuleMet 필드 제거 ([#913](https://github.com/y0ngha/siglens/issues/913)) ([ea3ce38](https://github.com/y0ngha/siglens/commit/ea3ce38b479b478bd121b751cebc7234c959a879))

### Features

* **analysis-plain:** 쉬운 설명 결과를 DB 테이블에 영구 저장 ([#916](https://github.com/y0ngha/siglens/issues/916)) ([818c1d7](https://github.com/y0ngha/siglens/commit/818c1d7729078eefbc0a8370aeee67e3bdea0fa0))

### Performance Improvements

* **build:** 배포 빌드가 DB 없이 돌게 ([#920](https://github.com/y0ngha/siglens/issues/920)) ([6dd2f75](https://github.com/y0ngha/siglens/commit/6dd2f7599ba73e1556571e8c8598f893ce6e8a98))
* **cache:** getOrSetCache 값을 zstd로 압축해 Redis 저장량을 1/3로 ([#918](https://github.com/y0ngha/siglens/issues/918)) ([79e375b](https://github.com/y0ngha/siglens/commit/79e375b21d20763545469e14621853946ab08aaa))
* **ticker:** asset-info를 DB에서 먼저 읽고 Redis 1년 캐시 계층 제거 ([#915](https://github.com/y0ngha/siglens/issues/915)) ([bf75118](https://github.com/y0ngha/siglens/commit/bf75118eefa79f6a2ff6e5a810f3a49e063c3d45))
* **ticker:** FMP 크립토 목록을 인스턴스 메모리에 1시간 캐시 ([#914](https://github.com/y0ngha/siglens/issues/914)) ([fa991e2](https://github.com/y0ngha/siglens/commit/fa991e236c665154198285ca9bbe3a49bcf557f5))

## [0.95.1](https://github.com/y0ngha/siglens/compare/v0.95.0...v0.95.1) (2026-10-02)

### Bug Fixes

* **skills:** 갭·이동평균선 대순환 스킬이 core가 계산한 줄을 인용하도록 ([#910](https://github.com/y0ngha/siglens/issues/910)) ([34454a4](https://github.com/y0ngha/siglens/commit/34454a4ff63bbe40a760dbc8ceb5f7db58d99e20))

# [0.95.0](https://github.com/y0ngha/siglens/compare/v0.94.1...v0.95.0) (2026-10-02)

### Features

* **chart:** 무효화·목표가 수평선 라벨 + 패턴별 색 — core 2.7.0 ([#908](https://github.com/y0ngha/siglens/issues/908)) ([46604cb](https://github.com/y0ngha/siglens/commit/46604cbc8408a5d6f5c45df965ecbcf187944cd0))

## [0.94.1](https://github.com/y0ngha/siglens/compare/v0.94.0...v0.94.1) (2026-10-02)

### Bug Fixes

* **build:** 빌드 중 FMP 429로 배포가 실패하지 않게 — 빌드 시 즉시 실패·차단기·FMP_AT_BUILD 스위치·빈 페이지 60초 재생성 ([#907](https://github.com/y0ngha/siglens/issues/907)) ([0075194](https://github.com/y0ngha/siglens/commit/00751942dfb0069123300da91aa78c1be445c733))

# [0.94.0](https://github.com/y0ngha/siglens/compare/v0.93.3...v0.94.0) (2026-10-02)

### Features

* **elliott:** 삼각형·다이아고날 작도 + 계산된 무효화·목표가 인용 — core 2.6.0 ([#906](https://github.com/y0ngha/siglens/issues/906)) ([7016af7](https://github.com/y0ngha/siglens/commit/7016af77009a6f91ccd1984929e687a46bb1b9ce))

### Performance Improvements

* **prewarm:** tick당 종목 수 6 → 12 — 야간 창 안에 회전 완료 ([#905](https://github.com/y0ngha/siglens/issues/905)) ([6a814fb](https://github.com/y0ngha/siglens/commit/6a814fbf6a9efa49782a739368d8225b87c47ded))

## [0.93.3](https://github.com/y0ngha/siglens/compare/v0.93.2...v0.93.3) (2026-10-01)

### Bug Fixes

* **chart:** 카드 없는 전략 종류 작도를 종류 이름 항목으로 표시 — core 2.5.0 ([#904](https://github.com/y0ngha/siglens/issues/904)) ([65372ee](https://github.com/y0ngha/siglens/commit/65372eeb4d35e0353edc96d2870ee38eb9372c2d))

## [0.93.2](https://github.com/y0ngha/siglens/compare/v0.93.1...v0.93.2) (2026-10-01)

### Bug Fixes

* **chart:** 전략 카드는 자기 종류 작도만 — core 2.3.1 + 전략 스킬 overlay_kind ([#903](https://github.com/y0ngha/siglens/issues/903)) ([67adf8e](https://github.com/y0ngha/siglens/commit/67adf8e3bcb159839a184e6850b3307261884e63))
* **share:** 공유 OG 방향 라벨 번역 + 로케일별 OG 폰트(ja/zh Noto Sans) ([#902](https://github.com/y0ngha/siglens/issues/902)) ([a781bbb](https://github.com/y0ngha/siglens/commit/a781bbb2176b39c6c5b9ce2f69c6ab2af21fa424))

## [0.93.1](https://github.com/y0ngha/siglens/compare/v0.93.0...v0.93.1) (2026-10-01)

### Bug Fixes

* **news:** 빠른 피드에서 허브 뉴스 적재 3시간 간격이 걸리지 않던 문제를 고친다 ([#901](https://github.com/y0ngha/siglens/issues/901)) ([5347712](https://github.com/y0ngha/siglens/commit/534771289a1d97d5392d1836fd78942ba6ea585e))

# [0.93.0](https://github.com/y0ngha/siglens/compare/v0.92.0...v0.93.0) (2026-10-01)

### Bug Fixes

* **chart:** 피보나치 레벨 라벨을 되돌림/확장으로 구분해 번역 ([#895](https://github.com/y0ngha/siglens/issues/895)) ([6ad36e2](https://github.com/y0ngha/siglens/commit/6ad36e2efbaa7004ddf946ff333466ab83226ad2)), closes [y0ngha/siglens-core#239](https://github.com/y0ngha/siglens-core/issues/239)

### Features

* **chart:** 작도 레벨선 오른쪽 연장 옵션 ([#897](https://github.com/y0ngha/siglens/issues/897)) ([80923ba](https://github.com/y0ngha/siglens/commit/80923baab3920093254c5feb0f073d329a7111ad))
* **chart:** 피보나치 역할 라벨 + 패턴명 돌파선 ([#899](https://github.com/y0ngha/siglens/issues/899)) ([273a705](https://github.com/y0ngha/siglens/commit/273a705041e851355c4627f4ec0bb862dd5a85e3))
* **hub:** 허브 데이터 수급을 방문자 트리거에서 크론으로 옮기고 빈 결과 캐시를 막는다 ([#900](https://github.com/y0ngha/siglens/issues/900)) ([7abccf8](https://github.com/y0ngha/siglens/commit/7abccf88831a099240fba513b928828446bc321b))
* **seo:** 프리웜을 차트·뉴스로 축소하고 종목 색인 탭을 차트·뉴스·공포탐욕으로 재편한다 ([#898](https://github.com/y0ngha/siglens/issues/898)) ([0a1f00b](https://github.com/y0ngha/siglens/commit/0a1f00b7bf4bc8bb59339bd890e9c3c17a042251))

# [0.92.0](https://github.com/y0ngha/siglens/compare/v0.91.0...v0.92.0) (2026-09-29)

### Bug Fixes

* **analysis:** AI 분석 캐시 키 churn·불일치 제거 — 이력 조회 창 제외, peek 포인터·locale, 챗 키 합동, 작도 메뉴 UI 정리 ([#894](https://github.com/y0ngha/siglens/issues/894)) ([d666e40](https://github.com/y0ngha/siglens/commit/d666e40fc40a857240e48ca821fd346c3bcb8509))
* **chart:** PR [#888](https://github.com/y0ngha/siglens/issues/888) CI·리뷰 반영 — 보더 가드 예외 행 번호, lineWidth 상한, 그릴 게 없는 오버레이 개수 제외 ([0370ba1](https://github.com/y0ngha/siglens/commit/0370ba1397eb10bdbd66ae3f6ef8b5b949d2b4c4))
* **chart:** widen gear hit area to 44px and pin header-strip layout ([3335652](https://github.com/y0ngha/siglens/commit/333565284c4cee791b2b868637dbb2f078b285ac))
* portal ModalShell above the sticky header and raise the mobile nav layer ([#891](https://github.com/y0ngha/siglens/issues/891)) ([e89e528](https://github.com/y0ngha/siglens/commit/e89e528871e4e12146972ace0acc02202edae8a1)), closes [#856](https://github.com/y0ngha/siglens/issues/856)
* **skills:** 피보나치 스킬에 priceTargets 응답 형태 명시 ([a87a481](https://github.com/y0ngha/siglens/commit/a87a4810f90774c56183b8ca928b33045bfb0615))
* **symbol:** 이동 즉시 화면 전환, 멤버 tier 캐시, 분석 중복 제출, 작도 폴백, 언어 전환 복구 ([8733792](https://github.com/y0ngha/siglens/commit/873379267842267f7494139790b9db9df124ab24))

### Features

* **chart:** 차트 작도 — core chartOverlays 렌더 + 헤더 드롭다운 (core 2.0.0) ([0943ba6](https://github.com/y0ngha/siglens/commit/0943ba6599d6f4de832517458d1e6e48df0b866c))
* **chart:** 차트 작도 항목별 토글 — 메뉴·AI 패널 동기화, 매매 가격선 토글, 기본 전부 켜짐 ([#893](https://github.com/y0ngha/siglens/issues/893)) ([c02d6cb](https://github.com/y0ngha/siglens/commit/c02d6cb500088edd32f7d485fda5a154bfe0db1d))
* **chart:** move indicator settings button into header strip above chart ([649abbe](https://github.com/y0ngha/siglens/commit/649abbe0c73ec4270a812f4d587274c4acf5e649))
* **news:** 뉴스·종합 분석에 매크로 캘린더 전달 + 신호 라벨·검증 카탈로그 ([fb4f245](https://github.com/y0ngha/siglens/commit/fb4f245049b91c21442c313dc2d669dffcab70ef))
* **skills:** 근거 기반 스킬 최신화 — Bulkowski 수치 교정·상시 주입 45% 축소·캔들 가이드 30종 ([7f51d49](https://github.com/y0ngha/siglens/commit/7f51d498fec5ae609a9d08d7bad92c170f2312fb))
* **skills:** 신규 탐지기 스킬 — 패턴 5·캔들 3·전략 2 + 인덱스·primer ([57684a0](https://github.com/y0ngha/siglens/commit/57684a03f2c0a11289e23ec96ebf928a6ff48199))
* **symbol:** 종목 챗봇을 없애고 오른쪽 아래 버튼을 SIGLENS AI(ai.siglens.io)로 연결한다 ([#856](https://github.com/y0ngha/siglens/issues/856)) ([13a7ba3](https://github.com/y0ngha/siglens/commit/13a7ba328be5dd1303bc00110e73c736a65e69ba))

# [0.91.0](https://github.com/y0ngha/siglens/compare/v0.90.1...v0.91.0) (2026-09-27)

### Bug Fixes

* PR [#882](https://github.com/y0ngha/siglens/issues/882) 승인 코멘트 반영 — FMP 집계 범위 주석 정정 + 옵션 스냅샷 봇 회귀 테스트 ([6f78933](https://github.com/y0ngha/siglens/commit/6f789335b950670671d64800d623e511a1dc3397))
* PR [#882](https://github.com/y0ngha/siglens/issues/882) R1 — 봇 보조 fetch·동시성 배수 유지 근거 주석 보강 ([6e8fe69](https://github.com/y0ngha/siglens/commit/6e8fe696409b24442bc6c62ea2cd303cfc7f45f1))
* PR [#882](https://github.com/y0ngha/siglens/issues/882) R2 — isBot 호출부 JSDoc을 실제 4곳과 일치시킴 ([f4e8060](https://github.com/y0ngha/siglens/commit/f4e806006d4b46bc2cdff48b7f75527e405886ae))
* PR [#882](https://github.com/y0ngha/siglens/issues/882) R3 — 봇 동시성 배수 제거 + 봇 차단 안내 UI 정리 ([27a332d](https://github.com/y0ngha/siglens/commit/27a332d02c85e765b733cda8b120fa0355b7002d))
* PR [#883](https://github.com/y0ngha/siglens/issues/883) R1 — PortfolioManager 배선 테스트 + e2e 스펙을 /portfolio로 이전 + 빈 상태 온보딩 CTA 제거 ([ec7a5e8](https://github.com/y0ngha/siglens/commit/ec7a5e8ed02427c6cb17213b73dd699c9de97ca6))
* PR [#883](https://github.com/y0ngha/siglens/issues/883) R2 — 편집 저장 시 onHoldingsChange 테스트 추가 + 위치 섹션 aria-labelledby로 중복 발화 제거 ([93d287f](https://github.com/y0ngha/siglens/commit/93d287f301f0fc23d27058c435ecb2708412dc8f))
* PR [#884](https://github.com/y0ngha/siglens/issues/884) R1 — 레이아웃 계약 반전 후 남은 stale 주석 갱신 ([0b350a7](https://github.com/y0ngha/siglens/commit/0b350a788ffb9287ecb06bf3d43f8b8ed8d891f4))
* PR [#884](https://github.com/y0ngha/siglens/issues/884) R2 — 주석 버전 표기 v0.79.1로 정정 + items-start 행 계약 테스트 복원 ([a8579c1](https://github.com/y0ngha/siglens/commit/a8579c1c5c50ad700b6ac4f4192a17e4226929e5))
* PR [#884](https://github.com/y0ngha/siglens/issues/884) R3 — diff 밖에 남은 '스크롤러는 문서 하나' 서술 전면 갱신 ([6cb7c63](https://github.com/y0ngha/siglens/commit/6cb7c632d30aaa736388adccd74ebe78c63460f7))
* **seo:** 봇 UA에도 종목 분석을 사람과 똑같이 생성한다 (skipEnqueueIfMiss UA 분기 제거) ([3c2e928](https://github.com/y0ngha/siglens/commit/3c2e9287c0be05a1be6dc167264724b108c1e642))
* **ui:** 차트 라우트 AI 분석 패널을 차트 높이에 고정하고 내부 스크롤 ([e1426af](https://github.com/y0ngha/siglens/commit/e1426afce0d063c81613e7f9d6fdde7d59372daa))

### Features

* /onboarding 라우트 제거, 가입 후 목적지·포지션 CTA를 /portfolio로 ([f2519a8](https://github.com/y0ngha/siglens/commit/f2519a8c9aef091fc19e52882bfe5482b8380cc4))
* 포트폴리오 메뉴 분리 및 보유종목 레이블 개선 ([0fa58f8](https://github.com/y0ngha/siglens/commit/0fa58f895bd2c86719270dcaf45293e7cdbe515c))

## [0.90.1](https://github.com/y0ngha/siglens/compare/v0.90.0...v0.90.1) (2026-09-27)

### Bug Fixes

* PR [#881](https://github.com/y0ngha/siglens/issues/881) R1 — e2e robots crawl-delay 상수 참조 + 신뢰도 툴팁 앵커를 헤더 행으로 ([fda4e0d](https://github.com/y0ngha/siglens/commit/fda4e0db79856d5bca897b91f27b542a20e3a6f3))
* **seo:** 홈 스킬 카드 신뢰도 툴팁 1회 렌더 + AI 검색 크롤러 crawl-delay 60→10 ([5ee6508](https://github.com/y0ngha/siglens/commit/5ee6508acf0006a0e14fb37bfacb6553ce71b6d9))

# [0.90.0](https://github.com/y0ngha/siglens/compare/v0.89.0...v0.90.0) (2026-09-26)

### Bug Fixes

* **skills:** 평균 회귀 digest가 Short-Term Washout 블록을 인용하고 near는 trend neutral로 ([c10dcb5](https://github.com/y0ngha/siglens/commit/c10dcb546e8d89224874ed38c48e812ddce9d11f))

### Features

* 광고 전용 랜딩 페이지 /lp/stock-analysis, /lp/stock-chat (noindex) ([aa36ea2](https://github.com/y0ngha/siglens/commit/aa36ea2e810573d7e781141118925dba4fc14bce))
* **lp:** 랜딩 문구에서 티커 표현을 걷고 about식 재생 애니메이션을 입힌다 ([0c4f9f8](https://github.com/y0ngha/siglens/commit/0c4f9f8c1f45846bb617bb10a816d25a7ac4285d))

### Performance Improvements

* **cdn:** HTML ETag를 꺼 Cloudflare 엣지 압축 오염을 막는다 ([950caf8](https://github.com/y0ngha/siglens/commit/950caf80ac844ce40e14fc0cc860249a426ec435))
* **symbol:** 차트 페이지 분석 peek을 bars와 동시에 시작한다 ([6308f7c](https://github.com/y0ngha/siglens/commit/6308f7c319bc71a7a947b2ab7fe4bdd87cd9e2ee))

# [0.89.0](https://github.com/y0ngha/siglens/compare/v0.88.1...v0.89.0) (2026-09-25)

### Features

* 평균 회귀 스킬을 측정된 눌림 판독으로 재작성 ([be8b698](https://github.com/y0ngha/siglens/commit/be8b6988a6fd5ed743985b882750e94c743cc2a8))
* **ai-chat:** 눌림 판독을 siglens-core 1.17.0 evaluatePullback으로 교체 ([f5da2f3](https://github.com/y0ngha/siglens/commit/f5da2f3e6867f0dc5e8898579571d41f1f18d1bd))
* **ai-chat:** get_bars_indicators에 일봉 눌림 판독 추가 ([c884201](https://github.com/y0ngha/siglens/commit/c8842013d96122fd62a9dddf7263c305bad9d654))

## [0.88.1](https://github.com/y0ngha/siglens/compare/v0.88.0...v0.88.1) (2026-09-25)

### Bug Fixes

* **auth:** log out of both hosts from ai.siglens.io and keep next on auth flows ([5a0d343](https://github.com/y0ngha/siglens/commit/5a0d34326ee1bbc7e239c8b625c6287c80204e94))
* **auth:** return email login/signup from ai.siglens.io to the ai host ([2bb76d9](https://github.com/y0ngha/siglens/commit/2bb76d9b2305eff375bb0b4741e7c8c48d47186b))

# [0.88.0](https://github.com/y0ngha/siglens/compare/v0.87.0...v0.88.0) (2026-09-24)

### Bug Fixes

* 방문 크립토 후보를 CRYPTO_CANDIDATE_POOL에도 추가한다 ([f6100b1](https://github.com/y0ngha/siglens/commit/f6100b1148a846ac11e5fd13019c47f72c70dfa8))
* CI 가드(useAppPathname) 위반 수정 + 리뷰 제안 반영 ([36a6f59](https://github.com/y0ngha/siglens/commit/36a6f59edcbcc89a325c972d887ddfc53a4daa33))
* **fear-greed:** e2e 부정 단언은 script 제외 본문에 걸고 시장별 비교 주석 정리 ([bae62a0](https://github.com/y0ngha/siglens/commit/bae62a048fba4e9bc005c29b3ab1ac887837b9c7))
* i18n 생성 산출물을 재생성한다 ([effdd7f](https://github.com/y0ngha/siglens/commit/effdd7fe3c16524d07e1ec8e0653a02ed7f5d397))
* PR [#872](https://github.com/y0ngha/siglens/issues/872) 리뷰 제안을 반영한다 ([9295d3e](https://github.com/y0ngha/siglens/commit/9295d3eaf7f4e7740c20e7b5295dbba9d88fb4d1)), closes [#13](https://github.com/y0ngha/siglens/issues/13)

### Features

* 개인정보처리방침 v5 즉시 시행 + Google Ads 태그 ID 활성화 ([06fe25b](https://github.com/y0ngha/siglens/commit/06fe25bf15d8cc98a65334d4103085cad96993e6))
* 종목 조회수 수집과 비콘 상호작용 게이트를 추가한다 ([73885f5](https://github.com/y0ngha/siglens/commit/73885f5b2cbaa639af252ddbee76867566c0c01c))
* **fear-greed:** 코인 시장 공포탐욕지수 페이지 /fear-greed/crypto ([eeae011](https://github.com/y0ngha/siglens/commit/eeae0112b8c0059a0dc5ba58d38a267832d3ddc7))
* Google Ads 전환 측정 (태그·전환 3종·핸드오프 gclid 보존·방침 v5) ([d635de3](https://github.com/y0ngha/siglens/commit/d635de39354245908d52aca39b65481fc76bf54a))

# [0.87.0](https://github.com/y0ngha/siglens/compare/v0.86.2...v0.87.0) (2026-09-24)

### Bug Fixes

* **analysis:** overall의 technical 축에 이력·시장 이벤트를 넘겨 technical 중복 생성을 없앤다 ([4adefe2](https://github.com/y0ngha/siglens/commit/4adefe2edff14c8416698418074fd04c630706b5))
* **hooks:** set-state-in-effect 6곳을 효과 없는 패턴으로 바꾸고 규칙을 error로 올린다 ([ca6f4c8](https://github.com/y0ngha/siglens/commit/ca6f4c81deddff2f56f2a9c4e33dc51b3e82a433))

### Features

* **about:** siglens.io/about을 가치 소개 페이지로 재구성한다 ([9485039](https://github.com/y0ngha/siglens/commit/9485039931400ed8518d4bea8a40b411878d2db8))

## [0.86.2](https://github.com/y0ngha/siglens/compare/v0.86.1...v0.86.2) (2026-09-21)


### Bug Fixes

* **chat:** 툴이 읽기 전에 심볼 데이터를 최신화하고 신선도를 정확히 보고한다 ([3bec491](https://github.com/y0ngha/siglens/commit/3bec491319bd9513a2b652d44f11c8dfc32086bc))

## [0.86.1](https://github.com/y0ngha/siglens/compare/v0.86.0...v0.86.1) (2026-09-21)


### Bug Fixes

* **seo-prewarm:** 뉴스 없는 심볼의 무한 재시도를 끊고 챗 뉴스를 읽기 전에 적재한다 ([2d0a2fa](https://github.com/y0ngha/siglens/commit/2d0a2fa925ac4f7700cf9629735a8b2ac280f6b8))

# [0.86.0](https://github.com/y0ngha/siglens/compare/v0.85.0...v0.86.0) (2026-09-20)


### Bug Fixes

* **analysis-plain:** 마감을 넘긴 평이화 호출의 결과를 버리지 않는다 ([f1d4883](https://github.com/y0ngha/siglens/commit/f1d4883c5dd92d5da82c0f90d2abc9ae619e0bf9))
* **prewarm:** cron 창을 DeepSeek off-peak 구간으로 옮긴다 ([229d156](https://github.com/y0ngha/siglens/commit/229d156d3ff1a54ddc51d8e555d84c1966f91131))


### Features

* **prewarm:** fundamental·financials·congress를 주 2회 주기로 돌린다 ([6397403](https://github.com/y0ngha/siglens/commit/6397403b7c9943aee83d3e146f8ebf8b614d4e3a))

# [0.85.0](https://github.com/y0ngha/siglens/compare/v0.84.1...v0.85.0) (2026-09-20)


### Bug Fixes

* **agent:** 시장 분기를 exhaustive switch로 바꾸고 공포·탐욕 타입을 core 유니온으로 되돌린다 ([fa12463](https://github.com/y0ngha/siglens/commit/fa12463ac81cee0f9842fbe85c9a7342387a589c)), closes [#858](https://github.com/y0ngha/siglens/issues/858)
* **agent:** 좁힌 scope 가드에 crypto 거부 테스트를 붙이고 다이제스트 peek 실패를 로깅한다 ([8a948fd](https://github.com/y0ngha/siglens/commit/8a948fd9cec7cbc8e4137386c74ff97b37fa3538)), closes [#858](https://github.com/y0ngha/siglens/issues/858)
* **scripts:** Yahoo 옵션 프로브 스키마 검증 실패 및 오탐 티커(SPCX/SKHY) 유입 방지 ([b5683fc](https://github.com/y0ngha/siglens/commit/b5683fcfe14a14182d4b6e017e6194605ff274cc))
* **seo:** 중복 메타 설명문 두 경로를 막는다 ([d4eee02](https://github.com/y0ngha/siglens/commit/d4eee029b134b26fd18c1ab8ffbe85e553538a6c))


### Features

* **agent:** 한국·크립토 신호 스캔과 화면에만 있던 데이터 4종을 에이전트 도구에 연결한다 ([7426a39](https://github.com/y0ngha/siglens/commit/7426a390b6b72f91391720c766048a66f0cc6fa3))

## [0.84.1](https://github.com/y0ngha/siglens/compare/v0.84.0...v0.84.1) (2026-09-19)

# [0.84.0](https://github.com/y0ngha/siglens/compare/v0.83.0...v0.84.0) (2026-09-19)


### Features

* **agent-chat:** core 1.12.0 — 도구 결과 없는 이어 묻기는 첫 스텝에서 도구 호출을 강제한다 ([0e37f8f](https://github.com/y0ngha/siglens/commit/0e37f8f3998cecb646834c351196d38a74ada74b))

# [0.83.0](https://github.com/y0ngha/siglens/compare/v0.82.2...v0.83.0) (2026-09-19)


### Bug Fixes

* **ai:** PR [#852](https://github.com/y0ngha/siglens/issues/852) 3차 리뷰 제안 반영 — 재생 취소 외 예외 로깅, 주석 정정, 미사용 export 제거 ([0a8e01c](https://github.com/y0ngha/siglens/commit/0a8e01c1a3af4a081be2a553760c510d73019ace))


### Features

* **ai:** ai.siglens.io/about 소개 페이지를 추가하고 첫 화면의 소개 섹션을 옮긴다 ([718e302](https://github.com/y0ngha/siglens/commit/718e302559a14534deaf27925b53e48523272c6e))

## [0.82.2](https://github.com/y0ngha/siglens/compare/v0.82.1...v0.82.2) (2026-09-19)

## [0.82.1](https://github.com/y0ngha/siglens/compare/v0.82.0...v0.82.1) (2026-09-19)


### Bug Fixes

* **agent-chat:** 포트폴리오 금액을 통화 최소 단위로 반올림한다 ([087b1f3](https://github.com/y0ngha/siglens/commit/087b1f3f53017566162088b2a63c4ba17a12e36b))

# [0.82.0](https://github.com/y0ngha/siglens/compare/v0.81.1...v0.82.0) (2026-09-19)


### Bug Fixes

* **agent-chat:** 도구의 폴백 catch에서 에러 이름·코드를 로깅한다 ([f9fdb19](https://github.com/y0ngha/siglens/commit/f9fdb19bb5e4002d0bfa8b8e6c2d2c410684e780))
* **agent-chat:** 스트리밍 중 콘텐츠 성장에도 맨 아래로 버튼을 갱신한다 ([de35198](https://github.com/y0ngha/siglens/commit/de351986bab90295907020422e852be8ba65aac2))
* **agent-chat:** 포트폴리오 도구의 시세 조회 동시성을 5개로 제한한다 ([b53eac7](https://github.com/y0ngha/siglens/commit/b53eac7300c7bbbeea83f6368c8cc97af8b1e480))
* FMP 애널리스트 추정이 fiscal year in progress를 읽도록 고친다 (arrears 5년 앞 읽음 → currentFiscalYearRow, cache key v2) ([e74525f](https://github.com/y0ngha/siglens/commit/e74525fe15fe92f186b7a6e9cf6a3faca7124a58))


### Features

* 경제 지표 단위·지문을 통과시키고 스냅샷 fingerprint 캐시 검증을 추가한다 ([2c0c7f9](https://github.com/y0ngha/siglens/commit/2c0c7f91cf59e71fa0de075b1c1d174d2bd6b5b2))
* 에이전트 도구가 도출된 수치를 계산해서 넘긴다 (bars HTF·derived, cached-analysis staleness·sinceAnalysis, portfolio PnL, fundamentals units·upside, market rank·breadth, economy deltas, news tally, options DTE, percent 헬퍼) ([a34e088](https://github.com/y0ngha/siglens/commit/a34e0888e0552bfc84fba4c334db9a17c9d841bb))
* 채팅 스크롤을 '전송 시 뷰포트 상단에 고정, 하단 버튼 표시, 대화 전환 시 바닥, 리듀스드 모션 적용'으로 설계한다 ([ac4310f](https://github.com/y0ngha/siglens/commit/ac4310fe02ad3667c547bebb2ecfff67e2772abb))
* **agent-chat:** 막대 도구에 20·60봉 고저 구간과 50봉 이평 괴리율을 넣는다 ([bff0f43](https://github.com/y0ngha/siglens/commit/bff0f43bf77e96013676bae69feb57da9aac7c34))

## [0.81.1](https://github.com/y0ngha/siglens/compare/v0.81.0...v0.81.1) (2026-09-18)


### Bug Fixes

* **seo:** 허브 브리핑을 표면 고정 키에 보관해 크롤러에게 노출한다 ([ce4e207](https://github.com/y0ngha/siglens/commit/ce4e20734f6a50ceb4b43fe09b1aa7ce0a39244c))
* **seo:** SSR seed TTL을 공용 상수로 바꾸고 밀려난 JSDoc을 되돌린다 ([94fd090](https://github.com/y0ngha/siglens/commit/94fd09002a11c3eff2c971bfe9a8e635e85ef2be))

# [0.81.0](https://github.com/y0ngha/siglens/compare/v0.80.2...v0.81.0) (2026-09-18)


### Bug Fixes

* **seo:** 허브 단계를 포함한 배치 wall-clock을 락 예산 안으로 자른다 ([a2e35a4](https://github.com/y0ngha/siglens/commit/a2e35a4c42e6949e037a57d553ac0dc9da3cdb36))
* **seo:** 허브 프리웜이 새로 구웠을 때만 ISR 태그를 턼다 ([23d8990](https://github.com/y0ngha/siglens/commit/23d899071498cbb132f8317c8f55ee6f84529351))


### Features

* **seo:** 허브 페이지 AI 콘텐츠를 프리웜 크론에서 미리 굽는다 ([6fe6817](https://github.com/y0ngha/siglens/commit/6fe6817358059e15c598ce32281f87ecddebd042))

## [0.80.2](https://github.com/y0ngha/siglens/compare/v0.80.1...v0.80.2) (2026-09-18)


### Bug Fixes

* **seo:** 뉴스 허브에 자체 다이제스트 한 줄을 얹고 카테고리 메타 설명을 차별화한다 ([bb47f85](https://github.com/y0ngha/siglens/commit/bb47f857e8ae14ffd0048040f42ecda0fa244768))
* **seo:** SearchAction 제거 후 남은 주석·고아 키를 정리하고 허브 테스트에 새 의존성을 목한다 ([c4af932](https://github.com/y0ngha/siglens/commit/c4af9320966a08836bd5506381e7db1856b46d45))

## [0.80.1](https://github.com/y0ngha/siglens/compare/v0.80.0...v0.80.1) (2026-09-18)


### Bug Fixes

* **seo:** /symbols 문구를 "많이 찾는 종목"으로 바꾸고 자산명 (티커)로 표기한다 ([ce1a62b](https://github.com/y0ngha/siglens/commit/ce1a62ba0b7f758fcf84c6e87d0943eccebfb3d4))
* **seo:** 비-ko 로케일에서 한글명 폴백을 막고 빈 이름을 이름 없음으로 본다 ([1706b4e](https://github.com/y0ngha/siglens/commit/1706b4e4cc3dc115f66bbe0c996b0226a9e8a9e7))
* **symbols:** import 순서를 바로잡고 i18n skips 산출물을 재생성한다 ([e3cbca7](https://github.com/y0ngha/siglens/commit/e3cbca70584f4c2958239c34c0ec46c0b965f9fd))

# [0.80.0](https://github.com/y0ngha/siglens/compare/v0.79.5...v0.80.0) (2026-09-18)


### Bug Fixes

* **i18n:** 푸터 디렉터리 라벨 이동 후 clientKeys 산출물을 다시 생성한다 ([0215f4d](https://github.com/y0ngha/siglens/commit/0215f4d36ade5353d02fa0b4aa4c4d934f4bf929))
* **seo:** 뉴스 허브 OG 이미지만 Googlebot에 되돌린다 ([a5adbbe](https://github.com/y0ngha/siglens/commit/a5adbbed8b8fe7ac1405f660c3f94542e3b30191))
* **seo:** 옛 캐시 항목의 firstGeneratedAt 누락을 null로 되살린다 ([35bc87d](https://github.com/y0ngha/siglens/commit/35bc87d9e1f30f92ffe2e3e53c1404ff1fb68925))


### Features

* **seo:** 뉴스 탭 Article에 실제 최초 생성 시각을 발행일로 싣는다 ([723bee1](https://github.com/y0ngha/siglens/commit/723bee14d63d98a7de466b497de9f874abb5810f))
* **seo:** 종목 디렉터리 /symbols로 내부 링크 고아를 없앤다 ([a902bb9](https://github.com/y0ngha/siglens/commit/a902bb9077ff07c75d17a66dab06c2fce851f2eb))

## [0.79.5](https://github.com/y0ngha/siglens/compare/v0.79.4...v0.79.5) (2026-09-18)


### Bug Fixes

* **cls:** PWA 설치 배너를 첫 사용자 입력까지 미뤄 모바일 CLS를 없앤다 ([ce11636](https://github.com/y0ngha/siglens/commit/ce11636aa1a3a57f97649eb2c514495b3e9c8dce))
* **review:** 산문 게이트 재수출을 없애고 makeProseGate 단위 테스트를 추가한다 ([1caae1e](https://github.com/y0ngha/siglens/commit/1caae1e7b58957e476144cab57aa2886d9c500ac))
* **review:** FAQ 가드 JSDoc 위치를 바로잡고 산문 게이트를 공유 헬퍼로 뺀다 ([8a4a3fd](https://github.com/y0ngha/siglens/commit/8a4a3fde521c64bb611067e06f722487347fcfbc))
* **seo:** 뉴스 탭 sitemap 게이트와 FAQ 근거 주석을 정리한다 ([b50b218](https://github.com/y0ngha/siglens/commit/b50b218de8b2130137728ba2c7e987543f80449d))

## [0.79.4](https://github.com/y0ngha/siglens/compare/v0.79.3...v0.79.4) (2026-09-18)


### Bug Fixes

* **seo:** 배포 후 캐시 예열, 종목 탭 FAQ 마크업 제거, lastmod 정직화, core 1.10.1 ([0f6d96a](https://github.com/y0ngha/siglens/commit/0f6d96af44d4a5002cbde7a9f978188081736e57))
* **seo:** 백테스팅 lastmod 파싱을 순수 함수로 분리해 테스트하고 e2e를 맞춘다 ([775b098](https://github.com/y0ngha/siglens/commit/775b09892689944aade768217362dd4f6ef41cff)), closes [#841](https://github.com/y0ngha/siglens/issues/841)

## [0.79.3](https://github.com/y0ngha/siglens/compare/v0.79.2...v0.79.3) (2026-09-17)


### Bug Fixes

* **seo:** 기울임 마크다운 정규식 경계 수정과 회귀 테스트를 커밋에 포함한다 ([6e3a48d](https://github.com/y0ngha/siglens/commit/6e3a48dc3e200f820e97bb145da4a076dd54203b)), closes [#840](https://github.com/y0ngha/siglens/issues/840)
* **seo:** 스냅샷 meta description에서 마크다운 기호를 뗀다 ([a57c4e6](https://github.com/y0ngha/siglens/commit/a57c4e6c0139379128ddda89c94d49e23a319534))

## [0.79.2](https://github.com/y0ngha/siglens/compare/v0.79.1...v0.79.2) (2026-09-17)


### Bug Fixes

* **infra:** 컨테이너를 node:24-alpine으로 올려 ko-KR Intl 하이드레이션 불일치를 없앤다 ([8a814d6](https://github.com/y0ngha/siglens/commit/8a814d66f895235763ca708c03a81369b595b47c))
* **seo:** 봇 UA 브리핑 차단 제거, 종목 공포탐욕 탭 noindex, sitemap noindex URL 정리 ([649edb0](https://github.com/y0ngha/siglens/commit/649edb0a1184837dbb65588991bd140846cbc58c))

## [0.79.1](https://github.com/y0ngha/siglens/compare/v0.79.0...v0.79.1) (2026-09-17)


### Bug Fixes

* **ui:** 리뷰 반영 — 차트 fallback 두 분기에 공통 높이 예약, 스냅샷 마커 주석 정정 ([0f83ed1](https://github.com/y0ngha/siglens/commit/0f83ed1ff25c4078d27cab0084c7de0002860915))
* **ui:** 차트 라우트 단일 스크롤, 백테스팅 스탯 표 정렬, 지난 AI 분석 아코디언 ([74dd9b3](https://github.com/y0ngha/siglens/commit/74dd9b36437384b75fae9a10dffc087a625674ff))

# [0.79.0](https://github.com/y0ngha/siglens/compare/v0.78.1...v0.79.0) (2026-09-17)


### Bug Fixes

* **404:** 공유 만료 안내가 useAppPathname을 쓰도록 가드 준수 ([6abbce3](https://github.com/y0ngha/siglens/commit/6abbce3f2c7f837f3ac01f6849160920fd1478db))
* **backtesting:** 리뷰 반영 — 디자인 토큰 상수 재사용, toSorted, 합성 픽스처 테스트 ([3a6db2c](https://github.com/y0ngha/siglens/commit/3a6db2cce571ed6d4a82f8e6dae1fc02a346f9a7))
* **seo:** 뉴스 카테고리 페이지에서 기사 본문 재게시 제거, 카테고리 설명 추가 ([ab405cd](https://github.com/y0ngha/siglens/commit/ab405cdd32d912d89d394d616ffd9af35036718f))
* **seo:** 리뷰 반영 — 신호 목록 aria-label 용어 통일, loadMarketSignals 명시 타입 ([bea173e](https://github.com/y0ngha/siglens/commit/bea173ee792f8601cf6998bcebe52e2a17e83aa2))
* **seo:** 백테스팅 통계를 케이스에서 파생해 분모·기간·방법론을 화면에 공개 ([b7e7fd0](https://github.com/y0ngha/siglens/commit/b7e7fd06f30fdb7d28b95293ed849bcc57e09553))
* **seo:** 분석 본문의 User-Agent 분기 제거 — 봇도 사람과 같은 평이화 뷰를 받는다 ([8d83d29](https://github.com/y0ngha/siglens/commit/8d83d2972b024678bba3f49afe33c60146f2968a))
* **seo:** 심볼 탭 색인 게이트·JSON-LD·sr-only·신선도 정리 ([9937b29](https://github.com/y0ngha/siglens/commit/9937b2947b99d20a5ecd0795ee6961127d328871))
* **seo:** 홈 FAQ 가시화, "주가 전망" 타이틀·매매 키워드 제거, 허브 JSON-LD·브레드크럼·푸터 정리 ([df5881d](https://github.com/y0ngha/siglens/commit/df5881d11c19c4d3ce8d736596c4d98f1748edd0))
* **seo:** sitemap 캐시 경계 Date 복원, terms barrel 정리, 리뷰 반영 ([121fafc](https://github.com/y0ngha/siglens/commit/121fafca9aefe965cfd6fb6f6408cd3d5323d2b3))
* **seo:** sitemap lastmod 정직화, 약관·공유 soft-404 제거, 공지 지연, 경제 KR 사실 문단, 홈 카드 설명 ([9938442](https://github.com/y0ngha/siglens/commit/9938442f0bf0916fb3a5a18b78135e4a70db729e))


### Features

* **news:** 카테고리 다이제스트를 캐시에서 SSR로 시드 (core 1.9.0) ([79f1f45](https://github.com/y0ngha/siglens/commit/79f1f45624eb1aa4be37d8a0ca47f2f30515b7af)), closes [#831](https://github.com/y0ngha/siglens/issues/831)

## [0.78.1](https://github.com/y0ngha/siglens/compare/v0.78.0...v0.78.1) (2026-09-17)


### Bug Fixes

* **agent:** 도구 호출 전 안내 문장을 스트리밍하지 않는다 ([c6c84d6](https://github.com/y0ngha/siglens/commit/c6c84d6eb4b8957f3a44ebf0b3789d547de36e6b))
* **seo:** 중복 title·description을 없애고 빌드 중 ISR S3 호출을 건너뛴다 ([bf58a4c](https://github.com/y0ngha/siglens/commit/bf58a4c9bda3405596a077919bb2c51a738ebe1e))

# [0.78.0](https://github.com/y0ngha/siglens/compare/v0.77.1...v0.78.0) (2026-09-15)


### Bug Fixes

* **ai:** 모바일 드로어가 이동 완료 후 닫혀 스크린리더 안내가 유지되게 ([2c56dec](https://github.com/y0ngha/siglens/commit/2c56deca64d6ca36f73694013bd3fa8597f1c097))
* **ai:** PR [#827](https://github.com/y0ngha/siglens/issues/827) 리뷰 반영 — 턴 내 폴백 고정, 사용량 추출 이름 중립화, 프리웜 폴백 상수화 ([c01b958](https://github.com/y0ngha/siglens/commit/c01b9584355ec70acab42685ea2cf70fb44bab05))


### Features

* **ai:** 에이전트 get_bars_indicators에 규칙 기반 컨플루언스 추가 ([d48f8c5](https://github.com/y0ngha/siglens/commit/d48f8c5b5febd1351f5dbc95e16732304e65b289))
* **ai:** ai.siglens.io 에이전트 DeepSeek 장애 시 Gemini 3.6 폴백 ([b813efa](https://github.com/y0ngha/siglens/commit/b813efa624dc09e30d299653288d68d2fdde9a64))
* **analysis:** AI 공급자 장애 시 분석 탭에 모델 변경 안내 ([344fd6c](https://github.com/y0ngha/siglens/commit/344fd6ca409bb4471d9f5abb889dd357f6b8cb27))
* **chat:** AI 공급자 장애 시 챗봇에 모델 변경 안내 ([6c552aa](https://github.com/y0ngha/siglens/commit/6c552aa94ec5c95a29687efebdcc64aa4cbfd770))
* **prewarm:** SEO 프리웜 분석에 공급자 폴백 켜기 ([3f2eb45](https://github.com/y0ngha/siglens/commit/3f2eb45270378fee01afa9b066b3a20daefeb32b))

## [0.77.1](https://github.com/y0ngha/siglens/compare/v0.77.0...v0.77.1) (2026-09-15)


### Bug Fixes

* **ai:** 대화 전환 후 모바일 대화 바가 숨은 헤더 아래 떠 있던 문제 수정 ([80c9b3b](https://github.com/y0ngha/siglens/commit/80c9b3bbc9ad5e66c100c711767a11ef4cecb19c))

# [0.77.0](https://github.com/y0ngha/siglens/compare/v0.76.0...v0.77.0) (2026-09-15)


### Bug Fixes

* **ai:** 대화 간 이동을 클라이언트 전환으로 바꿔 스켈레톤 깜빡임 제거 ([721c41b](https://github.com/y0ngha/siglens/commit/721c41bd9434e1ff2e80e81aca65c1fa30e2c742))
* **ai:** PR [#823](https://github.com/y0ngha/siglens/issues/823) 리뷰 반영 — 드로어 닫힘 배선 테스트, opacity 대신 텍스트 토큰, 내비게이션 헬퍼 통합 ([60f9165](https://github.com/y0ngha/siglens/commit/60f9165e7dffeb08f8db3e7f5577b0332a653c44))
* **ai:** PR [#823](https://github.com/y0ngha/siglens/issues/823) 리뷰 반영 — 숨긴 헤더·대화 바 inert 처리, 스크롤 훅 widgets/layout로 이동, 훅 순서 정리 ([dbc7187](https://github.com/y0ngha/siglens/commit/dbc7187e16e12eb5055718ac83b484ac7d3f4fff))
* **ai:** PR [#823](https://github.com/y0ngha/siglens/issues/823) 리뷰 반영 — 헤더 내부 포커스 중에는 숨기지 않음, aria-busy 변형 명시, 위젯 import 엣지 문서화 ([101eac9](https://github.com/y0ngha/siglens/commit/101eac9c25b9996b672892e0158ac54cbf615ad2))


### Features

* **ai:** 모바일 대화 목록 드로어 바깥 터치로 닫기, 스크롤 방향에 따라 헤더·대화 바 숨김/표시 ([0d13aaa](https://github.com/y0ngha/siglens/commit/0d13aaaff58dafbee1310bcdb01dc87bf4366497))
* **ai:** PR [#823](https://github.com/y0ngha/siglens/issues/823) 제안 반영 — 대화 전환 중 스크린리더 상태 알림 ([f1ef66f](https://github.com/y0ngha/siglens/commit/f1ef66f5adfd029b0dc806a02ad2efbf4823bfbc))

# [0.76.0](https://github.com/y0ngha/siglens/compare/v0.75.3...v0.76.0) (2026-09-14)


### Bug Fixes

* **ai:** 대화 생성·이름 변경 후 스켈레톤 깜빡임과 제목 미반영 수정 ([4fdea37](https://github.com/y0ngha/siglens/commit/4fdea3725645491bcb579e2cf19ec382e2425cb9))
* **ai:** 랜딩 본문이 로딩 스켈레톤 뒤 숨김 청크로 나가던 문제 수정 ([2378630](https://github.com/y0ngha/siglens/commit/23786303087538c27e9b670d862d7aa01501c4ab))
* **ai:** PR [#820](https://github.com/y0ngha/siglens/issues/820) 리뷰 반영 — 추천 질문 실패 로깅, renameCancel 키 정렬·해시, loading.tsx 정책 문서화 ([2919aaa](https://github.com/y0ngha/siglens/commit/2919aaa3b020660e2ec100f13b2a12f67d2dd437))
* **analysis:** 차트 탭 쉽게보기에서 스냅샷 요약이 스스로 숨던 버그 수정 ([a3d600d](https://github.com/y0ngha/siglens/commit/a3d600d590c14da057c3be316c14b01e381fd46e))
* **app:** 배포 직후 옛 빌드 탭의 Server Action 불일치로 로그아웃처럼 보이던 문제 완화 ([4fe5f60](https://github.com/y0ngha/siglens/commit/4fe5f60b058ad9225796844fdf2cbb37bfb0d8bf))


### Features

* **i18n:** 언어 전환 스위처를 헤더·모바일 드로어에 노출 ([b1483bf](https://github.com/y0ngha/siglens/commit/b1483bfa86e2f4f235d099599f4d16aee9b222ce))


### Reverts

* **i18n:** 언어 전환 스위처 노출 되돌리기 ([#821](https://github.com/y0ngha/siglens/issues/821)) ([2748e48](https://github.com/y0ngha/siglens/commit/2748e488d8b88978f7ae5ac7dc2de5f8f6c97fb4))

## [0.75.3](https://github.com/y0ngha/siglens/compare/v0.75.2...v0.75.3) (2026-09-14)

## [0.75.2](https://github.com/y0ngha/siglens/compare/v0.75.1...v0.75.2) (2026-09-14)


### Bug Fixes

* **observability:** PR [#817](https://github.com/y0ngha/siglens/issues/817) 재리뷰 반영 — 프리웜 스크립트 완료 로그 정정, 로그 tag 명시 검증 ([bdc9f67](https://github.com/y0ngha/siglens/commit/bdc9f670fa0f7f66f9bfa66835be8bfbcca44b83))

## [0.75.1](https://github.com/y0ngha/siglens/compare/v0.75.0...v0.75.1) (2026-09-14)


### Bug Fixes

* **economy:** FMP 경제 캘린더 시각을 UTC로 해석하고 경제 지표 최신 구간 조회 ([c4c491f](https://github.com/y0ngha/siglens/commit/c4c491f80831ce182f87390b4f20f277d3d4d939))
* **economy:** PR [#815](https://github.com/y0ngha/siglens/issues/815) 리뷰 반영 — dateEt 주석 UTC 정정, 형식 불일치 날짜 경고 로그와 테스트 ([88966b5](https://github.com/y0ngha/siglens/commit/88966b5e63293968ab3e5fbbc82c85e2f82d0499))

# [0.75.0](https://github.com/y0ngha/siglens/compare/v0.74.0...v0.75.0) (2026-09-14)


### Bug Fixes

* **i18n:** 에이전트 도구 라벨 키 정렬을 i18n:extract 산출물과 일치 ([309cb65](https://github.com/y0ngha/siglens/commit/309cb65021a6d54d585e28ecbd08a72bbce0961d))
* **i18n:** economy 페이지 줄 이동에 맞춰 skips.json 행 번호 재생성 ([94db51a](https://github.com/y0ngha/siglens/commit/94db51aeb2e58b21db1bd2c7904382e04c31cf02))


### Features

* **ai:** 에이전트 도구가 SIGLENS 분석의 패턴·전략과 확장 지표를 모델에 전달 ([0d75062](https://github.com/y0ngha/siglens/commit/0d75062e0dc2848f5ff88bbb49ff9717b8ab86e5))
* **ai:** siglens-core 1.6.0 배선 — 펀더멘털·시장 개요·경제·의회 거래 도구와 답변 숫자 근거 로그 ([ec0eda4](https://github.com/y0ngha/siglens/commit/ec0eda41c3b7ab16feeba7be245e727c9d819d77))

# [0.74.0](https://github.com/y0ngha/siglens/compare/v0.73.0...v0.74.0) (2026-09-13)


### Bug Fixes

* **ai:** 누락된 busyLog.ts 추가 — AGENT_BUSY_LOG 마커 모듈 ([8e72d0d](https://github.com/y0ngha/siglens/commit/8e72d0dcd370f1551a4421589d28f1159ccf4357))
* **ai:** 답변 시각을 브라우저 시간대로, 비회원 답변 중복 React key 수정 ([4646eb1](https://github.com/y0ngha/siglens/commit/4646eb1069544049572fd8432040a3cc1cb9fa65))
* **ai:** 새 대화 첫 턴의 router.refresh()를 스트림 종료 뒤로 미루고 훅 선언 순서 정리 ([3c3eafc](https://github.com/y0ngha/siglens/commit/3c3eafc07beed979b9246649d537cc203b6c139b)), closes [#802](https://github.com/y0ngha/siglens/issues/802)
* **ai:** 저장 분석을 언어와 무관하게 쓰고, 원문·평이화가 잘리지 않게 한다 ([15b9562](https://github.com/y0ngha/siglens/commit/15b95623ce43231c781853d3904d46c02d893f6f))
* **ai:** 존재하지 않는 border-control 클래스와 next/link 직접 import 수정 ([a4821dd](https://github.com/y0ngha/siglens/commit/a4821dd6204ea7ddf157b46b27051b8aad62f7e7))
* **ai:** 콘솔 경고 2건과 E2E_TEST에 묶인 프로바이더 선택 분리 ([7d8dc93](https://github.com/y0ngha/siglens/commit/7d8dc9327a882c3ce4b43ca79c3a4e3dabfbf4e4))
* **ai:** 툴 호출 전 내레이션을 버리고, 실제 프로바이더 dev에서 web_search 허용 ([b27a0c9](https://github.com/y0ngha/siglens/commit/b27a0c99704098275691e2c57d31cdebb09bd96d))
* **ai:** PR [#802](https://github.com/y0ngha/siglens/issues/802) 리뷰 블로커 4건과 CI 실패 3건 수정 ([ddde1da](https://github.com/y0ngha/siglens/commit/ddde1da3ad6f5ec7cb1d4fb26b3d142148c75b01))
* **ai:** PR [#804](https://github.com/y0ngha/siglens/issues/804) Suggestion 2건 — ai 호스트 로고 접근성 이름·로그인 복귀 경로 ([2628699](https://github.com/y0ngha/siglens/commit/2628699fbccaff2ce790ff9b20c2f71291652eda))
* **ai:** PR [#809](https://github.com/y0ngha/siglens/issues/809) 리뷰 반영 — guestHistory lib 분리·named type, 요청 이력 타입 가드, login_required 정확 매칭, 게스트 한도 문구 파라미터화·드리프트 테스트, guestSubject 테스트 ([8879f94](https://github.com/y0ngha/siglens/commit/8879f9410c05e213065b0bfb32f50c0659695ce0))
* **ai:** PR [#809](https://github.com/y0ngha/siglens/issues/809) 제안 반영 — toolResultError 테스트, Body.history 필수화, 공유 IP 트레이드오프 문서화 ([b59e900](https://github.com/y0ngha/siglens/commit/b59e900a36549fca48fbf2bf5f2c00da53ff635e))
* **ai:** PR [#810](https://github.com/y0ngha/siglens/issues/810) 리뷰 반영 — 랜딩 카드 제목 HEADING_SUBSECTION, 정적 COUNTS, 목록 문구 인덱스 키 ([884f4ad](https://github.com/y0ngha/siglens/commit/884f4ad02f54318a0318a7e123b72ec87bfb1658))
* **ai:** PR [#810](https://github.com/y0ngha/siglens/issues/810) 리뷰 반영 — API.md 스트림 에러표·비회원 경로, 백스탑 카운터 반환 타입·설정 테스트, 드리프트 테스트, SURFACE_CARD·toSorted 정리 ([f592f14](https://github.com/y0ngha/siglens/commit/f592f14cb55f924a3182871b684cb7d9fe972bfd))
* **ai:** PR [#811](https://github.com/y0ngha/siglens/issues/811) 리뷰 반영 — 게스트 쿠키 HMAC 서명(위조 차단), 세션 쿠키 유무와 무관하게 발급, 타입 단언 제거 ([82dc030](https://github.com/y0ngha/siglens/commit/82dc030bca810aa138b4cbc3d15b3086c533d606))
* **ai:** PR [#811](https://github.com/y0ngha/siglens/issues/811) 리뷰 반영 — browserTimeZone lib 분리·테스트, 테스트 분리 ([7e82a81](https://github.com/y0ngha/siglens/commit/7e82a8167444da29a346a003972f39135e5a2547))
* **api/ai:** 턴 도중 대화가 삭제되면 not_found로 끝낸다 ([a03b4c0](https://github.com/y0ngha/siglens/commit/a03b4c067826a1298745c7d2c9d038037d12e3b7))
* **auth:** next 경로의 점 세그먼트·로케일 strip 오픈 리다이렉트 차단 ([449b294](https://github.com/y0ngha/siglens/commit/449b294ca3337f8b4a5baad26dbf7458a6c7dd40))
* **build:** PR [#800](https://github.com/y0ngha/siglens/issues/800) 리뷰 반영 — Yahoo 차단, core Upstash 우회 차단, 가드 헬퍼 통합 ([07008ca](https://github.com/y0ngha/siglens/commit/07008ca4af1517aaeb29d21ebdc8be1f4e00e069))
* **chat-conversation:** 대화 삭제를 하드 삭제로 바꾸고 0035를 재생성 ([774c036](https://github.com/y0ngha/siglens/commit/774c0360f0b6b6c1bfeccac4a463b2fe2c175825))
* **i18n:** localePath가 // 경로를 만들지 않게 하고 /api 경로는 접두 없이 통과 ([181b615](https://github.com/y0ngha/siglens/commit/181b6158a6c4eb37929763b65517c9b0b9cadc57))


### Features

* **ai:** 대화 화면 릴리즈 디자인 — Composer·메시지·도구 활동·빈 화면·사이드바·스켈레톤 ([839c4b6](https://github.com/y0ngha/siglens/commit/839c4b675129d17e8aea026a746ded0702ecbb5f))
* **ai:** 비회원 SIGLENS AI 사용·로그인 안내, 헤더 폰트 통일, SIGLENS 표기, 만료 세션 쿠키 정리 ([d778fd9](https://github.com/y0ngha/siglens/commit/d778fd98bb321939966703e9a550f5b04b9b0dcf))
* **ai:** 새 분석 결과 12,000자 한도 공유·답변 최대 8,192토큰, 푸터 SIGLENS AI 링크, 소개 페이지 운영비 문구 ([a7c0699](https://github.com/y0ngha/siglens/commit/a7c0699b1a20b2cdcb88d2250f0793a84fbb585c))
* **ai:** 에이전트 스냅샷은 언어와 무관하게 가장 최신 분석을 고른다 + PR [#808](https://github.com/y0ngha/siglens/issues/808) 리뷰 반영 ([6fc151f](https://github.com/y0ngha/siglens/commit/6fc151f762aac3e69769e72f734bc40f7a307dd0))
* **ai:** 첫 화면 제안 질문을 AI 생성으로 (로케일 1h 캐시·보유종목 개인화) + core 1.2.0 ([964c2c5](https://github.com/y0ngha/siglens/commit/964c2c522d24b4fa37d1136fd3a2328d48e44ffe))
* **ai:** 쿠키 기반 비회원 한도, SEO 문구·랜딩 섹션, 답변 표시 개선, 헤더 로고 분리 ([1b16034](https://github.com/y0ngha/siglens/commit/1b16034842a07da9fc10d384d6b3cc3d3257cedb))
* **ai:** AI 채팅 API 보호 — Origin 검증·페이지 발급 게스트 쿠키 필수, ai 호스트 robots에 /api/ 차단 ([c54a890](https://github.com/y0ngha/siglens/commit/c54a890a75301a245d89d8c9b47bdf00148426ef))
* **ai:** ai 호스트가 메인 헤더를 공유(테마·언어·검색·계정 메뉴 포함) ([263cc22](https://github.com/y0ngha/siglens/commit/263cc220be987384e5b1e17ebf8c9b00342b6cb6))
* **ai:** core 1.4.0 — 분석·웹 검색 무제한(비회원 포함)·회원 턴 무제한, 새 분석 동시 10·결과 12,000자, busy·Brave 예산 알람 ([8e10cbc](https://github.com/y0ngha/siglens/commit/8e10cbc9697fec34f528b8959543eb7baf9aaab3))
* **ai:** SiglensAI 챗 UI·페이지·SSO 랜딩·i18n ([caac5e7](https://github.com/y0ngha/siglens/commit/caac5e7601dea58dca349251fce13334fa825f1b))
* **ai:** SiglensAI Beta 마감 — SEO·브랜드 디자인·동선·Beta 표시·답변 위생·약관 ([5627806](https://github.com/y0ngha/siglens/commit/5627806f284bdecce8e0a8afa14b0243c4011cdb))
* **ai:** web_search를 Brave(범용) + 네이버 뉴스(한국어 질의) 합성으로 ([70e0b2f](https://github.com/y0ngha/siglens/commit/70e0b2f24e00c082642a0fccfa30615c48ec99ab))
* **ai:** web_search에 네이버 웹문서(webkr) 추가, 에이전트 전용 NCP 키로 분리 ([f95c719](https://github.com/y0ngha/siglens/commit/f95c719c552ab2a0578dc845839ffef978fe3eba))
* **api/ai:** 사용자별 턴 락·에이전트 카운터·티어 해석 ([3f55d55](https://github.com/y0ngha/siglens/commit/3f55d55deb037c7d3207aeb48214a5740e5b3f0f))
* **api/ai:** 에이전트 SSE 라우트와 증분 writer ([43bac98](https://github.com/y0ngha/siglens/commit/43bac983d17a586f741c48ac7d19eae14bf2f9ba))
* **api/ai:** 툴 실행기 7종(검색·시세·봉/지표·캐시 분석·뉴스·옵션·포트폴리오)과 절단 규칙 ([256024a](https://github.com/y0ngha/siglens/commit/256024a5acc9cbc06e15cb8c6c96d7bc66bd5444))
* **api/ai:** run_fresh_analysis·web_search 실행기와 미목킹 fetch 차단 ([e5946d9](https://github.com/y0ngha/siglens/commit/e5946d9dbdef9a818afbec00e5035565103c3bdb))
* **auth:** ai.siglens.io SSO 핸드오프(1회용 코드 + state 바인딩) ([3756a02](https://github.com/y0ngha/siglens/commit/3756a02cb6e9896a070e83a073b809abb92e18b7))
* **chat-conversation:** 대화·메시지 스키마(0035)·리포지토리·서버 액션 ([b05f735](https://github.com/y0ngha/siglens/commit/b05f735d341c064fcefc7c6cffd22f10dffb9de0))
* **i18n:** 링크 베이스 컨텍스트로 공유 헤더 링크를 호스트 인식으로 ([cdd2e11](https://github.com/y0ngha/siglens/commit/cdd2e113a311810924d5c6d46bad352395dc1d21))
* **layout:** 로고 락업 "SIGLENS AI" — AI 워드마크가 ai.siglens.io 진입점 ([bad4993](https://github.com/y0ngha/siglens/commit/bad4993da56073f71d15addb3dda130a6bfb9034))
* **layout:** 메인 헤더에 SiglensAI 진입점과 authNext 추가 ([5eb4ee9](https://github.com/y0ngha/siglens/commit/5eb4ee98ce4f1f18f8d627df32bf76ebe20f7dc5))
* **llm-provider:** DeepSeek 에이전트 어댑터·고정 모델 라우터·E2E fake ([9db26aa](https://github.com/y0ngha/siglens/commit/9db26aa87b046d08e64782b94ea364756a1e4fa4))
* **observability:** 에이전트 알람·런북·API 문서와 개인정보 고지 v4 ([ecc9dbd](https://github.com/y0ngha/siglens/commit/ecc9dbda235375cac2e6947c217599169f223b1e))
* **proxy:** ai.siglens.io 호스트 분기·robots·CSP·sitemap 404, 메인 /ai 301 ([bab29ea](https://github.com/y0ngha/siglens/commit/bab29eaca0cd085ef5a7d834d16ec7b32ec945f8))

# [0.73.0](https://github.com/y0ngha/siglens/compare/v0.72.0...v0.73.0) (2026-09-11)


### Bug Fixes

* **about:** 자산군 커버리지 가드에 /about 표면 등록, i18n skips 드리프트 정정 ([5e9f321](https://github.com/y0ngha/siglens/commit/5e9f321d7650d180b1406b168d8f823b9d29c258))
* **about:** PR 리뷰 반영 — 절대경로 import, JSON-LD [@id](https://github.com/id) 상수화, 지표 개수 동적 보간 ([7f2edbb](https://github.com/y0ngha/siglens/commit/7f2edbb091a658eb0853cadf86315dca6e438e27))
* **analysis-plain:** 쉽게보기 재작성의 길이 하한(too_short) 제거 ([d9a52c5](https://github.com/y0ngha/siglens/commit/d9a52c52903b81a4904296ddf57c20171e43940d))
* **fear-greed:** 공포·탐욕 지수 데이터 소스 및 계산 로직 정정 ([0a9a9e7](https://github.com/y0ngha/siglens/commit/0a9a9e7444f4efefb336c53e00430538a08980bd))
* **i18n:** PR 리뷰 반영 — PriceSource 반환 타입, 종합 분석 요약 헤딩, glossary 옛 용어 복원 ([3374c6b](https://github.com/y0ngha/siglens/commit/3374c6b804ef322780a9ab7003bc1fe916c4f5c2))
* PR [#799](https://github.com/y0ngha/siglens/issues/799) 리뷰 반영 — 보고 통화 헬퍼 통합, currency 테스트 보강 ([10a2308](https://github.com/y0ngha/siglens/commit/10a230855b37ae7bbf003ccef5dc80dc926c48cd))
* **seo:** /position 탭을 항상 noindex로 하고 sitemap에서 뺀다 — 2026-07 절벽 재감사 ([8c0138c](https://github.com/y0ngha/siglens/commit/8c0138c5eaef908d6ed4ae473649bc9d7813596b)), closes [#791](https://github.com/y0ngha/siglens/issues/791)
* **seo:** YMYL 문구 정비 및 SEO 타이틀 검증 ([6a2470f](https://github.com/y0ngha/siglens/commit/6a2470f6e69fa3754d7e31ea1a6bc29c83e027f7))


### Features

* **seo:** /about 소개·방법론 페이지 — 운영 주체·데이터 출처·면책을 밝힌다 ([50127a4](https://github.com/y0ngha/siglens/commit/50127a404174ec33eafcd41eb21d85b9938a7ad8))

# [0.72.0](https://github.com/y0ngha/siglens/compare/v0.71.0...v0.72.0) (2026-09-10)


### Bug Fixes

* **sitemap:** 종목 sitemap에 누락된 /position 탭을 싣는다 ([138e947](https://github.com/y0ngha/siglens/commit/138e9476f433d61d1ddf2f8a6bf9aac2c68e7c7c))
* **visitor:** 진단 컬럼 발효일 게이트를 제거하고 v3 발효일을 앞당긴다 ([5c7cb33](https://github.com/y0ngha/siglens/commit/5c7cb33fc347f41edbee8a00ef16025cfb10465b))


### Features

* market events 컨텍스트 소비자 구현 ([342fa58](https://github.com/y0ngha/siglens/commit/342fa587ea87ee57cf35f0f18921833b8d1ce1f3))
* wire model-tier system to siglens-core@1.0.0 ([dcd98fd](https://github.com/y0ngha/siglens/commit/dcd98fd1ac03808a23a72c3b03a10d8e80ee6067))

# [0.70.0](https://github.com/y0ngha/siglens/compare/v0.69.1...v0.70.0) (2026-09-05)


### Bug Fixes

* 사전조회에서 분석 이력 미저장 수정 ([74d7f3e](https://github.com/y0ngha/siglens/commit/74d7f3e296ac5fc6399eb0347e4ca02e216981b1))
* 실효 레벨 계산 단일화 및 보정값 우선순위 정리 ([b834967](https://github.com/y0ngha/siglens/commit/b8349678e54a9b8d84ec39b7fd7aac12166588b5))
* 중복된 ActionLevelsSource 타입 제거 ([9a9a14c](https://github.com/y0ngha/siglens/commit/9a9a14ca7f20356daba6fd1beb987f869837859c))
* **analysis:** 리뷰 지적 반영 - 타입 가드 및 변경 감지 강화 ([c960438](https://github.com/y0ngha/siglens/commit/c96043809ca9a9b6b6093965f8f9cf53149d5fd8))
* **analysis:** prior-analysis 가격을 양수로 검증 ([5261a50](https://github.com/y0ngha/siglens/commit/5261a50524234a75f85e399f1342225b6397293e))
* buildKeyLevelsBlock이 전달받은 effectiveLevels 사용 ([0aa1c8b](https://github.com/y0ngha/siglens/commit/0aa1c8b1bef22ff3198029b81b1706194a18ab19))
* entryPrices 검증 추가 및 중복 필터 제거 ([aba3bf1](https://github.com/y0ngha/siglens/commit/aba3bf13af25dea00e2102a1790088aa4169ef87))
* prior-analysis reconciledLevels 우선 적용 ([14c9b5e](https://github.com/y0ngha/siglens/commit/14c9b5e032f8de24e030d5b46486b106035b32c1))
* **share:** MAX_PLAIN_BYTES 근거 주석을 실제 가드 동작에 맞춘다 ([890870b](https://github.com/y0ngha/siglens/commit/890870b18eda305371dea54dda23d682c8f28871))


### Features

* 분석 이력 저장 및 조회 기능 추가 ([7854bf0](https://github.com/y0ngha/siglens/commit/7854bf09c4ec9969e3ddcd76c73536930b8e1b79))
* **share:** 공유 스냅샷에 쉽게보기 산문을 저장한다 ([ddb2fbe](https://github.com/y0ngha/siglens/commit/ddb2fbe27704cafce92ba72cc8d547dd7f02c3bf))
* **visitor:** visit_days에 진단 컬럼을 남기고 봇 판정을 넓힌다 ([ec17707](https://github.com/y0ngha/siglens/commit/ec17707c41cbc11b30c2639cc575ca4ca3c4323f))

## [0.69.1](https://github.com/y0ngha/siglens/compare/v0.69.0...v0.69.1) (2026-09-02)


### Bug Fixes

* **db:** db:seed:terms에 react-server 조건을 추가한다 ([b716a61](https://github.com/y0ngha/siglens/commit/b716a6132580967712a023500d9b881144721e87))
* **legal:** /terms·/privacy에 하루 재검증을 건다 ([72e7b0c](https://github.com/y0ngha/siglens/commit/72e7b0c0a616d0f6597aaf3944d2d599cf1df5ab))

# [0.69.0](https://github.com/y0ngha/siglens/compare/v0.68.0...v0.69.0) (2026-09-02)


### Bug Fixes

* **shared:** cf-connecting-ip를 우선해 IP 위조를 막는다 ([86945a0](https://github.com/y0ngha/siglens/commit/86945a0f8fba50fd94fdb6aa0c79bfd11cb23753)), closes [#783](https://github.com/y0ngha/siglens/issues/783)
* **visitor:** 리뷰 지적 3건을 반영한다 ([591e000](https://github.com/y0ngha/siglens/commit/591e000ace0b7eb5f0dd345d2c7b2d674508f3f1)), closes [#783](https://github.com/y0ngha/siglens/issues/783)
* **visitor:** DB 클라이언트 생성 실패도 204로 흡수한다 ([706713c](https://github.com/y0ngha/siglens/commit/706713cfd50e3627e57a6d22a2125dc0a4e42fd1))


### Features

* **db:** visitor_days 테이블을 추가한다 ([314eca0](https://github.com/y0ngha/siglens/commit/314eca0f672e264302b80c2d3398657c58895e22))
* **legal:** 개인정보처리방침 v2 — 방문자 통계 수집 고지와 위탁 업체 정정 ([7354abb](https://github.com/y0ngha/siglens/commit/7354abba372be3669e21a68e03d8df983cb8c57c))
* **legal:** 개인정보처리방침 v2 영어·일본어·중국어 번역을 추가한다 ([d34c89a](https://github.com/y0ngha/siglens/commit/d34c89ae7c6b2703e92327c717bf8e05d7ef1fb1))
* **legal:** 이용약관 영어·일본어·중국어 번역을 추가한다 ([3077519](https://github.com/y0ngha/siglens/commit/30775199a43c5a6ee4c4bcab810668240136ca57))
* **terms:** 시드 frontmatter의 locale로 번역을 적재한다 ([fce5f11](https://github.com/y0ngha/siglens/commit/fce5f116f119e9480317795ea8e6d2f08204f592))
* **terms:** 약관 본문 번역 적재 경로를 리포지토리에 추가한다 ([0b9d891](https://github.com/y0ngha/siglens/commit/0b9d8912b31f7219f5e498f58f209f248aa0883f))
* **visitor:** /api/presence 수집 라우트를 추가한다 ([ff7ceee](https://github.com/y0ngha/siglens/commit/ff7ceeeb25d47eeefddb538c79e4e9f5fee20635))
* **visitor:** 루트 레이아웃에 방문 비콘을 마운트한다 ([c75e2ef](https://github.com/y0ngha/siglens/commit/c75e2ef8b39fb8e2fc644ea99b79231e9d0991bf))
* **visitor:** 방문 비콘 클라이언트 컴포넌트를 추가한다 ([01916b1](https://github.com/y0ngha/siglens/commit/01916b145c5f91ef4ef609d6cd8ad8ed8efc5225))
* **visitor:** 방문자 가명 해시 함수를 추가한다 ([52de07f](https://github.com/y0ngha/siglens/commit/52de07f2f44e8c3916b2f7b6be9c55ecf5415684))
* **visitor:** 방문자 집계 리포지토리를 추가한다 ([9693e4f](https://github.com/y0ngha/siglens/commit/9693e4f5af1181ceeed00c53e682a69152fb27f4))
* **visitor:** yarn metrics 조회 스크립트를 추가한다 ([006b72b](https://github.com/y0ngha/siglens/commit/006b72b2653124a21a90203ef98410cb195ee12d))

# [0.68.0](https://github.com/y0ngha/siglens/compare/v0.67.0...v0.68.0) (2026-09-02)


### Features

* **seo:** 차트·종합 탭 meta description을 평이화 산문으로 바꾼다 ([eafa169](https://github.com/y0ngha/siglens/commit/eafa169170a65fc0bd9e125e516540c9b0cbfe1a))

# [0.67.0](https://github.com/y0ngha/siglens/compare/v0.66.0...v0.67.0) (2026-09-01)


### Bug Fixes

* 원화 종목의 손절·목표가 표기를 통화에 맞춘다 ([768da05](https://github.com/y0ngha/siglens/commit/768da054e04b8d6a7bd19aba96df2385a4067ebc))
* **analysis:** 봇 가드·통화 로케일·가드 오탐 수정 및 감사 결함 테스트 보강 ([4b7382e](https://github.com/y0ngha/siglens/commit/4b7382e6f28b59626f715bb6594f19ce122d4177))
* **analysis:** 크기 접미사 가드 추가, 프롬프트는 실측 근거로 v2 유지 ([5b8834b](https://github.com/y0ngha/siglens/commit/5b8834b4a424e39425f7293d5bf0107db1b4f9f0))
* **analysis:** 평이화 산문에 통화 단위를 붙인다 ([01907de](https://github.com/y0ngha/siglens/commit/01907de9fe711bd1245e08905d78bf28fe24a153))
* **analysis:** 평이화 실패가 분석을 죽이지 않게 하고 마감을 15초로 줄인다 ([2b6602c](https://github.com/y0ngha/siglens/commit/2b6602ce562d3eb69098a029c5f249e70ac39ecb))
* **analysis:** 프롬프트 예시를 그대로 베껴 없는 사실을 지어내던 것을 막는다 ([5dfb834](https://github.com/y0ngha/siglens/commit/5dfb8347950a0fbec11728c3909e81a48d901b27))
* **analysis:** 한국어 산문에 섞인 한자를 가드로 막는다 ([a44e56a](https://github.com/y0ngha/siglens/commit/a44e56af282392f764cbf4d4ea5fddf4ffec299d))
* **i18n:** lockedCta 키를 클라이언트 매니페스트에 등록 ([12d2e3d](https://github.com/y0ngha/siglens/commit/12d2e3d4237e84e3c8f43ce05364e5d5a95d5c59))


### Features

* **analysis:** 가드를 부분 수용으로 바꾸고 어휘 규칙을 다시 적용 ([6afa43b](https://github.com/y0ngha/siglens/commit/6afa43bc95b69300fb4389ac2de870fccd03a2de))
* **analysis:** 쉽게보기를 7개 탭 전부와 다국어로 확장한다 ([3e51ad8](https://github.com/y0ngha/siglens/commit/3e51ad8a3eef26c3d3e4265265f7398e0509c4a4))
* **analysis:** 현재 주가를 주입하고 모호한 값 표현을 막는다 ([8980d60](https://github.com/y0ngha/siglens/commit/8980d60c919508a4ed5213bad477e99b7e8dcedc))
* **analysis:** AI 분석 결과를 비전문가용 산문으로 다시 쓰는 쉽게보기 레이어 ([d183eab](https://github.com/y0ngha/siglens/commit/d183eabfa8e8132f01451d1786af2e799860919c))

# [0.66.0](https://github.com/y0ngha/siglens/compare/v0.65.0...v0.66.0) (2026-08-30)


### Bug Fixes

* 리뷰 반영 — 유닛 키 단일화 + 화이트리스트 판정 + lock 테스트 ([58e3459](https://github.com/y0ngha/siglens/commit/58e345927d5e30450989e92da8f72fe0ffd14801))
* 만들 수 없는 탭이 심볼을 영구 stale로 고정하던 문제 ([f093725](https://github.com/y0ngha/siglens/commit/f093725b93ed63517cd6dfe8f70474632a164cb7))
* **search:** PR [#776](https://github.com/y0ngha/siglens/issues/776) 리뷰 반영 — 배치 부분 실패 내성 + 백필 테스트 ([bf6ed95](https://github.com/y0ngha/siglens/commit/bf6ed9568026023ea25437179777032ebd4a56c8))


### Features

* **search:** 최근 검색 칩에 회사명 표시 + 검색창 폭·예시 문구 개선 ([8361bc2](https://github.com/y0ngha/siglens/commit/8361bc2ecdcb9bed94adfd509d3f63ff21c5a3fb))

# [0.65.0](https://github.com/y0ngha/siglens/compare/v0.64.0...v0.65.0) (2026-08-30)


### Bug Fixes

* CI 실패 2건 — i18n:lint의 로케일 의존 grep, 조건부 훅 3곳 ([bd063e5](https://github.com/y0ngha/siglens/commit/bd063e5e9c6d6695c837f61852b963a63ea1d86f))
* clientKeys 라우트 순서가 파일시스템 순회 순서에 의존 ([2f36114](https://github.com/y0ngha/siglens/commit/2f361145b49b5e90f95639828f85387a8a74d5f7))
* e2e 실패 3건 + 런타임 MISSING_MESSAGE 3건 ([37d35c2](https://github.com/y0ngha/siglens/commit/37d35c240c661a8698502f377289bb7641b61a95))
* i18n 산출물 정렬이 ICU 로케일에 의존해 CI 드리프트 검사 실패 ([f102dc0](https://github.com/y0ngha/siglens/commit/f102dc012d2c518d580d03480e721a17224c9f2a))
* i18n raw 키 노출 3건 + e2e 회귀 2건 ([44dd499](https://github.com/y0ngha/siglens/commit/44dd49907c5c2c32071e7cccba45e9ccab4c5c6f))


### Features

* 다국어 번역 및 추출 도구 완성 ([a2a0416](https://github.com/y0ngha/siglens/commit/a2a0416bcd9457c481c43f48dbc837e1494e2c8e))
* 다국어 지원 완성 — 지역화 자산명 추가 및 미추출 문자열 문서화 ([7d74451](https://github.com/y0ngha/siglens/commit/7d74451e2ff479706c77a2f29d6a4421bc5ee017))
* 백필에 --since 창 추가 (기본 6개월) ([f16e3c5](https://github.com/y0ngha/siglens/commit/f16e3c564c6a848b4de4df7af54674d1c026a996))
* 분석 결과 prose 다국어 번역 기능 추가 ([d461c16](https://github.com/y0ngha/siglens/commit/d461c16783d3b7e7692719111fe39569be7c6598))
* 언어 스위처에 지구본 아이콘 추가 ([8712887](https://github.com/y0ngha/siglens/commit/87128870a9ea20d1d9ee37414fe909b849d3118e))
* i18n 뉴스·경제·프로필 로컬라이제이션 및 SEO 정규화 ([69f1e72](https://github.com/y0ngha/siglens/commit/69f1e7220fa4ab841649832721fdd00d00965348))
* i18n 다국어 지원 + 라우팅 [locale] 개편 (next-intl 4.13.7) ([4c8a03a](https://github.com/y0ngha/siglens/commit/4c8a03ac23efef5b8e86e0515a90b28031d5201e))
* i18n 메시지 카탈로그 추출 및 테스트 인프라 ([792c64b](https://github.com/y0ngha/siglens/commit/792c64b5a1ad6e27428167c8243519438cefac1c))


### Performance Improvements

* React Doctor 경고 26 → 14 (score 71 → 83) ([bc5860f](https://github.com/y0ngha/siglens/commit/bc5860fe40c35fa0779a39f47250a9ba83cb8644))

# [0.64.0](https://github.com/y0ngha/siglens/compare/v0.63.1...v0.64.0) (2026-08-27)


### Bug Fixes

* **theme:** 리뷰 지적 9건 반영 — 죽은 API 제거 + 라디오 그룹 키보드 지원 ([ab3276d](https://github.com/y0ngha/siglens/commit/ab3276d44b2172308775062775a4997e0484fc72)), closes [#0](https://github.com/y0ngha/siglens/issues/0) [#22](https://github.com/y0ngha/siglens/issues/22) [#1](https://github.com/y0ngha/siglens/issues/1)
* **theme:** theme.ts JSDoc 위치 수정 (리뷰 지적) ([9c2637d](https://github.com/y0ngha/siglens/commit/9c2637de6e99b96338ba3ade62d43d8c23146e27)), closes [#14](https://github.com/y0ngha/siglens/issues/14)


### Features

* **theme:** 시스템 설정 따라가기를 기본값으로 ([803ffd6](https://github.com/y0ngha/siglens/commit/803ffd6354cc0a8fa37272b30bc4f02083f2b5ae))

## [0.63.1](https://github.com/y0ngha/siglens/compare/v0.63.0...v0.63.1) (2026-08-27)


### Bug Fixes

* **chart:** 모바일 차트가 눌리던 원인 3종 수정 ([555360d](https://github.com/y0ngha/siglens/commit/555360dbaf028ed67d1d509160aac960d12a6c6d))

# [0.63.0](https://github.com/y0ngha/siglens/compare/v0.62.2...v0.63.0) (2026-08-26)


### Bug Fixes

* 404/에러 페이지 테마 미적용 ([f40f4cb](https://github.com/y0ngha/siglens/commit/f40f4cb4fd68ba7fce222001bb1b7988d7c36c11))
* 감사 라운드 3 가드 정합성 결함 수정 ([99ae5a0](https://github.com/y0ngha/siglens/commit/99ae5a00af182fd4dd9498f8d2616fc3c3f4696d))
* 검색 오버레이 호버 명도 대비 반전 수정 ([8fa8d88](https://github.com/y0ngha/siglens/commit/8fa8d88239c64f70a37c932d8d863ec7ba5169b0))
* 구조화된 데이터 일관성 - FAQ·BreadcrumbList·뉴스개수 마크업 수정 ([aed5e22](https://github.com/y0ngha/siglens/commit/aed5e225db7d97126382a06dba64843fa74a1f71))
* 시맨틱 텍스트 토큰 대비 및 경제 지표 필터 수정 ([aee82f2](https://github.com/y0ngha/siglens/commit/aee82f2b84e94ae8e1744eb15b6f3aa551ca6a70))
* 의미론 색상 토큰 명암비 수정 ([1c11124](https://github.com/y0ngha/siglens/commit/1c1112452224b692729c12fd08d290b63f897e1a))
* 의미론 텍스트 토큰 가드 — 중첩 대괄호, 텍스트 접두어 확장, 실사용 알파 검증 ([d9909c5](https://github.com/y0ngha/siglens/commit/d9909c5f76919ddf8524439e7b0670d9bb1ffaeb))
* 토큰 검증 가드 6가지 결함 ([da736c3](https://github.com/y0ngha/siglens/commit/da736c3944291ecaca22d78adb71c0a0c7da68b1))
* 트렌드 배지 명도대비 불충족 ([4057035](https://github.com/y0ngha/siglens/commit/4057035fc60e9b7f0b37b18fe670a4ca24da392e))
* **a11y:** 라이트 테마 차트 지표 팔레트 ([#770](https://github.com/y0ngha/siglens/issues/770)) ([b1b0ddb](https://github.com/y0ngha/siglens/commit/b1b0ddb36f90d79d3a2aa637144143e2c433ba04))
* **a11y:** 라이트 테마에서 사라지던 컨트롤 경계 복구 ([fc61a4f](https://github.com/y0ngha/siglens/commit/fc61a4fd62718d80099f0ad369813249a11f6ace)), closes [#fff](https://github.com/y0ngha/siglens/issues/fff) [#f7f8fa](https://github.com/y0ngha/siglens/issues/f7f8fa)
* **a11y:** 모바일 탭 타깃 24×24 미달 2곳 ([f5a9e54](https://github.com/y0ngha/siglens/commit/f5a9e54d4545a31be55adb25a57af6e6aeeb9946))
* **a11y:** 알파 그래픽 대비 가드 + 404 테마 회귀 보호 ([2e7110c](https://github.com/y0ngha/siglens/commit/2e7110ce217082126b9e72cac90997c4deaa0361))
* **a11y:** 틴트 깊이에 따라 무너지던 텍스트 토큰과 컨트롤 경계 복구 ([52bc691](https://github.com/y0ngha/siglens/commit/52bc691e9aa4404b5c8741b4f29860038901b704)), closes [#0a574e](https://github.com/y0ngha/siglens/issues/0a574e) [#8c201c](https://github.com/y0ngha/siglens/issues/8c201c)
* **a11y:** 포커스 표시 3건 + 백테스팅 헤딩 구조 ([8eec0db](https://github.com/y0ngha/siglens/commit/8eec0db5fce54785b0943049526008e723dee9c9))
* **audit:** 남은 선재 결함 6건 — 배색 의미·색전용 심각도·빈 제출 ([3cd0029](https://github.com/y0ngha/siglens/commit/3cd0029cbcb5291361daee82432b7c751a163a51))
* **audit:** 선재 결함 10건 — 죽은 코드·거짓 범례·라우트 붕괴 ([76a2124](https://github.com/y0ngha/siglens/commit/76a21245416150f669d00f05e6130686e2f54fe8))
* **audit:** 인증 홉의 next 유실 + 범례가 가격 pane을 덮던 것 ([8825f6e](https://github.com/y0ngha/siglens/commit/8825f6e6c21bf6569a41d3c5d65713bc3a19230a)), closes [#09090b](https://github.com/y0ngha/siglens/issues/09090b) [#f7f8fa](https://github.com/y0ngha/siglens/issues/f7f8fa)
* **audit:** 페이지별 감사 배치 1 — 죽은 토큰 57개 + SEO·a11y 8건 ([331a872](https://github.com/y0ngha/siglens/commit/331a87222d8bc6cc6c2d6f29f448f7fdc5198762))
* **audit:** 페이지별 감사 배치 2 — 표면 토큰이 경계로 쓰인 47곳 ([8406573](https://github.com/y0ngha/siglens/commit/8406573f76dc849502cea30f6a51920d9906e84a)), closes [#1e293b](https://github.com/y0ngha/siglens/issues/1e293b) [#0f172a](https://github.com/y0ngha/siglens/issues/0f172a) [#ef5350](https://github.com/y0ngha/siglens/issues/ef5350) [c62828/#b3261e](https://github.com/y0ngha/siglens/issues/b3261e)
* **auth:** 오픈 리디렉트 차단 + 인셋 면 자리표시자 가시성 ([15e417d](https://github.com/y0ngha/siglens/commit/15e417d86d0a3b770809ec0daf53dc2dd447cca1)), closes [#e6e8ec](https://github.com/y0ngha/siglens/issues/e6e8ec) [#eff0f3](https://github.com/y0ngha/siglens/issues/eff0f3)
* **backtesting:** 라이트 테마 배지 대비 AA 미달 수정 ([02eafba](https://github.com/y0ngha/siglens/commit/02eafba549b9b5680f84d1b05195a5e553a2e26c))
* **backtesting:** 히어로 구분선 제거와 통계값 서체 통일 ([b41ce32](https://github.com/y0ngha/siglens/commit/b41ce32572a3a65a5ceb2934da4082104590b5ab))
* **chart:** 두 줄 라벨 중간 잘림 + 판단 순서 + 상수 주석 정정 ([ba90d8f](https://github.com/y0ngha/siglens/commit/ba90d8f3cef19f2a1c4660df4ff4249451607e37))
* **chart:** 모바일 범례가 차트를 덮고 가격 패널이 굶던 문제 ([af600d2](https://github.com/y0ngha/siglens/commit/af600d232efd04eefecacb45eac3456b8ece2267))
* **chart:** 배선·불변식·서브패널 하한 + 라벨 배경판·로고 회피 ([ffeea14](https://github.com/y0ngha/siglens/commit/ffeea14bf47d28a5f09c0b560293d60a2f61979f))
* **chart:** 보조 pane 라벨이 아래 pane을 침범하던 문제 ([e45a2c1](https://github.com/y0ngha/siglens/commit/e45a2c189a9477b4b2f2fc79244c7d7f6b741599))
* **chart:** 차트 탭 정렬·라벨 위계·잠금 버튼 대비 + dialog 중앙정렬 복원 ([e7adf7d](https://github.com/y0ngha/siglens/commit/e7adf7db95433371f6980edb6310012201a04f77))
* **chart:** 테마 토글이 차트를 백지로 만들던 결함 수정 ([e633c66](https://github.com/y0ngha/siglens/commit/e633c665811f2d20d10fc2946e6c9bec1a19389b))
* **congress:** 중복 key React 에러 제거와 표 헤더 한글 uppercase 수정 ([5541eff](https://github.com/y0ngha/siglens/commit/5541eff8325ee5b787d98fccfe6b8360e0749910))
* **dashboard:** 섹션 제목 위계 역전 수정 및 HEADING_SECTION 토큰화 ([8fce264](https://github.com/y0ngha/siglens/commit/8fce264b1a298985b2132d7242b7a62a75e8f40d))
* **dashboard:** 섹터 그룹 그리드가 모바일에서 카드를 넘치던 문제 수정 ([8bc42a4](https://github.com/y0ngha/siglens/commit/8bc42a4a7bbe514930558a254eeba4fd423b0371))
* **dashboard:** expected 소절에서 개수가 제목을 앞서던 대비 역전 수정 ([e2a4de0](https://github.com/y0ngha/siglens/commit/e2a4de09b51416d3c66ce54370a111346b980ef5))
* **design:** Tailwind 스캔 범위 실제 적용 + SVG 글자색 가드 확장 ([8e7674f](https://github.com/y0ngha/siglens/commit/8e7674f477c6a53960a5d52aac435530774b9cc4))
* **economy:** 보이지 않는 FAQ 구조화데이터 해소와 소제목·컨트롤 경계 정리 ([fea94f8](https://github.com/y0ngha/siglens/commit/fea94f8dacf09320e8f60c582eb742c95eed2e21))
* **fear-greed,share:** 헤딩 위계 통일 + h2→h4 레벨 건너뜀 해소 ([078a6fd](https://github.com/y0ngha/siglens/commit/078a6fd611e97ca88a0ecf3d78c94c2d1ee00884))
* **fear-greed:** 감사 지적 반영 — 막대 대비·표면 방향·현재 타일 강조 ([20c5702](https://github.com/y0ngha/siglens/commit/20c5702fdd9ddc5f18cc98a2f58f8dca33effcb8))
* **fear-greed:** 게이지 GREED 아크 대비 미달 수정 ([824a43d](https://github.com/y0ngha/siglens/commit/824a43dc94f580c8343a7e62aa30370cfa1a610c))
* **fear-greed:** GREED 알파 체인 나머지 두 곳과 낡은 주석 정리 ([db1f118](https://github.com/y0ngha/siglens/commit/db1f1181acf9bdcfff52432fedd2b8407ec7d7f4)), closes [#26a69a](https://github.com/y0ngha/siglens/issues/26a69a)
* **financials:** 분기↔연간 토글이 재무 수치를 뒤섞던 문제 수정 ([25e13c7](https://github.com/y0ngha/siglens/commit/25e13c74e266bd7225b63d7c30e434f4458250b9))
* **fundamental,financials:** 헤딩 위계 통일 + 등급 배지 AA 복구 ([3c7202b](https://github.com/y0ngha/siglens/commit/3c7202b03024889c0b8b731be0bf8aa909f254d5))
* **guards:** 의미 색 텍스트 토큰 가드 확대 및 변형 벗김 ([84f643a](https://github.com/y0ngha/siglens/commit/84f643a5b3ed14e4e25ecb534b0d96a74c933b54))
* **home:** 히어로 h1 크기를 뷰포트 대신 글상자 폭 기준으로 전환 ([76538a0](https://github.com/y0ngha/siglens/commit/76538a01657a8863033147d7b912df31bb4655c7))
* **news:** /news/us 인트로가 카드 동작을 잘못 설명 ([c822c22](https://github.com/y0ngha/siglens/commit/c822c2247e44fa4a18b14af22278faf0f153f102))
* **news:** 뉴스 탭 헤딩 위계를 토큰으로 통일 ([f4b742b](https://github.com/y0ngha/siglens/commit/f4b742b3a82d8aaeb87c65954924e6528abfca0d))
* **news:** 다이제스트 h2 토큰 누락과 인덱스 h2 과대 크기 수정 ([15d1878](https://github.com/y0ngha/siglens/commit/15d1878e0469d65a0a7f35856745c304f47c3672))
* **news:** 색을 상속받아 h1과 같아지던 하위 제목 2종 수정 ([0016e69](https://github.com/y0ngha/siglens/commit/0016e693a443b8249e6d18865eed33650b35ec3b))
* **options,congress:** 데이터 상태에 따라 네 가지로 갈리던 섹션 제목 통일 ([650fe44](https://github.com/y0ngha/siglens/commit/650fe44e2c237f061ebe3d37fdce36ba8d2b1e27))
* **overall:** 종합 탭 헤딩 위계를 토큰 하나로 통일 ([2c0c4e9](https://github.com/y0ngha/siglens/commit/2c0c4e92184ca60be86d63b1933e25b5f4c9ce47))
* **review:** PR [#771](https://github.com/y0ngha/siglens/issues/771) Claude 리뷰 블로커 11건 반영 ([2669a75](https://github.com/y0ngha/siglens/commit/2669a752ac846e764f4a1e1a24c2a646777e744f)), closes [#18](https://github.com/y0ngha/siglens/issues/18) [#22](https://github.com/y0ngha/siglens/issues/22)
* **share:** 공유 링크 설명에 원시 소수가 나가던 문제 수정 ([e06bdb0](https://github.com/y0ngha/siglens/commit/e06bdb0bfb53683d06c923bebc5c9e2a10159d30))
* **symbol:** 차트 라우트 정렬 회귀와 탭 라벨 이중 패딩 수정 ([73e7fb4](https://github.com/y0ngha/siglens/commit/73e7fb466877a843870699129af24ebf180f7339))
* **symbol:** 폴백 셸 정렬 누락과 조건부 화면의 한글 uppercase 수정 ([04972ba](https://github.com/y0ngha/siglens/commit/04972badc60bf105482ec81b1f4d24a1b5fbb623))
* **symbol:** 폴백 헤더 셸을 실제 헤더와 같은 구조로 맞춰 CLS 제거 ([b8f48eb](https://github.com/y0ngha/siglens/commit/b8f48eb05bb8f7c34cab92eb290b3f4b80c2aaf9))
* **symbol:** 헤더가 본문과 어긋나던 문제 수정 — symbol-container 도입 ([df28bfd](https://github.com/y0ngha/siglens/commit/df28bfd1f23b657087f9d9ae81e3e134d9c76b18))
* **symbol:** main에 w-full 누락으로 생기던 폭 축소·중앙정렬 수정 ([db4ccb7](https://github.com/y0ngha/siglens/commit/db4ccb758fc8b3795540095155e71d30b2047d25))
* **tabs:** 탭 스트립 거터를 page-container에 맞추고 활성 탭을 뷰로 스크롤 ([7d31d9f](https://github.com/y0ngha/siglens/commit/7d31d9fcf320cd31442e13c492d472e5a0f780e6))
* **tabs:** 활성 탭 스크롤이 페이지를 세로로 끌어올리던 문제 수정 ([bd8f84d](https://github.com/y0ngha/siglens/commit/bd8f84db6b2930a93cc4aafa9e516f0a012bc6c8))
* Tailwind 스캔 범위를 src/로 한정해 문서 클래스 누출 방지 ([9e6f7d3](https://github.com/y0ngha/siglens/commit/9e6f7d3a4cd2ed8222912ca194ae7a57a4d2ae08))
* **theme:** 404 에러 셸 테마 적용 + OI 막대 라이트 대비 ([d40d270](https://github.com/y0ngha/siglens/commit/d40d270bcc198ae3addce7e4a792f8e5e204b667))
* **tokens:** 차트 토큰을 의미 색 텍스트 토큰으로 통일 ([a4754a5](https://github.com/y0ngha/siglens/commit/a4754a5da78801500667ecd6fc15102a3d3b6302))
* **ui:** 테마 눈먼 인셋 + nav 패널 id 충돌 ([9dbf197](https://github.com/y0ngha/siglens/commit/9dbf1978633be7537bdeecd1721df80d1dd8d7d7))
* **ui:** 푸터 사이트맵 카테고리화 + 심볼 상단 크롬 폭 정렬 ([5489db1](https://github.com/y0ngha/siglens/commit/5489db1cfcefea7adf9f869686565f94298278af))


### Features

* 다크 테마 시스템 및 접근성 개선 ([a2475ce](https://github.com/y0ngha/siglens/commit/a2475ceebcfd6f169d494120af90ed4b45c7040f))
* 디자인 토큰 시스템 2계층화 및 다크/라이트 테마·AAA 명암비 지원 ([2568748](https://github.com/y0ngha/siglens/commit/256874842fa46b856463156fcad0ef2c430fb735))
* 컨트롤 보더 토큰 조정 및 컴포넌트 수정 ([8cd75f3](https://github.com/y0ngha/siglens/commit/8cd75f33abe7d97948c40fbceba2f102c4d7d3c1))
* **layout:** 전역 크롬 전폭화 + 푸터 2축 재배치 ([c45602f](https://github.com/y0ngha/siglens/commit/c45602febc7eae0fedbad0bda305805ea887498c))


### Performance Improvements

* **home:** 404 테마 폴백이 만든 first-load 17.3KB 회귀 제거 ([bec100a](https://github.com/y0ngha/siglens/commit/bec100a7faf52c39cc37836a460da17f050ec2b7))


### Reverts

* not-found.tsx 불필요한 테마 스크립트 제거 ([9cf65c0](https://github.com/y0ngha/siglens/commit/9cf65c094ffa2f82aeef842418ff6958c023455a))

## [0.62.2](https://github.com/y0ngha/siglens/compare/v0.62.1...v0.62.2) (2026-08-24)


### Bug Fixes

* **seo:** 관련 종목 칩을 페이지 스크롤로 접근 가능하게 옮기고 footer 저작권 줄바꿈 수정 ([a2121a4](https://github.com/y0ngha/siglens/commit/a2121a47476345132017bec8581d476409ccb90e))

## [0.62.1](https://github.com/y0ngha/siglens/compare/v0.62.0...v0.62.1) (2026-08-24)


### Bug Fixes

* **seo:** 한글명 정준화로 화면 간 표시 불일치 55종 통일 ([ba49b08](https://github.com/y0ngha/siglens/commit/ba49b08e5648f09c9b3bd9d5a0f2e75648db6bd9))


### Performance Improvements

* **seo:** 심볼 레이아웃 칩에서 bars 캐시 제거로 RSC 페이로드 최소화 ([398778f](https://github.com/y0ngha/siglens/commit/398778f7355279dcaa07f655a7e20eecf6cd5537))

# [0.62.0](https://github.com/y0ngha/siglens/compare/v0.61.1...v0.62.0) (2026-08-24)


### Features

* **seo:** 심볼 페이지 SEO 결함 3종 수정 (고아링크·콘텐츠게이트·JSON-LD) ([7be2222](https://github.com/y0ngha/siglens/commit/7be2222277ae26f6a07192f9c330d55aff884fa9))

## [0.61.1](https://github.com/y0ngha/siglens/compare/v0.61.0...v0.61.1) (2026-08-24)


### Bug Fixes

* /market 섹터 허브가 링크하는 23종 색인 차단 해제 + 차단 페이지 메타 고유화 ([1952d4a](https://github.com/y0ngha/siglens/commit/1952d4ab51f0bacb7cd838686ddb77c38185070a))
* 리뷰 반영(noindex 분기 17곳 통일) + GSC 실측 수요 96종 색인 개방 ([460e107](https://github.com/y0ngha/siglens/commit/460e107d088ce8e3be99ba72ed50e4f7a03c00bc)), closes [#764](https://github.com/y0ngha/siglens/issues/764)

# [0.61.0](https://github.com/y0ngha/siglens/compare/v0.60.1...v0.61.0) (2026-08-23)


### Features

* 컨플루언스·손익비를 결정론적으로 계산해 프롬프트와 화면에 붙인다 ([#763](https://github.com/y0ngha/siglens/issues/763)) ([0904b19](https://github.com/y0ngha/siglens/commit/0904b1904c231e33e3dcbe0bbe6d7a411d3b3dcc))

## [0.60.1](https://github.com/y0ngha/siglens/compare/v0.60.0...v0.60.1) (2026-08-21)


### Bug Fixes

* 제휴사 목록 외국 심볼 필터링 추가 ([390fe41](https://github.com/y0ngha/siglens/commit/390fe41fc507db7586103c3a3ecab005dad49d35))
* 클라이언트 에러 리포트 UA 및 언어 컨텍스트 추가 ([9019b6c](https://github.com/y0ngha/siglens/commit/9019b6cd8f566aa8997c68c8da45b9efeae0a0cd))
* Yahoo 옵션 어댑터 정상 조건 로깅 제거 ([b2e1559](https://github.com/y0ngha/siglens/commit/b2e15590503e1928ad481bfb07183c57ba4ba673))

# [0.60.0](https://github.com/y0ngha/siglens/compare/v0.59.4...v0.60.0) (2026-08-20)


### Bug Fixes

* 검색 오버레이 검증 오류 수정 ([ca9afed](https://github.com/y0ngha/siglens/commit/ca9afede9dfa69aa612a07f7e37cf65cce486d05))
* 리뷰 피드백 반영 - 렌더 순서 및 JSDoc 정리 ([c6c489b](https://github.com/y0ngha/siglens/commit/c6c489b9117b334a64e93dc88f7ba04adc1a8067))
* 훅 선언 순서 및 포커스 관리 수정 ([6db78a0](https://github.com/y0ngha/siglens/commit/6db78a0a6d8e0c3bd7ffb16ed8a814f7b83d1d38))
* Hook declaration order (useState/useRef → custom hooks → useCallback/useMemo → derived → handlers → useEffect) ([925dc8f](https://github.com/y0ngha/siglens/commit/925dc8fc2b8a0627e588eebff0ade8bfb8fe2f8e))


### Features

* 모바일 검색 오버레이 도입 ([e7229b2](https://github.com/y0ngha/siglens/commit/e7229b2e5e7c2c4d97a2ccf1d5e2272e137f2bc6))

## [0.59.4](https://github.com/y0ngha/siglens/compare/v0.59.3...v0.59.4) (2026-08-20)


### Bug Fixes

* PR 리뷰 지적 반영 — 토큰 등록·매직넘버 추출·반환 타입 명시 ([47305a5](https://github.com/y0ngha/siglens/commit/47305a5079439bfd204651804950ec4e8685970c)), closes [#e2e2e4](https://github.com/y0ngha/siglens/issues/e2e2e4)


### Performance Improvements

* 모바일 바텀시트 첫 표시를 2.9초에서 0.2초로 단축 ([ac0323c](https://github.com/y0ngha/siglens/commit/ac0323cbf57092ffa0fb4918e08d40fa948eed69))

## [0.59.3](https://github.com/y0ngha/siglens/compare/v0.59.2...v0.59.3) (2026-08-20)


### Bug Fixes

* 드레인 중 selfcheck가 P1 알람을 오탐시키던 것 차단 ([fa5b89f](https://github.com/y0ngha/siglens/commit/fa5b89fffa004e35733661b44bc2a48b4f9ac6d9))
* 로그 메트릭 필터 19개에 defaultValue=0 추가 — 알람이 스스로 복구되게 ([f21c7a6](https://github.com/y0ngha/siglens/commit/f21c7a66c63c66b8646c8ec0394f32bcd422324f))
* 셸 스크립트의 조용한 실패 3종 제거 ([894d7ab](https://github.com/y0ngha/siglens/commit/894d7abd740325eec5d2e8406f6781017dab764a))

## [0.59.2](https://github.com/y0ngha/siglens/compare/v0.59.1...v0.59.2) (2026-08-19)


### Bug Fixes

* systemd 유닛 기동을 비동기로 분리해 부팅 중단 해소 ([3ad2038](https://github.com/y0ngha/siglens/commit/3ad203842e302a64c1acd238fbf074a838887c49))

## [0.59.1](https://github.com/y0ngha/siglens/compare/v0.59.0...v0.59.1) (2026-08-19)


### Bug Fixes

* user-data 크기 상한을 상수화하고 gzip 재현성·개행 보존 반영 ([f7962e5](https://github.com/y0ngha/siglens/commit/f7962e59183c2197a38b11fc195ae7cf3fc91e0f))
* user-data를 gzip 압축해 EC2 16KB 상한 회피 ([bb87591](https://github.com/y0ngha/siglens/commit/bb87591cacfb0f2409a0f5ee1b0ce592a2986817))

# [0.59.0](https://github.com/y0ngha/siglens/compare/v0.58.0...v0.59.0) (2026-08-19)


### Bug Fixes

* 자체 결함 및 알람·캐시 정비 ([8334df8](https://github.com/y0ngha/siglens/commit/8334df8eebe455a5219d1669da2b0942a5c3d322))
* claude-review 지적 반영 — 메트릭 필터 제약 + 테스트 ([5169b58](https://github.com/y0ngha/siglens/commit/5169b58bf93dbf6b4f44c9d15c808fe6bacb1939)), closes [#4](https://github.com/y0ngha/siglens/issues/4)
* claude-review suggestion 반영 — 게이트 상수 export + 예산 하한 ([9deca21](https://github.com/y0ngha/siglens/commit/9deca215ffd4e294094c4bd7b4d89e6c44e5bdee))
* HTTP 상태 코드를 node:http2 상수로 교체 (CONVENTIONS.md) ([65a059f](https://github.com/y0ngha/siglens/commit/65a059f9bc45332ba3a98d6489aa37279e9a83e8))
* SSR/클라 기준 차이를 명시해 요약 수치 노출 ([ed7f613](https://github.com/y0ngha/siglens/commit/ed7f61395fc6cbab8650cca1394bf6c5aa1311d9))


### Features

* 자체 클라이언트 에러 수집 (Sentry 대체) ([75261ba](https://github.com/y0ngha/siglens/commit/75261bad97269edc17db13beaf835650cbcc560c))
* thin-content 게이트 + fear-greed/congress 타임시리즈 요약 ([2c0c4ba](https://github.com/y0ngha/siglens/commit/2c0c4ba53c1d6b752f3ba8e3c47de62dd563a73b))


### Performance Improvements

* 스킬 전시용 프로젝션 분리로 RSC 페이로드 84% 축소 ([106d754](https://github.com/y0ngha/siglens/commit/106d75491c4c229593a767373353057485f4c24a))
* AWS 비용 절감 — Redis 캐시 스탬피드 제거 + FETCH 엔트리 크기별 분리 ([beb5b88](https://github.com/y0ngha/siglens/commit/beb5b883601ad41c7dd4bc7858d6c5ff6e5c08a2))
* economy 페이지의 RSC/클라이언트 경계 정비 ([a021afe](https://github.com/y0ngha/siglens/commit/a021afeb02b92404811a9e8e80d91934fa37a38f))

# [0.58.0](https://github.com/y0ngha/siglens/compare/v0.57.1...v0.58.0) (2026-08-19)


### Bug Fixes

* 색인 대상 라우트의 robots 메타를 명시로 전환 ([2531d69](https://github.com/y0ngha/siglens/commit/2531d69d322b2d139a8f42224ca4fa3e172a3e15))
* 코드리뷰 지적사항 반영 — 컨벤션 위반 되돌리기 ([af5b85e](https://github.com/y0ngha/siglens/commit/af5b85e8d9549cdc5b0a4c46b1c0aaea2f88aa79))
* **dashboard:** 주 제목에 min-w-0 누락 — 긴 한국어명이 카드를 넘치던 문제 ([a06217e](https://github.com/y0ngha/siglens/commit/a06217ec0fe5113ffea1cac39e23ae4cbb45f5f3))
* **dashboard:** 한국 시세 카드 제목이 KRX 숫자이던 문제 ([1695499](https://github.com/y0ngha/siglens/commit/16954999b709a1893f7f87c433c1b63e0c8a47c1))


### Features

* SEO 미해결 항목 해소 + RSC 지표 페이로드 70% 축소 ([f41c367](https://github.com/y0ngha/siglens/commit/f41c36722b7304341803ce69612c5fde89575535)), closes [#719](https://github.com/y0ngha/siglens/issues/719)


### Performance Improvements

* 서버 전용 SDK가 클라이언트 번들로 새던 경로 차단 ([3299f36](https://github.com/y0ngha/siglens/commit/3299f3674566a8d15ab007ec23cb5a0bc97e2106))
* HTML 압축 활성화 + RSC 페이로드 축소로 전 라우트 CWV 개선 ([fe35496](https://github.com/y0ngha/siglens/commit/fe35496a2f9e7587e375ba15fd6f9c0e87e46e5d))

## [0.57.1](https://github.com/y0ngha/siglens/compare/v0.57.0...v0.57.1) (2026-08-19)


### Bug Fixes

* **build:** scripts 타입체크에 Next 앰비언트 진입점 추가 — v0.57.0 배포 실패 수정 ([c87a741](https://github.com/y0ngha/siglens/commit/c87a7417224be0c17d0e62f26cb9499054b1f995))

# [0.57.0](https://github.com/y0ngha/siglens/compare/v0.56.0...v0.57.0) (2026-08-19)


### Bug Fixes

* **build:** scripts typecheck를 추적 파일로 한정 — 릴리스 push 중단 수정 ([97d601d](https://github.com/y0ngha/siglens/commit/97d601df063daa595294778011d5c70e2950e5ba))
* **e2e:** /news 3지역 허브 재편에 맞춰 news-hub 스펙 갱신 ([75c78ff](https://github.com/y0ngha/siglens/commit/75c78ffcc5df2acbad102eaa3e50ac41f094f9c4))
* **e2e:** 헤더 드롭다운 동선 반영 + 한국 종목 공탐지수 상위 링크 시장별 분기 ([37f70ea](https://github.com/y0ngha/siglens/commit/37f70ea72751aa08abb014bd061c0b9e16af3655))
* **scripts,dashboard:** seed 백필이 20건에서 조용히 멈추던 문제 외 3건 ([34c48ae](https://github.com/y0ngha/siglens/commit/34c48aee542665ebefabed129b56782d8c556dd2))
* **scripts:** typecheck 사각지대에 숨어 있던 core API 드리프트 정리 ([6b375fc](https://github.com/y0ngha/siglens/commit/6b375fc6616991b625992d4049e20b5a156e08ed))


### Features

* **market:** core 0.48.0 배선 — 시장 컨텍스트를 프롬프트에 데이터로 전달 ([3f0d9b8](https://github.com/y0ngha/siglens/commit/3f0d9b89b18152627ee0458e8572103eb5223d14))
* **nav:** 미국·한국·암호화폐 3자산군 동선 재편 + 한국 시장 4개 화면 ([28e6c2a](https://github.com/y0ngha/siglens/commit/28e6c2abeca5f4caab6cd764d5b005f97f22e9f4))
* **ux:** 미국·한국·암호화폐 3자산군 UX 재편 ([dc5924b](https://github.com/y0ngha/siglens/commit/dc5924bb5d4d4efb8d637740aa8b875178acb71e))

# [0.56.0](https://github.com/y0ngha/siglens/compare/v0.55.0...v0.56.0) (2026-08-18)


### Bug Fixes

* 감사 라운드 13 — 무한 폴링, 새는 스로틀, 공허한 가드 ([8681f79](https://github.com/y0ngha/siglens/commit/8681f79bc08487a35eafdf381ff912b358864a53))
* 감사 라운드 5 — 장중 defer 배선 가드 + 아웃바운드 타임아웃 ([40e3096](https://github.com/y0ngha/siglens/commit/40e3096936b60921b4861066906733c7ad130233))
* 감사 라운드 6 — 닿지 않는 예산과 반증된 주석 예시 ([d058f3f](https://github.com/y0ngha/siglens/commit/d058f3fe2f2caa8023936efc94d5f97af37ccd4c))
* 뉴스 재적재 스로틀을 사람 경로에도 적용 ([a08d905](https://github.com/y0ngha/siglens/commit/a08d905370788982cf5b4c38e34d20bf7f1da994))
* 뉴스 탭 원화 표기 + 계약 변경 테스트 보강 ([75254cc](https://github.com/y0ngha/siglens/commit/75254ccf1982e3db9f72448d97232076d2ab6f47))
* 리뷰 지적 반영 — drain 헬퍼 반환 타입, 중복 import 통합 ([bc2033a](https://github.com/y0ngha/siglens/commit/bc2033a52f76edfcb4f460f9bdee14450398f311))
* 방문자 뉴스 보강에 상한이 없어 첫 마운트가 최대 1,000회 LLM 왕복이었다 ([a294034](https://github.com/y0ngha/siglens/commit/a2940347546ff67ab257c19f995804328282b11a))
* 상폐 리컨사일이 미국 종목까지 대조하던 문제 ([cea6b58](https://github.com/y0ngha/siglens/commit/cea6b58288a9cf874892b52ca542b60bc5d7cd23))
* 상폐 종목 한글명이 캐시에 가려지던 문제 ([2212d9f](https://github.com/y0ngha/siglens/commit/2212d9f568f43d82ae2a034b89945a76155d84d5))
* 상폐·재상장 대량 업데이트도 배치로 분할 ([af43287](https://github.com/y0ngha/siglens/commit/af43287e611c9c41987e9533c22eb267ca3289cf))
* 수집 예산이 드레인 전체가 아니라 fetch 구간만 덮고 있었다 ([e66fc5b](https://github.com/y0ngha/siglens/commit/e66fc5ba121c30221e818356efbd98957c14c023))
* 영문명 노출 판정 공유 + JSON-LD 반환 타입 명시 ([9b43970](https://github.com/y0ngha/siglens/commit/9b43970d91b5aeefad8dfde075201882f494ae9b))
* 자산군 커버리지 단일 소스화 + 자동완성 국내 영문명 억제 ([0fe7e86](https://github.com/y0ngha/siglens/commit/0fe7e86ca957c9075a01d7e9be5ffc844c738252))
* 잘못 라벨된 티커 2종 제거 + 홈 타이틀 폭 + /market 색인성 ([02c5e06](https://github.com/y0ngha/siglens/commit/02c5e0696ff68595271001b91f4d379a31e364ae))
* 정체 종료가 살아 있는 보강 라운드를 자르던 것 + 시장 뉴스 폴러에도 이식 ([9eeff3e](https://github.com/y0ngha/siglens/commit/9eeff3ec7c1d78053cdacd2254e164272042d2c3))
* 종목 전환 레이스 + 조기 종료 조건 미고정 ([c37c205](https://github.com/y0ngha/siglens/commit/c37c2058525a89cda08f6c3e3ff990ec42e57c67))
* 종목 헤더가 국내 종목에 영문 법인명을 붙이던 문제 ([20217f8](https://github.com/y0ngha/siglens/commit/20217f8f2f32ac29ba60afaec81b216f0d9c13e8))
* 차트 탭 포지션 카드의 원화 표기 + 감사 지적 3건 ([9861cb7](https://github.com/y0ngha/siglens/commit/9861cb7030419f19c45f6b23aed08699874e6949))
* 크론이 매일 영문 종목명을 한글 placeholder로 되돌리던 회귀 ([924897f](https://github.com/y0ngha/siglens/commit/924897fdf08617a08a37a9c92c0a8bb9f8143c1c))
* 펀드명 안전망이 리츠의 Corporation 노드를 지우던 회귀 ([6f62ccf](https://github.com/y0ngha/siglens/commit/6f62ccf8f401ff59f568cc331f0f467d64310162))
* 포지션·포트폴리오 화면의 원화 표기 ([fb34c2c](https://github.com/y0ngha/siglens/commit/fb34c2c2c050b00fec15e8735ef0c423e55f9fc4))
* 한국 종목 런타임 경로 하드닝 — yahoo 타임아웃·degrade·통화 표기 ([80a7aa5](https://github.com/y0ngha/siglens/commit/80a7aa5df4172b795a93a60153c9578d54dabe8b))
* import/first 위반 수정 + upsert 실패 기사 후보 제외 ([751dbb0](https://github.com/y0ngha/siglens/commit/751dbb096829b7192ef544f04444036c050c77be))
* KR ETF 오분류와 e2e 계약 오류 수정 ([400995b](https://github.com/y0ngha/siglens/commit/400995b317c14d472b16b32261357735e1af0690))
* KRX 캘린더 지평선 연장 + /overall degrade 게이트 ([44fc4b1](https://github.com/y0ngha/siglens/commit/44fc4b1533dee5d9cadc40c7e4e978580441d992))
* KRX 휴장일 캘린더 + 네이버 표기 + 시장별 장마감 캡션 ([5f4c536](https://github.com/y0ngha/siglens/commit/5f4c536b8658b695ddf1b9841e55bb3e18071540))
* prewarm 크론이 뉴스 카드 보강 단계를 건너뛰던 문제 ([34c11ed](https://github.com/y0ngha/siglens/commit/34c11edbc109b6ca3c6dc62a12d09cd7abda688e))
* prewarm 회전이 KR 상위 5종목을 영구 기아시키던 문제 ([fe03ed3](https://github.com/y0ngha/siglens/commit/fe03ed30afecec3ce1486f9f47c1e995c72ea724))
* react-doctor 81 → 85 (Great) — effect 기반 상태를 렌더/외부 스토어로 ([c48c605](https://github.com/y0ngha/siglens/commit/c48c60579b63f7e3c4b460a6becbd50fe06ebe36)), closes [#713](https://github.com/y0ngha/siglens/issues/713)
* react-doctor 스캔 범위에서 에이전트 워크트리·생성물 제외 ([d050ea5](https://github.com/y0ngha/siglens/commit/d050ea5ddf989181a945bc907236d1fafc422526))
* **review:** useDialog 훅 선언 순서 규약 준수 ([a5fe2cd](https://github.com/y0ngha/siglens/commit/a5fe2cd2e5dcbed5ff622e0cc7a0f82956828984))
* SEO 감사 5건 + 옵션 없는 시장에 옵션을 말하던 세 호출부 ([635ee11](https://github.com/y0ngha/siglens/commit/635ee11fbac4201a57ff5d560a7f679a8e18344d))


### Features

* 자동완성을 회사명 → 티커 순서로 ([3903f22](https://github.com/y0ngha/siglens/commit/3903f22aed48037917f809f28dfb8684ad7117cc))
* 한국 상장 종목 SEO 표면 정비 ([862715c](https://github.com/y0ngha/siglens/commit/862715c4f5f1f8042e4370b2fe131d742126b2c2))
* 한국 종목 마스터 상장 상태 관리와 일 1회 동기화 ([c9ca5ff](https://github.com/y0ngha/siglens/commit/c9ca5ff5fd5601a5949e4a5153bde8cf93bbfa34))
* KR sitemap 범위 결정과 시장별 prewarm 경계 ([d19a660](https://github.com/y0ngha/siglens/commit/d19a6600e573716a831987ed5fca07a0c0587ac8))


### Performance Improvements

* 기사 본문을 읽기 단계에서 뺀다 — 두 뉴스 슬라이스 모두 ([fb77faa](https://github.com/y0ngha/siglens/commit/fb77faaf30d7e743421f6c4fcaff50fb4d15e315))
* 기사 원문이 RSC 페이로드와 3초 폴링에 실려 나가던 것 차단 ([a6953bd](https://github.com/y0ngha/siglens/commit/a6953bda65a75bc0ba46d78faf890796f78a2fcc))
* 분석 경로도 기사 원문을 읽지 않는다 ([d5a5161](https://github.com/y0ngha/siglens/commit/d5a51619d0e00bff89deec3f8f7aa0944d95a4de))
* 카드 폴링이 진전 없이도 상한을 다 채우던 것 차단 ([2244577](https://github.com/y0ngha/siglens/commit/22445779e381667b94ba0ce64a22d4aafae86a0b))

# [0.55.0](https://github.com/y0ngha/siglens/compare/v0.54.1...v0.55.0) (2026-08-17)


### Bug Fixes

* 렌더 폭주 재현 테스트를 원래 형태로 되돌림 ([3550f77](https://github.com/y0ngha/siglens/commit/3550f7708d4cc24f7445058311c315013fede4c5))
* 리뷰 피드백 반영 — JSDoc 실측값 정정 및 분기 재무제표 조회 경량화 ([acdacf2](https://github.com/y0ngha/siglens/commit/acdacf23d810c5b050d1ca31ee179cf1e87c6114))
* 실제 키 검증으로 드러난 한국 주식 API 연동 오류 수정 ([ffe78eb](https://github.com/y0ngha/siglens/commit/ffe78ebaa79a4bf046688d0728d413143d7493ec))
* 한국 주식 밸류에이션 지표 계산 오류 수정 ([e6b8abb](https://github.com/y0ngha/siglens/commit/e6b8abb1866088b83c3791c748b7f4bdf74bc4e7))
* anon nudge 콜백의 useCallback 복원 (교차 파일 식별성 계약) ([2bc90d0](https://github.com/y0ngha/siglens/commit/2bc90d003cc4a9ec723d901220f10c8baac994ec))
* **e2e:** 공지 dismiss 스펙을 버전 키·페이로드에 맞춤 ([10688ba](https://github.com/y0ngha/siglens/commit/10688ba5b8a30c84511c4f536af6b237099b4617))
* react-doctor 진단 실수정 1차 — 하이드레이션·SSR·상태 업데이터·성능 ([09c6076](https://github.com/y0ngha/siglens/commit/09c60763a0a12feaecec81107983e317c6e001db))


### Features

* 잘린 뉴스 본문을 판정해 표기 ([47d1959](https://github.com/y0ngha/siglens/commit/47d1959952caba02db992c30ceb2f99c2dbf569a))
* 한국 주식(KOSPI/KOSDAQ) 분석 지원 ([7a37a0c](https://github.com/y0ngha/siglens/commit/7a37a0c7256e7bbfdefe70df95f8970f63a85d53))
* core 0.45.0 도입 — 한국 뉴스 번역 단계 생략 ([3322b72](https://github.com/y0ngha/siglens/commit/3322b72494a3ff81329e2c3a97d98fbdb83c301c))
* NYSE 거래소 캘린더를 세션 날짜·신선도 경로에 적용 ([01c1442](https://github.com/y0ngha/siglens/commit/01c1442763c4ae898cb61f2fcea2162acb3b50db))
* react-doctor CI 도입 + 진단 실수정 2차(보안·컴파일러 최적화·저장 포맷) ([e652eed](https://github.com/y0ngha/siglens/commit/e652eed8d29bf4ce0372ca5e5ab8a68bc08af39a))


### Performance Improvements

* filter+map 체인 18곳 단일 순회로 + 툴체인 문서화 ([4543cf9](https://github.com/y0ngha/siglens/commit/4543cf975757fd01dbf5b3ffcb1e91b8ec2c7dac))

## [0.54.1](https://github.com/y0ngha/siglens/compare/v0.54.0...v0.54.1) (2026-08-15)


### Bug Fixes

* epoch 값 엔트리와 빈 목록 구분 ([95ccce4](https://github.com/y0ngha/siglens/commit/95ccce44e32248aa921e3ce5f6a36981e41af53c))
* robots.txt 크롤러 정책 재설정 및 보호 가드 추가 ([f6647a1](https://github.com/y0ngha/siglens/commit/f6647a129b70a826ea5e64263732806f2a73fef0))
* sitemap lastmod 정확성 개선 — 인덱스/세션/뉴스 계산 통합 ([01820ea](https://github.com/y0ngha/siglens/commit/01820eae170fab7bce5e986c648e9bad4c3b0cb8))

# [0.54.0](https://github.com/y0ngha/siglens/compare/v0.53.4...v0.54.0) (2026-08-15)


### Bug Fixes

* market-fear-greed 캐시 일관성 및 동시성 문서화 ([e318e10](https://github.com/y0ngha/siglens/commit/e318e102a493fb4cbf1652813cc1f348a87560ac))


### Features

* 시장 전체 공포탐욕지수 페이지 구현 ([0967845](https://github.com/y0ngha/siglens/commit/096784504f3ebddbf2d2288b0fe41b874235d68d))

## [0.53.4](https://github.com/y0ngha/siglens/compare/v0.53.3...v0.53.4) (2026-08-13)


### Bug Fixes

* **bars:** RSC 페이로드에 지표가 두 벌 실리는 문제 해결 ([94c0bd6](https://github.com/y0ngha/siglens/commit/94c0bd60ef38665c644a76d81f891dde6acf2872))

## [0.53.3](https://github.com/y0ngha/siglens/compare/v0.53.2...v0.53.3) (2026-08-13)


### Bug Fixes

* **bars:** roundDeep safe-cast 근거 코멘트 추가 ([d056d7f](https://github.com/y0ngha/siglens/commit/d056d7f300dcfc79600bfb4ea1c14943e70b5924))


### Performance Improvements

* **bars:** 지표 페이로드 유효숫자 6자리로 축소 (-34%) ([f06ba23](https://github.com/y0ngha/siglens/commit/f06ba2316d114427b8d6c361409073d5f7ad403d))

## [0.53.2](https://github.com/y0ngha/siglens/compare/v0.53.1...v0.53.2) (2026-08-13)


### Performance Improvements

* **cdn:** RSC prefetch 파편화 제거 + OG 이미지 캐시 헤더 수정 ([b372b8f](https://github.com/y0ngha/siglens/commit/b372b8f20e2d7b31fac41eb33e2dc20d35a8c680))

## [0.53.1](https://github.com/y0ngha/siglens/compare/v0.53.0...v0.53.1) (2026-08-12)


### Bug Fixes

* **chat:** keep analysis context published when snapshot prose renders ([bc521d8](https://github.com/y0ngha/siglens/commit/bc521d83dca28585eecb41a736f1a29fce1d8e9e))

# [0.53.0](https://github.com/y0ngha/siglens/compare/v0.52.5...v0.53.0) (2026-08-12)


### Features

* **llm-provider:** emit [Usage] telemetry from chat adapters ([a5c96b9](https://github.com/y0ngha/siglens/commit/a5c96b93111f9a1419e2678fb9b13eb4b3093c84))

## [0.52.5](https://github.com/y0ngha/siglens/compare/v0.52.4...v0.52.5) (2026-08-12)


### Bug Fixes

* **cdn:** 미들웨어에서 동작 불가능한 _rsc 가드 제거 ([728b30a](https://github.com/y0ngha/siglens/commit/728b30aa49ea8cb0c47262cbd24270f002a1a8ad))
* **infra:** require ANTHROPIC/OPENAI chat keys in the env gate ([6c24e29](https://github.com/y0ngha/siglens/commit/6c24e29d32b948667116932cc2133ece4d9813c7))


### Performance Improvements

* **cdn:** 캐시 히트율 개선 — prefetch 비활성화 + RSC 정규화 가드 ([73b425f](https://github.com/y0ngha/siglens/commit/73b425fe203e88d8c284774b1e772ba577a9675f))

## [0.52.4](https://github.com/y0ngha/siglens/compare/v0.52.3...v0.52.4) (2026-08-11)


### Features

* **stream:** raise the analysis deadline to 10 minutes ([4732e52](https://github.com/y0ngha/siglens/commit/4732e522a33825fca042207bd4026256d52bbccb))

## [0.52.3](https://github.com/y0ngha/siglens/compare/v0.52.2...v0.52.3) (2026-08-11)

## [0.52.2](https://github.com/y0ngha/siglens/compare/v0.52.1...v0.52.2) (2026-08-11)


### Bug Fixes

* **chat:** route BYOK key to provider adapters instead of server key ([503a87a](https://github.com/y0ngha/siglens/commit/503a87ad1270abb7608d8dae31e2ddc75ccba0bf))
* **scripts:** re-track crypto seed scripts imported by tests ([d490dc1](https://github.com/y0ngha/siglens/commit/d490dc183fa5dfd7334baec472188ba5984591a1))

## [0.52.1](https://github.com/y0ngha/siglens/compare/v0.52.0...v0.52.1) (2026-08-09)


### Bug Fixes

* 티어 하이드레이션 후 사용자 모델 선택 복원 ([3a1c61a](https://github.com/y0ngha/siglens/commit/3a1c61a6d94b7c25dee3a13ff1bb0a8fde916cdf))
* **infra:** CPU 스케일링 타깃 20% → 50% (실측 기반) ([03bbeba](https://github.com/y0ngha/siglens/commit/03bbebaa15417d32681e05f56b078b84be4813e8))

# [0.52.0](https://github.com/y0ngha/siglens/compare/v0.51.0...v0.52.0) (2026-08-09)


### Bug Fixes

* 감사 지적 반영 — SSE 누락 경로·공개 LLM 엔드포인트·죽은 코드 ([da85e15](https://github.com/y0ngha/siglens/commit/da85e15e6d077f2a8b592e830ac8c1b5b63e9634))
* 감사 지적 반영 2차 — force 캐시 우회·타이머 누수·공유 abort ([d6bb77c](https://github.com/y0ngha/siglens/commit/d6bb77c3ff70912e54914394cae1cbbcb3752163))
* 감사 지적 반영 3차 — 마감 취소·E2E 배지·브리핑 에러 표면화 ([497c5dc](https://github.com/y0ngha/siglens/commit/497c5dc9fcc2b5529504abbab8e7ea2c886bc833))
* 감사 지적 반영 4차 — 재분석 의도·크롤러 접근·운영 가시성 ([d42cafd](https://github.com/y0ngha/siglens/commit/d42cafdab4464e3e6b3850fbfe363900848dfeb7))
* 라운드4 배포 감사 반영 — 죽은 알람 되살리기·봇 상한 예외 ([493130e](https://github.com/y0ngha/siglens/commit/493130ee3d7299e0e927882a91be7dbb3a289c52))
* 라운드4 SEO 감사 반영 — 반환된 실패도 일시적 backoff, 신선도 우선 판정 ([1b4f25b](https://github.com/y0ngha/siglens/commit/1b4f25b26fbc75c2508ab5f750360b335ddae808))
* 메모리 상한을 실측 기반으로 재조정 (3g/2g → 2.5g/1.5g) ([a8af1d6](https://github.com/y0ngha/siglens/commit/a8af1d63a46ec5b4cdc30ac4bf31c045ab33d5ad))
* 배포 안정성 감사 반영 — 배포 차단 게이트·drain 카운터 의미 교정 ([b139845](https://github.com/y0ngha/siglens/commit/b139845ec6676315c81c949d7935f3aaf46d4665))
* 배포 직전 감사 반영 — ALB 속성 호출 분리·알람 임계·backoff 독성 ([f108d47](https://github.com/y0ngha/siglens/commit/f108d47654ca9b4d68df568411b58d1d6b0a6868))
* 앱 컨테이너 메모리 상한 2층 + 힙 고갈 알람 ([8aacd2b](https://github.com/y0ngha/siglens/commit/8aacd2b65ee40ccb87fff50c7955b2e54958a5a9))
* 재분석 쿨다운 거절 시 화면 비움 회귀 + SSE 미소비 rejection ([7d7af2c](https://github.com/y0ngha/siglens/commit/7d7af2c8f5470851494ec7fb03f9121319bf8728))
* 코드 감사 반영 — 쿨다운 해제를 서버로, 쿨다운 거절 시 결과 보존 ([f438e96](https://github.com/y0ngha/siglens/commit/f438e960c4284cacfe8d56cc0eb07a4c4104aba9))
* SEO 감사 반영 — 봇 분기 seed 보존·prewarm 커버리지·상한 TOCTOU ([1e6543a](https://github.com/y0ngha/siglens/commit/1e6543a2b62fea69cb7ef66a1992196852fa13ff))


### Features

* 분석 SSE 엔드포인트 추가 ([02a9e63](https://github.com/y0ngha/siglens/commit/02a9e63fc0d41db9e8e12421a9c32cdbf349bcf2))
* SSE heartbeat 스트림 헬퍼 추가 ([329fc45](https://github.com/y0ngha/siglens/commit/329fc45c56fce69ebd60525579ca909581b1565b))

# [0.51.0](https://github.com/y0ngha/siglens/compare/v0.50.1...v0.51.0) (2026-08-07)


### Bug Fixes

* **sitemap:** harden cached removal generation ([c57ecb1](https://github.com/y0ngha/siglens/commit/c57ecb139c2e1262bc875e809d7b1d01ccd0e960))


### Features

* **sitemap:** build minimal removal sitemap XML ([f723edd](https://github.com/y0ngha/siglens/commit/f723edd5ca8ab4920c7b8a65dd46b2307303ca9a))
* **sitemap:** define removal sitemap contracts ([16c995e](https://github.com/y0ngha/siglens/commit/16c995ec184c8226f082f7648daa6d4672305b6a))
* **sitemap:** expose staged removal endpoints ([f830c03](https://github.com/y0ngha/siglens/commit/f830c0312bcd0ad1839fa17dd7ac279c52f59465))
* **sitemap:** freeze protected removal candidates ([225e3ef](https://github.com/y0ngha/siglens/commit/225e3efaa3ac2e4592bd897762e241e8a6e06f71))
* **sitemap:** query historical removal candidates ([bab7233](https://github.com/y0ngha/siglens/commit/bab72336a32ce8fd25485e7c3e2cb1795687179e))

## [0.50.1](https://github.com/y0ngha/siglens/compare/v0.50.0...v0.50.1) (2026-08-02)


### Features

* SSE 엣지 통과 실측용 진단 엔드포인트 추가 ([515ccd8](https://github.com/y0ngha/siglens/commit/515ccd87f00cfb16f6bccef978a57bad353d09a0))

# [0.50.0](https://github.com/y0ngha/siglens/compare/v0.49.0...v0.50.0) (2026-08-02)


### Bug Fixes

* **analysis:** portal the settings menu on mobile so the sheet cannot cover it ([7e513bf](https://github.com/y0ngha/siglens/commit/7e513bfb079a1ad4df40242f5f4a5df257f85d62))
* **portfolio:** keep the holding popover on screen and above the sheet ([956d5e4](https://github.com/y0ngha/siglens/commit/956d5e49326e9bd99431a38543fad4507253a4c8))
* **seo-snapshot:** rehydrate Date fields across the unstable_cache boundary ([fa4fe96](https://github.com/y0ngha/siglens/commit/fa4fe963ed11c76474be041eee4f065538cea9b9))
* **shared:** let a tall popover scroll on short mobile viewports ([1a3a93a](https://github.com/y0ngha/siglens/commit/1a3a93ad550ef0e122cb84876dac9d6e0ec9a771))
* **shared:** let PopoverSurface own placement and aria-modal ([737220d](https://github.com/y0ngha/siglens/commit/737220def906548e76dcc1e85e31cf5ffdbd45bd))
* **shared:** re-arm the focus trap when the popover node is replaced ([216409a](https://github.com/y0ngha/siglens/commit/216409a9ce6dd062a8dda5d102215f8fecb7e924))
* **shared:** take the viewport as a prop so the popover never remounts ([9144595](https://github.com/y0ngha/siglens/commit/914459529608633459817b6968549eaaa38eec32))
* **snapshot:** never throw on an invalid as-of date ([24a128d](https://github.com/y0ngha/siglens/commit/24a128da1e6770f0f603f00acaa88e3149857906))
* **symbol:** give the sheet peek strip headroom against viewport drift ([98eab14](https://github.com/y0ngha/siglens/commit/98eab145943b9573712ecd86623b8bf03572ef63))
* **symbol:** open the mobile analysis sheet at PEEK, not HALF ([281223a](https://github.com/y0ngha/siglens/commit/281223a007b69eb5610dcfb3ee3eac902cfa117c))
* **vaul:** restore modal prop passthrough to Radix Dialog Root ([9a54ac3](https://github.com/y0ngha/siglens/commit/9a54ac35629a3aaa5a234b80ac80449a09a5b66a)), closes [#424](https://github.com/y0ngha/siglens/issues/424) [#496](https://github.com/y0ngha/siglens/issues/496)


### Features

* **shared:** add deterministic snapshot as-of date formatter ([59925de](https://github.com/y0ngha/siglens/commit/59925de08c01cd01262e087624a0b06599852d13))
* **shared:** add PopoverSurface that portals header popovers on mobile ([e0db901](https://github.com/y0ngha/siglens/commit/e0db9012637e4d1ef59929ef11aa735f2bdaf321))
* **snapshot:** show the real as-of date and a past-analysis badge ([f04eb3e](https://github.com/y0ngha/siglens/commit/f04eb3e8bfa711e8a0ac2b103705e29fdbeee13e))
* **snapshot:** thread generatedAt through all seven prose renderers ([0ba26a7](https://github.com/y0ngha/siglens/commit/0ba26a714cc6426b52b25d92363cc063c7e836f1))
* **symbol:** add an explicit button that opens the mobile analysis sheet ([8bb3351](https://github.com/y0ngha/siglens/commit/8bb33518f515c167cac1fe27262c24af70d4cba3))
* **symbol:** pass snapshot generatedAt into every prose call site ([eb95db2](https://github.com/y0ngha/siglens/commit/eb95db22f42d385508a5a7744c6f77489da5a1b0))

# [0.49.0](https://github.com/y0ngha/siglens/compare/v0.48.0...v0.49.0) (2026-08-01)


### Bug Fixes

* 분석 폴링 타임아웃, 번역모델 검증 및 Gemini 가드 추가 ([3853462](https://github.com/y0ngha/siglens/commit/3853462867e0f01fcd2ca26700ea69fe65551403))
* Congress BYOK 게이트 누락 수정 ([d03bf46](https://github.com/y0ngha/siglens/commit/d03bf4667c50b334ae94dd156f83d88accd8d4ff))
* JSDoc 정확성 + prototype-chain 안전장치 + 폴 상한 추출 ([9211fda](https://github.com/y0ngha/siglens/commit/9211fdafd5f6dd42a59cbd0efcf2ae13950c84cc))


### Features

* siglens-core 0.40.0 업그레이드 및 6개 신규 LLM 모델 지원 ([a5c74e8](https://github.com/y0ngha/siglens/commit/a5c74e89bd5aab74774e35392856dde43d7b75e0))

# [0.48.0](https://github.com/y0ngha/siglens/compare/v0.47.1...v0.48.0) (2026-07-26)


### Bug Fixes

* **seo:** 리뷰 반영 — JSDoc 실측값 정정, 대소문자 무시 dedup, 테스트 falsifiable화 ([9ef425d](https://github.com/y0ngha/siglens/commit/9ef425dc6a87c3b9ebb8f79a6e16a51c4e8a0e53))
* **seo:** clampSeoTitle 어절 경계 단언 정정 — 말줄임표 앞 공백 제거 ([34705d5](https://github.com/y0ngha/siglens/commit/34705d58523a27ee6897e511d13483347e563fd7))


### Features

* **seo:** 심볼 title에서 | Siglens 접미사 제거 (OG는 유지) ([dfc26fc](https://github.com/y0ngha/siglens/commit/dfc26fc767a4875f24f797b9d27e1fbaf1184033))
* **seo:** 주식 title 템플릿 8개에 한국어 회사명 주입 ([f64d870](https://github.com/y0ngha/siglens/commit/f64d8702715ebea055fda45df43177f4606819dc))
* **seo:** 크립토 title 템플릿 4개를 주식과 동일 형태로 통일 ([18128c0](https://github.com/y0ngha/siglens/commit/18128c0641fc9ccda7983b31326e61270d4ae8ce))
* **seo:** SERP 폭 근사 함수 seoTitleWidth 추가 ([7d4ce79](https://github.com/y0ngha/siglens/commit/7d4ce79ff5c540d497942add0c237eeb252a2997))
* **seo:** title 3단 조합 composeSymbolTitle 추가 — core 보존 우선 ([f0ff49c](https://github.com/y0ngha/siglens/commit/f0ff49c8e341fa6e423f86a13c5137d577329896))
* **seo:** title 전용 주어 buildTitleSubject 추가 ([b9819ca](https://github.com/y0ngha/siglens/commit/b9819cae84aa0cc491f4f56037638a630224e3f7))
* **seo:** title 폭 클램프 clampSeoTitle 추가 (상한 55) ([041de68](https://github.com/y0ngha/siglens/commit/041de6886e8af391cf0df5890e06becc5db5e4e3))

## [0.47.1](https://github.com/y0ngha/siglens/compare/v0.47.0...v0.47.1) (2026-07-26)


### Bug Fixes

* **seo:** notFound()의 soft 404 제거 + 해외 거래소 접미사 사전 차단 ([86ee27b](https://github.com/y0ngha/siglens/commit/86ee27be44e9c71166b389b03c6281ef3eb91205))

# [0.47.0](https://github.com/y0ngha/siglens/compare/v0.46.0...v0.47.0) (2026-07-26)


### Bug Fixes

* **cache:** tier 해석 로그 노이즈 해결 — 동적 범위 판별자 분리 ([66aed5f](https://github.com/y0ngha/siglens/commit/66aed5ff12647e4f0f27dd909b6033ff65085120))
* **fmp:** 에러 로그의 심볼 귀속 추가 ([b7dde5c](https://github.com/y0ngha/siglens/commit/b7dde5c0945e0e6715af2ab3aa89b83460b4e071))
* **news:** 뉴스 자동 적재 로직 추출 및 pre-warm 통합 ([dc8a6c4](https://github.com/y0ngha/siglens/commit/dc8a6c4ce64240bd5bb7c5b0c11e2f63c50c09ac))
* **seo-prewarm:** 회전 livelock 수정 — tick 시각 기반 offset ([2c3bcfa](https://github.com/y0ngha/siglens/commit/2c3bcfacaa9cb8eda4a6d435876afac421931593))

# [0.46.0](https://github.com/y0ngha/siglens/compare/v0.45.0...v0.46.0) (2026-07-25)


### Bug Fixes

* **isr:** index.test.mjs에 upstashRest mock 추가 + readonly 토큰 폴백 단순화 ([6ac6ebc](https://github.com/y0ngha/siglens/commit/6ac6ebc8aac6f77a5cabb9e8b7e062187ff9356e)), closes [#699](https://github.com/y0ngha/siglens/issues/699)
* **seo-prewarm:** fair batch selection + cold-cache polling + audit fixes A-H ([595060e](https://github.com/y0ngha/siglens/commit/595060ea1555ea1c2804c4bec41ea8a9229a5ef7))
* **seo-prewarm:** honor legacy in-flight markers instead of re-submitting (PR [#698](https://github.com/y0ngha/siglens/issues/698) review) ([23d2995](https://github.com/y0ngha/siglens/commit/23d29953eea41e90bc5af0f7d45b257299948b77))
* **seo-prewarm:** lock CAS release + case-norm + budget precision + drop premature revalidatePath (audit) ([670d5cf](https://github.com/y0ngha/siglens/commit/670d5cfc6758850ba7df851e46d545838cc8fef7))
* **seo-prewarm:** normalize Upstash job-agnostic inflight marker (FIX 3, verified) ([0ed2f21](https://github.com/y0ngha/siglens/commit/0ed2f21f892e3912cd86b1db22dbc82f55ec6a53))
* **seo-prewarm:** redis-unavailable dead-cron alarm + equal-length bearer reject test (audit r2) ([fc33d8b](https://github.com/y0ngha/siglens/commit/fc33d8b90455ea2ead3f3a97b904a1dc9b75920e))
* **seo-prewarm:** stop re-typing revalidate literal in 9 page files (PR [#698](https://github.com/y0ngha/siglens/issues/698) round-3 FIX 1) ([3b9d11b](https://github.com/y0ngha/siglens/commit/3b9d11b96d142cd89649f80bb57d807390b1888e))
* **seo-render:** apply markdown sanitizer to remaining 5 tab renderers (audit FIX 4) ([d63832a](https://github.com/y0ngha/siglens/commit/d63832a077e5df6f750d2775f2a700764792f448))
* **seo-render:** fear-greed page adds per-symbol group/ranking narrative + fixes mixed-language ordinal (audit FIX 6) ([c9f4ace](https://github.com/y0ngha/siglens/commit/c9f4ace0a35d20d65cd7ba71d0f69142dd29ec52))
* **seo-render:** indexability gate on renderability, not row existence (audit FIX 1) ([e73d4ce](https://github.com/y0ngha/siglens/commit/e73d4ceddd3f460f7296e0b076e6ed1e885e5ec4))
* **seo-render:** move chart-page snapshot prose out of the fixed jail ([c985aea](https://github.com/y0ngha/siglens/commit/c985aea605923a6ee41458b8198056a34c5d6c11))
* **seo-render:** options page layout gap + XOR widget + empty snapshotSlot bug ([eef6d6c](https://github.com/y0ngha/siglens/commit/eef6d6c83308ec27f02e62e3412110607c6ddcc2))
* **seo-render:** overall renderer surfaces 4-axis bullets + markdown sanitizer (audit FIX 2, FIX 4) ([a0afba1](https://github.com/y0ngha/siglens/commit/a0afba186ec4b65ca5e77768164a990459f511dc))
* **seo-render:** snapshot meta descriptions lead with subject + clamp at sentence boundary (audit FIX 5) ([e8720fb](https://github.com/y0ngha/siglens/commit/e8720fb6a635451c7b6da2a133eab16c5d929ee5))
* **seo-render:** technical renderer surfaces skill-detection prose + corrects free-tier JSDoc (audit FIX 3) ([7c12c44](https://github.com/y0ngha/siglens/commit/7c12c4492d00ff252cad07cef5dd02a9b6262c7e))
* **seo-render:** XOR-gate duplicate AI widgets on congress/fundamental/financials/news ([d76baf5](https://github.com/y0ngha/siglens/commit/d76baf53e640d3b31f48ed669455eb940e1699b2))
* **seo:** prototype-chain-unsafe type guards in snapshot prose renderers ([a57b4bc](https://github.com/y0ngha/siglens/commit/a57b4bca7c5dd9dd7808dd7ddccd0372125132df))
* **seo:** tab-scope indexability gate + mount snapshot prose outside Suspense ([ff0c789](https://github.com/y0ngha/siglens/commit/ff0c789e3d7b654df12b2497e25a0bbf957a09b8))


### Features

* **analysis:** prewarmTechnical server-only seam ([4bb9f6f](https://github.com/y0ngha/siglens/commit/4bb9f6f4c10660ecdc130c67ac817fc5df7973ed))
* **fear-greed:** server-computed factor narrative SSR ([1aad261](https://github.com/y0ngha/siglens/commit/1aad2615945e4215793e69d0660c8e4dd6898af4))
* **infra:** EventBridge seo-prewarm schedule + alarms + CRON.md AWS 개정 ([933a564](https://github.com/y0ngha/siglens/commit/933a5647f00020e5b7a3043b8be7f7e1eeaa2ca4))
* **infra:** seo-prewarm delivery-failure alarm + AUTHORIZED poll + rollback runbook (audit) ([bfc4dbb](https://github.com/y0ngha/siglens/commit/bfc4dbbd8ad58ca9bbf12d37d09faeba5f1dfaa6))
* **isr:** 태그 스토어를 Upstash 정렬셋으로 외부화 ([e04b1dc](https://github.com/y0ngha/siglens/commit/e04b1dc4bd04a2b6b0f9b32d7e8679325dc5c2ec))
* **prewarm:** server-only submit seams for all 7 tabs ([fa982c5](https://github.com/y0ngha/siglens/commit/fa982c5e727031734041d97ecd8692e5dacaca78))
* **seo-prewarm:** batch orchestration (select→run→harvest→revalidate, error-isolated) ([67125a4](https://github.com/y0ngha/siglens/commit/67125a4f18e4bbce459ea901e0958b38e6c1688b))
* **seo-prewarm:** cron route skeleton (auth + lock + 202/after) ([c80f0a8](https://github.com/y0ngha/siglens/commit/c80f0a80978c526776f6799bcdf15345a769cbbc))
* **seo-prewarm:** redis root lock, in-flight marker, fmp budget counter ([4e0b04a](https://github.com/y0ngha/siglens/commit/4e0b04abef14a34254167b65d6337b94d636d05d))
* **seo-snapshot:** add model + drizzle repository ([8d9b3e5](https://github.com/y0ngha/siglens/commit/8d9b3e51a4c4b4feebd64b58cb8d75288f697b82))
* **seo-snapshot:** add seo_analysis_snapshots table ([70eec91](https://github.com/y0ngha/siglens/commit/70eec9153d0cb038b4d60dd3741730a5d97625c8))
* **seo-snapshot:** applicability matrix + prewarm universe ([ff80b7b](https://github.com/y0ngha/siglens/commit/ff80b7b54cb9879ba9a09aba8255337f5516faf6))
* **seo-snapshot:** ET-close freshness engine with settle buffer ([0ab2540](https://github.com/y0ngha/siglens/commit/0ab25406243ca95f39267c670934686f70668b29))
* **seo-snapshot:** ISR-safe static snapshot read helper ([add9095](https://github.com/y0ngha/siglens/commit/add90950e36b3a19531eed1b000669ad1335be73))
* **seo:** block Googlebot OG/twitter-image crawl (budget reclaim) ([0d4af83](https://github.com/y0ngha/siglens/commit/0d4af83dff189986c00ffb7df57ea1974ac1dcde))
* **seo:** degraded-with-snapshot stays indexable (hasSnapshot guard) ([3ba2887](https://github.com/y0ngha/siglens/commit/3ba2887f0fc221e9a3d7ce0e73db646c91efb216))
* **seo:** snapshot-derived unique meta descriptions per tab ([e46f7e7](https://github.com/y0ngha/siglens/commit/e46f7e7596ebcedf81e97c0b35760fde947dd15c))
* **symbol:** mount snapshot prose across fundamental/financials/congress/options/news SSR ([4f49bc6](https://github.com/y0ngha/siglens/commit/4f49bc6d8698c147e0fc958dcd8d4f0946c8fd81))
* **symbol:** mount snapshot prose in chart + overall SSR (snapshot-first, peek fallback) ([11589a1](https://github.com/y0ngha/siglens/commit/11589a16a795f8c675ad28fa8308bf7757ace147))
* **views:** fundamental/financials/congress/options/news snapshot prose renderers ([f35dc50](https://github.com/y0ngha/siglens/commit/f35dc50c33de081fbf1bf87053ba1a17ed498187))
* **views:** overall snapshot prose renderer ([d1e172f](https://github.com/y0ngha/siglens/commit/d1e172f59e11fbaa218b60a71a5a2859b26b5ae8))
* **views:** snapshot summary section shell + technical prose renderer ([ccbdabf](https://github.com/y0ngha/siglens/commit/ccbdabfb7df96f27aeee42726cb3e67491aac15a))

# [0.45.0](https://github.com/y0ngha/siglens/compare/v0.44.0...v0.45.0) (2026-07-19)


### Bug Fixes

* **position:** add og/twitter card images, front-load title hook, cover holding-gate branches (audit) ([7f02b2c](https://github.com/y0ngha/siglens/commit/7f02b2ced073264b6f62af74f58605b78c14dcb5))
* **position:** drop dead useId, lock scope-fence with negative assertion ([199d5b5](https://github.com/y0ngha/siglens/commit/199d5b5166c616d3b9a90bcdec40185c6f50fc88))
* **position:** hook order + aria-labelledby heading sync (match PositionCard) ([164b984](https://github.com/y0ngha/siglens/commit/164b984144a4c267807799494b91a023906a4501))
* **position:** move positionStatus useMemo before derived var; accurate distance-sign comment ([fb101f9](https://github.com/y0ngha/siglens/commit/fb101f9af26a62c49a99eb711cefa156e2f7326f))
* **seo:** add | Siglens brand to OG/Twitter title; use SEO_DESCRIPTION_MAX_LENGTH in tests ([e93a1ed](https://github.com/y0ngha/siglens/commit/e93a1ed2cffc338f477a6c0f954de291ec5f11ba))
* **seo:** front-load 아파트/옥상/지하 metaphor so it survives description clamp; test long name + cast comment ([cb7f813](https://github.com/y0ngha/siglens/commit/cb7f813045212689724f39805836a6170df532e6))


### Features

* **position:** deterministic 내 포지션 summary beside AI analysis (P&L, range, distances) ([f4b18d3](https://github.com/y0ngha/siglens/commit/f4b18d3f1a992a72c4075249aad4cfd0f8428779))
* **seo:** apartment-metaphor hook copy + OG/Twitter cards for 내 위치 page ([cee1672](https://github.com/y0ngha/siglens/commit/cee167274e4e4ae9d5776bde757326c4c4fd3659))

# [0.44.0](https://github.com/y0ngha/siglens/compare/v0.43.0...v0.44.0) (2026-07-18)


### Bug Fixes

* 모바일 AI 분석 UI 개선 ([1ac03e7](https://github.com/y0ngha/siglens/commit/1ac03e7fc89569f43184158cbd0fbbeb8a5f8bb0))
* **analysis:** defer personalized badge until polled result lands ([dafb1d8](https://github.com/y0ngha/siglens/commit/dafb1d82c7f427d236a55af533a2d943d6dc6b6d))
* **analysis:** gate personalized badge on server-authoritative flag ([437e225](https://github.com/y0ngha/siglens/commit/437e2251862e6dd8d57a0f200d3f5873146ea48c))
* **analysis:** guard holding-change restart by symbol (no spurious re-run on nav) ([66aa3b0](https://github.com/y0ngha/siglens/commit/66aa3b0dd9e709dbdcfa384bfda903e37cc728f3))
* **analysis:** scope personalized-flag symbol-nav reset; honest poll-error test ([af34dd0](https://github.com/y0ngha/siglens/commit/af34dd094029ff8077f7c831ea23a179e173c14d))
* **chart:** keep indicator-settings gear clear of the price axis ([b01a557](https://github.com/y0ngha/siglens/commit/b01a557d226723597e3d9d3d24bce0f63920f0a6))
* **e2e:** align portfolio-holdings spec assertions to current chip/error copy ([60a07bb](https://github.com/y0ngha/siglens/commit/60a07bb9bf77024631829f315d70273adb265e9e))
* **portfolio-position:** address pre-PR audit findings (label clip, AA, dead space, CLS, dedupe, tests) ([03ddbb2](https://github.com/y0ngha/siglens/commit/03ddbb2262662eb55e7f29cfe625799b5e200a5e))
* **portfolio-position:** keep out-of-range floor note within SVG bounds ([766b27e](https://github.com/y0ngha/siglens/commit/766b27e176b849f72184d5097625ab489a6210f9))
* **portfolio:** a11y loading cues, actionable error copy, unified terminology, honest onboarding CTA ([5ea4218](https://github.com/y0ngha/siglens/commit/5ea4218332404a1670dd2f0772df2afbf92a858b))
* **portfolio:** drop over-promised aria-modal; reserve chip loading slot; touch-manipulation on row actions ([34358ab](https://github.com/y0ngha/siglens/commit/34358ab4daeaed1e74baeac25c3632d102414f4a))
* **portfolio:** field-level validation errors, enabled submit, symbol-field visual parity ([396406a](https://github.com/y0ngha/siglens/commit/396406a5332837865f1e94706724bd612a82a7fe))
* **portfolio:** guard delete mutation rejection with error feedback ([0dc5d35](https://github.com/y0ngha/siglens/commit/0dc5d3551ebb5dfd9ae3ed75a085b1228e915fb8))
* **portfolio:** list stable effect deps instead of eslint-disable in HoldingForm ([f9d7a0f](https://github.com/y0ngha/siglens/commit/f9d7a0f5d80ecadb95b2e68eb741004a0f50551b))
* **portfolio:** move focus into inline edit/delete controls; de-emphasize onboarding skip ([b0c6759](https://github.com/y0ngha/siglens/commit/b0c6759f342047b801980f3944e5085f4f406177))
* **portfolio:** preserve existing holding metadata when symbol resolution degrades on edit ([def2f93](https://github.com/y0ngha/siglens/commit/def2f93550eb9df45445c40d4e7d30e5d84fef8f))
* **portfolio:** reserve /onboarding path in proxy so it isn't ticker-normalized to 404 ([70c9ddd](https://github.com/y0ngha/siglens/commit/70c9ddda350d57a1e9e1dd61d0b422381a6d87ad))
* **portfolio:** SR success announcements + post-delete focus; punctuation, touch-manipulation, autocomplete label/placeholder parity ([ba59f1d](https://github.com/y0ngha/siglens/commit/ba59f1d5a300eccba4d28aba545d583eed92c786))
* **portfolio:** surface read errors instead of empty-state; clear holdings cache on logout ([20ff73a](https://github.com/y0ngha/siglens/commit/20ff73af216010a9a8a44c079515d2954a9710b4))
* **portfolio:** tone-consistent error copy, AA placeholder contrast, unified chip terminology, popover polish ([cb628b4](https://github.com/y0ngha/siglens/commit/cb628b4461deac173ba2e6e7d6ac3b73e8e08610))
* **portfolio:** type-guard server action inputs; a11y error wiring ([516b267](https://github.com/y0ngha/siglens/commit/516b267f4f065b5af82fec39af9ce4beba73709e))
* **position:** a11y — floor tooltip visual-only under role=img, Escape dismiss, RangeClamp type ([9e3393c](https://github.com/y0ngha/siglens/commit/9e3393cfc8a429beacbeaade5c4fec5df77ec249))
* **position:** gate holdings query on member presence + lazy-load inner section ([93db3dd](https://github.com/y0ngha/siglens/commit/93db3dd1ec6a5f1ff75cb25cde9f23f996c6d023))
* **position:** timeframe-neutral range copy (not 52주); dedupe 수익률; aria/label polish ([1a6fcc9](https://github.com/y0ngha/siglens/commit/1a6fcc9cb62d0bf556ac67811435468a4955b855)), closes [hi#priced](https://github.com/hi/issues/priced)
* Pro 사용자 분석 중 광고 노출 제거 ([52bd645](https://github.com/y0ngha/siglens/commit/52bd64546c07d0a4702f6755c4514ea6281b5f04))
* **ui:** AnalysisSettingsMenu focus mgmt, surface active model, popover consistency, a11y ([7ee3d79](https://github.com/y0ngha/siglens/commit/7ee3d797c0713f50970c8dc2f71ed89cdaad0fb1))
* **ui:** keep symbol-header touch targets from covering tab nav on mobile ([f224d2c](https://github.com/y0ngha/siglens/commit/f224d2ca8fbb5a1b8d95db230dc701d1c295504a))
* **ui:** mobile touch-targets & wrap alignment for symbol-page header controls ([cfb6b59](https://github.com/y0ngha/siglens/commit/cfb6b598b69195b31026ed75a37cf61e5b0a1c2d))


### Features

* **analysis:** pin no-bucket in SSR peek; re-run analysis on holding change ([cb1fb25](https://github.com/y0ngha/siglens/commit/cb1fb25244d72d5a79cdf88ce74d8a4e83c4d445))
* **analysis:** resolvePositionBucket gate + personalize submit with server-read holding ([7864aaa](https://github.com/y0ngha/siglens/commit/7864aaa75bd869a1c8152b4aaadecf638d584ede))
* **analysis:** show '내 평단 기준' personalized-analysis badge to members with a holding ([ae4ca2c](https://github.com/y0ngha/siglens/commit/ae4ca2ce91ca3251f021ac79b6c6d61ea1b2a54b))
* **portfolio-position:** add [symbol]/position "내 위치" tab ([38b6bfd](https://github.com/y0ngha/siglens/commit/38b6bfdb6df6f9244edd1ec33a2e190cb46cd140))
* **portfolio-position:** add /portfolio member page with position-building grid ([1c1b0d9](https://github.com/y0ngha/siglens/commit/1c1b0d9505331b586ffdeba320080619177bf79b))
* **portfolio-position:** add isometric PositionBuilding SVG ([ad7c27a](https://github.com/y0ngha/siglens/commit/ad7c27aa881c9f4b8d4b7e8e354c9437bff46b67))
* **portfolio:** add /onboarding holdings screen ([7ec10dc](https://github.com/y0ngha/siglens/commit/7ec10dc87b710665dd90f83a1056116247999de5))
* **portfolio:** add account-page holdings management section ([d64a4fc](https://github.com/y0ngha/siglens/commit/d64a4fc8c9ff18d51001c24ed857b7bbe6e94265))
* **portfolio:** add DrizzlePortfolioRepository ([36ebcaa](https://github.com/y0ngha/siglens/commit/36ebcaaf0a2f5caeb96fa33adc80c0363285f3d7))
* **portfolio:** add holding input validation ([96ecd43](https://github.com/y0ngha/siglens/commit/96ecd431f50a24d4abe1f48b3fa66eb4bf4202d0))
* **portfolio:** add portfolio barrel + usePortfolioHoldings hook ([2883814](https://github.com/y0ngha/siglens/commit/2883814757ca9a89ec7d3246d4a812fdff77a57c))
* **portfolio:** add portfolio holdings server actions ([7233224](https://github.com/y0ngha/siglens/commit/72332248fe2a208237f8bdcc0d484845bfc70a58))
* **portfolio:** add portfolio_holdings schema + migration ([542a396](https://github.com/y0ngha/siglens/commit/542a3968e9ec77a840b6c94e41f4620d662b14a3))
* **portfolio:** add PortfolioHoldingRepository types ([e429c70](https://github.com/y0ngha/siglens/commit/e429c70a9f321991789d3b22b41838689cac2e10))
* **portfolio:** add resolvePostSignupDestination redirect policy ([bc3320c](https://github.com/y0ngha/siglens/commit/bc3320c8e3bde8c90f693537a2720a6b0b8e5a69))
* **portfolio:** add symbol-page holding chip + popover ([65d6f18](https://github.com/y0ngha/siglens/commit/65d6f1883a3054f4bbd049a90a7d4a5cd94f0090))
* **portfolio:** add useSymbolHolding selector ([bae178f](https://github.com/y0ngha/siglens/commit/bae178fea5c68c2a25e0fa4988bef932c2e06f71))
* **portfolio:** mount holding chip in symbol header ([4b75ad8](https://github.com/y0ngha/siglens/commit/4b75ad8d7edbfb3555380a1724481f6b5490d40e))
* **portfolio:** route new signups to /onboarding when no return target ([101b268](https://github.com/y0ngha/siglens/commit/101b268e629d236a58abee684815f37a6a0f7ae0))
* **position:** add portfolio position geometry (pure, guarded) ([7b16783](https://github.com/y0ngha/siglens/commit/7b1678343213d667cb3295e23e3d85012ebbd38e))
* **position:** add position gauge + card widget UI ([373ef7d](https://github.com/y0ngha/siglens/commit/373ef7d70aec01d86fc6bbee7a65c9e77a244dbe))
* **position:** floor hover shows band price range + 52w volume share ([520eea9](https://github.com/y0ngha/siglens/commit/520eea9f4fb52b9eb4e8a2b7299c47e6d7db0ea8))
* **position:** left-align heading, enlarge desktop building, SEO audit + avg-price input guard ([e3d4e83](https://github.com/y0ngha/siglens/commit/e3d4e83edaff7ff429286cacde8067f1d5806019))
* **position:** mount position widget in symbol chart view ([abbda1b](https://github.com/y0ngha/siglens/commit/abbda1b3302c63258cc831111bafaf55180cef58))
* **position:** styled instant floor tooltip; unify band-count constant; test gaps ([1e2b6f3](https://github.com/y0ngha/siglens/commit/1e2b6f30e9204168e182e37fa8229106b929079f))
* **position:** witty apartment-floor label for avg-price position ([ab29f5d](https://github.com/y0ngha/siglens/commit/ab29f5d7bae03b295ff56ba6a4adb5c450b7a708))
* **ui:** consolidate model+reasoning into 분석 설정 gear popover (declutter header) ([367b38b](https://github.com/y0ngha/siglens/commit/367b38be55734706c97407100303744273ddf666))

# [0.43.0](https://github.com/y0ngha/siglens/compare/v0.42.0...v0.43.0) (2026-07-17)

# [0.42.0](https://github.com/y0ngha/siglens/compare/v0.41.0...v0.42.0) (2026-07-17)

# [0.41.0](https://github.com/y0ngha/siglens/compare/v0.40.0...v0.41.0) (2026-07-17)


### Features

* **analysis:** render the free-tier skill nudge as its own card ([19a9cbf](https://github.com/y0ngha/siglens/commit/19a9cbf97014a1a9a9fcf05151bb726eed5f622b))

# [0.40.0](https://github.com/y0ngha/siglens/compare/v0.39.0...v0.40.0) (2026-07-16)


### Features

* **analysis:** show sampled skill detections to free tier ([9be8c7e](https://github.com/y0ngha/siglens/commit/9be8c7e1a7ee2b1dc23c744ab9b7bfde4bb16aea))

# [0.39.0](https://github.com/y0ngha/siglens/compare/v0.38.1...v0.39.0) (2026-07-16)


### Bug Fixes

* address PR [#685](https://github.com/y0ngha/siglens/issues/685) review — keep free chat usable ([a82586d](https://github.com/y0ngha/siglens/commit/a82586d58ea5952aedfdc307697a4f146af258bf))
* address PR [#685](https://github.com/y0ngha/siglens/issues/685) round-2 review + fix flaky free-canonicalization e2e ([f13e81c](https://github.com/y0ngha/siglens/commit/f13e81c457d4fc21756d5d77c7842821ae51399d))
* address PR [#685](https://github.com/y0ngha/siglens/issues/685) round-3 review — make isFallbackAnalysis value-based ([df21a31](https://github.com/y0ngha/siglens/commit/df21a318a8e9bd958b6527a5785de5358c65720d))
* e2e 타임프레임 셀렉터 모호성 제거 및 스펙 문서 정렬 ([9c77204](https://github.com/y0ngha/siglens/commit/9c77204cb15f136157211f9c50b5200c09557986))
* robots.ts syntax error and align test with consolidated crawler policy ([96c9c22](https://github.com/y0ngha/siglens/commit/96c9c22a2b3c7f4e02ca6694c425e693a59dc050))


### Features

* free analysis tier gating (1Day limit, signup blur card, tier threading) ([c1a3a58](https://github.com/y0ngha/siglens/commit/c1a3a58139fdd6497a8bd0fbe6aae1dc8c875976))

## [0.38.1](https://github.com/y0ngha/siglens/compare/v0.38.0...v0.38.1) (2026-07-12)


### Bug Fixes

* **auth:** build OAuth callback redirects from the trusted base URL ([3a15357](https://github.com/y0ngha/siglens/commit/3a15357e1ae451b1896ad4cd7090e018f4c89581))

# [0.38.0](https://github.com/y0ngha/siglens/compare/v0.37.0...v0.38.0) (2026-07-12)


### Bug Fixes

* address PR [#683](https://github.com/y0ngha/siglens/issues/683) r3 — factual comment wording + cursor precedence ([20348b5](https://github.com/y0ngha/siglens/commit/20348b531976a6d18e2cf4037b912de042403958))
* address PR [#683](https://github.com/y0ngha/siglens/issues/683) r6 — JSDoc label + native disabled tab-order ([dc3502c](https://github.com/y0ngha/siglens/commit/dc3502ca039cd5a242826e9522c44c5df19342e1))
* address PR [#683](https://github.com/y0ngha/siglens/issues/683) re-review (hook order + disabled inert + docs) ([0e39525](https://github.com/y0ngha/siglens/commit/0e39525934f6f05833e474ccc81aefc228d8fac0)), closes [#17](https://github.com/y0ngha/siglens/issues/17)
* consolidate signup-nudge modal to one instance + a11y + label constant ([a98d7af](https://github.com/y0ngha/siglens/commit/a98d7afb7d78b1f48024e9347f7b0de5ff91c229)), closes [#683](https://github.com/y0ngha/siglens/issues/683)
* gate anon nudge notify on login resolution + aria-modal node ([8232b70](https://github.com/y0ngha/siglens/commit/8232b70757f01f6ea647c52ee5a83d6eed05f3cf))
* migrate legacy chat model default and harden model migrations ([25896cf](https://github.com/y0ngha/siglens/commit/25896cffa3b5f4743a7166b42a7ecd83a4a6b2f1))
* stream DeepSeek chat to avoid non-streaming connection termination ([c5e88c2](https://github.com/y0ngha/siglens/commit/c5e88c296ac331bd67df5d7c249a13722f6ddcf6))


### Features

* add DeepSeek V4 provider and make it the default model ([4d5fca4](https://github.com/y0ngha/siglens/commit/4d5fca4c65a8cfbffc69d696cfc8d5ca6f3b0314))
* add reasoning toggle for members + anonymous signup nudge ([a385458](https://github.com/y0ngha/siglens/commit/a385458e3b6ef9fa9618db351d0512e919498067))
* assign 'member' tier on signup + migrate existing users ([a3d3121](https://github.com/y0ngha/siglens/commit/a3d3121a54c1b5f350591f74fa9463f046f5d0ff))
* reasoning toggle UX — 상세 분석 label, info tooltip, locked non-member state ([9023df0](https://github.com/y0ngha/siglens/commit/9023df08b91cce2fd55f90a012f87c6237703e61))

# [0.37.0](https://github.com/y0ngha/siglens/compare/v0.36.1...v0.37.0) (2026-07-10)


### Bug Fixes

* harden www redirect deploy path ([0a2c3c7](https://github.com/y0ngha/siglens/commit/0a2c3c7216ecf189449a244eb224889de20c6f6a))


### Features

* www 리다이렉트와 SSR 요약 추가 ([e6b92cc](https://github.com/y0ngha/siglens/commit/e6b92ccf5329bd1a7a897a065f84d6abee50285a))

## [0.36.1](https://github.com/y0ngha/siglens/compare/v0.36.0...v0.36.1) (2026-07-07)


### Bug Fixes

* **seo:** address indexability review comments ([b547034](https://github.com/y0ngha/siglens/commit/b5470343153d8888398d69606c587ed40d972ef4))
* **seo:** gate longtail index footprint ([e996207](https://github.com/y0ngha/siglens/commit/e99620790ed2dfc54d9030d02ec4eb0195ae8ab2))

# [0.36.0](https://github.com/y0ngha/siglens/compare/v0.35.1...v0.36.0) (2026-07-06)


### Features

* **crypto:** restore dropped symbols and add curated high-interest coins ([4b86434](https://github.com/y0ngha/siglens/commit/4b86434015e2dabb5974b16ddea5ce94157a7f4b)), closes [hi#interest](https://github.com/hi/issues/interest)
* **scripts:** accumulate crypto popular list instead of full overwrite ([569465d](https://github.com/y0ngha/siglens/commit/569465dc17e5f69157c473f562fbab723778ddbd))

## [0.35.1](https://github.com/y0ngha/siglens/compare/v0.35.0...v0.35.1) (2026-07-06)

# [0.35.0](https://github.com/y0ngha/siglens/compare/v0.34.0...v0.35.0) (2026-07-05)


### Bug Fixes

* **skills:** consolidate cross-indicator regime-alignment policy into indicator-core (+obv digest restore) ([468f93f](https://github.com/y0ngha/siglens/commit/468f93f4540fa85cdfe8f2b272bfad2c9711f6b2))
* **skills:** explicit gating for 12 previously-untagged skills ([21c29f6](https://github.com/y0ngha/siglens/commit/21c29f6d14840445d2a0579282774ff056639507))
* **skills:** pattern index carries measured-move/invalidation hints + precise confidence scoping ([5be1e11](https://github.com/y0ngha/siglens/commit/5be1e11d941ae6df2de1758500090515fe61cb87))
* **skills:** PR review round 1 — gating doc sync, ChartPatternId satisfies guard, type-aware trigger validation ([26ce6ae](https://github.com/y0ngha/siglens/commit/26ce6aea042784b28caa271454654142f12ee682))
* **skills:** validator rejects untagged skills — enforce explicit-gating policy in CI ([86a9b83](https://github.com/y0ngha/siglens/commit/86a9b83b0620e9fed5ee4a737cc5bf0baae9d8aa))
* **ui:** 모바일 한글 음절 줄바꿈·숫자 컬럼 오버플로 수정 ([61223e6](https://github.com/y0ngha/siglens/commit/61223e6849ab36c10b3cadac4c24334fd3235307))


### Features

* **skills:** add prompt digests — _core primers ([cf2d5eb](https://github.com/y0ngha/siglens/commit/cf2d5ebf64b565ad9050adf050e8f0f4dd072abc))
* **skills:** add prompt digests — candlesticks ([b4c729d](https://github.com/y0ngha/siglens/commit/b4c729da6bd21ee9e02f176ed67065b2e36e6c8d))
* **skills:** add prompt digests — fundamental ([c9e1448](https://github.com/y0ngha/siglens/commit/c9e144805b09fd36ad7d6d24c299f35ee861205a))
* **skills:** add prompt digests — indicators ([9138d64](https://github.com/y0ngha/siglens/commit/9138d6493b3c5172c4e94acb3e7329ec0b0ca45a))
* **skills:** add prompt digests — news ([a45a0cd](https://github.com/y0ngha/siglens/commit/a45a0cd3a8fe1b52e614b659d315cba3bb88477f))
* **skills:** add prompt digests — patterns ([fefdcff](https://github.com/y0ngha/siglens/commit/fefdcff8413eadc7c59c2246308b05660507bc40))
* **skills:** add prompt digests — strategies ([9a59242](https://github.com/y0ngha/siglens/commit/9a59242642fb6407e7b87ec06860727f5ffec3ea))
* **skills:** add prompt digests — support-resistance ([0ece926](https://github.com/y0ngha/siglens/commit/0ece92691992e0dc22111a2ff71d10dac5ba9053))
* **skills:** digest verify/update-meta script ([3e7845e](https://github.com/y0ngha/siglens/commit/3e7845e2c4b20ebbcb4680d6f420ec6d1139edb1))
* **skills:** gate pattern skills on pre-screener candidates + always-on pattern index ([c6dee08](https://github.com/y0ngha/siglens/commit/c6dee08a246c08784ca9c8d57d5be7009194f852))

# [0.34.0](https://github.com/y0ngha/siglens/compare/v0.33.0...v0.34.0) (2026-07-02)


### Bug Fixes

* **e2e:** revert FMP_API_KEY injection; fix two share.spec assertions ([4cdd049](https://github.com/y0ngha/siglens/commit/4cdd0492dee493840d41d8bde00ef361955ffef1))
* **market:** add EOD publish buffer to session-date roll (prevent close-boundary gap) ([dfa55d3](https://github.com/y0ngha/siglens/commit/dfa55d3bca7eac07edd79db2d5687674626caf3b))
* **market:** cooldown incomplete-history refetch (delisted/holiday) + ET-correct today-bar date + review nits ([0076e45](https://github.com/y0ngha/siglens/commit/0076e45d9560fa9eb3b22b8ca9227e379e0ee035))
* **market:** session-aware lastClosed for crypto (keep weekend EOD bars) + single-now + jsdoc ([1c60fba](https://github.com/y0ngha/siglens/commit/1c60fbad51e9dadc738d28d1999df04fd3474e37))
* **market:** short-TTL retry when EOD history lags lastClosed (FMP publish-lag robustness) ([923e85b](https://github.com/y0ngha/siglens/commit/923e85b6cbb753735f18d3c0283a216264c801a5))
* **share:** add safe-cast guarantee comments (round 7) ([e9cc445](https://github.com/y0ngha/siglens/commit/e9cc4452651d1a113b441a9423bb554f67f4a141))
* **share:** add trigger to analysis hook mocks + extend status-variant coverage ([fc7dab1](https://github.com/y0ngha/siglens/commit/fc7dab19d8d223560e3cdaa8cae349a0e6834e70)), closes [#664](https://github.com/y0ngha/siglens/issues/664)
* **share:** address R1 audit findings (F1-F9) ([33a414b](https://github.com/y0ngha/siglens/commit/33a414b186f8a5cd7c6b6b429942b761237655f7))
* **share:** B1-B7 code-review blockers — import paths, kindLabel location, hook order, JSDoc, constant, comments ([0cdd282](https://github.com/y0ngha/siglens/commit/0cdd28239418c08a18ddebe0f8a1f81e184a2f7d))
* **share:** eliminate useRegisterShareable re-registration render storm ([774be0f](https://github.com/y0ngha/siglens/commit/774be0febbf6fcff39e5c91a489c32690fef9a83))
* **share:** entity comments, dead re-export removal, try-block move, rejected read-limit note ([03e4887](https://github.com/y0ngha/siglens/commit/03e48870e9fcce40a6e9b8683686f14e99890cf6)), closes [#664](https://github.com/y0ngha/siglens/issues/664)
* **share:** fix TS2352 double-cast in buildOgText dispatcher ([c49c8be](https://github.com/y0ngha/siglens/commit/c49c8bea06c4f8f3616c3b6d7db8f9227c05be9b))
* **share:** friendly KST disclaimer + restore keyLevels on chart share panel ([47f02db](https://github.com/y0ngha/siglens/commit/47f02db31abf99f1ab49703748781e0cd2a6a02a))
* **share:** implement auto-advance, payload cap, chart fallback guard, and trust docs ([5fed5c0](https://github.com/y0ngha/siglens/commit/5fed5c05b527bc4bb35c6a75515abdc0b5ff6a4e))
* **share:** include chartBars in dedup content hash so each share keeps its own share-time chart ([fd0b260](https://github.com/y0ngha/siglens/commit/fd0b26014b24f2b9596660f98cde91f0dec575b3))
* **share:** R3 audit — native-share state reset, UTF-8 byte cap, dead koreanName field, env comment, branch coverage ([4e742f4](https://github.com/y0ngha/siglens/commit/4e742f47361dd7d39cc7df4e36946e08d71e68e9))
* **share:** R4-1 click-outside dismissal, R4-2 cached DB lookup, R4-3 news idle status ([11e41f9](https://github.com/y0ngha/siglens/commit/11e41f9c567e6e1290d121872189ac31eec42910))
* **share:** R5 review — use shared cn, drop separator comments and dead KakaoIcon ([4c4893e](https://github.com/y0ngha/siglens/commit/4c4893ead002d7008b94a2d04335ab5cf7e08e17))
* **share:** reserve /share path in middleware (prevent ticker uppercase 301) ([67bc88b](https://github.com/y0ngha/siglens/commit/67bc88b3fea9feacca784cf8d42206be8cf92f02))
* **share:** resolve undefined panel component in share kindPanelRegistry (barrel imports) ([be403c3](https://github.com/y0ngha/siglens/commit/be403c376261676b8351a1f813f5d201ae7ef594))
* **share:** round-2 review fixes — B2/B3/B4/B5 + S1-S5 ([7f3af84](https://github.com/y0ngha/siglens/commit/7f3af84c8fafc1141abfedb8dd256fbc15f8484f))
* **share:** round-4 review — assetClass propagation, e2e golden path, a11y + doc accuracy ([7ee7533](https://github.com/y0ngha/siglens/commit/7ee7533e976ddba3794446b408d2fd89a62e1d0c))
* **share:** round-5 review — remove eslint-disable, userId index, atomic rate-limit ([458f531](https://github.com/y0ngha/siglens/commit/458f53134fcf3683f5601b8d7a83175c7bf83e24))
* **share:** S1, B7, G1-G3 — as-cast comments, separator cleanup, ShareButton resilience + tab-reset + asOf format ([3619aa1](https://github.com/y0ngha/siglens/commit/3619aa1f98a59343157af1731ea4018b17ed9ef4))
* **share:** ShareButton ref consolidation, dialog close button, barrel export, e2e comment fixes ([cf7bb6d](https://github.com/y0ngha/siglens/commit/cf7bb6d93d252b718083f8295dcd708bdf310424)), closes [#664](https://github.com/y0ngha/siglens/issues/664)
* **share:** thread real ticker through chain; move composition to views/share (round 6) ([0b677f5](https://github.com/y0ngha/siglens/commit/0b677f51c01f440affa72d0447f0347c5ff17cec)), closes [#17](https://github.com/y0ngha/siglens/issues/17)


### Features

* **share:** 11.2 kindLabel — 8 Korean kind labels with exhaustiveness ([f2dbb1f](https://github.com/y0ngha/siglens/commit/f2dbb1ff7b763ccd1f83112372873e06722af023))
* **share:** 11.3 opengraph-image — dynamic OG image for /share/[id] ([600e34c](https://github.com/y0ngha/siglens/commit/600e34ccd5b83c52b89c48178bedebac57c97c0f))
* **share:** 11.4 buildShareMetadata + C-8 tests ([54370cf](https://github.com/y0ngha/siglens/commit/54370cf5d9ef20a8eb2613a2dcb68f8fe1b194a1))
* **share:** 11.5 /share/[id] page + D-3 investment disclaimer ([e1cf95e](https://github.com/y0ngha/siglens/commit/e1cf95e76a273b319b03bffb2d1a657cfc254175))
* **share:** add buildShareSnapshot ([f895b8c](https://github.com/y0ngha/siglens/commit/f895b8c41613eff86dbfbe3c6efc583ede3ea556))
* **share:** add contentHash ([050d82c](https://github.com/y0ngha/siglens/commit/050d82ce7902cd874d57641f2a7e7abd143d10d5))
* **share:** add createShareSnapshotAction ([40ece3b](https://github.com/y0ngha/siglens/commit/40ece3bd580a439bb6ea183a13d203f4219b1502))
* **share:** add DrizzleSharedAnalysisRepository ([3b7b571](https://github.com/y0ngha/siglens/commit/3b7b57188ec129169b14558b9082279173136b84))
* **share:** add generateShareId ([f585596](https://github.com/y0ngha/siglens/commit/f5855966ea4aae524626846f160bff5e8f69b83c))
* **share:** add getSharedAnalysis lookup action ([a626b2c](https://github.com/y0ngha/siglens/commit/a626b2cf803949b3ac5d0677942b94d017392d99))
* **share:** add inline share icons ([28677b5](https://github.com/y0ngha/siglens/commit/28677b56966e2f40ff9cd3fd6f2c0e5521680f4f))
* **share:** add isExpired ([6cd354f](https://github.com/y0ngha/siglens/commit/6cd354fdbe7ab7dcf52bb726497affd9edb41952))
* **share:** add isValidShareInput ([4f6f860](https://github.com/y0ngha/siglens/commit/4f6f86036a7b50270b9862a0872b8175c77352f9))
* **share:** add kind panel registry with exhaustive 8-kind mapping (Task 9.5) ([1765f52](https://github.com/y0ngha/siglens/commit/1765f5251e53fef09ae1b8a0378ebdf00067d088))
* **share:** add parseSnapshot ([22bb16f](https://github.com/y0ngha/siglens/commit/22bb16fd7f052f57875e7c06adc6ba29839fd54f))
* **share:** add per-kind buildOgText ([453e86e](https://github.com/y0ngha/siglens/commit/453e86ea81fa875899db285adf4275f3003e21c7))
* **share:** add share branching helpers ([c8c53a0](https://github.com/y0ngha/siglens/commit/c8c53a0e10c131554e4d97c138024857b6db6549))
* **share:** add share rate limit helper ([6b41c1f](https://github.com/y0ngha/siglens/commit/6b41c1f7c8987448b72eddea37711a3bff1ba4a7))
* **share:** add share status mapping helpers ([1dbcfa1](https://github.com/y0ngha/siglens/commit/1dbcfa148ff1fcc47043f798c2c79ff86572fe0a))
* **share:** add shareable kind constants ([dfee204](https://github.com/y0ngha/siglens/commit/dfee20435cea8dab859c56d7c27990809fd10646))
* **share:** add ShareableAnalysisContext ([3a4120d](https://github.com/y0ngha/siglens/commit/3a4120d96ee27d4510443931ddef838688a2cd7e))
* **share:** add ShareButton + barrel ([9b112a8](https://github.com/y0ngha/siglens/commit/9b112a82e7e9b8389443c04d8a7fb5161ae126fd))
* **share:** add ShareButton to symbol header ([8e3c084](https://github.com/y0ngha/siglens/commit/8e3c0846e2e0a74dc3af71a6f4f42193ee5203a3))
* **share:** add shared_analyses table and shareable_kind enum ([1a54a3c](https://github.com/y0ngha/siglens/commit/1a54a3c9582ddccd6c36a99ef741dda3ccf90822))
* **share:** add shared-analysis barrel (types only) ([702610f](https://github.com/y0ngha/siglens/commit/702610fdfea8d978af1ff1abc3b0e583f4c40e24))
* **share:** add shared-analysis domain types ([43684b3](https://github.com/y0ngha/siglens/commit/43684b3e0ca5b9605d3a64c9b0ac7a1aef5bd58f))
* **share:** add SharePreparingModal ([ef92612](https://github.com/y0ngha/siglens/commit/ef92612225dfc20c2edeaf1bb983ec05775ccfee))
* **share:** add ShareSheet with C-5 test coverage ([f38b9c7](https://github.com/y0ngha/siglens/commit/f38b9c739453a1bb931ba6fec93f7238992ca497))
* **share:** add ShareTriggerDialog ([a4fcf52](https://github.com/y0ngha/siglens/commit/a4fcf52207f4ee46c9e30b945936d64797eb1285))
* **share:** B-2 resolveAsOf — snapshot.context.analyzedAt ?? createdAt ([96e5139](https://github.com/y0ngha/siglens/commit/96e5139e79ab0156323a66037fc7ae7edb5cc0ef))
* **share:** export *View components from news/fundamental/financials/options widgets ([9bb5f88](https://github.com/y0ngha/siglens/commit/9bb5f88fbf4feedfd2dd73e8bb8bc9ece52603bf))
* **share:** expose trigger from 5 analysis hooks (Task 7.1) ([ae974c1](https://github.com/y0ngha/siglens/commit/ae974c1d57fc54cb434fee0dfd0bd3ac49d14d84))
* **share:** extract FearGreedShareView for registry reuse (B-3) ([29e9bc5](https://github.com/y0ngha/siglens/commit/29e9bc5126d54d90b670be72e5f2cbb92fbc6104))
* **share:** mount ShareableAnalysisProvider in symbol layout ([e51fe70](https://github.com/y0ngha/siglens/commit/e51fe70cb6e39cb88735a78e848674873e070d02))
* **share:** register news/fundamental/financials/congress/options analysis to share context ([e4fc9ad](https://github.com/y0ngha/siglens/commit/e4fc9adfedb2be0e294e3abc2900031a9bbce804))
* **share:** register overall, fear-greed, chart to share context ([05f35bd](https://github.com/y0ngha/siglens/commit/05f35bd608ab47049980c199ab339c4151d74e6d))
* **share:** snapshot-time candlestick chart on share page ([1aad64e](https://github.com/y0ngha/siglens/commit/1aad64e978fb63cbd746bb11f3202a7eca459cab))
* **share:** unify kind server registry with exhaustiveness ([0a2aab4](https://github.com/y0ngha/siglens/commit/0a2aab4cbd0d81fe42cc247a2a3dc812a06232eb))


### Performance Improvements

* **market:** quote-only today tail + daily 22:00 KST EOD cache expiry ([5492452](https://github.com/y0ngha/siglens/commit/54924523417dc1d95b24c52c6c534a151ad7cf8d))
* **market:** session-dated EOD history key (DST-aware US-close boundary) ([3918b60](https://github.com/y0ngha/siglens/commit/3918b60e2c394125cf5a73c1c1448ed3d8ef0665))

# [0.33.0](https://github.com/y0ngha/siglens/compare/v0.32.0...v0.33.0) (2026-07-01)


### Bug Fixes

* **market:** cooldown stale-history refetch + cache-coverage check (PR review) ([ea0f2b5](https://github.com/y0ngha/siglens/commit/ea0f2b551ea7c586425ba5f9122abca653e117c9))


### Features

* **cache:** add optional isFresh predicate to getOrSetCache ([eef51ce](https://github.com/y0ngha/siglens/commit/eef51ce3f63310d4bafd45b9c470e89aacbf75fc))


### Performance Improvements

* **market:** anchored 2-tier EOD cache (date-free keys, overlap staleness) ([e1f3c98](https://github.com/y0ngha/siglens/commit/e1f3c989244ef22a5bfb43b4311a0ab0011b5267))
* **market:** widen EOD overlap to 5d + cover from=undefined and slice boundary ([4d7da1d](https://github.com/y0ngha/siglens/commit/4d7da1d87b23ce93b6a001bbd2a4bf2cacc0a80a))

# [0.32.0](https://github.com/y0ngha/siglens/compare/v0.31.1...v0.32.0) (2026-06-30)


### Features

* **fmp:** add getStockPeersRaw (un-enriched, page-only peer list) ([a3c2519](https://github.com/y0ngha/siglens/commit/a3c25195f5513ad4e77115f87d8054c721fb6ad9))
* **market:** add mergeBarsByTime pure helper for EOD cache split ([c704f2c](https://github.com/y0ngha/siglens/commit/c704f2c73444b66ad03311f2ebda933706b1089b))


### Performance Improvements

* **fmp:** extend fundamental cache TTL 1h -> 24h ([ba3128d](https://github.com/y0ngha/siglens/commit/ba3128dd3d65f508e666a9a28bf74e0b721e156b))
* **fundamental:** page peers use raw (un-enriched) list, drop per/psr fan-out ([c4c310a](https://github.com/y0ngha/siglens/commit/c4c310aa3ad61fef20a1cfc6a311f5eb27056f3e))
* **market:** split 1Day EOD into immutable-history(long) + recent(live) caches ([6332f95](https://github.com/y0ngha/siglens/commit/6332f950654b0b27e840db1d5f1e2ca308cb2fb4))

## [0.31.1](https://github.com/y0ngha/siglens/compare/v0.31.0...v0.31.1) (2026-06-28)


### Bug Fixes

* **isr-cache:** activate externalization — s3:ListBucket, runner GIT_SHA env, optional ALARM_EMAIL ([dc83066](https://github.com/y0ngha/siglens/commit/dc83066116389ad72ba05c395b07b0c7bd352bc7))

# [0.31.0](https://github.com/y0ngha/siglens/compare/v0.30.0...v0.31.0) (2026-06-28)


### Bug Fixes

* CloudWatch alarms now idempotently create SNS topic and wire notifications ([6f8dd60](https://github.com/y0ngha/siglens/commit/6f8dd6000f2dfe6bb552c03a88bf08879d1b456c))
* **isr-cache:** abort hung S3 requests, async gzip, skip non-200 renders, deploy bootstrap docs ([901c5d6](https://github.com/y0ngha/siglens/commit/901c5d60730e2ef984b7dccc9975f02abf3ecae8))
* **isr-cache:** activate handler in prod (build-arg + SSM), IMDS hop limit, deploy-role S3/SSM perms ([452bca1](https://github.com/y0ngha/siglens/commit/452bca1c0b2afdd2a3740dffccc84a6910297d3f))
* **isr-cache:** add S3 socketTimeout, stronger bundle gate, APP_ROUTE empty/error guard ([28e7edd](https://github.com/y0ngha/siglens/commit/28e7eddb4c428bd9913fdb8a3cf313ca30f003dc))
* **isr-cache:** address PR review — functional Set/reduce/forEach, vi.mock hoisting, const ternary, sync comments ([149f0f9](https://github.com/y0ngha/siglens/commit/149f0f93a93610dd960af1377a285f081fa2d6b2))
* **isr-cache:** binary-safe serialization (v8), s3 timeouts, null/empty-render guards, +coverage ([10991ec](https://github.com/y0ngha/siglens/commit/10991ecd5a7243567da0eccabad0ad319ece7663))
* **isr-cache:** capture page (x-next-cache-tags) and fetch soft tags in set() ([013c73c](https://github.com/y0ngha/siglens/commit/013c73c47dfcd15c2518c0e19b1016b1540d5239))
* **isr-cache:** correct cacheHandler get wrapper + set kind routing (Next 16.2 contract) ([939d08c](https://github.com/y0ngha/siglens/commit/939d08c75795cf8a844a1fda93a7719158cd2ea3))
* **isr-cache:** explicit Dockerfile COPY for cache-handler + aws-sdk deps (5 top-level) ([9eac23b](https://github.com/y0ngha/siglens/commit/9eac23b538f914a100d1c85ad8d6be2c4749bf33))
* **isr-cache:** narrow failure metric filter, correct runbook bucket-sync count + kill-switch verify window ([e058d8f](https://github.com/y0ngha/siglens/commit/e058d8fcaefaf757b789c1f383fbc8652d24ea75))


### Features

* **isr-cache:** add aws-sdk dependency and config module ([4fd508e](https://github.com/y0ngha/siglens/commit/4fd508e025caeded103a74496c8bc7f51ad79d5c))
* **isr-cache:** bundle cache-handler and aws-sdk into standalone image ([ff667ab](https://github.com/y0ngha/siglens/commit/ff667ab6f22aabcaf9a7338991d3974d801224c6))
* **isr-cache:** cache handler orchestrator ([9c0ab5c](https://github.com/y0ngha/siglens/commit/9c0ab5c6b6b18fade2b04c32e5765b1a4ca28b28))
* **isr-cache:** fail-open failure alarm + ops runbook ([9b495cc](https://github.com/y0ngha/siglens/commit/9b495cc88801724136ed2da873ad0d87d7c1181b))
* **isr-cache:** gzip serialize module ([29b504b](https://github.com/y0ngha/siglens/commit/29b504b4af2b6af0e4acb707ef491597a680c4c9))
* **isr-cache:** local in-process tag store ([95e46d9](https://github.com/y0ngha/siglens/commit/95e46d95f237db04ed4c1d96e03458279a051ed2))
* **isr-cache:** pass GIT_SHA buildId and purge old cache prefix on deploy ([367396b](https://github.com/y0ngha/siglens/commit/367396b5ffe3eb2044c85f5aa4c47b59a107fbb8))
* **isr-cache:** s3 bucket + lifecycle + ec2 iam policy ([a6f93eb](https://github.com/y0ngha/siglens/commit/a6f93eb330bcb541a612e37b56778c6e57020502))
* **isr-cache:** s3 store with key scheme and fail-open ([d0f2215](https://github.com/y0ngha/siglens/commit/d0f2215f655b0756189f6b061361a3df97b5fbd0))
* **isr-cache:** wire cacheHandler in next.config (prod+bucket gated) ([816d505](https://github.com/y0ngha/siglens/commit/816d5052f2e6c032418fd84ad5999ff850e1b7fd))

# [0.30.0](https://github.com/y0ngha/siglens/compare/v0.29.2...v0.30.0) (2026-06-28)


### Bug Fixes

* disable Cloudflare beacon in E2E tests ([16f2bfa](https://github.com/y0ngha/siglens/commit/16f2bfa59a57692111fc6a17240bbc71099e4bbe))
* **infra:** AL2023 AMI base image minimal variant drift ([f336db2](https://github.com/y0ngha/siglens/commit/f336db2f26c59d0019e25187ffca793fd10b5039))
* remove redundant defer from Cloudflare Web Analytics Script ([30532f1](https://github.com/y0ngha/siglens/commit/30532f1fa2b4306cce2806cfaef31a7a7f456bf4))


### Features

* Add Cloudflare Web Analytics beacon ([42f118b](https://github.com/y0ngha/siglens/commit/42f118b0281b776b4b96c60045548534ba8f7cf6))

## [0.29.2](https://github.com/y0ngha/siglens/compare/v0.29.1...v0.29.2) (2026-06-27)

## [0.29.1](https://github.com/y0ngha/siglens/compare/v0.29.0...v0.29.1) (2026-06-26)


### Bug Fixes

* **deploy:** mount FMP_API_KEY at build time for /economy + /market prerender ([35b2f54](https://github.com/y0ngha/siglens/commit/35b2f54a2caef69ae8f1546eeec687d3a0bb82ed))

# [0.29.0](https://github.com/y0ngha/siglens/compare/v0.28.0...v0.29.0) (2026-06-26)


### Bug Fixes

* **dashboard:** preserve SignalStockCard layout; tighten QuoteHeader test (PR8 review) ([07eb06e](https://github.com/y0ngha/siglens/commit/07eb06e2d122e809edcd4c61f26f9ef04682ade4))
* **e2e:** update seed.ts import path to @/entities/auth/lib/bcrypt ([7f41282](https://github.com/y0ngha/siglens/commit/7f412825b82f21f01bf7ea4a74d609f05d7cf942))
* **e2e:** wait for retry button before clearing force-error cookie ([715d91d](https://github.com/y0ngha/siglens/commit/715d91d37f395f0f903e3fd095c473cd7fad8d0c))
* **infra:** pin builder subnet/SG/instance-profile in AMI bake ([dc6981a](https://github.com/y0ngha/siglens/commit/dc6981a090bd45d5ba4b3fddb61d35e9c4f6590e))
* **isr:** degrade on loader throws to prevent empty-cache freeze ([2ad9b4d](https://github.com/y0ngha/siglens/commit/2ad9b4d54e0ebad293f5e78d914e26aabacda7fc))
* **review:** address PR [#656](https://github.com/y0ngha/siglens/issues/656) review feedback ([403259f](https://github.com/y0ngha/siglens/commit/403259f29fcec2ddab10e960638ee78f909e3005))
* **review:** address PR [#657](https://github.com/y0ngha/siglens/issues/657) review feedback ([63f37ae](https://github.com/y0ngha/siglens/commit/63f37ae51f2806b93e617e44727b3a6829f7e3a5))
* **review:** decouple AiSummaryErrorSection from FMP + suggestions ([57a8e51](https://github.com/y0ngha/siglens/commit/57a8e51f548aa01a504ba8db36eee7cb1e095b7f))
* **seo:** allow local/dev hosts in SITE_URL assertion so builds don't break ([df756f3](https://github.com/y0ngha/siglens/commit/df756f37df9b565fcee10cd8dc936f1f61c646ac))
* **tests:** deduplicate vi.mock('@/entities/auth') calls in test files ([03be847](https://github.com/y0ngha/siglens/commit/03be8470e592a2a146cdb4887e3b1c2873664326))


### Features

* **infra:** SIGTERM drain, /api/ready, ALB dereg, deploy test-gate, AMI pin+golden, env hardening (audit fixes) ([e259b59](https://github.com/y0ngha/siglens/commit/e259b5936098e471fc8bcdecc98f00aa7815c385))

# [0.28.0](https://github.com/y0ngha/siglens/compare/v0.27.0...v0.28.0) (2026-06-24)


### Bug Fixes

* **home:** center hero in tablet band, constrain search to max-w block ([5169f3f](https://github.com/y0ngha/siglens/commit/5169f3f90d906ed23d9331659c3a5a5578172bd2))


### Features

* **infra:** 배포 후 CF 캐시 자동 퍼지 + CW 메트릭 InstanceId 차원 제거 ([114f47f](https://github.com/y0ngha/siglens/commit/114f47f02d1aa765ed1ed5f7e1634db5d0cdacc5))

# [0.27.0](https://github.com/y0ngha/siglens/compare/v0.26.0...v0.27.0) (2026-06-24)


### Bug Fixes

* **options-chain:** yahoo-finance2 validation 에러 로그 억제 ([0171be9](https://github.com/y0ngha/siglens/commit/0171be954282212ab1f263204d3c189672faf808))


### Features

* 홈 페이지 암호화폐 섹션 추가 및 카드 한글 이름 표시 ([bc909a7](https://github.com/y0ngha/siglens/commit/bc909a746ffd1ac0513f884c1b85dc6fa9af22cc))

# [0.26.0](https://github.com/y0ngha/siglens/compare/v0.25.1...v0.26.0) (2026-06-24)


### Bug Fixes

* **chart:** apply per-asset price precision to candlestick + overlays ([ec23fd4](https://github.com/y0ngha/siglens/commit/ec23fd4b111255c73a7ab47cf1ea45bca0a4fef5))
* crypto 소프트404 noindex 및 fear-greed 수화 문제 수정 ([66fd3c5](https://github.com/y0ngha/siglens/commit/66fd3c57ce3480e6f4e37b1c0a29acaee3ec8c92))
* **crypto:** address PR [#619](https://github.com/y0ngha/siglens/issues/619) review round 1 (precision update, hot-path cache, logging, tests) ([0bddf63](https://github.com/y0ngha/siglens/commit/0bddf634daebc769b36d59c693149417c9362d64)), closes [#620](https://github.com/y0ngha/siglens/issues/620)
* **crypto:** asset-class gating for overall analysis + UI, bump core to 0.27.0 ([414b077](https://github.com/y0ngha/siglens/commit/414b077245ee821c1f8595d28bb74ea048ec0b13))
* **crypto:** cache-safe tab guard, hook order, relative imports (PR [#621](https://github.com/y0ngha/siglens/issues/621) review) ([89fc3d4](https://github.com/y0ngha/siglens/commit/89fc3d46c47462a7b6e0f9cd0398b4bb243cd6a8))
* **crypto:** hide pre/after-market chart note for crypto + e2e not-found content assertion (ISR preserved) ([5cb283b](https://github.com/y0ngha/siglens/commit/5cb283b7820ce7026db21c37afce61a3e9c2b722))
* **crypto:** keep server-only isTabAllowedForSymbol out of client-imported barrel (PR [#621](https://github.com/y0ngha/siglens/issues/621) build) ([a254a6f](https://github.com/y0ngha/siglens/commit/a254a6f4b6deb405f47ee5d0637f3dbc8caeefd6))
* **crypto:** post-audit hardening — ISR cold-gen safety, sibling-tab SEO, session correctness, tests ([f10b789](https://github.com/y0ngha/siglens/commit/f10b789c46a200e9c28f414a1742afda61505591))
* **crypto:** post-audit round 2-3 — SEO soft-404 guard, ISR const, NewsList label, +tests & runbook ([130b82f](https://github.com/y0ngha/siglens/commit/130b82fea3dba6cf26c20fc59f5d69e31b6163c0))
* **crypto:** PR [#619](https://github.com/y0ngha/siglens/issues/619) R5 B1+S1+S2 — magic-number consts and safe cache read ([3fab421](https://github.com/y0ngha/siglens/commit/3fab42130eb7daf0e86df8743b0844727efccec0))
* **crypto:** PR [#619](https://github.com/y0ngha/siglens/issues/619) R5 Q1 — consistent degraded-notFound guard across all [symbol] pages ([33a3a59](https://github.com/y0ngha/siglens/commit/33a3a59fe236fd39b9d433f935418647457c53ec))
* **crypto:** PR [#619](https://github.com/y0ngha/siglens/issues/619) round 2 — relative imports, dedup, cryptoQuoteName + crypto-branch tests ([5d377f6](https://github.com/y0ngha/siglens/commit/5d377f6eded85f101db570689ca55570189b6777))
* **crypto:** PR [#619](https://github.com/y0ngha/siglens/issues/619) round 3 — vi.mock order, search catch test, comment/desc accuracy ([7092301](https://github.com/y0ngha/siglens/commit/7092301308aa67004114a04af96b92ad3cdc19c8))
* **crypto:** PR [#621](https://github.com/y0ngha/siglens/issues/621) round 3 — falsifiable test, dedup imports, TabKey type, e2e news singleton ([8c5227e](https://github.com/y0ngha/siglens/commit/8c5227e59963e53a1bd1dbc6c07656bda9f0f814))
* **crypto:** PR [#623](https://github.com/y0ngha/siglens/issues/623) review — remove divider comments, import real NOINDEX const, test/a11y nits ([681cde6](https://github.com/y0ngha/siglens/commit/681cde6681748243f0d9a8ebf339a2db76d7ea15))
* **crypto:** seed empty BarsData sentinel on bars-fetch failure to prevent React 19 SSR server-action error (PR [#621](https://github.com/y0ngha/siglens/issues/621) R2) ([5de87b2](https://github.com/y0ngha/siglens/commit/5de87b27a30b7d630c98c6c85ae067d757321699))
* **crypto:** wire marketProfile from composition roots into chart/facts/provider ([2da3bdd](https://github.com/y0ngha/siglens/commit/2da3bddf1310df31b97b5211b7a68d29b4eb8cc1))
* ⓘ 버튼 키보드 활성화가 카드 펼침에 가로채이지 않도록 수정 ([28e3250](https://github.com/y0ngha/siglens/commit/28e3250012623f048262df72792188ae70c46d2b))
* **infra:** 코드리뷰 반영 — 재부팅 안전 env fetch·OIDC·sed·IAM 스코프 ([39f54ca](https://github.com/y0ngha/siglens/commit/39f54cae5d54a9984eead1dc080acd3f62d9b549))
* **infra:** address PR [#635](https://github.com/y0ngha/siglens/issues/635) review — GET return type, non-root runner, required secrets, drop redundant skills copy ([ce47864](https://github.com/y0ngha/siglens/commit/ce4786466f8a16ba3773a9e36ddc196a71524459))
* **infra:** CI 배포 권한 보강 + LT UserData base64 개행 제거 ([57da145](https://github.com/y0ngha/siglens/commit/57da145a8b54082fd2100650e0f989ec1b20f69c))
* **infra:** explicitly copy sharp + [@img](https://github.com/img) into standalone runner ([3c61ec1](https://github.com/y0ngha/siglens/commit/3c61ec1de80f554987a9ad583752afa8f9e04d8f))
* **infra:** inject DATABASE_URL via build secret, not build-arg (no log leak) ([8b6bbb4](https://github.com/y0ngha/siglens/commit/8b6bbb4c378fdf21de68a75dbf7233e01f9bf3c8))
* **infra:** instance-refresh AutoRollback에 DesiredConfiguration 지정 ([26b1846](https://github.com/y0ngha/siglens/commit/26b1846d6ba70a03422c22eb28f854314273c7dc))
* **infra:** instance-refresh MaxHealthyPercentage=200으로 진짜 무중단 ([72672c9](https://github.com/y0ngha/siglens/commit/72672c9182d4faecd5af89ed053337bfe3099534))
* **infra:** instance-refresh를 $Latest 롤 + MinHealthyPercentage100/Warmup300로 단순화 ([757eb5b](https://github.com/y0ngha/siglens/commit/757eb5b5b720649ae80f3e1696c0ebb62ee1e4b0))
* **infra:** PR [#636](https://github.com/y0ngha/siglens/issues/636) 리뷰 반영 — IAM 리소스 스코프·견고성 ([cefa275](https://github.com/y0ngha/siglens/commit/cefa275ddb9dc7165326c42acc5a925591c69623))
* **market-profile:** address PR [#618](https://github.com/y0ngha/siglens/issues/618) review (circular import, tests, seed upsert) ([c04e839](https://github.com/y0ngha/siglens/commit/c04e8399329f9183abe06f4f4c6c9596d278cd45))
* **market-profile:** address PR [#618](https://github.com/y0ngha/siglens/issues/618) round 3 review (boundary try-catch, test edge case, WHY comments) ([4f56b72](https://github.com/y0ngha/siglens/commit/4f56b722fcce81ca69c61655b80c9a8b09a85d75))
* **market-profile:** address PR [#618](https://github.com/y0ngha/siglens/issues/618) round-2 review (layer move, test coverage, exact matchers) ([feda523](https://github.com/y0ngha/siglens/commit/feda523bed2621ae905480cc2f34f5f8adfd0271))
* PR [#622](https://github.com/y0ngha/siglens/issues/622) R4 — resolveSymbolSeoContent 타입 강화 및 sitemap 엔트리 import 정규화 ([1ac149f](https://github.com/y0ngha/siglens/commit/1ac149f6c3920218569e8a27628a3b3356788f3e))
* PR [#622](https://github.com/y0ngha/siglens/issues/622) R5 리뷰 코멘트 반영 (2 Blocker + 4 Suggestion) ([e67ad89](https://github.com/y0ngha/siglens/commit/e67ad89811ce529793f08c30c5c147016a9de380))
* PR [#622](https://github.com/y0ngha/siglens/issues/622) R8 — sitemap/showcase/test review fixes ([39130df](https://github.com/y0ngha/siglens/commit/39130df897dd29f139168d149ac7ec42f6adc1a1))
* PR [#622](https://github.com/y0ngha/siglens/issues/622) round-7 리뷰 반영 — cryptoLongTailSource 정확한 assertion 및 CryptoShowcase 상수 export ([4b2e87e](https://github.com/y0ngha/siglens/commit/4b2e87efb3de52d33d194a5fe38d3b9c92cc95e3))
* PR [#627](https://github.com/y0ngha/siglens/issues/627) 2차 리뷰 반영(훅 순서·주석·훅 테스트) + 뉴스 클라이언트 테스트 시각 고정 ([86bf586](https://github.com/y0ngha/siglens/commit/86bf5861a7eacb9392005978109a91c9a9dccbd1))
* **search:** PR [#626](https://github.com/y0ngha/siglens/issues/626) review — interface/test/merge-fairness/NULLS LAST/case-insensitive fixes ([a4e1fdd](https://github.com/y0ngha/siglens/commit/a4e1fddb476bc4716608b34158304703a4a7a4a7))
* **seed:** require whitespace before stripping USD suffix (PR [#631](https://github.com/y0ngha/siglens/issues/631) review) ([7c5eb63](https://github.com/y0ngha/siglens/commit/7c5eb6364ba5435ea7ded7e29ccb8120bf51f2a3))
* **seed:** strip FMP " USD" quote suffix before Korean translation ([f4b818a](https://github.com/y0ngha/siglens/commit/f4b818a813a6a0070e8a347c4d765edb167af08f))
* **seo:** clarify crypto feature subset in FAQ JSON-LD answer ([434b129](https://github.com/y0ngha/siglens/commit/434b129ecfd831ffea1f2c41e251129b36276b7a))
* **seo:** remove dead branch in generateMetadata + generalize HowTo JSON-LD (Plan 5 review R4-R5) ([cddd289](https://github.com/y0ngha/siglens/commit/cddd289b5774a66feedb6496ed81e17d2d3aeed7))
* **sitemap:** real eligible count + try-catch for crypto sitemap (Plan 5 review R1–R3) ([b9659f6](https://github.com/y0ngha/siglens/commit/b9659f62c3e825475c41ccd73340c2b95db0ac9e))
* **ticker:** allow extra FMP fields in FmpCryptoListRaw (index signature) ([aadabdd](https://github.com/y0ngha/siglens/commit/aadabdd07075883773f7816ceeb2426af90f1d30))
* **ticker:** cache-pollution between getCryptoAsset and isCryptoSymbol (gemini Critical) ([8b9d292](https://github.com/y0ngha/siglens/commit/8b9d2929f63db828a7d5a1c8a2afebf5356d5b82))
* **ticker:** notFound + indexability for unresolved/sparse symbols under broadened gate (PR [#619](https://github.com/y0ngha/siglens/issues/619) e2e) ([79fd5d1](https://github.com/y0ngha/siglens/commit/79fd5d12aeb677210c81fa833025e46f67bb61b8)), closes [#3](https://github.com/y0ngha/siglens/issues/3)


### Features

* 설명 클램프 감지 훅 useIsClamped 추가 ([2e38597](https://github.com/y0ngha/siglens/commit/2e385972c7cf467ed236d6a482899e31a245039c))
* **analysis:** thread assetClass into chart analysis ([ffb34b4](https://github.com/y0ngha/siglens/commit/ffb34b47f2b8ce4fd55a2c1e9697780306da1868))
* **analysis:** thread assetClass into news and overall analysis ([4657181](https://github.com/y0ngha/siglens/commit/4657181d5ea72426565d97081ce9715746afa364))
* **chat:** thread assetClass so crypto chat is not stock-framed ([b1589b7](https://github.com/y0ngha/siglens/commit/b1589b70fd43a247eb568985bc6abe0def78a955))
* **db:** add crypto_assets seed script ([5f8b6a4](https://github.com/y0ngha/siglens/commit/5f8b6a477185cfc60147f379b0ca867732af7b0a))
* **db:** add crypto_assets table ([f3169ab](https://github.com/y0ngha/siglens/commit/f3169abcc511768190eecd59486078ffeb3b0422))
* **home:** add popular crypto showcase section ([da4748a](https://github.com/y0ngha/siglens/commit/da4748ac69aebd9ab8aaa97ed116b53dd7f3e06e))
* **infra:** add /api/health shallow endpoint for ALB ([6d7788f](https://github.com/y0ngha/siglens/commit/6d7788f0015bd279ff97a7fc01faadc21cda5447))
* **infra:** add arm64 standalone Dockerfile with tini + sharp ([45a4cdb](https://github.com/y0ngha/siglens/commit/45a4cdbe543018093f5aa518b25bd24ab94089a0))
* **infra:** add sharp for self-hosted next/image optimization ([617d8b7](https://github.com/y0ngha/siglens/commit/617d8b79f45d0c60f95ba4312a7edf6595cac022))
* **infra:** arm64 빌드 + 무중단 배포 가드 + 운영 하드닝 ([3815852](https://github.com/y0ngha/siglens/commit/381585292c846c2ed3be300d86dab4dce0c7c891))
* **infra:** AWS ECS-less EC2/ALB 배포 인프라 + CD 워크플로 ([972145f](https://github.com/y0ngha/siglens/commit/972145f00f9ce38106f1be92dc6145397ab65dc5))
* **infra:** enable standalone output, disable compress (CF brotli) ([d898d35](https://github.com/y0ngha/siglens/commit/d898d352f75cf89937b8fc2f6ccd0efb250e694d))
* **market-profile:** add descriptor registry and resolver ([4044aef](https://github.com/y0ngha/siglens/commit/4044aef85ff1605f79c76f556e0e37bbc225977c))
* **market-profile:** add MarketProfileDescriptor types ([dd21eea](https://github.com/y0ngha/siglens/commit/dd21eea9da7382ef7c49ae8e333b8fa93812c676))
* **market-profile:** add optional marketProfile to AssetInfo ([008508d](https://github.com/y0ngha/siglens/commit/008508d29950f082bc69915a85c098e6584de9c1))
* **market-profile:** add us-equity and crypto descriptors ([5c1ab1f](https://github.com/y0ngha/siglens/commit/5c1ab1ffa1f51406f472553bef9b63c6d7bf8886))
* **market:** interim 24/7 cache TTL for crypto bars/quote ([67b750a](https://github.com/y0ngha/siglens/commit/67b750a84e53e87c57e6b56f1b1f705b569d1ea6))
* **market:** re-thread core MarketSessionSpec for crypto 24/7 sessions ([e06741f](https://github.com/y0ngha/siglens/commit/e06741fca8333edf6f7171f20e817f3bd2f20614))
* **news:** crypto news source + hide equity-only sections for crypto ([3bdb6de](https://github.com/y0ngha/siglens/commit/3bdb6de054a85597726f134de1612f89407eb37c))
* **price:** add descriptor-driven formatPrice with dynamic precision ([9fa71b1](https://github.com/y0ngha/siglens/commit/9fa71b169abfb1c753447e6efb841dba046fe682))
* **routing:** admit crypto symbol shapes in proxy and page gates ([e4c4a91](https://github.com/y0ngha/siglens/commit/e4c4a91af15a1fcd842d0b4cd5eaee7291ca892c))
* **search:** badge crypto results in the ticker autocomplete ([e09ebfc](https://github.com/y0ngha/siglens/commit/e09ebfc6a32e0b231973d0f00fc840bc1303d92c))
* **search:** cryptocurrency Korean-name search (routing + korean_name SQL + Gemini-batch seed) ([1b6e2a2](https://github.com/y0ngha/siglens/commit/1b6e2a204a09577234b52bbe5fe017d43c078d9e))
* **search:** relevance-based ticker ranking (exact/prefix/popular over supply) ([251fec3](https://github.com/y0ngha/siglens/commit/251fec30b9a4b9515af7c0e5c30e85388e616976)), closes [#1](https://github.com/y0ngha/siglens/issues/1) [#1](https://github.com/y0ngha/siglens/issues/1)
* **seo:** add crypto entries to homepage FAQ and HowTo JSON-LD ([a34931a](https://github.com/y0ngha/siglens/commit/a34931a9d0c11f6f3c8a800d3b52922769f8fe23))
* **seo:** add crypto per-symbol SEO builders ([8bda8bb](https://github.com/y0ngha/siglens/commit/8bda8bb34547facf4332c299cea7e57eb785b50c))
* **seo:** generalize root copy to stocks + crypto ([04de0db](https://github.com/y0ngha/siglens/commit/04de0db01b05e254084f55a0c98f9a3e1161029b))
* **seo:** neutralize symbol OG alt text for multi-asset ([209e8ef](https://github.com/y0ngha/siglens/commit/209e8ef54e83747db28ccbc2952de61dc42555a3))
* **seo:** omit JSON-LD about node for crypto assets ([caf21f5](https://github.com/y0ngha/siglens/commit/caf21f5591a32f7a5482330c06098052d0c54384))
* **seo:** select crypto SEO copy and omit about node on the symbol page ([3a5f234](https://github.com/y0ngha/siglens/commit/3a5f23462dc03f8b7fe3115f97a2ba3970413ec0))
* **sitemap:** add capped supply-ranked crypto longtail source ([86615f5](https://github.com/y0ngha/siglens/commit/86615f5025cbf7c5f38f5f9cd1a070ed2519d147))
* **sitemap:** add POPULAR_CRYPTOS config and crypto popular entries ([e6a8bdc](https://github.com/y0ngha/siglens/commit/e6a8bdc3d56e3b535dc9a19ffebee5fcb587cc1a))
* **sitemap:** manual update-popular-cryptos script (market-cap rank of candidate pool) ([142ee76](https://github.com/y0ngha/siglens/commit/142ee76f2ac582b3f570d21c7b07a21548a8ef38))
* **sitemap:** serve /sitemap-crypto.xml and add to index ([36b946a](https://github.com/y0ngha/siglens/commit/36b946a35e3f17bbb58dce4363189f580777dba7))
* SkillCard를 클릭 펼침 controlled 카드로 전환 ([259a30b](https://github.com/y0ngha/siglens/commit/259a30beb9d295d67c9312823ed240011ed8f663))
* SkillsShowcase에 카드 펼침 상태 연결 및 그리드 items-start 정렬 ([f273e20](https://github.com/y0ngha/siglens/commit/f273e20212ac516d5d9229c0bd857cb9756fb18c))
* **symbol-page:** 404 equity-only tabs for crypto symbols ([87d4136](https://github.com/y0ngha/siglens/commit/87d41363feb212167609b75b48a40bdd330e75e7))
* **symbol-page:** filter tabs by market profile ([80c9960](https://github.com/y0ngha/siglens/commit/80c9960287221c801ac6299a7278b072985a0ca0))
* **symbol-page:** format TechnicalFactsSummary price per asset profile ([00e40e2](https://github.com/y0ngha/siglens/commit/00e40e29bd2727424f1b148da03886ef3bd0c588))
* **ticker:** add cached crypto_assets store ([197a48d](https://github.com/y0ngha/siglens/commit/197a48dd88e05be49258ee6e8b1db1031dcd91b5))
* **ticker:** add crypto_assets repository ([47a6e20](https://github.com/y0ngha/siglens/commit/47a6e20029da2d084ffda95bb6b939f89b57d793))
* **ticker:** add edge-safe admissible-symbol superset for crypto shapes ([7f62d28](https://github.com/y0ngha/siglens/commit/7f62d2823d0be868b9c8f5dd7f92700bba2305d4))
* **ticker:** add FMP cryptocurrency-list client ([b3200be](https://github.com/y0ngha/siglens/commit/b3200be7fcdee453ce81adcf5fb5a7a4bfdb62b5))
* **ticker:** add resolveAssetClass server helper ([c558626](https://github.com/y0ngha/siglens/commit/c558626011d6640e1cc7874750f911e76e92c1b5))
* **ticker:** merge crypto results into ticker search ([e62b38f](https://github.com/y0ngha/siglens/commit/e62b38fdf51d740a271c45cd8968e7dc0a8b985b))
* **ticker:** resolve crypto symbols via crypto_assets in getAssetInfo ([c472886](https://github.com/y0ngha/siglens/commit/c472886b89492837fb1b5e044d594ae7193d19c1))
* **ticker:** runtime FMP crypto-list membership fallback for un-seeded coins ([44bc76a](https://github.com/y0ngha/siglens/commit/44bc76a122004ea93cb735dcb39be52af0c12dbe))
* useSkillsShowcase에 카드 펼침(아코디언) 상태 추가 ([dc35997](https://github.com/y0ngha/siglens/commit/dc35997cb22fdf9b59184377dc1bd88ce4bb7fa2))

## [0.25.1](https://github.com/y0ngha/siglens/compare/v0.25.0...v0.25.1) (2026-06-21)


### Bug Fixes

* **economy:** add missing Dataset license field ([d873c71](https://github.com/y0ngha/siglens/commit/d873c7196fa3fb6f960d2df5406789d8b52ecdc8))
* **options:** gate now-derived DST text behind useHydrated to prevent React [#418](https://github.com/y0ngha/siglens/issues/418) ([9c2be82](https://github.com/y0ngha/siglens/commit/9c2be82d170e835154fd505fb59fe3d65c7c6f5e))

# [0.25.0](https://github.com/y0ngha/siglens/compare/v0.24.0...v0.25.0) (2026-06-21)


### Bug Fixes

* **e2e:** seed economic_calendar so /economy SSR renders calendar events (CI-only regression from SP-A DB switch) ([1dd187c](https://github.com/y0ngha/siglens/commit/1dd187cd3bf29e91e02ae4a1cf1d954f49afc2f1))
* **economy:** 배포 전 감사 반영 — 빈 분석 가드·formatNum non-finite·E2E 게이팅 패리티·error 바운더리·테스트 정리·백필 견고성·배치 시드 ([60d639f](https://github.com/y0ngha/siglens/commit/60d639f717964a8aeec36b7e16bcda1d07d4d0f8))
* **economy:** fix TS2493 type cast in economicCalendarRepository test (SP-A) ([4d65482](https://github.com/y0ngha/siglens/commit/4d65482e921e2778cc820c7e61820184521a248b))
* **economy:** PR [#611](https://github.com/y0ngha/siglens/issues/611) 리뷰 반영 — 훅 순서·as 주석·module-level cache·배치/병렬 dedup·테스트 보강 ([6240c6a](https://github.com/y0ngha/siglens/commit/6240c6a42ada102ef1089f3ca272922e798999b9))
* **economy:** PR [#615](https://github.com/y0ngha/siglens/issues/615) 리뷰 + 재감사 반영 — as 주석·구분자 제거·배치 id 매핑·error 테스트·필터 e2e 강화 ([3069af2](https://github.com/y0ngha/siglens/commit/3069af2f77b27e577aa3581451553810275ce580))
* **economy:** PR [#615](https://github.com/y0ngha/siglens/issues/615) R2 반영 — formatNum JSDoc undefined 제거·배치 poll 루프 헤더 종료·상수 동기화 주석 ([9f628cc](https://github.com/y0ngha/siglens/commit/9f628cca5daa2cfc022ec001a6e101f01990ab8c))
* **economy:** PR [#616](https://github.com/y0ngha/siglens/issues/616) R1 반영 — 벌크 인서트·매직넘버 상수화·JSDoc 카운트 드리프트·WHAT 주석 제거 ([2a98448](https://github.com/y0ngha/siglens/commit/2a9844888cd546803afe6306ddb54ffb836478fe))
* **economy:** SP-A Chunk2 리뷰 반영 — KST today 앵커 정정·chunkDays 가드·refresh-flag WHY ([135cad8](https://github.com/y0ngha/siglens/commit/135cad80d47a085c51bb5a0faaf97537401ec316))
* **economy:** SP-B 리뷰 반영 — 번역 트리거를 클라 훅으로 이동(렌더 부작용 제거)·empty-done 테스트·dict 타입 안전 ([a6cf287](https://github.com/y0ngha/siglens/commit/a6cf287556eae92b06b3c09766afcc6af4293c7d))
* **economy:** SP-B PR [#613](https://github.com/y0ngha/siglens/issues/613) 리뷰 반영 — barrel import·upsert 공유 spy·정확 matcher·Object.hasOwn·module-level cache ([445a89b](https://github.com/y0ngha/siglens/commit/445a89bef56b263b4c71dafda1de808611c4aac5))
* **economy:** SP-B PR [#613](https://github.com/y0ngha/siglens/issues/613) R2 반영 — toSource dict 분기 테스트·선언적 unresolvedBases·빈배열 엣지·WHAT 주석 정리 ([2be736c](https://github.com/y0ngha/siglens/commit/2be736cfd92ce9f8181bde623e4c43100ad634b6))
* **economy:** SP-B PR [#613](https://github.com/y0ngha/siglens/issues/613) R3 반영 — poll-timeout·Redis throw 분기 테스트·정밀 키 matcher·as 주석·WHAT 제거 ([7c3ee5a](https://github.com/y0ngha/siglens/commit/7c3ee5a47144e94ec218b15caf3bc31565a83466))
* **economy:** SP-C PR [#612](https://github.com/y0ngha/siglens/issues/612) 리뷰 반영 — 훅 순서·impactMeta 단일화·DayCell useMemo ([1ad355e](https://github.com/y0ngha/siglens/commit/1ad355ebfe9deeb768371b1f6297a9f666666939))
* **economy:** SP-C PR [#612](https://github.com/y0ngha/siglens/issues/612) R2 반영 — impactMeta→utils 이동·외부마진 호출자 이관·Low색 WHY ([00f76ed](https://github.com/y0ngha/siglens/commit/00f76ed66c39cfb194184117cdec3d2a9f66cd68))
* **economy:** SP-D 리뷰 반영 — revalidateTag 게이트 boolean·poll 분기 테스트·analysis null·barrel 정리 ([2036b95](https://github.com/y0ngha/siglens/commit/2036b95b405ab1edf660f1fdadbc8827bbd4b9cc))
* **economy:** SP-D PR [#614](https://github.com/y0ngha/siglens/issues/614) R1 반영 — no-op filter 제거·WHAT 주석·as 주석·섹션구분자·POLL 상수 단일화·seed try/finally ([6583dbe](https://github.com/y0ngha/siglens/commit/6583dbe179c0323d8df612bf0cd5389c858ea43e))
* **economy:** SP-D PR [#614](https://github.com/y0ngha/siglens/issues/614) R2 반영 — withConcurrencyLimit/isNewsSentiment shared 단일화·test import 순서·과반실패 테스트·로깅 정리 ([313cf00](https://github.com/y0ngha/siglens/commit/313cf002564a23759e16591ee9799d7b92a83970))
* **economy:** SP-D PR [#614](https://github.com/y0ngha/siglens/issues/614) R3 반영 — 루프 length 호이스팅·MS_PER_SECOND·정밀 matcher·type-predicate·seed 정리 ([c652c6d](https://github.com/y0ngha/siglens/commit/c652c6d666dd2b917c8a260354b7d2918619c83b))
* **economy:** SP-D PR [#614](https://github.com/y0ngha/siglens/issues/614) R4 반영 — JSDoc 동시/eventual 정정·대칭 스왈로우 테스트·push WHY·drift·EOF·analyzedAt YAGNI 제거 ([36a9e2d](https://github.com/y0ngha/siglens/commit/36a9e2d355e429fc5aac7f1e91e29c91ae354e5a))
* **economy:** SP-D PR [#614](https://github.com/y0ngha/siglens/issues/614) R5 반영 — vitest 중복 import 통합·JSDoc drift·정확 동시성 단언·MAJORITY_DIVISOR 출처 ([3777ff7](https://github.com/y0ngha/siglens/commit/3777ff7ec252e29ea59fb05f7009adf8e3e41bed))


### Features

* **economy:** 지표명 한국어 번역 DB 캐시 Gemini Batch 시드 스크립트 추가 ([16cf6e1](https://github.com/y0ngha/siglens/commit/16cf6e16d9090abcbb62218173ebfb56d73148fb))
* **economy:** add AI analysis columns to economic_calendar (SP-D) ([f674c3f](https://github.com/y0ngha/siglens/commit/f674c3f669454aa0e3a461526d6f07e1bf2a5fa1))
* **economy:** add calendar-analysis constants (SP-D) ([6722129](https://github.com/y0ngha/siglens/commit/6722129d52ef41f61c27f27dc008600fdfd988bb))
* **economy:** add calendar-analysis refresh flag (SP-D) ([695a564](https://github.com/y0ngha/siglens/commit/695a564ab252622e3029f916ab84814414ff4c58))
* **economy:** add deterministic economic_calendar id hash (SP-A) ([b8a7586](https://github.com/y0ngha/siglens/commit/b8a758697fd7ddc8453c00f3dc77c28ee9f54b29))
* **economy:** add economic_calendar DB repository (SP-A) ([c3d42e2](https://github.com/y0ngha/siglens/commit/c3d42e2d4c6fc9979faad86c967537ab3732b0f4))
* **economy:** add economic_calendar table for calendar history (SP-A) ([9cdc4aa](https://github.com/y0ngha/siglens/commit/9cdc4aa24aababe3d8e265cb90eb33d3fef4d2c6))
* **economy:** add economic_indicator_translations table + types (SP-B) ([a18b132](https://github.com/y0ngha/siglens/commit/a18b1327861b51ea2bd36d21b625216323be1603))
* **economy:** add economy calendar constants (SP-A) ([cfbdf83](https://github.com/y0ngha/siglens/commit/cfbdf83b6e07cfe597d2cae4d902df5e1db547f2))
* **economy:** add ensureEconomicCalendarAction on-access ingestion (SP-A) ([6c2d6cc](https://github.com/y0ngha/siglens/commit/6c2d6cce520bc1c3cd6ccac84ca5f22e17ba7078))
* **economy:** add ensureEconomicEventsAnalyzedAction (SP-D) ([eefe4f9](https://github.com/y0ngha/siglens/commit/eefe4f9e9f7fb184288c1c076b58377c7e5fd765))
* **economy:** add ensureIndicatorTranslatedAction core translation seam (SP-B) ([db83446](https://github.com/y0ngha/siglens/commit/db834468c6424b92af0df58380a5352e6c0774f2))
* **economy:** add ET calendar window helpers (SP-A) ([ae88586](https://github.com/y0ngha/siglens/commit/ae88586889e86995d23d50a369c8b1cb9b25b7ee))
* **economy:** add event-sentiment guard + analysis view type (SP-D) ([523545f](https://github.com/y0ngha/siglens/commit/523545ffa3cc6d2bf87c531777cec144b982bb9d))
* **economy:** add ImpactFilter chip group for calendar (SP-C) ([55f11dc](https://github.com/y0ngha/siglens/commit/55f11dc0b4f65ec31640f167c40102443ec03222))
* **economy:** add indicator base-name normalizer for backfill dump (SP-A) ([0401ebf](https://github.com/y0ngha/siglens/commit/0401ebfe3ba3ab6c872ea7907a6d8f2c1e4a015d))
* **economy:** add indicator name Korean i18n module + dict seed (SP-B) ([b151cfc](https://github.com/y0ngha/siglens/commit/b151cfcf557ea8c9e473a71783991b6023fc1b5b))
* **economy:** add indicator translation constants (SP-B) ([96db083](https://github.com/y0ngha/siglens/commit/96db083765abbee82747f54dfe22024e72afed6e))
* **economy:** add indicator translation DB repository (SP-B) ([c78b04c](https://github.com/y0ngha/siglens/commit/c78b04c1e0986c957827e56b9295ef87e526e574))
* **economy:** add ISR-safe getCalendarFromDb reader (SP-A) ([aee847b](https://github.com/y0ngha/siglens/commit/aee847bfc5117ca53aee573e1dd40742d669cb41))
* **economy:** add ISR-safe indicator label resolver + on-miss AI trigger (SP-B) ([8e3df18](https://github.com/y0ngha/siglens/commit/8e3df18c80c98b3417cfe544687b64301d55a809))
* **economy:** add one-time economic calendar backfill script (SP-A) ([632b115](https://github.com/y0ngha/siglens/commit/632b115452bad85091d4787d33772e3a5843afbb))
* **economy:** add one-time event-analysis seed script (SP-D) ([5f79e8a](https://github.com/y0ngha/siglens/commit/5f79e8a72488620d7520926cbef5eb20d13a7327))
* **economy:** add per-name indicator translation pending-flag (SP-B) ([4fc3804](https://github.com/y0ngha/siglens/commit/4fc380415ff0fd2f383bc3b24a364ec8baef674b))
* **economy:** add useEconomicCalendarTrigger on-access hook (SP-A) ([b8ee460](https://github.com/y0ngha/siglens/commit/b8ee460fea5433a2db4c2822e6dc9fe8ebb26f30))
* **economy:** display event AI sentiment/summary/interpretation (SP-D) ([e720960](https://github.com/y0ngha/siglens/commit/e72096050364c1b9d5519b13687b850f5730d59f))
* **economy:** fire analysis ensure on calendar mount (SP-D) ([df6a6ad](https://github.com/y0ngha/siglens/commit/df6a6ad3337c842b7bec15ec030df4d6016d6648))
* **economy:** grid default-selects today + fires calendar trigger (SP-A) ([7741ede](https://github.com/y0ngha/siglens/commit/7741ede109b93a4f9089694effa698dcccec19db))
* **economy:** render Korean indicator labels in calendar grid (SP-B) ([82504ca](https://github.com/y0ngha/siglens/commit/82504ca90730734c71987a10e74a23754384ae8a))
* **economy:** repo analysis read/write + AI-column mapping (SP-D) ([eacecd1](https://github.com/y0ngha/siglens/commit/eacecd1224e543dc6d5ea006da1b4df47ad06910))
* **economy:** resolve + pass Korean indicator labels on economy page (SP-B) ([6190825](https://github.com/y0ngha/siglens/commit/6190825bbbce09cd273e0d8008f3a6d69d9494c1))
* **economy:** switch calendar data source to DB history layer (SP-A) ([878fec9](https://github.com/y0ngha/siglens/commit/878fec97204c59df8295ca5fca0196a989ab11a3))
* **economy:** visually filter detail panel items by impact, keep in DOM (SP-C) ([3258adf](https://github.com/y0ngha/siglens/commit/3258adf2a2c743e8960c88e3fb8b52051cfc7277))
* **economy:** wire impact filter state to calendar cells (SP-C) ([df7914a](https://github.com/y0ngha/siglens/commit/df7914a512d36b3e0ecb9ba9ffdd8ab7a348f1a8))

# [0.24.0](https://github.com/y0ngha/siglens/compare/v0.23.0...v0.24.0) (2026-06-19)


### Bug Fixes

* **layout:** 모바일 햄버거 메뉴 — 헤더 backdrop-filter 컨테이닝 블록 트랩 해소 ([08e49b2](https://github.com/y0ngha/siglens/commit/08e49b2da806809ae1258841a75c275feb62e2c4)), closes [#418](https://github.com/y0ngha/siglens/issues/418)
* **review:** PR [#609](https://github.com/y0ngha/siglens/issues/609) — eslint-disable 제거(useEffectEvent)·훅 순서·네비 auto-close·✕ ([d5b593c](https://github.com/y0ngha/siglens/commit/d5b593c5f80773d6c64cc711ba9cada1371130ca))
* **review:** PR [#609](https://github.com/y0ngha/siglens/issues/609) R2 — 주석 정확성(§15.6) + ✕ aria-hidden ([2278460](https://github.com/y0ngha/siglens/commit/2278460db9a67d6cab7456043313f69e4d9f0faa))
* **review:** PR [#609](https://github.com/y0ngha/siglens/issues/609) R3 — closeOnNav 마운트 포커스 가드 + auto-close 테스트 ([bebad56](https://github.com/y0ngha/siglens/commit/bebad56f2b48dc4af3969b7024545a06e5fb693f))
* **review:** PR [#610](https://github.com/y0ngha/siglens/issues/610) — Intl formatToParts(견고)·toSorted·명명타입·ARIA·정밀단언 ([5d6a19e](https://github.com/y0ngha/siglens/commit/5d6a19e4283738e3fd1a90c5d5d5cc3b55409136))
* **review:** PR [#610](https://github.com/y0ngha/siglens/issues/610) R3 — props-파생 state 동기화·훅순서 + 주석 정리 ([12855e8](https://github.com/y0ngha/siglens/commit/12855e8c89885479699eb3849741ccbe9b905f9b))
* **review:** PR [#610](https://github.com/y0ngha/siglens/issues/610) R4 — groupMap/months useMemo·테스트 중복 제거·주석 정리 ([2d3d576](https://github.com/y0ngha/siglens/commit/2d3d576023fe3da443bc13479736513b3117a0f3))
* **review:** PR [#610](https://github.com/y0ngha/siglens/issues/610) R5 — 훅 순서·role=grid 제거·정밀 단언·dead code ([2190ab5](https://github.com/y0ngha/siglens/commit/2190ab57a2d570c430edcde5d5f33645bd914666))


### Features

* **economy:** 경제 캘린더 달력(월 그리드) 재설계 + KST 표시 ([f91881b](https://github.com/y0ngha/siglens/commit/f91881b036260a1192f50ceec9b503ec418eac7f))

# [0.23.0](https://github.com/y0ngha/siglens/compare/v0.22.0...v0.23.0) (2026-06-19)


### Bug Fixes

* 경제 페이지 감시 후속 P0/P1/P2 수정 ([8c9a426](https://github.com/y0ngha/siglens/commit/8c9a42656864f886b5efecb20bc7480af19ff5c3)), closes [#600](https://github.com/y0ngha/siglens/issues/600)
* 경제 페이지 prod-like 검증 수정 (301 리다이렉트, 중복 h1, 마크업) ([8d936d7](https://github.com/y0ngha/siglens/commit/8d936d7b528c19dd9e5a3435b7bed259ce76c40c))
* **a11y+design:** v0.21 신규 페이지 8라운드 감사 루프 — 대비·등급색·터치타깃·모바일·일관성 ([f2aa7b2](https://github.com/y0ngha/siglens/commit/f2aa7b293ccc989d227ac012d421024111a2e151))
* **a11y+ux:** 디자인 감사 후속 — 등급 5색조 토큰·대비·포커스링·economy 폭·뉴스 메타데이터 ([8d9a399](https://github.com/y0ngha/siglens/commit/8d9a3996bb2eae97f537baa8797f7465dabcf842))
* **a11y+ux:** v0.21 신규 페이지 follow-up — 대비·터치타겟·모션·폴링 상한·DeltaBadge ([622b733](https://github.com/y0ngha/siglens/commit/622b733741699270ba9cf093d54a8dc99f434df5)), closes [#604](https://github.com/y0ngha/siglens/issues/604)
* **a11y:** PR [#605](https://github.com/y0ngha/siglens/issues/605) — ContactDialog 포커스링 ring-1→ring-2(일괄 갱신 누락분) ([dbcaf70](https://github.com/y0ngha/siglens/commit/dbcaf701b22dfbf779480ef48edba650f911a4c0))
* **congress:** 캐시를 MAX로 채우고 read-time slice(limit 오염 방지) + 미사용 import 제거 ([b77f1cc](https://github.com/y0ngha/siglens/commit/b77f1cccc96f5e11f6c6b044c4f7bf52d5bd70ae))
* **congress:** PR [#597](https://github.com/y0ngha/siglens/issues/597) APPROVED suggestions — CONGRESS_TRADE_LIMIT export·헬퍼 props 인터페이스·WHAT 주석 제거·degrade 비대칭 WHY ([3f164b0](https://github.com/y0ngha/siglens/commit/3f164b09c90b4f2c59af0f1e85398205e8e14cfa))
* **congress:** PR [#597](https://github.com/y0ngha/siglens/issues/597) R1 — Tailwind 토큰·server action try-catch·WHAT 주석·type alias·td truncate·getCongressTrades 테스트 ([19a295a](https://github.com/y0ngha/siglens/commit/19a295a2aab34c684fd12ef3b2164b2ac82b9477))
* **congress:** PR [#602](https://github.com/y0ngha/siglens/issues/602) APPROVED suggestions — JSDoc WHAT 첫 문장 제거 + PTR prefix expected 하드코딩 ([f0d7e09](https://github.com/y0ngha/siglens/commit/f0d7e09cd4da0a3d5adddc011f0d8b8821e448cc))
* **congress:** PR [#602](https://github.com/y0ngha/siglens/issues/602) R1 리뷰 반영 — 매직넘버 추출·테스트 import·regex robustness·matcher 정밀화·JSDoc 범위 ([0190f0d](https://github.com/y0ngha/siglens/commit/0190f0df369050a6042aa0859364e4a0ed867eee))
* **congress:** pre-PR 리뷰 반영 — 섹션 구분자/JSX WHAT-주석 제거 + resilient cache wrap ([3e61036](https://github.com/y0ngha/siglens/commit/3e61036f6cf3e04ed9f77d4b86f1a0bb16252a9a))
* **congress:** pre-verification required findings — server action try-catch / assetType 한국어 fallback / riskNote trim / chamber tooltip 헤더 이동 ([696f3d2](https://github.com/y0ngha/siglens/commit/696f3d265f58946b245e447dc4280a9782691895))
* **congress:** senate 공시 링크를 efdsearch 검색 페이지로 우회 + PTR ID 노출 (PR [#597](https://github.com/y0ngha/siglens/issues/597) stack) ([4aad4e6](https://github.com/y0ngha/siglens/commit/4aad4e686a072beb4b484f3c461e393ce0d4dced))
* **e2e:** 안정화 — 햄버거 상호작용·economy 로케이터·news-hub 시딩(시간 무관) ([38cd0a3](https://github.com/y0ngha/siglens/commit/38cd0a360518a5b619fd442586b6c4a962b53f0b))
* economy-page 리뷰 코멘트 §15.4·15.3·fake-timers·buildSeries export 반영 (R3) ([c6154ca](https://github.com/y0ngha/siglens/commit/c6154ca16baf17d1212cc3a12ccfdb2e39571544))
* **economy:** PR [#600](https://github.com/y0ngha/siglens/issues/600) R1 — vi.mock hoist, cn() className, SECONDS_PER_DAY, ECONOMY_TITLE 추출, spy assertion, React.cache dedup, DeltaBadge floating-point gate ([59be93e](https://github.com/y0ngha/siglens/commit/59be93e1d607ec77a5063fe90843a936185987ea))
* **economy:** PR [#600](https://github.com/y0ngha/siglens/issues/600) R2+R3 — barrel, hook tests, vi.mock hoist, aria-labelledby, catch logging, type guards ([1537a6b](https://github.com/y0ngha/siglens/commit/1537a6bb8fc89752c1ae83e94b6c696d4f8919c0))
* **economy:** PR [#600](https://github.com/y0ngha/siglens/issues/600) R4 — TREASURY_YIELD_PRECISION, static cache tests, factory test, key stable, core type re-use ([b9c1096](https://github.com/y0ngha/siglens/commit/b9c1096759379fd7dff87784d04b9e82b26abff7))
* **economy:** PR [#600](https://github.com/y0ngha/siglens/issues/600) R5 — ui-* color tokens, MacroBriefing tests, RSC return type, ISO_DATE_LENGTH, R.cache test skip, as-cast doc, factual JSDoc ([b574668](https://github.com/y0ngha/siglens/commit/b574668d4ec2fe2ed173fdcad4372208a0128ad4))
* **economy:** PR [#600](https://github.com/y0ngha/siglens/issues/600) R6-retry — INDICATOR_SEEDS export + it.each, FETCH_CONCURRENCY JSDoc rationale, list key, WHAT comment trim ([e2e71ab](https://github.com/y0ngha/siglens/commit/e2e71ab61352055d31536427630640f1ce8fa0c0))
* **economy:** PR [#600](https://github.com/y0ngha/siglens/issues/600) R7 — hardcoded fixture expectations, drop as-never casts, revalidate source ref, barrel scope comment, calendar dedup honesty ([8a9a61d](https://github.com/y0ngha/siglens/commit/8a9a61d34cc39c7606d49620f9239971af13d2c6))
* **economy:** PR [#603](https://github.com/y0ngha/siglens/issues/603) R9 — DST 상수 export, IndicatorSeed export, TREASURY_CARD_META export ([e3f5b0c](https://github.com/y0ngha/siglens/commit/e3f5b0ce1b262bcce8e4177a62949c172edbf95a))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R1 — Blockers 1-13 + Gemini Mediums + Suggestions ([afc528d](https://github.com/y0ngha/siglens/commit/afc528d8fafa6fd1441cc792190a9ef97342596f))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R11 — discriminated union for action, box dividers, named state types, WHY comment ([6b765f7](https://github.com/y0ngha/siglens/commit/6b765f73d2f0ee6ef956a849cd7d0095d38182fb))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R12 — barrel re-export for FMP helpers, neutral container for alert role ([9fe12e9](https://github.com/y0ngha/siglens/commit/9fe12e9e1bc96b46ea04f41f77d83a20ef84bdcc))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R14 — preserve landmark roles, setter pattern, hook utils extraction, require cast comment ([466b237](https://github.com/y0ngha/siglens/commit/466b2370574665b96431bc072bef8c234c433b52))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R15 — vi.mock ordering, JSDoc constant name, console prefixes, withRetry, instance state, WHAT comments ([c7f307e](https://github.com/y0ngha/siglens/commit/c7f307e1c16fa11adfc852d2b922cee836d467d8))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R16 — MS_PER_SECOND, named union, util tests, named majority constant, contextual barrel name ([e380d1e](https://github.com/y0ngha/siglens/commit/e380d1e7af9a5f85d68eaae6a2bed22a0a588144))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R17 — import/first, h1 dup prefix, entity barrel imports, majority branch test, redundant aria-live, misleading §17 comment, E2E exact text ([bf7208d](https://github.com/y0ngha/siglens/commit/bf7208d9f60fea69900eacb7bf360c846ce09f97))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R18 — refresh flag to api.ts, drop YAGNI exports/EmptyResultError, action+helper unit tests, prefix unity, ms→s constant ([d3a694e](https://github.com/y0ngha/siglens/commit/d3a694e42a09ae75ddb179cd6f572fbb0b8318ac))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R19 — JSDoc constant link, revalidateTag 2-arg unity + Next16 comment, complete news constants barrel ([bbfa695](https://github.com/y0ngha/siglens/commit/bbfa69572caa49138fc40d42dff1a3b10397dd60))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R2 — lookback single source, sentiment shared module, hook order, comment cleanup ([84fd614](https://github.com/y0ngha/siglens/commit/84fd614689db26d3b6f86a0df2abe05231bad0c1))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R20 — merge api imports, add widget barrels, drop WHAT comment, extract MarketNewsListHeader ([f63bbd3](https://github.com/y0ngha/siglens/commit/f63bbd33907438caf051c44f978326629ff4eeae))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R21 — accurate React.cache JSDoc, vi.mock ordering, dash divider, attachAnalysis race guard, test consistency ([bafe48a](https://github.com/y0ngha/siglens/commit/bafe48a6c02dedee622d577ea17ffc6522974c5e))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R22 — drop dead rawPayload column, add console prefixes, vi.mock order, English log ([14c4072](https://github.com/y0ngha/siglens/commit/14c407262929041215850948a68c8dfecf13964b))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R23 — named generateStaticParams type, minority test, JSDoc accuracy, dedup slice, as-comment ([1cc90b4](https://github.com/y0ngha/siglens/commit/1cc90b4efacb763f2435eee17f2e6abdabfad526))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R24 — inline useHydrated for §17, WHY comment, useWaitForMarketNewsCards extraction, content key, refresh-flag rationale ([43686bf](https://github.com/y0ngha/siglens/commit/43686bfae94adfac25c6626dfbf383457b561d71))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R25 — drop WHAT comments, prune entity barrel, clarify koLabel dual role ([1eecc5e](https://github.com/y0ngha/siglens/commit/1eecc5edd898489d823f516a04b23d507f1b9566))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R26 — drop eslint-disable + WHAT comment ([010af27](https://github.com/y0ngha/siglens/commit/010af27c8c3694c26246f32feafd80d30924e067))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R27 — cache tag prefix constant, SITE_URL import, comment hygiene ([d25aa48](https://github.com/y0ngha/siglens/commit/d25aa48f56add1ff8075512821c2c83bdfa05ec1))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R28 — stable retry dep, index key, filter failed upserts, aria-hidden arrow ([6002312](https://github.com/y0ngha/siglens/commit/600231216630a9f3f5dc3c74ebc02d7d8c1514d9))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R29 — Phase C R2 audits + Phase B empirical + 11 follow-ups ([f129fa5](https://github.com/y0ngha/siglens/commit/f129fa55706a0530cc9b59bb634d422e00cd8d3f))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R29 — Phase C R2 audits + Phase B empirical + 11 follow-ups ([3403692](https://github.com/y0ngha/siglens/commit/3403692fc5bc901c3622e2cb4e3ce3ca12a79ba4))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R3 — barrel re-export, named prop interfaces, hook utils, refresh-flag tests, honest error status ([a5cf16a](https://github.com/y0ngha/siglens/commit/a5cf16afece25ad5bdbb4634ea96d9b35530b69d))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R4 — widget tests, drift-proof guards, safe-cast comments, stable keys, error segment ([aba7834](https://github.com/y0ngha/siglens/commit/aba78348f764f48c152b1ebf510703434a4a8000))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R5 — remove all box dividers, barrel imports, dedup, JSON-LD author/publisher ([910fc61](https://github.com/y0ngha/siglens/commit/910fc61d6bcb718bd11a0cc58e787cdaf3facefe))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R6 — utils relocation, module-level polling steps, hook order, shared polling constants ([5515668](https://github.com/y0ngha/siglens/commit/5515668cc236dfbf84b5b93169a0a0017d206652))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R7 — typed redis mock, sequential LLM dispatch, focus-ring unity, card test coverage ([a3a17c9](https://github.com/y0ngha/siglens/commit/a3a17c95e4fe55c9edb3c8806b5d8f197f2c5cb8))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R8 — test hooks inside describe, dedup type, magic literal import, hook order, propagate errors ([a460490](https://github.com/y0ngha/siglens/commit/a46049078aca96c3873969295277e9d1eef6d26d))
* **news-hub:** address PR [#598](https://github.com/y0ngha/siglens/issues/598) R9 — drop WHAT comments + extract impactConstants ([abafdae](https://github.com/y0ngha/siglens/commit/abafdae616f017311d3eca93af07d49bbb5e3b6f))
* **news-hub:** allowlist row projection + DRY page copy + empty-snapshot test ([311a2e5](https://github.com/y0ngha/siglens/commit/311a2e5e11491392bc187b22a8327b792048e751))
* **news-hub:** drop unused cancelMarketNewsDigestAction import ([a3788b8](https://github.com/y0ngha/siglens/commit/a3788b863c574f4042e9d91e0bdbd1cc74094adc))
* **news-hub:** drop unused map index in CategoryCard ([e1da0c7](https://github.com/y0ngha/siglens/commit/e1da0c7e0a5aa95e746a9406504cfd5e043230bd))
* **news-hub:** drop unused PollState/WaitState interfaces ([a0ebbd6](https://github.com/y0ngha/siglens/commit/a0ebbd69e111f90feac802ce4e314c55f89aaa33))
* **news-hub:** unify PREVIEW_HEADLINE_LIMIT constant across page + widget ([c32122e](https://github.com/y0ngha/siglens/commit/c32122eaa83c4f07134b9f3f7e035945911f9a82))
* PR [#603](https://github.com/y0ngha/siglens/issues/603) R2 리뷰 코멘트 반영 ([4176571](https://github.com/y0ngha/siglens/commit/4176571361feca318a776704dd9cbe174f2399e6))
* R4 리뷰 코멘트 반영 — [@internal](https://github.com/internal) 제거, IndicatorSeed alias, DAYS_IN_WEEK 상수화, 주석 명확화, 테스트 개선 ([177b323](https://github.com/y0ngha/siglens/commit/177b3236819090d87cbb8a1175c66aa88cfd606d))
* **review+a11y+e2e:** PR [#604](https://github.com/y0ngha/siglens/issues/604) R1 반영 + 햄버거 토글·뉴스 허브 폴리시 + 상호작용 E2E ([1061df7](https://github.com/y0ngha/siglens/commit/1061df7b76bb8b671b9f925b33e449805ac234a1))
* **review:** PR [#603](https://github.com/y0ngha/siglens/issues/603) R10 — DATASET_TEMPORAL_COVERAGE 상수 추가, ET_DATE_FORMAT JSDoc 정정, computeYieldSpread 동등성 검증 + JSDoc 보강 ([ee23ee1](https://github.com/y0ngha/siglens/commit/ee23ee1024bacde6e960b72a9f0fdf4787d3fcac))
* **review:** PR [#603](https://github.com/y0ngha/siglens/issues/603) R5 — EDT 중복테스트 제거, DST 유틸 위젯계층 마이그레이션, 타입 정의 ([1a1ca69](https://github.com/y0ngha/siglens/commit/1a1ca6976ac605c90f695300c6d62aac9eae5a6b))
* **review:** PR [#603](https://github.com/y0ngha/siglens/issues/603) R6 — formatNum 공유유틸 추출, REVALIDATE_HOURS 파생상수, etTimeUtils 테스트 colocated, 선언순서·JSDoc정확화 ([91a5e42](https://github.com/y0ngha/siglens/commit/91a5e42347bc8e06e8f9e5bd94659d53318ae787))
* **review:** PR [#603](https://github.com/y0ngha/siglens/issues/603) R7 — 매처 정확화, 주석 정리, 포맷팅 ([7e91a58](https://github.com/y0ngha/siglens/commit/7e91a58c86bfcce12162e6aa9940cdba1da3b56b))
* **review:** PR [#603](https://github.com/y0ngha/siglens/issues/603) R8 — etTimeUtils를 widgets/utils에서 shared/lib로 이동, 모듈 상수 추출, 타입 검증 강화 ([7991880](https://github.com/y0ngha/siglens/commit/79918809b6f61745b3a132b48c14d44b7cceddfb))
* **review:** PR [#604](https://github.com/y0ngha/siglens/issues/604) R2 — 캐시 TTL 상수 추출 + 테스트 서술어·중복·주석 정리 ([68e4e76](https://github.com/y0ngha/siglens/commit/68e4e765eb2a60d523be0dbb093e5b7a761f5efd))
* **review:** PR [#604](https://github.com/y0ngha/siglens/issues/604) R3 — WHAT 주석 제거 + 테스트/JSDoc 정리 ([ace2e78](https://github.com/y0ngha/siglens/commit/ace2e78dc1e8ad5cd5c67509a1320925405e87c8))
* **review:** PR [#604](https://github.com/y0ngha/siglens/issues/604) R4 — 반복 JSX map화 + 단언/주석 정확화 ([a086dc0](https://github.com/y0ngha/siglens/commit/a086dc0c98e7ca6d91a6318956cd74346b0b3143))
* **review:** PR [#604](https://github.com/y0ngha/siglens/issues/604) R6 APPROVED suggestions — vi.mock 순서·HERO_QUICK_LINKS 동기화 주석 ([62a7478](https://github.com/y0ngha/siglens/commit/62a7478a1693496d3f80a2dc06d78e8c9e27093f))
* **review:** PR [#605](https://github.com/y0ngha/siglens/issues/605) R1 — 폴링 훅 §17 순서·일관성·타입 + 비활성 쿼리 타이머 가드 ([eac8bd8](https://github.com/y0ngha/siglens/commit/eac8bd858d41d79d0347ace8aae5c7480fc61485))
* **review:** PR [#605](https://github.com/y0ngha/siglens/issues/605) R3 — Date.now 스파이 복구·폴링 상한 상수화·processing 타입 import ([b612d9f](https://github.com/y0ngha/siglens/commit/b612d9fd7ccc86ebcdac722659462f0550259524))
* **review:** PR [#606](https://github.com/y0ngha/siglens/issues/606) — 순부채 색상 반전·스크롤영역 포커스링·DESIGN.md 동기화 ([f0a3f8e](https://github.com/y0ngha/siglens/commit/f0a3f8ee52bf5a5932757f28f0d5d0faa393a163))
* **review:** PR [#608](https://github.com/y0ngha/siglens/issues/608) — EconomySkeleton JSDoc 정정(그리드 설명·언어 일관성) ([6441f3e](https://github.com/y0ngha/siglens/commit/6441f3edba13304b775e6e580a1d324ac961c65e))
* **review:** PR [#608](https://github.com/y0ngha/siglens/issues/608) — EconomySkeleton WHAT주석 제거·JSDoc 정정·정밀 어서션 ([c4a2193](https://github.com/y0ngha/siglens/commit/c4a219343ebc38b8ee809319cce3e2027a460cf5))
* **rsc:** 에러 폴백 컴포넌트의 불필요한 'use client' 제거 — Next 71007 경고 해소 ([341c958](https://github.com/y0ngha/siglens/commit/341c9586e238ba38ea8e1e2246d1f2bc30320e9c))
* **seo:** PR [#601](https://github.com/y0ngha/siglens/issues/601) APPROVED suggestions — FAQ 테스트 regex 강화·WHAT 주석 제거 ([d2af0d8](https://github.com/y0ngha/siglens/commit/d2af0d810008c6a54b4c6035eb661da0376b98a8))
* **sitemap:** PR [#599](https://github.com/y0ngha/siglens/issues/599) APPROVED suggestions — congress changefreq/priority 회귀 가드 단언 ([724e968](https://github.com/y0ngha/siglens/commit/724e96825f05b2212833057352a28cdaba282bb4))
* **v0.21:** AA 텍스트 토큰 ui- 패밀리 정렬 + economy Suspense 스켈레톤 ([4f4b66a](https://github.com/y0ngha/siglens/commit/4f4b66a5b5e759c435bd18597f9308d40b1371d5))


### Features

* **congress:** /[symbol]/congress 페이지·SEO/ISR·degrade(0건=색인/장애=noindex) ([eab17df](https://github.com/y0ngha/siglens/commit/eab17df23f9cc12993ca1f4926a9f86688fbb02a))
* **congress:** 2키 캐시 데코(정상[] 캐시·장애 throw 표면화) ([1b1c4ae](https://github.com/y0ngha/siglens/commit/1b1c4aeede565fe33a4e4b0c18bd306a08b115e6))
* **congress:** 거래 표 위젯 + 용어 툴팁(InfoTooltip) ([c030ccd](https://github.com/y0ngha/siglens/commit/c030ccd4337910032629ece712b6282ef1a94aef))
* **congress:** 종목 탭 내비 등록 + ISR 문서 행 추가 ([7ffd94a](https://github.com/y0ngha/siglens/commit/7ffd94aefac42fe38a3b49ae01d1eff9942e8e03)), closes [#593](https://github.com/y0ngha/siglens/issues/593)
* **congress:** AI 동향 잡 server actions + e2e stub + queryKey ([9442a01](https://github.com/y0ngha/siglens/commit/9442a011c60ddfc3c7792333dfa3a64ac91f1149))
* **congress:** FMP senate/house-trades 어댑터(raw 반환) ([9dd455d](https://github.com/y0ngha/siglens/commit/9dd455d1daf0bdef5f4f4860ae57b26f76ce2f7e))
* **congress:** getCongressTrades + resilient 래퍼(0건↔장애 구분) ([b684522](https://github.com/y0ngha/siglens/commit/b6845227ff4f93874de091648cb094f88b07edb9))
* **congress:** provider 팩토리 + Fake(E2E, raw 픽스처) ([6839378](https://github.com/y0ngha/siglens/commit/6839378becf9a5107d75e9e264c5973e9d09f3f0))
* **congress:** revalidate 상수 추가 ([c0c5132](https://github.com/y0ngha/siglens/commit/c0c5132566c95a8687cf150096e0100045d79022))
* **congress:** useCongressTrend 훅·요약 위젯·buildChatState (no_trades 상태) ([b17c67b](https://github.com/y0ngha/siglens/commit/b17c67bbc6c814d22a9ee6deaf092f16a17650b2))
* **economy:** /economy 페이지 follow-up — Audit 1/4/5 잔여 13건 일괄 처리 ([ce4e3b2](https://github.com/y0ngha/siglens/commit/ce4e3b2e4ac9813003d14793ccf1ee2696d5e912))
* **economy:** /economy page — macro briefing + indicator categories + calendar ([fde66e4](https://github.com/y0ngha/siglens/commit/fde66e45e485d3c58ce7173ba7861486ced9b8a9)), closes [#156](https://github.com/y0ngha/siglens/issues/156)
* **economy:** PR [#603](https://github.com/y0ngha/siglens/issues/603) 감사 후속 11개 수정 사항 (quorum 캐싱, JSDoc, DST 테스트, E2E 강화) ([c94c1a8](https://github.com/y0ngha/siglens/commit/c94c1a8ca5e941cadf9c2c422a9b6ddb605efe11))
* **nav+seo+cost:** v0.21.0→HEAD 검수 — 네비/내부링크/ISR 비용 정렬 ([a7d9af4](https://github.com/y0ngha/siglens/commit/a7d9af4941b04a1079ddad5eea4ac23674e07969)), closes [#1](https://github.com/y0ngha/siglens/issues/1) [#2](https://github.com/y0ngha/siglens/issues/2) [#3](https://github.com/y0ngha/siglens/issues/3) [#6](https://github.com/y0ngha/siglens/issues/6)
* **news-hub:** add /news hub index + sitemap routes ([036e720](https://github.com/y0ngha/siglens/commit/036e720ccaa973efc4ea45722dde43345369f41b))
* **news-hub:** add /news/[category] page with ISR + SEO + degrade ([6188c5b](https://github.com/y0ngha/siglens/commit/6188c5b26626c72bfea14c004de6298012aec41d))
* **news-hub:** add FMP market-news client + fake + port ([b3bb7a8](https://github.com/y0ngha/siglens/commit/b3bb7a80b41d079b14a749d18c2adccfd23b2620))
* **news-hub:** add market_news table + migration ([d38b8da](https://github.com/y0ngha/siglens/commit/d38b8da663f3117ce1895229da8d7b249e4d6987))
* **news-hub:** add market-news card read action + barrels ([ec9bff1](https://github.com/y0ngha/siglens/commit/ec9bff146548d14f892ddaca3e71ff5a64515955))
* **news-hub:** add market-news card/list/digest + category-card widgets ([12c86db](https://github.com/y0ngha/siglens/commit/12c86db2d2f4e7c91b2c7cff27a1863688192247))
* **news-hub:** add market-news category config + constants + tests ([34a0e94](https://github.com/y0ngha/siglens/commit/34a0e94d49a6e6c62d671d9bd217fd711b415beb))
* **news-hub:** add market-news ingestion action with on-demand revalidate ([9968391](https://github.com/y0ngha/siglens/commit/99683919a620d55c0d3094cc8b9a96b4d4a5aabb))
* **news-hub:** add market-news polling + digest client hooks ([a133b3e](https://github.com/y0ngha/siglens/commit/a133b3e47fa1dd39f0434a1d3230d64a54f314e2))
* **news-hub:** add market-news repository + cached list reader ([4375982](https://github.com/y0ngha/siglens/commit/43759821aafece4e2402b5b216d81bfef069ca53))
* **news-hub:** add public category digest actions (bot skipEnqueue) ([5175290](https://github.com/y0ngha/siglens/commit/517529003fb2751a202c7312be9e8866154fcb9e))
* **seo:** congress 페이지에 FAQPage JSON-LD 추가 (PR [#597](https://github.com/y0ngha/siglens/issues/597) stack) ([eddd729](https://github.com/y0ngha/siglens/commit/eddd729c66bf80c8c2fd3c932f4e84d36b838d7c))
* **sitemap:** popular sitemap에 /[symbol]/congress 추가 (PR [#597](https://github.com/y0ngha/siglens/issues/597) stack) ([28919ad](https://github.com/y0ngha/siglens/commit/28919ad92644924a892148a839a7a37f472797be))

# [0.22.0](https://github.com/y0ngha/siglens/compare/v0.21.2...v0.22.0) (2026-06-16)


### Bug Fixes

* **cache:** dedupe market-summary/sector-signals config fingerprint ([34f893d](https://github.com/y0ngha/siglens/commit/34f893d53be67a2d6917e08e311519304ff2601e)), closes [#594](https://github.com/y0ngha/siglens/issues/594)
* **financials:** add financialsBulletsKo to OverallAnalysisResponse fixtures (core overlay) ([a3f795e](https://github.com/y0ngha/siglens/commit/a3f795e6bcd9cbb3e1ab343a9a30e9c9fba8638f))
* **financials:** address PR [#592](https://github.com/y0ngha/siglens/issues/592) review — remove what-comments, css-var, action try-catch, hoist fns, hook order, a11y, dedup ([bdfae45](https://github.com/y0ngha/siglens/commit/bdfae45ecae83cad5c5b16205d9896bbda5d29c2))
* **financials:** address PR [#592](https://github.com/y0ngha/siglens/issues/592) round 2 — named type, spinner color, stable keys, stabilize setPeriod, remove JSX comment ([5fe3a6a](https://github.com/y0ngha/siglens/commit/5fe3a6a7389dc7d011c661caa22bac529fb4ee9a))
* **financials:** address PR [#592](https://github.com/y0ngha/siglens/issues/592) round 3 — toReversed, value colors, remove duplicate chart labels ([ee7b078](https://github.com/y0ngha/siglens/commit/ee7b078a8be3d067bb4c746bd3ad1bb824108b32))
* **financials:** address PR [#592](https://github.com/y0ngha/siglens/issues/592) round 4 — hook order, extract quarter state machine, aria id, remove what-comments ([46b1aab](https://github.com/y0ngha/siglens/commit/46b1aab256c20bc5e1da7df9fa6fbe6ae2e9f27a))
* **financials:** address PR [#592](https://github.com/y0ngha/siglens/issues/592) round 5 — precise test matchers (§13), quarter-fetch error logging, safe-cast comment ([16f76da](https://github.com/y0ngha/siglens/commit/16f76da3d6e5c2945a76138ed88fac21e68e1061))
* **financials:** address PR [#592](https://github.com/y0ngha/siglens/issues/592) round 6 — slice-relative import, hoist Intl formatter, hook order ([3248704](https://github.com/y0ngha/siglens/commit/32487048cfb2c1b4ddeee5193fcccc73d6d1b006))
* **financials:** address PR [#592](https://github.com/y0ngha/siglens/issues/592) round 7 — barrel import, alias imports, test import order, API docs ([743cf04](https://github.com/y0ngha/siglens/commit/743cf04b7a681c81660f88676c5360b97879a1a7))
* **financials:** address PR [#592](https://github.com/y0ngha/siglens/issues/592) round 8 — extract utils, dedupe formatter & SEO call ([092a12e](https://github.com/y0ngha/siglens/commit/092a12ef3784f66395abed6f2b6a799827a2db0d))
* **financials:** address PR [#594](https://github.com/y0ngha/siglens/issues/594) review + hydration + chart hover ([dd0e9d2](https://github.com/y0ngha/siglens/commit/dd0e9d24905d05aad50c0d5996d5ee6eabf6cc8c)), closes [#418](https://github.com/y0ngha/siglens/issues/418)
* **financials:** address PR [#594](https://github.com/y0ngha/siglens/issues/594) review round 2 (FinancialTrendChart a11y/style) ([e1e6530](https://github.com/y0ngha/siglens/commit/e1e65302ffeb9dd65e759604b9f39f93c63ef43b))
* **financials:** address review — quarter-empty fallback, dedup snapshot source, entity tests, cn/axis/order helpers ([6f21716](https://github.com/y0ngha/siglens/commit/6f217163fbbc27b5800631158d6a9a3e985dc55c))
* **financials:** always fetch max limit + slice on read to fix cache-key/limit mismatch ([d7aed33](https://github.com/y0ngha/siglens/commit/d7aed3392e647d0e12095643d182e13b21ab9f90))
* **financials:** PR [#594](https://github.com/y0ngha/siglens/issues/594) R7 후속 — getFinancialsSnapshot React.cache dedup, 테스트 섹션 단언 보강, fmpSymbol alias 기준 명시 ([3ffaffa](https://github.com/y0ngha/siglens/commit/3ffaffab0a7442b0aef5b3b1094e5b43ea2a782f))
* **financials:** resolve pre-deploy audit findings (runtime/code/SEO/coverage) ([740a795](https://github.com/y0ngha/siglens/commit/740a795ecc999491ba434416c0ca8662208e93b7))
* **financials:** round AxisScoreCard pct/ratio metric values ([2514de4](https://github.com/y0ngha/siglens/commit/2514de4db095ffc3c1c91220185071acf357aa9f))
* **review:** PR [#594](https://github.com/y0ngha/siglens/issues/594) — financialData 테스트 상수화(ANNUAL/QUARTER_LIMIT), 차트 툴팁 뷰포트 경계 처리 ([6e86c85](https://github.com/y0ngha/siglens/commit/6e86c85e85c1318caec2771a53498e3bcdb713f1))
* **review:** PR [#594](https://github.com/y0ngha/siglens/issues/594) R3 — placeTooltip utils 추출+named 타입+flip 테스트, sr-only 축명 정정, WHAT 주석 제거 ([f9d4c72](https://github.com/y0ngha/siglens/commit/f9d4c7242be67862021d49af7593005009a1268b))
* **review:** PR [#594](https://github.com/y0ngha/siglens/issues/594) R4 — 캐시 주석 정정, tooltip aria-hidden, sentinel 에러 클래스+테스트, 매직넘버 제거 ([929ea83](https://github.com/y0ngha/siglens/commit/929ea83c511ac5bd8a9fa55ec6e63a939b14273c))
* **review:** PR [#594](https://github.com/y0ngha/siglens/issues/594) R5 — tooltip role 제거(data-testid), as never 제거, e2e regex 특이성, 주석 정정, 테스트 분리 ([ee42a52](https://github.com/y0ngha/siglens/commit/ee42a526a8aad25c9e943dcb74cc4011ed9b7fb3))
* **review:** PR [#594](https://github.com/y0ngha/siglens/issues/594) R6 — isEmpty 테스트 lib/__tests__ 이동(relative import), e2e regex 특이성, expect.objectContaining ([9a34357](https://github.com/y0ngha/siglens/commit/9a34357162bbc012df37cb41ebcc7a84fe0b8fe0))
* **review:** PR [#596](https://github.com/y0ngha/siglens/issues/596) R1 — page.tsx 캐시 주석 정정, JSDoc 재시도→호출, growth 섹션 단언 보강 ([3510036](https://github.com/y0ngha/siglens/commit/35100367be4c548e3cbc55fd6df95c383a820102))
* **symbol:** normalize dual-class tickers to FMP notation (BRK.B → BRK-B) ([6c9fc1c](https://github.com/y0ngha/siglens/commit/6c9fc1c3b27e830e87ad63008641ab0f371504b5))
* Yahoo 옵션 심볼 별칭 적용 ([a584786](https://github.com/y0ngha/siglens/commit/a584786b229bd684c25fd0fe35ad5644c19ac124))


### Features

* 우주산업 분야 추가 및 siglens-core 브리핑, sectorSignals, marketSummary 계약내용 변경에 따른 대응 ([8bd1448](https://github.com/y0ngha/siglens/commit/8bd1448377866c26b8bd49e2c92bff528c901a72))
* **financials:** add analysis server actions, E2E stub, query key ([d4bdb87](https://github.com/y0ngha/siglens/commit/d4bdb8771b21f9267a9508f6f0256ab6b01aa4f9))
* **financials:** add cached provider, factory, E2E fake ([6e2f58b](https://github.com/y0ngha/siglens/commit/6e2f58b17559aa9ed0a2125db981d026e75c0873))
* **financials:** add financialData page access (6 fetch + scorecard) ([4f1c292](https://github.com/y0ngha/siglens/commit/4f1c292f2c91c54ce1e6516d1543993df9e1f079))
* **financials:** add FMP raw statement types + TTL constant ([f646850](https://github.com/y0ngha/siglens/commit/f646850276c92c284151d47855e05ae4d3567cd8))
* **financials:** add FmpFinancialStatementsClient (6 endpoints) ([9785ecd](https://github.com/y0ngha/siglens/commit/9785ecde06cd796780e1b9fb72547a10d992e747))
* **financials:** add OG image, sitemap entry, ISR doc row ([0c1bb63](https://github.com/y0ngha/siglens/commit/0c1bb63c00f994e108cdd0b36b137588aaf1bf7f))
* **financials:** add scorecard gauge + axis cards widget ([896e7fb](https://github.com/y0ngha/siglens/commit/896e7fb67ed9338f56ca178569e0c88fa6cb7992))
* **financials:** add SEO metadata, canonical, JSON-LD ([17927e9](https://github.com/y0ngha/siglens/commit/17927e9ac4dcaefb7cbe34ed324a031a10a0e275))
* **financials:** add statement viewer sections (tables + trend charts) ([11cc4df](https://github.com/y0ngha/siglens/commit/11cc4df92c5cbf85745239be9759562f01abf613))
* **financials:** add term tooltips + register financials tab ([a284a42](https://github.com/y0ngha/siglens/commit/a284a426bf0c83f2912a66af34e9f4f8c76e83df))
* **financials:** add useFinancialsAnalysis, FinancialsAiSummary, chat publish ([28cf6d3](https://github.com/y0ngha/siglens/commit/28cf6d3bf6e10e5ead37f123dec234189303d8f3))
* **financials:** assemble page + annual/quarter toggle with lazy fetch ([6a5c611](https://github.com/y0ngha/siglens/commit/6a5c61111094ee554d9992b14624dfc82ad469b5))
* **financials:** integrate scorecard into overall analysis ([a0d0c64](https://github.com/y0ngha/siglens/commit/a0d0c641c0170249008e0c1d26875441147e2a29))

## [0.21.2](https://github.com/y0ngha/siglens/compare/v0.21.1...v0.21.2) (2026-06-15)


### Bug Fixes

* **review:** PR [#591](https://github.com/y0ngha/siglens/issues/591) — robots /api/ disallow on crawl-delay 그룹, AI crawl-delay 상수 export, longtail page size 10k ([a9b096d](https://github.com/y0ngha/siglens/commit/a9b096d4ea58ca7f49b31e497ecab10412f26ccb))
* **review:** PR [#593](https://github.com/y0ngha/siglens/issues/593) — 캐시 키에 pageSize 값 직접 임베드(수동 버전 bump 제거) ([0a7b96b](https://github.com/y0ngha/siglens/commit/0a7b96b78187be8b444e90fa9d6bb21e002ff52c))
* **sitemap:** longtail 캐시 키 v2 — page-size 변경 stale-cache 차단 + 감사 커버리지 보강 ([0f02887](https://github.com/y0ngha/siglens/commit/0f02887aa7c77e3f67ac8c3dbcce73345d1c0b7d)), closes [#591](https://github.com/y0ngha/siglens/issues/591)


### Performance Improvements

* **seo:** ISR 비용 절감 + 롱테일 sitemap 최적화 ([e5930b4](https://github.com/y0ngha/siglens/commit/e5930b4276e5dd5db37a0c254b4cef05722499f8))

## [0.21.1](https://github.com/y0ngha/siglens/compare/v0.21.0...v0.21.1) (2026-06-12)


### Bug Fixes

* 모바일에서 차트 헤더 타임프레임 버튼 잘림 현상 수정 ([5877720](https://github.com/y0ngha/siglens/commit/5877720f12b4c51cf5e54ff73b83622ca21c5bc3))

# [0.21.0](https://github.com/y0ngha/siglens/compare/v0.20.4...v0.21.0) (2026-06-12)


### Bug Fixes

* **chart:** address PR [#581](https://github.com/y0ngha/siglens/issues/581) review (Blocker + 2 suggestions) ([167fecc](https://github.com/y0ngha/siglens/commit/167fecc5fe8f9013d00ebd491f0fc4ea3233bd5d))
* **chart:** give %B and Variance Ratio distinct line colors (review B1/B2) ([db1bc0e](https://github.com/y0ngha/siglens/commit/db1bc0e4d56fab2154f885235e7f2a1f495edeb8)), closes [#818cf8](https://github.com/y0ngha/siglens/issues/818cf8) [#fb923c](https://github.com/y0ngha/siglens/issues/fb923c) [#a5b4fc](https://github.com/y0ngha/siglens/issues/a5b4fc) [#a3e635](https://github.com/y0ngha/siglens/issues/a3e635)
* **chart:** make Supertrend legend color follow bar trend (review round 1) ([cc80a5f](https://github.com/y0ngha/siglens/commit/cc80a5f62ca04e9e6525c44ef7b67ec62ca17fcb))
* **chart:** portal the settings modal above sticky header + restore test constants ([0265953](https://github.com/y0ngha/siglens/commit/02659532e7ac78c36b9a62644f057a06ab8ebac0))
* **chart:** PR [#589](https://github.com/y0ngha/siglens/issues/589) 리뷰 4차 반영 — 스테일 주석 제거 + 명시적 타입 import ([0df221d](https://github.com/y0ngha/siglens/commit/0df221dec4de53242eb95565cf379f105d475b90))
* **chart:** PR [#589](https://github.com/y0ngha/siglens/issues/589) 리뷰 5차 반영 — 훅 선언 순서(§17) + StrictMode writeArmed 리셋 ([d67ed51](https://github.com/y0ngha/siglens/commit/d67ed51a0e2bf3157a652e2e2415cd616ae3712b))
* **chart:** PR [#589](https://github.com/y0ngha/siglens/issues/589) 리뷰 반영 — useEffectEvent 복원·STORAGE_KEYS 반환타입·INITIAL_VISIBILITY 상수화 ([8d96963](https://github.com/y0ngha/siglens/commit/8d969633967cc2d5b158539ff7185db9aabfe649))
* **e2e:** scope MFI pane-label assertion to .pane-indicator-label ([774b59f](https://github.com/y0ngha/siglens/commit/774b59fc4078ca38bd8b705ac134291a556806eb))
* **e2e:** SMC group now surfaces in modal — update no-SMC assertion + use heading role to avoid 'SMC Zones' strict-mode clash ([07aa643](https://github.com/y0ngha/siglens/commit/07aa643e45acfacfa2bfaf719f57e819f15e7b46))
* **review:** PR [#575](https://github.com/y0ngha/siglens/issues/575) — exact RSI e2e selector + review feedback ([93d59a3](https://github.com/y0ngha/siglens/commit/93d59a3166bae5a8152c136eb9328ccf48f6dab3))
* **review:** PR [#575](https://github.com/y0ngha/siglens/issues/575) round 2 — safe checkbox onChange + exact label assertion ([c2f9e7e](https://github.com/y0ngha/siglens/commit/c2f9e7e1305513cab2bd18e466e15ebb0282b24a))
* **review:** PR [#582](https://github.com/y0ngha/siglens/issues/582) — align supertrend to DESIGN.md teal/red, extract TrendDir type, safe-cast comment, drop redundant vitest import ([c6a82e3](https://github.com/y0ngha/siglens/commit/c6a82e3ebd3da62090f61b1784776f51f899d745))
* **review:** PR [#582](https://github.com/y0ngha/siglens/issues/582) round 2 — assert buildTrendSplitData up/down direction args, cover bars-change re-sync, E2E initial unchecked ([a14e6a6](https://github.com/y0ngha/siglens/commit/a14e6a678338611abe0d9e20968584fc9d04bce8))
* **review:** PR [#584](https://github.com/y0ngha/siglens/issues/584) — drop dead lineWidth param from PSAR hook, extract pointMarkersRadius constant, fix test name, de-magic StockChart comment ([15cbcc9](https://github.com/y0ngha/siglens/commit/15cbcc9ebc89463e9ca0ca4443c22c88df5073e8))
* **review:** PR [#584](https://github.com/y0ngha/siglens/issues/584) round 2 — WHY comment for chandelier active-stop, trim restating comments, PSAR null warm-up + chandelier lineWidth coverage ([09d323c](https://github.com/y0ngha/siglens/commit/09d323cc5e001a01880a5980f6225cec7b505328))
* **review:** PR [#584](https://github.com/y0ngha/siglens/issues/584) round 3 — hoist safe-cast comment to cover both casts, cover chandelier lineWidth-change re-apply ([909c076](https://github.com/y0ngha/siglens/commit/909c0763224dc932a71f5dea11af11f5150a95d2))
* **review:** PR [#585](https://github.com/y0ngha/siglens/issues/585) — drop redundant as-T cast, guard r2 undefined, slope=0 boundary test, trim WHAT comments ([9ddf69b](https://github.com/y0ngha/siglens/commit/9ddf69b5845715a39d04a5fc24f7c50ea46b3605))
* **review:** PR [#587](https://github.com/y0ngha/siglens/issues/587) — fitContent only on bars change (preserve zoom), add elderImpulse to test INACTIVE_PANES, clarify impulseNeutral color note ([8df948b](https://github.com/y0ngha/siglens/commit/8df948bb5b94340d12191c970812430e4ef3e06c))


### Features

* **chart:** 보조지표 선택 localStorage 영속 + 모달 2열 그리드 레이아웃 ([1a3fc2b](https://github.com/y0ngha/siglens/commit/1a3fc2bc8f66617163316be668cc943eabe0e10b))
* **chart:** add 6 group-C-simple pane hooks ([a448dc1](https://github.com/y0ngha/siglens/commit/a448dc18957bdae470157204f803dee1bcc74406))
* **chart:** add 7 group-B oscillator pane hooks ([1a513d6](https://github.com/y0ngha/siglens/commit/1a513d6a731adf412b1bf4ebd8e8a20aeebf93c0))
* **chart:** add buildCandlestickData + impulseColor (Elder Impulse paint) ([4930c7e](https://github.com/y0ngha/siglens/commit/4930c7e2c96eaccb15cbede4ca5431e8e5304401))
* **chart:** add buildSmcZoneLines helper ([7c3bc1f](https://github.com/y0ngha/siglens/commit/7c3bc1fd4132b7a116ecc42c0620411ca8e76068))
* **chart:** add buildTrendSplitData helper for trend-colored series ([02e52ad](https://github.com/y0ngha/siglens/commit/02e52ad84d833d8f23c95ba57252e96baf5853ca))
* **chart:** add Elder Impulse candle colors ([47d6634](https://github.com/y0ngha/siglens/commit/47d6634a03fd7a4873a8b9fb896fbc6f85f3481b))
* **chart:** add Elder Ray / Squeeze / Regression pane labels ([6bcb144](https://github.com/y0ngha/siglens/commit/6bcb14484cb959cc5f5865270793041122ae56d8))
* **chart:** add elderRay + squeeze + regression colors ([cc04fa0](https://github.com/y0ngha/siglens/commit/cc04fa0a94d3964e6fe47a12526b9b90170e52ff))
* **chart:** add group-B indicator levels and colors ([98838c9](https://github.com/y0ngha/siglens/commit/98838c9eb208551352327ccc6b5fea539e8b8db6))
* **chart:** add group-C-simple zero levels and colors ([fd482d6](https://github.com/y0ngha/siglens/commit/fd482d6d86c1544800e60fb85bb69037bb8e7c45))
* **chart:** add indicator registry and category grouping ([37ee890](https://github.com/y0ngha/siglens/commit/37ee89073466ff2054342b6c3e9807e729b1dcdb))
* **chart:** add IndicatorSettingsModal with category groups and period chips ([389f9b5](https://github.com/y0ngha/siglens/commit/389f9b5d58e83972aa9165fc4eb2c2e4b66f2617))
* **chart:** add Keltner/Donchian overlay colors ([272b7e1](https://github.com/y0ngha/siglens/commit/272b7e105334dce36d4cd2b8f8bd0fb9ad4c1fc6))
* **chart:** add Keltner/Donchian overlay legend configs ([281aa7e](https://github.com/y0ngha/siglens/commit/281aa7e15eda99b204f43173292cab6326594aad))
* **chart:** add pane labels for group-B indicators ([6673b30](https://github.com/y0ngha/siglens/commit/6673b3049c6b4e028b2f2582c3aec92918e5dc4a))
* **chart:** add pane labels for group-C-simple ([cdd4ddc](https://github.com/y0ngha/siglens/commit/cdd4ddc9e87d07b1f71a6959198ac25d4817219c))
* **chart:** add parabolicSar + chandelier overlay legend configs ([0f17bb8](https://github.com/y0ngha/siglens/commit/0f17bb8984f06cc9b5da411eb02624ddb66ec6b6))
* **chart:** add parabolicSar + chandelier trend colors ([9d801f6](https://github.com/y0ngha/siglens/commit/9d801f69628ce5eccbfee2f7d8dcd2f3a68fec2a))
* **chart:** add SMC zone colors ([6c68cac](https://github.com/y0ngha/siglens/commit/6c68cace21d974a80322aa7d2d74c13128faffb0))
* **chart:** add squeeze/regression histogram color functions ([c511281](https://github.com/y0ngha/siglens/commit/c51128190e46d26deb3080caf9b6aa2eaaaf1592))
* **chart:** add supertrend overlay legend config ([9d809db](https://github.com/y0ngha/siglens/commit/9d809db11ea4d86d93c3a1fc3833e78351297fa4))
* **chart:** add supertrend up/down colors ([d77c830](https://github.com/y0ngha/siglens/commit/d77c830da13351faf7fd797d8c930a716889b9db))
* **chart:** add useChandelierOverlay hook (dashed trend-colored stop) ([e4dbcf5](https://github.com/y0ngha/siglens/commit/e4dbcf5142c0ef11db23134e129385cf7f19f2d5))
* **chart:** add useDonchianOverlay (stepped 3-band overlay) ([9fffc5f](https://github.com/y0ngha/siglens/commit/9fffc5ff85d96777c0fd53a62bdab2d6ff659189))
* **chart:** add useElderRayChart hook (bull/bear power histograms) ([0722c21](https://github.com/y0ngha/siglens/commit/0722c21b9e038a55083cafe317af0c30715ddbf9))
* **chart:** add useKeltnerOverlay (curved 3-band overlay) ([93ef8dd](https://github.com/y0ngha/siglens/commit/93ef8dd0aae646ff3bcf548698e807bb97c2990b))
* **chart:** add useParabolicSarOverlay hook (trend-colored dots) ([bac2dc7](https://github.com/y0ngha/siglens/commit/bac2dc72f847b954fc95ca27b2a47e43b9dec9b4))
* **chart:** add useRegressionChart hook (slope histogram + r2 opacity) ([f973cc7](https://github.com/y0ngha/siglens/commit/f973cc75321411356cfa2ac8d84b43be0b05f855))
* **chart:** add useSmcZones hook (price-line bands) ([15ee8e4](https://github.com/y0ngha/siglens/commit/15ee8e41b1219fbdf48e6e6d11c194d6a43d41fb))
* **chart:** add useSqueezeMomentumChart hook (4-color histogram + state dots) ([b385ca4](https://github.com/y0ngha/siglens/commit/b385ca4de9f41974df075e6eb5605d8c61090589))
* **chart:** add useSupertrendOverlay hook (up/down 2 LineSeries) ([9438f30](https://github.com/y0ngha/siglens/commit/9438f3016b56c2aaec5ae3db4b249b81a86055e3))
* **chart:** register elderImpulse (candle-paint kind) ([506d07e](https://github.com/y0ngha/siglens/commit/506d07eec47948fdcb793e91a2c75d5e973a5e6a))
* **chart:** register elderRay + squeezeMomentum + regression panes ([8d5aba3](https://github.com/y0ngha/siglens/commit/8d5aba37e85673d28b4d48bf37d69b3533bade6d))
* **chart:** register group-B indicators and statistical category ([836ecbf](https://github.com/y0ngha/siglens/commit/836ecbf157082f15f8dca606e42148a038bda6fc))
* **chart:** register group-C-simple indicators ([a640ffd](https://github.com/y0ngha/siglens/commit/a640ffd999b8a0632554f83d19ced70f6ac5a173))
* **chart:** register Keltner/Donchian overlay indicators ([5b6303c](https://github.com/y0ngha/siglens/commit/5b6303caa685f83e1083086e60bf6feb45e99067))
* **chart:** register parabolicSar + chandelierExit as trend overlays ([a1a11e9](https://github.com/y0ngha/siglens/commit/a1a11e9ecbed3e720b560b2c747ca3e098861c34))
* **chart:** register smc (zone kind, surfaces SMC modal group) ([b85dd46](https://github.com/y0ngha/siglens/commit/b85dd465e41a17e751de3e725fdec842c813418a))
* **chart:** register supertrend as trend overlay ([c615f6d](https://github.com/y0ngha/siglens/commit/c615f6d4073a6868fefb5d97e753ab0efa55c75d))
* **chart:** row-aware buildSeriesData colorFn + buildZeroLineDots ([6a73808](https://github.com/y0ngha/siglens/commit/6a73808a8c6b725fcb243c6765f32bc71368d45d))
* **chart:** wire Elder Impulse candle-paint into StockChart (33 bindings) ([6b30483](https://github.com/y0ngha/siglens/commit/6b304838219f305c7a0e7d94a17f645761220054))
* **chart:** wire elderRay + squeeze + regression panes into StockChart (32 bindings) ([c942752](https://github.com/y0ngha/siglens/commit/c94275223d82b7761a2d4ba78cbb855808b52061))
* **chart:** wire group-B oscillator hooks and bindings into StockChart ([521d6aa](https://github.com/y0ngha/siglens/commit/521d6aa471fc86f9b827e25c2511e9d8900fdfdf))
* **chart:** wire group-C-simple hooks and bindings into StockChart ([0bbc898](https://github.com/y0ngha/siglens/commit/0bbc898d515a21f6c1d26795f8159c589b1b1595))
* **chart:** wire IndicatorSettingsModal into StockChart, move trigger to top-right ([41452ae](https://github.com/y0ngha/siglens/commit/41452ae29f5310382672fb5f9d310dfcedc7fab8))
* **chart:** wire Keltner/Donchian overlays into StockChart ([c21d652](https://github.com/y0ngha/siglens/commit/c21d6525d60706626c8dfbbd47cb6751257a1f65))
* **chart:** wire parabolicSar + chandelier overlays into StockChart (29 bindings) ([16ce8c2](https://github.com/y0ngha/siglens/commit/16ce8c28ffd3e1a0479079ed71d0be158aef9753))
* **chart:** wire SMC zones into StockChart (34 bindings) ([ce2eea5](https://github.com/y0ngha/siglens/commit/ce2eea5414929b366bd6301cf0871e71fe6e45ba))
* **chart:** wire supertrend overlay into StockChart (27th binding) ([a7d787f](https://github.com/y0ngha/siglens/commit/a7d787f34a5e4214a7bed51ddc2c34a49d5d1965))
* **seo:** GoogleOther 비검색 크롤러 robots Disallow ([c21da97](https://github.com/y0ngha/siglens/commit/c21da976e81abdd310904551ee13fe7213eaecb2))

## [0.20.4](https://github.com/y0ngha/siglens/compare/v0.20.3...v0.20.4) (2026-06-08)


### Performance Improvements

* **sitemap:** 사이트맵 쿼리 성능 이슈 개선 ([58fce1f](https://github.com/y0ngha/siglens/commit/58fce1f801f28b0f641815c81128dbe02470edd3))

## [0.20.3](https://github.com/y0ngha/siglens/compare/v0.20.2...v0.20.3) (2026-06-08)


### Bug Fixes

* harden longtail pages and options probe ([e4f9bc5](https://github.com/y0ngha/siglens/commit/e4f9bc5253281a8e758b02b950eacf6f56fd4b4d))


### Performance Improvements

* **sitemap:** cache longtail pages and static popular options ([10e6045](https://github.com/y0ngha/siglens/commit/10e60452ddb0f3a139813ab13f59bf921568ac31))

## [0.20.2](https://github.com/y0ngha/siglens/compare/v0.20.1...v0.20.2) (2026-06-07)

## [0.20.1](https://github.com/y0ngha/siglens/compare/v0.20.0...v0.20.1) (2026-06-07)

# [0.20.0](https://github.com/y0ngha/siglens/compare/v0.19.1...v0.20.0) (2026-06-07)


### Bug Fixes

* **analysis:** remove confidence floor filter in AnalysisPanel ([48aeef7](https://github.com/y0ngha/siglens/commit/48aeef75f6c514773afc6a6747d0ad7ca2093844))
* **home:** derive tooltip percentages from confidence boundary constants ([328cbe8](https://github.com/y0ngha/siglens/commit/328cbe81801c62ba173d3e768398c607d6a16d82))
* **home:** hoist tooltip percentage constants to module level ([d4a2837](https://github.com/y0ngha/siglens/commit/d4a28377fcf3f8925aeaf1aae2a6a0edd03b38e2))
* **home:** polish SkillsShowcase badge wrapping + tooltip copy ([74dcb4b](https://github.com/y0ngha/siglens/commit/74dcb4b4c50a8f1339f0fd41e85f1e48a503ea97))
* **review:** PR [#583](https://github.com/y0ngha/siglens/issues/583) — usage_roles exhaustiveness guards, validator sync/Set, branch + boundary tests ([c8464eb](https://github.com/y0ngha/siglens/commit/c8464eb6c208b1e69217d31b91f2f3c8332ebfef))
* **review:** PR [#583](https://github.com/y0ngha/siglens/issues/583) round 2 — functional validator, dedupe import, comment fixes ([b05fe5e](https://github.com/y0ngha/siglens/commit/b05fe5e2ca47e1ed91825abede67228be813690a))


### Features

* **home:** 3-tier confidence tooltip and bar color in SkillsShowcase ([b7e2cc2](https://github.com/y0ngha/siglens/commit/b7e2cc2fe1e769c063751b47633d724c631f200d))
* **skill:** map usage_roles to usageRoles in runtime parser ([b1ce546](https://github.com/y0ngha/siglens/commit/b1ce5463bd8d2dcf64928be46586a1f17262fe8f))
* **skills:** add usage_roles to all 37 indicator guides ([feb14ad](https://github.com/y0ngha/siglens/commit/feb14adda58462030e7a09c9ae41e626d2fef345))
* **skills:** remove Wyckoff strategy and its progress-copy mention ([4b025f2](https://github.com/y0ngha/siglens/commit/4b025f27940ab55b50ff84f8f6e3f540722e1a63))
* **validate:** enforce usage_roles rules on indicator_guide skills ([e1e59e3](https://github.com/y0ngha/siglens/commit/e1e59e378321309abc4cbf13b174577218fc38fb))

## [0.19.1](https://github.com/y0ngha/siglens/compare/v0.19.0...v0.19.1) (2026-06-06)


### Bug Fixes

* **home:** 보조지표 카운트 hero/StatsBar 일치 (_core/* 포함) ([4f6dc4d](https://github.com/y0ngha/siglens/commit/4f6dc4d79a57b4aa5071be130a54e871b6d1a3de))

# [0.19.0](https://github.com/y0ngha/siglens/compare/v0.18.1...v0.19.0) (2026-06-06)


### Bug Fixes

* **overall:** /news와 동일한 순차 게이트 적용 — 개별 카드 분석 후 종합 trigger ([c7041c8](https://github.com/y0ngha/siglens/commit/c7041c89c68ae4864af45d1df78843dae5fe65b0))
* **review:** PR [#579](https://github.com/y0ngha/siglens/issues/579) R1 B1/B2/S1/S2 ([afa5c3f](https://github.com/y0ngha/siglens/commit/afa5c3f9a4694e86b68abcb7e02524d64101f469))
* **review:** PR [#579](https://github.com/y0ngha/siglens/issues/579) R2 B1/B2/S1/S2/S3 ([279b9a0](https://github.com/y0ngha/siglens/commit/279b9a0679650bdf091352fbb3fb1c67da564908))
* **review:** PR [#579](https://github.com/y0ngha/siglens/issues/579) R3 B1 — getNewsList를 entities/lib에서 api로 이동 ([7e3a33d](https://github.com/y0ngha/siglens/commit/7e3a33d14da94c4b5fee92bf6b73d82f7f51d1ed))
* **review:** PR [#579](https://github.com/y0ngha/siglens/issues/579) R4 B1/S1/S2/Q1 ([dfbb6fc](https://github.com/y0ngha/siglens/commit/dfbb6fca2096c509d8003365bac7a272bae8d3f1))
* **review:** PR [#579](https://github.com/y0ngha/siglens/issues/579) R6 B1/B2/S1/S2/S3/S4 ([0e9de1d](https://github.com/y0ngha/siglens/commit/0e9de1dba1082e1cac40ec0b6bab975ff4e30f16))


### Features

* **overall:** R5 감사 후속 — pollError retry 버튼 + page TTFB 병렬화 + CTA 대기시간 안내 ([a86e5c2](https://github.com/y0ngha/siglens/commit/a86e5c2fddaaa9a8beaff1a35711cdd43e01d53a))

## [0.18.1](https://github.com/y0ngha/siglens/compare/v0.18.0...v0.18.1) (2026-06-06)


### Bug Fixes

* **analysis:** /news와 /overall news axis cache 공유 (buildAnalysisNewsItems) ([2f15462](https://github.com/y0ngha/siglens/commit/2f15462deabebc6050e6cf11273d7eba7dac721d))

# [0.18.0](https://github.com/y0ngha/siglens/compare/v0.17.0...v0.18.0) (2026-06-06)


### Bug Fixes

* 공지 팝업 링크 프로토콜 가드 및 테스트/타입 정리 ([b251602](https://github.com/y0ngha/siglens/commit/b251602da751c8fcb55fdb9734319b7dbff95114))
* 공지 팝업 순차 포커스 이동 + 테스트 TZ 안전성/Esc 커버리지 ([8a87b5f](https://github.com/y0ngha/siglens/commit/8a87b5f291957feac77427368567abbdfddccc47))
* 공지 팝업 E2E hydration race 해소 + 4차 PR 리뷰 반영 ([4a2e677](https://github.com/y0ngha/siglens/commit/4a2e67701b11961113928b5c3f902b8496f5dedc))
* 공지 팝업 PR 리뷰 반영 — fetch-once 리팩토링, 훅 순서(§17), a11y focus-visible, matchPath trailing-slash 정규화, 날짜 방어 ([86eda6a](https://github.com/y0ngha/siglens/commit/86eda6aeb8b452ee638075b04dca167b6f11d2eb))
* **bars:** quantize indicators in lockstep with bars in SSR seed ([1d3dd5e](https://github.com/y0ngha/siglens/commit/1d3dd5e16252559e1ade044f4f41889208ecc167))
* **earnings:** 데이터 없는 심볼 빈-응답 Redis 마커로 cache-miss 루프 제거 ([#567](https://github.com/y0ngha/siglens/issues/567)) ([d5ba7df](https://github.com/y0ngha/siglens/commit/d5ba7df72056e6f351bc033f1f751002ea582c7b))
* FMP earnings gate 우회 제거 + 분석/차트 provider 캐시 도입 ([63ea2c6](https://github.com/y0ngha/siglens/commit/63ea2c62deea04762138826506a1ab1f5e7cae10))
* **fmp:** address PR [#560](https://github.com/y0ngha/siglens/issues/560) review — named valuation type, immutable peer enrich, test import order, valuation error logging, extract provider type ([6be8fa8](https://github.com/y0ngha/siglens/commit/6be8fa8f67128db6d13536e771a5ac9815cfe480))
* **fmp:** export PEER_LIMIT for tests, tighten comments to WHY (PR [#560](https://github.com/y0ngha/siglens/issues/560) round 2) ([5f6ed1f](https://github.com/y0ngha/siglens/commit/5f6ed1fc5e3defb1e1266d0d19d514a1bffa9c5b))
* **fmp:** normalize in-flight key to uppercase + add delegation unit tests ([239394d](https://github.com/y0ngha/siglens/commit/239394ded48977ff5b97e2fb5096ce0fe26689ec))
* **fmp:** stop caching transient FMP errors on valuation (poison fix) ([ae7eb1d](https://github.com/y0ngha/siglens/commit/ae7eb1d472b293ca1b2b357e43ef718f2b32eecc))
* **format:** prettier --write market/page.test.ts (CI format check) ([2a8befb](https://github.com/y0ngha/siglens/commit/2a8befbe32fdb05f61d81bb54011cc12e1dfba04))
* **format:** prettier --write market/page.test.ts (R10 stale cache) ([25a680b](https://github.com/y0ngha/siglens/commit/25a680bd1d887836c0306b2441641b1954fb1b53))
* **isr:** RQ dehydrate dataUpdatedAt 안정화 — ISR write churn 완전 차단 ([c9e997b](https://github.com/y0ngha/siglens/commit/c9e997b23b14cf9970f8dc0df177afb8190fab5c)), closes [#573](https://github.com/y0ngha/siglens/issues/573)
* market 데이터 부분 실패 안내·캐시 가드 강화 ([5dfb64f](https://github.com/y0ngha/siglens/commit/5dfb64fbfa2d97f29d297d5b29d602115c0bb0ac))
* **market:** QA audit follow-ups — sector-signals UX, SEO, cache tags, coverage ([6f73834](https://github.com/y0ngha/siglens/commit/6f738347c4142de7cc2f9504ec9fc73fdc8c0351))
* **news:** gate only revalidateTag on changedCount, keep analyze step running ([c556dc0](https://github.com/y0ngha/siglens/commit/c556dc07196621f4fdb4b32e1ffd61d683a5616b))
* notice Esc 테스트 CI 레이스 조건 수정 ([b54ff75](https://github.com/y0ngha/siglens/commit/b54ff75e86f221cff44376439d3bfdd77635d6d1))
* **notice:** cap modal height + scroll body for long markdown notices ([6b95e2d](https://github.com/y0ngha/siglens/commit/6b95e2dc6e128c82388aae943c018d619d964fd9))
* **notice:** Chrome 공지 팝업 starvation 수정 (startTransition → useMemo 파생) ([c577a14](https://github.com/y0ngha/siglens/commit/c577a1464a254faa5c0e98be99af3c8239db0647))
* **notice:** make scroll body keyboard-accessible + tighten test matchers ([f266f54](https://github.com/y0ngha/siglens/commit/f266f54ab784413c15d1c64081465667fc4c1b03))
* PR [#564](https://github.com/y0ngha/siglens/issues/564) 리뷰 반영 — isEarningsReportStale 순수화(now 주입) + 캐시 키에 limit 포함 ([8683aff](https://github.com/y0ngha/siglens/commit/8683aff27694a415756e2aa4a9a4955da00e75bf))
* PR [#564](https://github.com/y0ngha/siglens/issues/564) 리뷰 R2 반영 — 테스트 시간 매직넘버를 상수로 교체 (MISTAKES §15) ([f6124c7](https://github.com/y0ngha/siglens/commit/f6124c7567cf8777cab8c50776e7019f86bd8cde))
* PR [#564](https://github.com/y0ngha/siglens/issues/564) 리뷰 R3 반영 — it 설명/JSDoc 정정, nextEarningsReport lib 위치는 [#565](https://github.com/y0ngha/siglens/issues/565)로 분리 ([2ce9df5](https://github.com/y0ngha/siglens/commit/2ce9df578660265426af26103862f85453d20f55))
* PR [#564](https://github.com/y0ngha/siglens/issues/564) 리뷰 R4 반영 — beforeEach를 describe 블록 내부로 이동 (Tests §3) ([60b266e](https://github.com/y0ngha/siglens/commit/60b266ec4095594fe92f0765a73971bde0fa171f))
* PR [#564](https://github.com/y0ngha/siglens/issues/564) 리뷰 R5 반영 — stale 테스트를 별도 describe로 분리 (Tests §9) ([f0859ec](https://github.com/y0ngha/siglens/commit/f0859ecb4c1a2e43299ac5e9fa142080a3e43188))
* PR [#566](https://github.com/y0ngha/siglens/issues/566) 리뷰 반영 — catch 에러 로깅 추가 + 테스트 강화(Date.now 고정, upsertMany 인수 검증) ([a65c7fe](https://github.com/y0ngha/siglens/commit/a65c7febb3e79ddf4f05ef08dc72192c409cd72c)), closes [#14](https://github.com/y0ngha/siglens/issues/14) [#15](https://github.com/y0ngha/siglens/issues/15)
* PR [#568](https://github.com/y0ngha/siglens/issues/568) 리뷰 반영 — beforeEach describe 내부 이동 + branch-not-taken 테스트 + console.error 단언 + FMP_LIMIT barrel + 빈응답 재조회 생략 ([057e699](https://github.com/y0ngha/siglens/commit/057e6995cf266aae0b7f828fddc6ae3c4230fecc)), closes [#3](https://github.com/y0ngha/siglens/issues/3) [#15](https://github.com/y0ngha/siglens/issues/15)
* QA audit follow-ups — E2E client flag, /market error boundary, SEO internal links, coverage ([4ca9f47](https://github.com/y0ngha/siglens/commit/4ca9f470087c1d686afcc9565a21c081c625b0e2)), closes [#563](https://github.com/y0ngha/siglens/issues/563)
* **review+qa:** barrel imports, SECONDS_PER_HOUR in tests, dedup, deep-link restore (B6 regression) ([945d028](https://github.com/y0ngha/siglens/commit/945d028fd4a1b190e9b8eccb2d822fdec247410d))
* **review:** address PR [#563](https://github.com/y0ngha/siglens/issues/563) — magic number, box-drawing comments, module-level E2E flag, server-only, dedicated stale const ([3e5c7d8](https://github.com/y0ngha/siglens/commit/3e5c7d85ef234e3ec67f284e338c6215e32c026b))
* **review:** address siglens market ISR review (Invalid Date guard, functional sectorFacts, queryKey factory, falsifiable page tests) ([1f2c18b](https://github.com/y0ngha/siglens/commit/1f2c18be5401906e94879b46c8c1c260ab6ae06b))
* **review:** PR [#570](https://github.com/y0ngha/siglens/issues/570) — beforeEach into describe + WHY-first sectorFacts comment ([4f6b9b9](https://github.com/y0ngha/siglens/commit/4f6b9b94f322e94ffb235b788af859c992d5916f))
* **review:** PR [#570](https://github.com/y0ngha/siglens/issues/570) — clamp MARKET_DESCRIPTION via clampSeoDescription (drift guard) ([1563d91](https://github.com/y0ngha/siglens/commit/1563d91b8d1df8912e6174baf45ce9cd13026f58))
* **review:** PR [#571](https://github.com/y0ngha/siglens/issues/571) — Link focus-ring offset + forEach (approved suggestions) ([4a7133c](https://github.com/y0ngha/siglens/commit/4a7133cd00ee2363e3a35845d6164f38e6d5403e))
* **review:** PR [#571](https://github.com/y0ngha/siglens/issues/571) — Link focus-visible, parens whitespace, timeframe test iterate, error.tsx test ([198ec7d](https://github.com/y0ngha/siglens/commit/198ec7db0a37cd7c2eeab8dd039df057bab7bc90))
* **review:** PR [#571](https://github.com/y0ngha/siglens/issues/571) r2 — SectorFactsSummary Link href test + drop WHAT comment ([6515812](https://github.com/y0ngha/siglens/commit/6515812474ef92cf44c035ceeb7c01fcec0dab91))
* **review:** PR [#572](https://github.com/y0ngha/siglens/issues/572) — accurate revalidateTag signature in comments, add revalidate contract tests ([7789903](https://github.com/y0ngha/siglens/commit/7789903e89faae467e9bd63c48abf4b2fa4eda12))
* **review:** PR [#573](https://github.com/y0ngha/siglens/issues/573) — null bars seed guard, functional dropLastIndicatorBar, news early-return test ([ba5aabd](https://github.com/y0ngha/siglens/commit/ba5aabd422834abfe7b501d22d29c0464647e382))
* **review:** PR [#573](https://github.com/y0ngha/siglens/issues/573) — vi.mock placement, cast comments, news early return ([24f5db0](https://github.com/y0ngha/siglens/commit/24f5db0870bffea52b438ac2046cf28ddc890a1b))
* **review:** PR [#573](https://github.com/y0ngha/siglens/issues/573) R10 — vi.hoisted 패턴 + market updatedAt 정밀 단언 ([9e10ec8](https://github.com/y0ngha/siglens/commit/9e10ec8b389d35a147d459f075dac33693834f91))
* **review:** PR [#573](https://github.com/y0ngha/siglens/issues/573) R4 — fear-greed catch log, test comment, MISTAKES rule ([924516a](https://github.com/y0ngha/siglens/commit/924516a1d8786e1817da6e72c71d102254e0d0d7))
* **review:** PR [#573](https://github.com/y0ngha/siglens/issues/573) R5 — cast safety comment, drop WHAT comment, dedup test ([ccdb67f](https://github.com/y0ngha/siglens/commit/ccdb67fc8cf8416d78b760305ba52d5c54351664))
* **review:** PR [#573](https://github.com/y0ngha/siglens/issues/573) R6 — test comment factuality, WHAT comment, inline return type ([d4e5b0a](https://github.com/y0ngha/siglens/commit/d4e5b0afa82ff25bc0285c79f45ef602bb2a89ff))
* **review:** PR [#573](https://github.com/y0ngha/siglens/issues/573) R7 — exact assertions, setWhere precision, WHAT comment ([8a70a43](https://github.com/y0ngha/siglens/commit/8a70a4392e4f4dcbcaf4af17905f3e73918d5a09))
* **review:** PR [#573](https://github.com/y0ngha/siglens/issues/573) R9 — MS_PER_SECOND 상수 + sectorDataSeed 가드 주석 ([4208573](https://github.com/y0ngha/siglens/commit/42085738cacc6a76b31e8998ce54dfd0fb95caf0))
* **review:** round-2 — drop unnecessary cast, falsifiable page tests, toSorted ([db4f930](https://github.com/y0ngha/siglens/commit/db4f930eb4c8b0b44abb29711c03beac24dcffd0))
* symbol metadata inconsistency (soft-404 missing noindex) ([a1368f3](https://github.com/y0ngha/siglens/commit/a1368f389f371f2a4b6a890e76ed6fb117069bcb))
* **test:** cast mock.calls to satisfy tsc in market page test ([38eda38](https://github.com/y0ngha/siglens/commit/38eda3850d569d14abfad4c71e885b26c8b34a5d))
* **test:** correct DashboardTimeframe values in useSectorSignals test ([c90fee5](https://github.com/y0ngha/siglens/commit/c90fee5bb6863e3b424e75a20b377926f29401bd))
* **test:** correct StockSignalResult mock (koreanName/price/changePercent/trend) ([bfb6795](https://github.com/y0ngha/siglens/commit/bfb6795b7fecc12afca7c647a3cc4ec3d1c28b6c))


### Features

* 공지 경로 매칭 순수함수 matchPath 추가 ([6ee148a](https://github.com/y0ngha/siglens/commit/6ee148a9bb935aa88d507db8a16e8164ebb8c107))
* 공지 다시보지않기 localStorage 로직 추가 ([8be8eb9](https://github.com/y0ngha/siglens/commit/8be8eb9bce6584afc29fb592a6301a53239d6f83))
* 공지 조회 repository(DrizzleNoticeRepository) 추가 ([0734ce3](https://github.com/y0ngha/siglens/commit/0734ce34348f3257adb7cef4c2242cc7b8492241))
* 공지 팝업 모달 컴포넌트(NoticePopup) 추가 ([afb8195](https://github.com/y0ngha/siglens/commit/afb8195ad5dc4100d2f928076468e3e87f8b880e))
* 루트 레이아웃에 공지 팝업 마운트 ([dc4e3e2](https://github.com/y0ngha/siglens/commit/dc4e3e23d9a0be6aa0d3b8d95c00125ee291f7fa))
* 활성 공지 server action 및 notice 슬라이스 barrel 추가 ([22319a4](https://github.com/y0ngha/siglens/commit/22319a4cfa758f22d92912f28cb46930dddbd51a))
* **auth:** add AuthFormSkeleton for static auth page fallback ([38d0b96](https://github.com/y0ngha/siglens/commit/38d0b96e41000617afa6516583c055d2853a6f14))
* **bars:** add quantizeBarsToLastClosed for SSR seed stability ([cd64bdf](https://github.com/y0ngha/siglens/commit/cd64bdf3c6c07ac37d95287a9235ad04a329ce20))
* **fmp:** add CachedFundamentalProvider with per-method Redis caching ([5986f36](https://github.com/y0ngha/siglens/commit/5986f3661e1f4cb2c0e991dfb180619fc74d019e))
* **fmp:** cache + enrich stock peers in decorator (fix analysis PER/PSR gap) ([fe91a37](https://github.com/y0ngha/siglens/commit/fe91a378beff78118731fb39525355a5edaa742c))
* **fmp:** cache sector-performance snapshot by date, lock earnings pass-through ([0c0d40d](https://github.com/y0ngha/siglens/commit/0c0d40d13b515b080879257029027ad1f2ba003f))
* **fmp:** wrap fundamental provider with cache decorator in factory ([7d835a4](https://github.com/y0ngha/siglens/commit/7d835a4404da84b341c89b8c85ec66d2d9ad8dcb))
* **market:** add unstable_cache static helpers (summary/sector/briefing) ([6fc9222](https://github.com/y0ngha/siglens/commit/6fc922254f6ce86a3b162b4cb84d2ed6cd5c41f1))
* **market:** enable ISR (revalidate=3600, static prefetch, drop searchParams) ([8f7aa54](https://github.com/y0ngha/siglens/commit/8f7aa54f50520b61d42e9eb48adc9d01b97547a5))
* **market:** SectorFactsSummary server component for SSR SEO (axis 2) ([4d6f001](https://github.com/y0ngha/siglens/commit/4d6f001c0e485c0ea59d666d7f6aede5f8c5ae05))
* **market:** split MarketSummaryActionResult + add MarketBriefingActionResult ([76165f6](https://github.com/y0ngha/siglens/commit/76165f615ff2f26a93077dd784ff9832cdf051ad))
* **market:** split summary(static-client) / briefing(bot+submit) actions ([e4463b2](https://github.com/y0ngha/siglens/commit/e4463b20e69ed375879111a9a9470368597ce424))
* **market:** useMarketBriefing — client briefing trigger + peek seed ([46d044e](https://github.com/y0ngha/siglens/commit/46d044e94846c54dc8d23fefc02e34646400fff5))
* **market:** useMarketSummary summary-only + E2E refetch seam ([c1b36e9](https://github.com/y0ngha/siglens/commit/c1b36e96a323f2aa2a8eb83144af71d53cb83192))
* **market:** useSectorSignals client hook — tf switch via React Query ([10ef7d8](https://github.com/y0ngha/siglens/commit/10ef7d88e3406ee7610fef4628be3f060714cf8a))
* **news:** upsertNewsItem returns whether the row actually changed ([458b38f](https://github.com/y0ngha/siglens/commit/458b38fba5b602444a5552aeb4f87eb5e0c5c27d))
* notices 테이블 스키마 및 마이그레이션 추가 ([365bd3c](https://github.com/y0ngha/siglens/commit/365bd3c455acd8aad6454cf6e6f13aa164c8991c))
* **sector-signal:** add redis cache layer (align 3-tier with [symbol] bars) ([59bd0e5](https://github.com/y0ngha/siglens/commit/59bd0e5fdbfddf16db446942138aa762b26b6b63))
* **skills:** pro-indicators Phase 3 Part B — skill docs + gating wiring ([7e3f20a](https://github.com/y0ngha/siglens/commit/7e3f20aa52fb8bb92dbc881a20a278997240cbbd))


### Performance Improvements

* **fmp:** cache enriched peers as a whole + cap peer list (audit rec) ([c27b063](https://github.com/y0ngha/siglens/commit/c27b0632253dcca26f85b4053cc8230d16c3f4b6))
* **isr:** quantize /market computedAt in SSR seed to cut write churn ([a498373](https://github.com/y0ngha/siglens/commit/a498373a4fad393c73bb8e69e8e8313529b4f7f8))
* **isr:** quantize chart SSR seed bars to last closed daily bar ([0a3f1cb](https://github.com/y0ngha/siglens/commit/0a3f1cb6fb1cf7187f72515d8855a034e89f9259))
* **isr:** quantize fear-greed SSR seed bars to last closed daily bar ([9cbe8e9](https://github.com/y0ngha/siglens/commit/9cbe8e92d655db8b28e27706e7ebae6d65e02adf))
* **isr:** tune per-page revalidate to cut Fast Origin Transfer ([7c38f5e](https://github.com/y0ngha/siglens/commit/7c38f5e3d2aa6b23577898f0ebb7b787c91f46ca))
* **news:** gate revalidateTag on actual upsert changes ([a1d8df5](https://github.com/y0ngha/siglens/commit/a1d8df53bfedf01fc8f6f1c485b1e0cfeb3b5cda))
* **polling:** lengthen analysis poll intervals to cut Invocations + Fast Origin Transfer ([f89319b](https://github.com/y0ngha/siglens/commit/f89319bdc86c5add263ac8736c425a849568aa66))

# [0.17.0](https://github.com/y0ngha/siglens/compare/v0.16.0...v0.17.0) (2026-06-03)


### Bug Fixes

* **[symbol]:** add DYNAMIC_SERVER_USAGE rethrow test + inline cast comment ([c841c81](https://github.com/y0ngha/siglens/commit/c841c817765084912805dc410ad57db6bad0eac3))
* **[symbol]:** address PR [#546](https://github.com/y0ngha/siglens/issues/546) approved-review suggestions (S1/S2) ([45370e9](https://github.com/y0ngha/siglens/commit/45370e97fec4194523ec48636ad6054dbbed2cbe))
* **[symbol]:** address PR [#546](https://github.com/y0ngha/siglens/issues/546) review — casing normalization + slice-relative import ([fed766e](https://github.com/y0ngha/siglens/commit/fed766e861e6876b64df0fbb45bb57bf3b3f99ad))
* **[symbol]:** address PR [#546](https://github.com/y0ngha/siglens/issues/546) review round 2 (B1-B3, S1-S2, Q1) ([8f5cd51](https://github.com/y0ngha/siglens/commit/8f5cd51b38a7d16e225bb323104e767df6843453))
* **[symbol]:** address PR [#546](https://github.com/y0ngha/siglens/issues/546) review round 3 — barrel exports (B1/B2) + S1-S3 ([0bde3a4](https://github.com/y0ngha/siglens/commit/0bde3a493e39da97cf29498349eb1f0fefcd7ece))
* **[symbol]:** address review comments — rethrow DynamicServerError, rename mock vars, add degraded noindex tests ([4b939a9](https://github.com/y0ngha/siglens/commit/4b939a9d1a67a758a556909d8e9c3c31ccab196b))
* **[symbol]:** fix imprecise matcher in overall generateMetadata test ([9f418cc](https://github.com/y0ngha/siglens/commit/9f418ccf15beecd1d17e7633c942a0e46193990a))
* **[symbol]:** fix imprecise matcher, add symbol to mocks, export ResilientAssetInfo ([9d7d9c1](https://github.com/y0ngha/siglens/commit/9d7d9c1e3599a277a12dd4d5f6966a9c38ef5fca))
* **[symbol]:** fix JSDoc path count + add message-only rethrow test ([5444aa7](https://github.com/y0ngha/siglens/commit/5444aa7c3cf4c180bd1bd6acfcb5c82f2420025d))
* **[symbol]:** graceful ticker fallback on getAssetInfo infra failure + noindex ([03bc5c7](https://github.com/y0ngha/siglens/commit/03bc5c7d7585c376722d57fda641339da1202dba))
* **[symbol]:** pre-deploy hardening — error boundary + resilient fundamental + canonical ([499a976](https://github.com/y0ngha/siglens/commit/499a9766694c159e5a12779977d852091b28fc58))
* **[symbol]:** remove duplicate ticker in fear-greed / chart headings ([8918983](https://github.com/y0ngha/siglens/commit/891898334c632f10de221da60fd3c68baa5b29f4))
* **auth:** client-ize root header with nav-based self-heal (axis-0 ISR regression) ([e4a66ce](https://github.com/y0ngha/siglens/commit/e4a66ce369ca1423f247b8ebe5f697848dff2480))
* **seo:** SSR-render chart route h1 in Suspense fallback (crawlable for JS-less bots) ([81947c8](https://github.com/y0ngha/siglens/commit/81947c8aa9bcb4b0fb2fbceb8fa46e7f185805f1))
* **symbol:** remove connection() from getAssetInfoResilient — fixes ISR cold-gen 500 on FMP infra failure ([0a59e92](https://github.com/y0ngha/siglens/commit/0a59e92a48c741c802967b7c3864e81ac870b96e)), closes [#545](https://github.com/y0ngha/siglens/issues/545) [#543](https://github.com/y0ngha/siglens/issues/543)


### Features

* **[symbol]:** SSR FactLayer via Suspense fallback (default-tf static bars) ([6fcf1a8](https://github.com/y0ngha/siglens/commit/6fcf1a82761161c5185aaaa96e0003f0b420b23f))
* **[symbol]:** static-safe assetInfo/peek/bars for ISR (no DYNAMIC_SERVER_USAGE) ([836e7ea](https://github.com/y0ngha/siglens/commit/836e7eafc05c06ac6f2837dbda12fc1c71c7fdb4))
* **auth:** client-side AuthSessionHeader — remove root layout cookies() to unblock ISR (axis 0) ([1f9ff95](https://github.com/y0ngha/siglens/commit/1f9ff95dafbfa2519ad577882278a8c8f17af10b))
* **bars:** add getBarsStatic — ISR static-safe bars cache ([fce6ff8](https://github.com/y0ngha/siglens/commit/fce6ff862251b4e2f203f222399cc22e5f18c362))
* **cache:** add staticSymbolCache — generic per-symbol ISR cache wrapper ([c09f938](https://github.com/y0ngha/siglens/commit/c09f938c5104a36afd081d2bf74b1e1405dde61b))
* **fear-greed:** static bars prefetch for ISR ([38c1b9f](https://github.com/y0ngha/siglens/commit/38c1b9f6e6202e2cb80fc1fddd6a216db260a4c4))
* **fundamental:** static-fy profile/metrics/ratios/... section fetches for ISR ([6f03ebe](https://github.com/y0ngha/siglens/commit/6f03ebe66fb56803e5a9235445330a57da869b65))
* **news:** static-fy news data + client analysis trigger + on-demand revalidateTag (remove headers() ISR blocker) ([39b0d7b](https://github.com/y0ngha/siglens/commit/39b0d7b79965c86913fea2aaf937f4462618751b))
* **options:** static hasOptions/snapshot for ISR ([11e512e](https://github.com/y0ngha/siglens/commit/11e512e2b7dcccb565bf984425543fb07dfcb5d7))
* **overall:** static peekOverall + SSR overall facts via Suspense fallback ([46515b2](https://github.com/y0ngha/siglens/commit/46515b2bb5b589b8eb6112dd99af11f09e6c0dba))

# [0.16.0](https://github.com/y0ngha/siglens/compare/v0.15.0...v0.16.0) (2026-06-01)


### Bug Fixes

* address PR [#543](https://github.com/y0ngha/siglens/issues/543) review — §17 hook order, §18 tf branch tests, FmpSearchOptions, URL-state doc, Suspense skeleton fallbacks ([b04aa0e](https://github.com/y0ngha/siglens/commit/b04aa0ef127aac2ed2e8f1413d85c40cc7cd56e4))
* address PR3 review round 1 — drop divider comments, cast guarantees, sync notes, pair check ([44f244b](https://github.com/y0ngha/siglens/commit/44f244b20091c2216b19eee55e8f457aa5722eba))
* **analysis:** harden analysis render path against partial responses ([0bdbf75](https://github.com/y0ngha/siglens/commit/0bdbf75c9b7688d5bc24f0958c075dc6f89849dc))
* drop serverExternalPackages('postgres') — broke E2E prerender of clientTest ([9cfb4ea](https://github.com/y0ngha/siglens/commit/9cfb4ea7d7b213e729cdab590ba78a7f6a82321a))
* **e2e:** add OAUTH_TOKEN_ENCRYPTION_KEY to .env.e2e so OAuth finalize succeeds in CI (no .env.local) ([545e3f8](https://github.com/y0ngha/siglens/commit/545e3f8e2200231b09d39c083adbafbb8c306de1))
* FileSkillsLoader dedupe by skill name ([5512049](https://github.com/y0ngha/siglens/commit/55120495ab81d95d04c4cc18eb0ab59f06638a24))
* PR [#543](https://github.com/y0ngha/siglens/issues/543) re-review — drop WHAT-comment, rename strict→throwOnInfraFailure, doc revalidate-literal rule ([2651e29](https://github.com/y0ngha/siglens/commit/2651e299b726306e29e7a9d48070a9bc24d4f4e7))
* PR [#543](https://github.com/y0ngha/siglens/issues/543) re-review (round 4) — extract useTimeframeFromUrl hook (§17), const skeleton count (§15) ([d4fb21d](https://github.com/y0ngha/siglens/commit/d4fb21db9d5a1a82a21d3219f33aeee0efcefe8b))
* PR [#543](https://github.com/y0ngha/siglens/issues/543) re-review (round 5) — drop WHAT-comment line on tfParam read (§15.3) ([ff5aaa6](https://github.com/y0ngha/siglens/commit/ff5aaa69ee0e36a0a9b73096e6467dae7a5f77ce))
* PR3 review round 2 — branch tests, script path, drop what-comments; docs: skills authoring guide ([9051996](https://github.com/y0ngha/siglens/commit/9051996cefa81a3964ba2d245190daf70d0d0f33))
* PR3 review round 3 — non-string-trigger test, declarative validateGating, correct YAML-coerce docs ([e9c96bc](https://github.com/y0ngha/siglens/commit/e9c96bc43f642f4b77ac2958e893db94ca180538))
* PR3 review round 4 — safe error handling, cast guarantees, exhaustiveness guards, branch tests (swept) ([4d983bc](https://github.com/y0ngha/siglens/commit/4d983bcaf48f99f9eeee5f0313b63e70d757e7c3))
* PR3 review round 5 — non-mutating sort, drop what-comment (swept) ([763d721](https://github.com/y0ngha/siglens/commit/763d7215b1334036b5ba4b999e71375a1d16662d))
* PR3 review round 6 — reciprocal sync comments, drop what-comment, document spread-sort (swept) ([f12ff20](https://github.com/y0ngha/siglens/commit/f12ff20b10dc7811518a9ff5394169d33deb6974))
* prettier formatting in validate-skills.test.ts ([a6c74e5](https://github.com/y0ngha/siglens/commit/a6c74e58febabf5578c640201ae76360ad1f7ee6))
* **scripts:** use spread+sort instead of toSorted (scripts lib lacks es2023) ([fec470b](https://github.com/y0ngha/siglens/commit/fec470be9dc00db0b80a101abf74caa29a3d284e))
* **symbol-page:** align bot-block test with [#530](https://github.com/y0ngha/siglens/issues/530) additive facts-layer behavior (stale [#529](https://github.com/y0ngha/siglens/issues/529) test) ([a9b3181](https://github.com/y0ngha/siglens/commit/a9b3181bcba210ea71a3dfdb31f2e10d76943cf5))


### Features

* 뉴스 종합 분석 기사 수 상한 ([d817eba](https://github.com/y0ngha/siglens/commit/d817ebac7b9a11f13046230d542f3df439d1db35))
* **chat:** Anthropic prompt caching for multi-turn chat ([56bae19](https://github.com/y0ngha/siglens/commit/56bae1916657b71422a6c05e89bed3e657fb058a))
* **ci:** skill frontmatter validation gate ([db6c7c0](https://github.com/y0ngha/siglens/commit/db6c7c00d60cc4d809f6517bdf8e04de3487113b))
* **dashboard:** add bearish signal badge labels ([7b3798b](https://github.com/y0ngha/siglens/commit/7b3798bb4138c630d2911e059b0a6b045783edd1))
* **e2e:** authed storageState (login setup project) + account project routing ([bb948c1](https://github.com/y0ngha/siglens/commit/bb948c11548710cbba6c17a3e0d354949d0ad6b6))
* **e2e:** fake OAuth adapter returns fixture profile under E2E_TEST ([f9348b1](https://github.com/y0ngha/siglens/commit/f9348b1f84a2555ce20dae0ffff8730edaba70f4))
* **e2e:** tier2 infra — auth secrets in .env.e2e + fake email dispatcher (code/token via Redis) ([5693c26](https://github.com/y0ngha/siglens/commit/5693c26b273a1d74b44b8dcb8b56d86ee91e7739))
* **fundamental:** populate peer PER/PSR from cached key-metrics ([183d2ff](https://github.com/y0ngha/siglens/commit/183d2ffdbc722fc725b06179402bdc922a93c3e4))
* popular tickers update ([44a376f](https://github.com/y0ngha/siglens/commit/44a376facce765df40722e01dbbc62853efbc0bf))
* **skill:** parse snake_case gating frontmatter, unify with core loader ([07ad7d1](https://github.com/y0ngha/siglens/commit/07ad7d11a8e994e99a9a2cc3337befa3ac22fabf))
* **skills:** add compressed indicator core + candle primer ([4979a97](https://github.com/y0ngha/siglens/commit/4979a97b61fe416f8f76f019003ad1f632dfbea7))
* **skills:** tag all skill frontmatter with gating blocks ([23cf938](https://github.com/y0ngha/siglens/commit/23cf9385c098a0a5f2849f2c0873ea2130b57fb8))


### Performance Improvements

* **bundle:** mark E2E-only postgres driver as serverExternalPackages ([a09d946](https://github.com/y0ngha/siglens/commit/a09d946fe0e99e08cefcfb26ce77709357f7418b))
* **vercel:** cut Fast Origin/Data Transfer — bot block, page+OG ISR, FMP 404 safety ([b3c220d](https://github.com/y0ngha/siglens/commit/b3c220dc134d6df01db8bda18b00edbacf158c83))

# [0.15.0](https://github.com/y0ngha/siglens/compare/v0.14.2...v0.15.0) (2026-05-30)


### Bug Fixes

* address PR [#516](https://github.com/y0ngha/siglens/issues/516) review — test import order, magic number, empty-news coverage, earnings no-store ([f6759bb](https://github.com/y0ngha/siglens/commit/f6759bba36268b010657b23c2d93d1a51dec70a2))
* address PR [#516](https://github.com/y0ngha/siglens/issues/516) round 2 — drift-trap literal, WHY comment, revalidate-passing tests ([02111a2](https://github.com/y0ngha/siglens/commit/02111a2af098b30f3df9c9ef0c639319063f5652))
* address PR [#517](https://github.com/y0ngha/siglens/issues/517) review (immutability, dedup interfaces, JSDoc, UTC daily bars, test coverage) ([86062af](https://github.com/y0ngha/siglens/commit/86062afc9ba05d522dffc83f5afae51079bd9910))
* address PR [#517](https://github.com/y0ngha/siglens/issues/517) round-2 review (getMarketSummaryAction test + provider dedup + 429 assertion) ([57ca9c5](https://github.com/y0ngha/siglens/commit/57ca9c5c30ec92357b7eb0a95e0ba2c9f488c15c))
* address PR [#517](https://github.com/y0ngha/siglens/issues/517) round-3 review (MS_PER_SECOND, dividers, getQuote/getBars test coverage, ownership comment) ([c4bca96](https://github.com/y0ngha/siglens/commit/c4bca96b96f154e08142cb742daa1c9a387c060a))
* bump siglens-core to 0.13.0; address PR [#516](https://github.com/y0ngha/siglens/issues/516) round 3 (FmpGetOptions type, symmetric test default) ([be5b99e](https://github.com/y0ngha/siglens/commit/be5b99e58fb2f704b3838621186f4cc03a27c513))
* **e2e:** address PR [#531](https://github.com/y0ngha/siglens/issues/531) review — config-level lint override, [@e2e](https://github.com/e2e) alias, unit tests, comments, CI token ([e56c9a6](https://github.com/y0ngha/siglens/commit/e56c9a6009fceca7102c736b7ece7f39ca3ef297))
* **e2e:** address PR [#532](https://github.com/y0ngha/siglens/issues/532) review — barrel import, unit tests, try-catch, DRY helpers, stub→shared/api + require-gate ([e0a78d2](https://github.com/y0ngha/siglens/commit/e0a78d2f021d9090f40fb4f1bd6e559ec74addd6))
* **e2e:** CI GitHub Packages auth + async waitForPostgres (PR [#531](https://github.com/y0ngha/siglens/issues/531) review) ([05e4106](https://github.com/y0ngha/siglens/commit/05e41068296a3d55eff4774fe1225f52ea5acc90))
* **e2e:** migrate+seed before CI build; seed active terms so /privacy,/terms prerender ([bff1d83](https://github.com/y0ngha/siglens/commit/bff1d833d0d9b9e80294921b799850801b8460ce))
* **e2e:** pin readonly Upstash token so .env.local prod token can't leak into cache reads ([3f4b74d](https://github.com/y0ngha/siglens/commit/3f4b74d9db62bf8975858dff44bd56fe86c50b34))
* **e2e:** PR [#532](https://github.com/y0ngha/siglens/issues/532) review round 2 — E2E blocks into try-catch, toReversed, named fixture type ([5b99089](https://github.com/y0ngha/siglens/commit/5b990891c6f0e4208cc3868a28aa0926d4b22613))
* **e2e:** PR [#532](https://github.com/y0ngha/siglens/issues/532) round 3 — hermetic ticker autocomplete + factory/fake unit tests + NewsClientPort + comment fix ([0be857d](https://github.com/y0ngha/siglens/commit/0be857d945c435d347874c69751a32b6f623f8ce))
* **e2e:** PR [#532](https://github.com/y0ngha/siglens/issues/532) round 4 — break NewsClientPort import cycle, normalize fake symbol, cast comment ([159d198](https://github.com/y0ngha/siglens/commit/159d1986ce0d3f3390ff51101b7090d2bfcad497))
* keep server-only getAuthDatabaseClient off the client graph (drop from session barrel) ([fbaee94](https://github.com/y0ngha/siglens/commit/fbaee9402db0795dfc7fe60d97602e289f0f9423))
* move poll constants out of 'use server' file to satisfy Next.js export rule ([be9e58d](https://github.com/y0ngha/siglens/commit/be9e58d55ccb2b932abec199c4d6273fc02a82f2))
* remove variant-URL noindex, rely on canonical ([82b3212](https://github.com/y0ngha/siglens/commit/82b32122647f324cc251566d8cecae1cd9e029ec))
* **seo:** 봇 차단 시 SSR 사실 층 유지(BotBlockedNotice를 additive로) ([880131d](https://github.com/y0ngha/siglens/commit/880131d36d3764ecd1246de702c23c1e198e5e24))
* **seo:** 중복 apple-touch-icon 메타데이터 제거 ([9697f12](https://github.com/y0ngha/siglens/commit/9697f122a41af8f24dd2c78c2f90cfc0cf35822a))
* **seo:** 차트 페이지 sr-only heading 위계 역전 수정 ([f912b4a](https://github.com/y0ngha/siglens/commit/f912b4aa01d4deaa7f5e55982a268f2dbff707ec))
* **seo:** address PR [#528](https://github.com/y0ngha/siglens/issues/528) review (section headings, JSDoc accuracy, test mock order) ([48ba568](https://github.com/y0ngha/siglens/commit/48ba5681a37622f90758adc655c0aec461f0e275))
* **seo:** address PR [#528](https://github.com/y0ngha/siglens/issues/528) round 2 review (chart sr-only heading, comment cleanup) ([c550609](https://github.com/y0ngha/siglens/commit/c550609f3000537393c9aec0d756bab1ed056195))
* **seo:** PR [#530](https://github.com/y0ngha/siglens/issues/530) 리뷰 반영 — 봇 안내 has-narrative 분기에도 additive, 테스트 매처·복원 보강 ([ce0e8c3](https://github.com/y0ngha/siglens/commit/ce0e8c3f99582d6100547b03bd000407f986ef01))
* **ssr:** use model constant in test assertions; log peek failures before MISS degrade (PR [#527](https://github.com/y0ngha/siglens/issues/527) review) ([4e28867](https://github.com/y0ngha/siglens/commit/4e28867978197fae3f8c7759be043ad8cb60ab8c))
* **symbol-page:** address PR [#526](https://github.com/y0ngha/siglens/issues/526) review (window shadow, import/first, hook order, test coverage, cleanups) ([da344ce](https://github.com/y0ngha/siglens/commit/da344ceea510bb94e62ccff882d9bcdc53bdead9))
* **symbol-page:** address PR [#526](https://github.com/y0ngha/siglens/issues/526) round-2 review (RSI level constants, findLast, boundary/zero-guard tests, comment) ([65dfb5d](https://github.com/y0ngha/siglens/commit/65dfb5dc10e4c94a2dc28eaf426528618a41aa69))
* **symbol-page:** address PR [#526](https://github.com/y0ngha/siglens/issues/526) round-3 review (merge core imports, RSI level constants in test, useId) ([69ebe11](https://github.com/y0ngha/siglens/commit/69ebe1153b5e8e425ee4d3dca6c5b44a91dfb4b7))
* treat legacy non-envelope cache entries as misses in getOrSetCache (PR [#524](https://github.com/y0ngha/siglens/issues/524) review) ([2158cb3](https://github.com/y0ngha/siglens/commit/2158cb35c428fc1ef9f675c32989f8743912bcc5))
* typecheck 오류 수정 ([14aed89](https://github.com/y0ngha/siglens/commit/14aed8964f07562c3cdc8220b715cc3ee02852b1))


### Features

* add bars Redis cache (cross-request, session-aware TTL) ([73147f0](https://github.com/y0ngha/siglens/commit/73147f00dabcaf89756181d348403ec5bb9dedbb))
* add FmpMarketProvider implementing core MarketDataProvider over fmpGet ([fa91b5c](https://github.com/y0ngha/siglens/commit/fa91b5cabcb03bd5b6b2e8e6b7c8096a90ee48a4))
* add getMarketDataProvider single construction point ([60df45b](https://github.com/y0ngha/siglens/commit/60df45b32bc0775fe1b67c011e21ef60124fbcea))
* add per-symbol news refresh Redis flag (10min TTL) ([684d514](https://github.com/y0ngha/siglens/commit/684d5148318b756b679fb553c4b4e3e95403fee7))
* add shared Upstash Redis client (getRedisClient + getRedisReaderWriter) ([c2b3763](https://github.com/y0ngha/siglens/commit/c2b3763f74d798a111c7f1210b2be5fed0cd4406))
* add SymbolPageHeading visible h1 component ([85c42cf](https://github.com/y0ngha/siglens/commit/85c42cf648b7112fa5bb30709ea2938d11e9e697))
* cache dashboard market summary to cut bot-driven FMP quote cost ([94c1597](https://github.com/y0ngha/siglens/commit/94c159756b9e07c351ea0066af30bb3f961242de))
* cache FMP fundamental fetches via Next Data Cache (1h revalidate) ([babe17f](https://github.com/y0ngha/siglens/commit/babe17fbd38f37d964c641cfb43e28fd9c90cd56))
* **chat-message:** add isFallbackAnalysis predicate for SSR slot rule ([aa35df1](https://github.com/y0ngha/siglens/commit/aa35df1d0fc84cfd81990e0ad8000fd2f161d27c))
* **e2e:** analysis fixtures + shared E2E cached-result stub ([696bac4](https://github.com/y0ngha/siglens/commit/696bac49578e5730d4c17466c9108ed96d1c26f4))
* **e2e:** fake chat callAiProvider under E2E_TEST ([720d9d7](https://github.com/y0ngha/siglens/commit/720d9d7503dc8e61705f8b7f5ccb6a8af5287302))
* **e2e:** fake FMP fundamental/news + Yahoo options providers under E2E_TEST (hermetic) ([05bee66](https://github.com/y0ngha/siglens/commit/05bee66b513e455aa56c6c7cb2730d59e50287be))
* **e2e:** fixture-backed FakeMarketProvider behind E2E_TEST ([d69a0cc](https://github.com/y0ngha/siglens/commit/d69a0cc3942aeb7583bf31606f1dc78f68c00a88))
* **e2e:** global setup runs migrate + seed ([0094c2a](https://github.com/y0ngha/siglens/commit/0094c2a96a537e122cd0d270c33841efba02fa92))
* **e2e:** migrate + minimal AAPL ticker seed ([5f0ae0c](https://github.com/y0ngha/siglens/commit/5f0ae0c3de3db7232c011a0c42723f80bd8fdecd))
* **e2e:** network guard fixture + clock helper ([3676826](https://github.com/y0ngha/siglens/commit/367682610b2d5a7d740803ec6a5e89434408fb2d))
* **e2e:** postgres-js DatabaseClient swap behind E2E_TEST ([223796b](https://github.com/y0ngha/siglens/commit/223796b9e693ac67d8025bd896ed96d20a72b199))
* **e2e:** short-circuit analysis submit actions to cached fixture under E2E_TEST ([55c0cb4](https://github.com/y0ngha/siglens/commit/55c0cb450b9a83af5b3efa8d8a8afe1e7faa24af))
* skip news FMP fetch + DB upsert for recently-fetched bot crawls ([a4a9dab](https://github.com/y0ngha/siglens/commit/a4a9daba7cbc4c92bfd59bf6d88e1268d8335d9e))
* **ssr:** seed cached chart analysis into SymbolPage (Phase B) ([9975a3c](https://github.com/y0ngha/siglens/commit/9975a3c631f80e4a046ce2c4f1943f0898ba38c7))
* **ssr:** seed cached overall analysis into OverallPage (Phase C) ([a9dcd58](https://github.com/y0ngha/siglens/commit/a9dcd58e164f61d01ca732be504a040e09a3ffaa))
* surface visible h1 across 6 symbol routes ([a82619a](https://github.com/y0ngha/siglens/commit/a82619a84f104a260a9247e1e4eb4b00b5282a52))
* **symbol-page:** add buildTechnicalFacts deterministic extractor ([cf19995](https://github.com/y0ngha/siglens/commit/cf1999551333448ccabc27c88378891dffefd250))
* **symbol-page:** add TechnicalFactsSummary SSR facts component ([68389fd](https://github.com/y0ngha/siglens/commit/68389fd8e95dfab726d83981f25c7b9db2c82da4))
* **symbol-page:** render TechnicalFactsSummary in analysis slot when no AI narrative ([5f49008](https://github.com/y0ngha/siglens/commit/5f4900816a4ae2a413dcd31b85aba0d135aa2abb))


### Performance Improvements

* cache fundamental + analyst-grade data in Redis across regions ([d16cf82](https://github.com/y0ngha/siglens/commit/d16cf8243256e8e10ef6a0111dc67bccae1381d1))
* **seo:** og-image.png 재압축 (-56%) ([721d6c5](https://github.com/y0ngha/siglens/commit/721d6c5c673d8a8ee12182b95ba54cf7112df88d)), closes [#0f172a](https://github.com/y0ngha/siglens/issues/0f172a)

## [0.14.2](https://github.com/y0ngha/siglens/compare/v0.14.1...v0.14.2) (2026-05-28)


### Bug Fixes

* 종목 차트 페이지에서 AI 분석이 길어도 차트 높이 고정 ([e6dca37](https://github.com/y0ngha/siglens/commit/e6dca373776661ea918a649430aa0c79333d547a))
* PR [#515](https://github.com/y0ngha/siglens/issues/515) 리뷰 코멘트 반영 (매직넘버 상수화, 주석 WHAT-라벨 제거, scrollbar-none 일반 클래스 전환 + stylelint 정리) ([3ede2ba](https://github.com/y0ngha/siglens/commit/3ede2ba895875ca752bce142f99a98707457de00))

## [0.14.1](https://github.com/y0ngha/siglens/compare/v0.14.0...v0.14.1) (2026-05-27)


### Bug Fixes

* cnq 시장에서 제외 ([c8b1771](https://github.com/y0ngha/siglens/commit/c8b1771f3066db5d0a1025b9dfc6ee6a0be2797a))

# [0.14.0](https://github.com/y0ngha/siglens/compare/v0.13.4...v0.14.0) (2026-05-27)


### Features

* 메인 브랜딩 변경 ([1a90564](https://github.com/y0ngha/siglens/commit/1a90564485eba50e8648d4bffdf96f9eab75d24d))
* 메인 브랜딩중 subtitle 변경 ([5654dd8](https://github.com/y0ngha/siglens/commit/5654dd8e289e27762289859a67eb9fbc2778b36f))

## [0.13.4](https://github.com/y0ngha/siglens/compare/v0.13.3...v0.13.4) (2026-05-27)


### Features

* SSR Server Action enabled 게이트 추가 ([4e81161](https://github.com/y0ngha/siglens/commit/4e8116186afafc45535d24f4f52aa20d35086b24))

## [0.13.3](https://github.com/y0ngha/siglens/compare/v0.13.2...v0.13.3) (2026-05-26)


### Bug Fixes

* 리뷰 피드백 반영 (배럴 import 통일, 접근성 개선, JSDoc 정리) ([ee7c86a](https://github.com/y0ngha/siglens/commit/ee7c86afb66b09d9913f588afbd250a4a45180cf))
* Fear-Greed SSR 오류 및 FMP 429 재시도 로직 추가 ([c457c72](https://github.com/y0ngha/siglens/commit/c457c720cc69f910bb96cdf1810824e977bed8d9))
* FMP shared API 상대 경로 → 절대 경로 alias로 통일 ([029a87b](https://github.com/y0ngha/siglens/commit/029a87b26472428d411fa78955a52ec2f7189057))
* PR [#513](https://github.com/y0ngha/siglens/issues/513) 리뷰 코멘트 반영 (push→spread, 테스트 단언, 한글 에러 메시지) ([9343c42](https://github.com/y0ngha/siglens/commit/9343c42f3edb6882040d2909b519a673d8d8855c))

## [0.13.2](https://github.com/y0ngha/siglens/compare/v0.13.1...v0.13.2) (2026-05-26)


### Bug Fixes

* QUERY_KEYS 호출부에서 ticker → symbol로 통일 (upper()가 내부 정규화) ([c0aee75](https://github.com/y0ngha/siglens/commit/c0aee755974198139e986f3ee57cbc6e33545c24))


### Features

* queryKey symbol을 toUpperCase()로 정규화하여 대소문자 캐시 미스 방지 ([c01ec12](https://github.com/y0ngha/siglens/commit/c01ec122f0a9ccd0cb8091fa17045203ccef6fde))

## [0.13.1](https://github.com/y0ngha/siglens/compare/v0.13.0...v0.13.1) (2026-05-26)


### Bug Fixes

* Next.js 16 Turbopack 빌드 오류 수정 ([9f1c3ab](https://github.com/y0ngha/siglens/commit/9f1c3abba32798cdda88a777c98313b566601b97))

# [0.13.0](https://github.com/y0ngha/siglens/compare/v0.12.9...v0.13.0) (2026-05-26)


### Bug Fixes

* add WHY comment for stubEnv falsy equivalence (Claude Q1) ([85fc90a](https://github.com/y0ngha/siglens/commit/85fc90a50e33acf70e8ddc8a7bf8c17ff92d7c83))
* address Gemini review feedback from PRs [#494](https://github.com/y0ngha/siglens/issues/494)-[#507](https://github.com/y0ngha/siglens/issues/507) ([47fa08e](https://github.com/y0ngha/siglens/commit/47fa08e7579787ad504feb5685befde979756e7f))
* address PR [#493](https://github.com/y0ngha/siglens/issues/493) review — thresholds, eslint-disable, vi globals, scripts, coverage dedup ([15b0594](https://github.com/y0ngha/siglens/commit/15b0594089ec611ad5dd5246b9f406863b8f53c1))
* address PR [#493](https://github.com/y0ngha/siglens/issues/493) suggestions — comment accuracy, esModule flag, dead ref ([eb461a9](https://github.com/y0ngha/siglens/commit/eb461a9e8b3ba2695e71bd8679cd344e7d09b53e))
* address PR [#494](https://github.com/y0ngha/siglens/issues/494) review — B1 test title, S1-S3 suggestions ([2a8b4c8](https://github.com/y0ngha/siglens/commit/2a8b4c89dca621270e4ba44693ab6e2f52113c1e))
* address PR [#495](https://github.com/y0ngha/siglens/issues/495) review — eslint-disable, duplicate test, WHAT comments ([24b5372](https://github.com/y0ngha/siglens/commit/24b5372c618d391eb62e3bafcbe65b11c1583945))
* address PR [#496](https://github.com/y0ngha/siglens/issues/496) review — source import for re-export, WHAT comments, test title ([7bfa50f](https://github.com/y0ngha/siglens/commit/7bfa50fb417dbc207e5c70def1a98f6d3b9ad7b3))
* address PR [#497](https://github.com/y0ngha/siglens/issues/497) review — import order, WHAT comments, magic number ([d2688ea](https://github.com/y0ngha/siglens/commit/d2688ea085bc7c1968ae3cf2367c27bddfe6a1a7))
* address PR [#498](https://github.com/y0ngha/siglens/issues/498) review — B1 unused import, B2 event constant, S1-S4 dedup/keys ([af18dd3](https://github.com/y0ngha/siglens/commit/af18dd367d62e14407a81f24a106de21919a490c))
* address PR [#502](https://github.com/y0ngha/siglens/issues/502) review — import order, beforeAll scope, test isolation ([52ac8d8](https://github.com/y0ngha/siglens/commit/52ac8d8e7f560d3f7433e86deb0a428d7403e5c5))
* address PR [#503](https://github.com/y0ngha/siglens/issues/503) review — duplicate mock, test titles, type casts ([86ce23f](https://github.com/y0ngha/siglens/commit/86ce23f06a888600fb6091e61035055ea7ee473f))
* address PR [#504](https://github.com/y0ngha/siglens/issues/504) review — mock paths, constant export, fake timers, boundary values ([e8e7cd8](https://github.com/y0ngha/siglens/commit/e8e7cd86d0bff193bf7ef72fe7ed271dda6e7968))
* address PR [#506](https://github.com/y0ngha/siglens/issues/506) review — real components, tautological tests, shared mocks ([445029a](https://github.com/y0ngha/siglens/commit/445029ae70878962c3d8c0b2b319a82abae34660))
* address PR [#508](https://github.com/y0ngha/siglens/issues/508) review — stubEnv, describe labels, exports, return types ([3ac6e86](https://github.com/y0ngha/siglens/commit/3ac6e86e1757d2a0326ed077c9aff1c82aab7a70))
* address PR [#509](https://github.com/y0ngha/siglens/issues/509) review — spy cleanup, clipboard restore, focus assertions ([f064690](https://github.com/y0ngha/siglens/commit/f0646902fa8560412796fab724a8bb480be3548e))
* address PR [#509](https://github.com/y0ngha/siglens/issues/509) review — spy cleanup, clipboard restore, focus assertions, isChatMessage utils extraction ([bff4de8](https://github.com/y0ngha/siglens/commit/bff4de8da28cfc4a1611d41c96b122dc08092d80))
* address PR review — spy assertions, return types, dedup ([c3c5b85](https://github.com/y0ngha/siglens/commit/c3c5b85af451e3cd9da78f1e8d51a43d8298923b))
* format + lint cleanup — unused imports, empty interface suppression ([f303962](https://github.com/y0ngha/siglens/commit/f303962075e575847a9e4b0d98569291f23773d2))
* format + toHaveBeenCalledOnce type fix ([6974cff](https://github.com/y0ngha/siglens/commit/6974cffd199700376fcee2d5eb6f22c2981cf29c))
* popular tickers 오류 수정 ([e8c307e](https://github.com/y0ngha/siglens/commit/e8c307ede530a28e8058c779febaf224cdfa6f46))
* remove redundant pattern tests per review S1-S4 (MISTAKES.md §Tests.6) ([4f35121](https://github.com/y0ngha/siglens/commit/4f35121deedc16e665819ebef2da237abe5f7066))
* remove WHAT comment in useCopyToClipboard test (S3) ([958e72a](https://github.com/y0ngha/siglens/commit/958e72a65ee33cfe01d1b549a879e459b2ffd30a))
* resolve no-empty-object-type via eslint config for .d.ts files ([5650a25](https://github.com/y0ngha/siglens/commit/5650a25d7206fc794a1fb7f9778a99f265c5733a))
* **sitemap:** import LONGTAIL_ENTRIES_PER_TICKER in test, fix inaccurate JSDoc ([e0aaba6](https://github.com/y0ngha/siglens/commit/e0aaba6c8e0be5ea146081fcfe88c267d9a78901))
* **test:** complete Vitest migration — vi.hoisted, importActual, constructor mocks, jsdom env ([3a42507](https://github.com/y0ngha/siglens/commit/3a42507d2abdfcbb0b3c92d62ccfb53fe936276f))
* **test:** replace `as any` with proper type casts in useChartSync tests ([90b7b86](https://github.com/y0ngha/siglens/commit/90b7b8665e213c198986c31bdf423d5d6175341b))
* **ticker:** expand US_EXCHANGES to include CBOE, OTC, PNK, CNQ ([1545607](https://github.com/y0ngha/siglens/commit/154560717d4b08ce8d16f4c50375ef9853ee0feb))
* vitest 4 poolOptions migration and restore console filtering ([81f4d33](https://github.com/y0ngha/siglens/commit/81f4d33625c3f95e179853cf393975f0b9906f9b))


### Features

* **sitemap:** add buildLongTailEntries with 5-route expansion ([697ef86](https://github.com/y0ngha/siglens/commit/697ef86d2869cf95e0b3d56339acc25d5b440cd0))
* **sitemap:** add LONGTAIL_ENTRIES_PER_TICKER constant ([dbd4af1](https://github.com/y0ngha/siglens/commit/dbd4af1594356a4aa6663e8c28160c2225e9da17))
* **sitemap:** expand longtail route to 5 entries per ticker ([d2b119a](https://github.com/y0ngha/siglens/commit/d2b119a9869f807485b44cc12244ac89f1e6c303))
* **sitemap:** update index pagination for 5x longtail entries ([5b3c386](https://github.com/y0ngha/siglens/commit/5b3c386e6ec84723eb94aee27c9eabe965625310))


### Performance Improvements

* enable experimental fsModuleCache for faster warm reruns ([aae3c6d](https://github.com/y0ngha/siglens/commit/aae3c6def102101dd3d33b18a4441d723d0123cd))
* switch vitest pool to vmThreads for faster test execution ([be3a4ca](https://github.com/y0ngha/siglens/commit/be3a4ca0148194299981163fdcc3c756824dee9e))


### Reverts

* Revert "refactor(tests): replace barrel imports with deep imports in 16 test files" ([2971447](https://github.com/y0ngha/siglens/commit/29714478e6aed0261bb1448fe7036e80a423533b))
* Revert "Merge pull request #508 from y0ngha/docs/vitest-final" ([2a61cbc](https://github.com/y0ngha/siglens/commit/2a61cbceaa9d42450a73698a6be6af028b7fae3e)), closes [#508](https://github.com/y0ngha/siglens/issues/508)

## [0.12.9](https://github.com/y0ngha/siglens/compare/v0.12.8...v0.12.9) (2026-05-24)


### Bug Fixes

* 봇 트래픽 시 news/market 페이지 LLM 비용 차단 ([4b8b298](https://github.com/y0ngha/siglens/commit/4b8b2984c0f180d63665ad909254d1d7116beae1))
* getMarketSummary error handling and BotBlockedNotice refactoring ([9d6bd80](https://github.com/y0ngha/siglens/commit/9d6bd803b9585cdb1b96ea0a496466320625e3ac))

## [0.12.8](https://github.com/y0ngha/siglens/compare/v0.12.7...v0.12.8) (2026-05-23)


### Reverts

* Revert "design: cls, cc 교정" ([fa6a815](https://github.com/y0ngha/siglens/commit/fa6a815474d34975b32e69f98b47514d4dda07c9))

## [0.12.7](https://github.com/y0ngha/siglens/compare/v0.12.6...v0.12.7) (2026-05-23)

## [0.12.6](https://github.com/y0ngha/siglens/compare/v0.12.5...v0.12.6) (2026-05-23)


### Performance Improvements

* **audit:** lcp-discovery + color-contrast + tree-shake landing chunk (PR-G) ([2296d84](https://github.com/y0ngha/siglens/commit/2296d841ff0d8830b69f7580d1d1ee974d211138))

## [0.12.5](https://github.com/y0ngha/siglens/compare/v0.12.4...v0.12.5) (2026-05-23)

## [0.12.4](https://github.com/y0ngha/siglens/compare/v0.12.3...v0.12.4) (2026-05-23)

## [0.12.3](https://github.com/y0ngha/siglens/compare/v0.12.2...v0.12.3) (2026-05-23)

## [0.12.2](https://github.com/y0ngha/siglens/compare/v0.12.1...v0.12.2) (2026-05-23)

## [0.12.1](https://github.com/y0ngha/siglens/compare/v0.12.0...v0.12.1) (2026-05-23)


### Bug Fixes

* a11y/SEO 빠른 개선 + 아이콘 최적화 ([35887e2](https://github.com/y0ngha/siglens/commit/35887e2d31f72434a5bd8088a0fcbfb848155ca2))
* **review:** PR [#457](https://github.com/y0ngha/siglens/issues/457) bot 리뷰 반영 — 버전 정렬·browserslist·analyze 스크립트·WHAT 코멘트 정리 ([6865bf1](https://github.com/y0ngha/siglens/commit/6865bf11e761aa618012cce8bf22ccaa87a5424d))
* **review:** PR [#458](https://github.com/y0ngha/siglens/issues/458) bot 리뷰 반영 — ✕ 통일·WHAT 주석 정리 ([8df50a7](https://github.com/y0ngha/siglens/commit/8df50a77cfdc058cab8a8a243cdf7d0607c2fe82))
* **review:** PR [#459](https://github.com/y0ngha/siglens/issues/459) JSDoc 정확성 — Suspense flash 의미 명확화 ([46ebef4](https://github.com/y0ngha/siglens/commit/46ebef422fafd17a33a14c848ff323cde8eeebc3))
* **review:** PR [#461](https://github.com/y0ngha/siglens/issues/461) bot 리뷰 반영 ([ad54704](https://github.com/y0ngha/siglens/commit/ad54704962ce79d57252a9fe8c6f99a16136486f))
* route handlers prerender connection 및 incompatible config 제거 ([4079ef2](https://github.com/y0ngha/siglens/commit/4079ef202fe87e42b082af3e5d6bdb1c70d7ed45))
* Suspense fallback null 명시적 설정 (페이지 내부 skeleton 패턴 중복 방지) ([89f6bd6](https://github.com/y0ngha/siglens/commit/89f6bd659b1949e8b179f094deb06d16ae4d5f31))


### Performance Improvements

* **font:** Pretendard 2.0MB → 467KB 서브셋으로 LCP 개선 ([c11d5e8](https://github.com/y0ngha/siglens/commit/c11d5e817879de6e58826bd4ac8123f36483991d))
* **infra:** browserslist + bundle-analyzer 인프라 추가 ([86c2af6](https://github.com/y0ngha/siglens/commit/86c2af6dde0b259271eef520388a793827111531))
* **landing:** ?q= proxy 이동 + revalidate=3600 (PR-C Wave 2) ([345b2dd](https://github.com/y0ngha/siglens/commit/345b2dd32a600951f448b65688aade059a7b0704))

# [0.12.0](https://github.com/y0ngha/siglens/compare/v0.11.16...v0.12.0) (2026-05-23)


### Bug Fixes

* 리뷰 코멘트 반영 (Round 2, 3) - aside→div 시맨틱, session 단위 테스트, lib→domain 이동 ([6878d8e](https://github.com/y0ngha/siglens/commit/6878d8edb0700b946653bf3b57ef3cd57e3cbb2d))
* 리뷰 코멘트 반영 (Round 2) - 훅 순서 정렬, CSS 커스텀 프로퍼티 추가, ARIA 패턴 적용, 뷰포트 경계 처리, 캐싱 최적화 ([c3956d0](https://github.com/y0ngha/siglens/commit/c3956d0518e1a492f95cdf31b3d3424e96d85407))
* 리뷰 코멘트 반영 (Round 4) - 핸들러 위치 조정, TOOLTIP_MIN_WIDTH_PX 단일 진실 원천, 주석 정규화 ([c2acac5](https://github.com/y0ngha/siglens/commit/c2acac5447249ccbab7fe86ad0f02ed9fe00c9dd))
* 리뷰 코멘트 반영 (Round 4) - 훅 순서 정정 및 미사용 export 제거 ([c9f6a5c](https://github.com/y0ngha/siglens/commit/c9f6a5c4045cd86e5db75b8fd514937419a25375))
* 리뷰 코멘트 반영 (Round 5) - 선택적 주석 제거, 맵 생성 선언형으로 변경, 테스트 이름 정확화 ([1eff5a3](https://github.com/y0ngha/siglens/commit/1eff5a33be63686c4a0737e04cdd1bf937f34e5c))
* 선택적 주석 정정, ?? 패턴 정확화, computeTooltipPos util 분리 + 테스트 추가 ([d4f3b21](https://github.com/y0ngha/siglens/commit/d4f3b21275c291b14846b6aa4d9a69570e55099d))
* 옵션 심볼 병렬 조회 및 UI 개선 (리뷰 코멘트 라운드 4 반영) ([916ab94](https://github.com/y0ngha/siglens/commit/916ab94bfc6c749f243f4a8a11b00e76fc1ffd62))
* 옵션 차트 라벨 오프셋 공유 유틸리티 추출 및 폰트 크기 일관성 개선 (리뷰 Round 2-4 반영) ([0769c04](https://github.com/y0ngha/siglens/commit/0769c042804f48112608b63f9e4b9ca6c656a7bf))
* 옵션 차트 및 로딩 UI 리뷰 코멘트 반영 ([8c23c60](https://github.com/y0ngha/siglens/commit/8c23c60adecfe426f66e2d1c6de11a410f7f0bb1)), closes [#441](https://github.com/y0ngha/siglens/issues/441)
* **ai:** explicit return type + test coverage for toGeminiContents ([33a3154](https://github.com/y0ngha/siglens/commit/33a3154374593b8d100eac97c7c05e3e920b2e2a)), closes [#451](https://github.com/y0ngha/siglens/issues/451)
* **analysis:** address PR [#445](https://github.com/y0ngha/siglens/issues/445) review — 'use client', domain purity, hydration, drift, test constants ([07dc9ce](https://github.com/y0ngha/siglens/commit/07dc9ce56887e0ed474a6aa94b27bb10745f5372))
* **analysis:** address PR [#445](https://github.com/y0ngha/siglens/issues/445) round 2 — useEffectEvent, aria-describedby, threshold policy comment ([ee4681e](https://github.com/y0ngha/siglens/commit/ee4681e6a055e9e364147606555c88639fc45380))
* **analysis:** address PR [#445](https://github.com/y0ngha/siglens/issues/445) round 3 — Hook order, time a11y, userEvent migration, threshold boundary tests ([c4bee05](https://github.com/y0ngha/siglens/commit/c4bee051e39f737ed569ff1ea123861250c409e1))
* **analysis:** improve StaleAnalysisBanner a11y and cooldown click guard ([1fc5ab8](https://github.com/y0ngha/siglens/commit/1fc5ab896557f565b15c01902bc9559696496493))
* **analysis:** suppress stale banner during loading and document render-based staleness ([761c28d](https://github.com/y0ngha/siglens/commit/761c28d0146bede48c1d21044cb52bc0b279a472))
* **deps:** bundle siglens-core 0.10.1 tarball to resolve portal dep ([39b4c31](https://github.com/y0ngha/siglens/commit/39b4c319b3a0f9a2fc339289c9a519c0dd31476c))
* **news:** PR [#450](https://github.com/y0ngha/siglens/issues/450) round 2 — useNewsAnalysis에 enabled 게이트 추가 (cards 준비 전 submit → no_news 영구 캐시 회귀 방어) ([fdd41ea](https://github.com/y0ngha/siglens/commit/fdd41eaeb4b21ceb66ea29ecdec724cf5d28c37e))
* OpenInterestChart 훅 순서 재정정, TooltipPosition 인터페이스 추출, computeTooltipPos 모듈 레벨 함수화, WAI-ARIA 항상 마운트 ([ba02dee](https://github.com/y0ngha/siglens/commit/ba02dee15fb9f7c76190892fddea5a7117553363))
* **options:** adapt to siglens-core R12 number|null type widening ([1dafe66](https://github.com/y0ngha/siglens/commit/1dafe66e7f3d35afc92cda63684d4b075956ddf3)), closes [#86](https://github.com/y0ngha/siglens/issues/86)
* **options:** apply latest review — coverage gaps + reduce refactors ([333ca1c](https://github.com/y0ngha/siglens/commit/333ca1c28d8de32d3276b9af1627397c62214e53))
* **options:** apply PPR connection() pattern from PR [#438](https://github.com/y0ngha/siglens/issues/438) CLAUDE.md rule ([7a4b3b8](https://github.com/y0ngha/siglens/commit/7a4b3b8656546dc22ad69b1879484ed64c80f685))
* **options:** apply R15 review — narrowing guard, parallel metadata fetch, tooltips placement ([dcb20c9](https://github.com/y0ngha/siglens/commit/dcb20c9b3c9c88b38667a36ba194dcfe645194a8))
* **options:** apply R16 review — hook order, repeated-JSX patterns, dead disabled ([a1e6eca](https://github.com/y0ngha/siglens/commit/a1e6eca3bbb97bdd0a4d89e50a9ab406b484d5b9))
* **options:** apply R17 review — skeleton extract, useMemo wrap, queryKey placement ([2bb4ec4](https://github.com/y0ngha/siglens/commit/2bb4ec4dd7d42c4613fcb67063edeefba02406a9))
* **options:** apply R18 + 53-file hook/immutability audit ([8c20c72](https://github.com/y0ngha/siglens/commit/8c20c724a43d461831478a96986bc74c79a85804))
* **options:** apply R19 + R19a + cross-file pattern audit ([e5b49d5](https://github.com/y0ngha/siglens/commit/e5b49d5260fc21f15d6dc8281b9e6ec7ecd548c5))
* **options:** apply R20 + cross-file audit pass ([38d5c04](https://github.com/y0ngha/siglens/commit/38d5c04de4774b67c661a484075914e7774597e8))
* **options:** apply R21 — MINUTES_PER_HOUR drift trap + JSDoc count ([ac222f0](https://github.com/y0ngha/siglens/commit/ac222f08b734ed196e1ca6285373ad07e117b6ef))
* **options:** apply round 10 review — sitemap mutation, chart memoization, layer hygiene ([520732d](https://github.com/y0ngha/siglens/commit/520732dce0d02939a70af4473ff50b605b203c64))
* **options:** apply round 11 review — hook order, infra tests, layer cleanup ([8e38846](https://github.com/y0ngha/siglens/commit/8e38846f569a8f963d77d237a78fa8e84102f71a))
* **options:** apply round 12 review + comprehensive audit pass ([70b197b](https://github.com/y0ngha/siglens/commit/70b197b7fea1e4430fda27ac23edacce0dab9f37))
* **options:** apply round 13 audit — unfixed historical findings ([f27114a](https://github.com/y0ngha/siglens/commit/f27114a5e76e429763d6d84614f02203689b1470))
* **options:** drop section role="status" override + unnecessary 'use client' ([4d77555](https://github.com/y0ngha/siglens/commit/4d77555b3dc1864f2bf5ff5235bf132ce31ded45))
* **options:** drop unused symbol props + replace local MS_PER_DAY + .toSorted + remove unused useOptionsChain ([c480ef1](https://github.com/y0ngha/siglens/commit/c480ef15a6aabb72057efff3e0fd42f5c7db703d)), closes [#434](https://github.com/y0ngha/siglens/issues/434) [#11](https://github.com/y0ngha/siglens/issues/11)
* **options:** include expirationDate in useOptionsAnalysis query key ([bbe19d8](https://github.com/y0ngha/siglens/commit/bbe19d8d749942c0504f05f2d5d845049b6653d8))
* **options:** infra-imports moved to a hook + Server Actions try/catch (PR [#434](https://github.com/y0ngha/siglens/issues/434) batch 3) ([a691b45](https://github.com/y0ngha/siglens/commit/a691b4551447b0e5adcda501d461f36c89ccc3b0))
* **options:** nested <main> 회귀 제거 + oiStale 하이드레이션 가드 + underlyingPrice=0 폴백 reject ([93b08c8](https://github.com/y0ngha/siglens/commit/93b08c801b9c273ebb477945dc690d8916c9c373))
* **options:** PR [#446](https://github.com/y0ngha/siglens/issues/446) round 1 — §15 drift trap, sibling empty-state 일관성, gap-1 no-op, calls+puts boundary 테스트 ([61867b6](https://github.com/y0ngha/siglens/commit/61867b6378bd95ffa03b91e2be82e0dfb2416e33))
* **options:** PR [#446](https://github.com/y0ngha/siglens/issues/446) round 2 — marketHoursDisplay를 lib/options로 이동 + 빈 상태 WHAT 주석 제거 ([c5787da](https://github.com/y0ngha/siglens/commit/c5787da0e07bf5c6ce3e5afd032085dff32cb257))
* **options:** PR [#446](https://github.com/y0ngha/siglens/issues/446) round 3 — totalCount 상수 추출 + every() short-circuit + 빈 상태 분기 사유 코멘트 ([519f2df](https://github.com/y0ngha/siglens/commit/519f2df6a4ff9442176651be097ef40d18c2f12a))
* **options:** PR [#448](https://github.com/y0ngha/siglens/issues/448) round 1 — EDT_OFFSET_HOURS/METRIC_PLACEHOLDER 공유 상수 + KstWindowInfo named type + grid 레이아웃 복원 + sub-percent boundary 테스트 ([35a4683](https://github.com/y0ngha/siglens/commit/35a46830a45773ffd2440a14e6ddf34e55cf3963))
* **options:** PR [#448](https://github.com/y0ngha/siglens/issues/448) round 2 — 테스트가 METRIC_PLACEHOLDER 상수를 import + optionsTooltips 'use client' 일관성 ([d014071](https://github.com/y0ngha/siglens/commit/d014071b1fbc613fe9029573638e50e0b7938892))
* **options:** PR [#448](https://github.com/y0ngha/siglens/issues/448) round 3 — 상수 파일 상단 이동 + PERCENT_DISPLAY_FLOOR export로 테스트가 상수에서 derive ([f731319](https://github.com/y0ngha/siglens/commit/f7313197b7e740f6e5266d4407b6a8d99290c2ce))
* **options:** ratio-based OI stale 검사 + 차트 grid 배치 + Vol 툴팁 분할 ([c7c87e9](https://github.com/y0ngha/siglens/commit/c7c87e9adee8aa2cc4bb3f2de5bde68d87884e89))
* **options:** resolve PR [#434](https://github.com/y0ngha/siglens/issues/434) review round 5 — 3 Blocker + 1 Suggestion ([578d222](https://github.com/y0ngha/siglens/commit/578d2220468ad40d524f3c64658c43f70100f6e5))
* **options:** resolve PR [#434](https://github.com/y0ngha/siglens/issues/434) review round 6 — 4 Blocker + 3 Suggestion ([95e92af](https://github.com/y0ngha/siglens/commit/95e92af79ce5ca5310c4c462e93e71e12d53da39))
* **options:** resolve PR [#434](https://github.com/y0ngha/siglens/issues/434) round-3 review — 8 Blocker + 5 Suggestion ([53779ab](https://github.com/y0ngha/siglens/commit/53779ab9167fea3e0bbaf22baad20b2c818fc604)), closes [#2](https://github.com/y0ngha/siglens/issues/2) [#3](https://github.com/y0ngha/siglens/issues/3) [#4](https://github.com/y0ngha/siglens/issues/4) [#5](https://github.com/y0ngha/siglens/issues/5) [#6](https://github.com/y0ngha/siglens/issues/6) [#7](https://github.com/y0ngha/siglens/issues/7) [#8](https://github.com/y0ngha/siglens/issues/8) [#1](https://github.com/y0ngha/siglens/issues/1)
* **options:** resolve PR [#434](https://github.com/y0ngha/siglens/issues/434) round-4 review — 6 Blocker + 3 Suggestion ([aeeca4b](https://github.com/y0ngha/siglens/commit/aeeca4b8f9d82043c81720088a6354011d7e5ed5)), closes [#2](https://github.com/y0ngha/siglens/issues/2) [#3](https://github.com/y0ngha/siglens/issues/3) [#4](https://github.com/y0ngha/siglens/issues/4) [#5](https://github.com/y0ngha/siglens/issues/5) [#6](https://github.com/y0ngha/siglens/issues/6) [#1](https://github.com/y0ngha/siglens/issues/1)
* **options:** semantic tokens + extract chain helper + drop noise (PR [#434](https://github.com/y0ngha/siglens/issues/434) batch 2) ([835f722](https://github.com/y0ngha/siglens/commit/835f7223bfad28ffc3dd535f66b3220695118a2c)), closes [#11](https://github.com/y0ngha/siglens/issues/11)
* **options:** stale OI 시나리오 EM DASH 일원화 + 툴팁/배너 DST-aware 안내 ([8a11cbf](https://github.com/y0ngha/siglens/commit/8a11cbff967ac7c2e6665fbed17bf2790ae63fad))
* **options:** TZ-safe ET resolution in adapter + cacheLife (PR [#434](https://github.com/y0ngha/siglens/issues/434) feedback) ([a6ca4d9](https://github.com/y0ngha/siglens/commit/a6ca4d962ddc6ca686d8b410d1bd86970370159e))
* **overall:** apply claude-code-review feedback — 'use client', fetch failure test, dedup assertion ([2306baf](https://github.com/y0ngha/siglens/commit/2306bafa7c999148e832c46d285735e7c126d538))
* **overall:** hoist jest.mock above imports per import/first rule ([b8def13](https://github.com/y0ngha/siglens/commit/b8def13df51db9caac235b4a0f1f2ae80127c8c8))
* **overall:** use ui-warning semantic token + cn() + MarkdownText for OptionsSummary/ReanalyzeButton ([8addb56](https://github.com/y0ngha/siglens/commit/8addb56f07e9df24e4b60dc62f1c898c8bc32fa7))
* PR [#434](https://github.com/y0ngha/siglens/issues/434) 팔로우업 - 옵션 신호 제거 및 Yahoo 어댑터 개선 ([5ef961e](https://github.com/y0ngha/siglens/commit/5ef961e03a227311d7cae334fb9bb4a1c4d2f812))
* **review:** claude bot + Gemini 리뷰 피드백 반영 — SQLSTATE 중복/regex, 훅 순서, totalTimeoutMs 적용 ([7337c40](https://github.com/y0ngha/siglens/commit/7337c40e7142c5c70e45553de6653dccfbe7c2e9))
* **review:** claude bot round 2 — 훅 순서 재배치, backoffBudgetMs 명칭, 승수 단순화 ([8d81102](https://github.com/y0ngha/siglens/commit/8d8110228f53635c985f78494e86eaf5736f13a0))
* **review:** claude bot round 3 polish — messageLooksTransient 단순화, spy try/finally, JSDoc 정밀화, useEffectEvent canonical 위치 ([be8e0b4](https://github.com/y0ngha/siglens/commit/be8e0b4f5e18a567e5d1e9dc85686bdb1ce5c1d2))
* **seo:** critical/high — 인증 페이지 canonical, options EmptyState 일관성, 6 페이지 sr-only RSC dump ([0b9dedd](https://github.com/y0ngha/siglens/commit/0b9deddf6057447ea1a9e002eddfe2c19da83ef3))
* **seo:** htmlLimitedBots를 전체 UA로 강제 (Yeti/카카오 streaming metadata 우회) ([da86857](https://github.com/y0ngha/siglens/commit/da86857dee6b7c2a20d22b58d39cfae678a18381))
* **seo:** PR [#453](https://github.com/y0ngha/siglens/issues/453) round 3 — claude-review 5개 finding 반영 ([e81c33c](https://github.com/y0ngha/siglens/commit/e81c33c26915e653fba28805a33dc2b2f6812e20))
* **seo:** PR [#453](https://github.com/y0ngha/siglens/issues/453) round 4 — TTL 상수 export + 주석 WHAT 제거 ([e2fc336](https://github.com/y0ngha/siglens/commit/e2fc336b56e89bfe6b47d21e5788a78248492ff3))
* sitemap force dynamic 처리 및 lastModified, changeFrequency 변경 ([841667f](https://github.com/y0ngha/siglens/commit/841667fcb652754fa8a6f008c363419389ab1c5b))
* SVG title 대신 React 떠있는 툴팁으로 OI 차트 호버 개선 ([69780c9](https://github.com/y0ngha/siglens/commit/69780c99c7cb407646612a247bb0f4440db04f20))
* **test:** jsdom env에 TextDecoder/TextEncoder 폴리필 추가 ([80b4f30](https://github.com/y0ngha/siglens/commit/80b4f30d9b20cec860f2157a547cf0246638fb27)), closes [#449](https://github.com/y0ngha/siglens/issues/449)
* useAnalysis ref-during-render ESLint violations ([03c5ff0](https://github.com/y0ngha/siglens/commit/03c5ff02f8a4edfd01e1d480b9487974c8795222))


### Features

* 옵션 페이지 Strike별 Volume 차트 추가 및 공유 utility 추출 ([e8ab24f](https://github.com/y0ngha/siglens/commit/e8ab24f88fe3f22f16800ee10c0dafe9c169dda4))
* 옵션 OI 공백 시간대 감지 배너 + Call/Put 의미 안내 + DST 안전 정규장 검사 ([ee90053](https://github.com/y0ngha/siglens/commit/ee90053acbbb8e3c5974ea6aef67c4c7af3f20ca))
* **analysis:** add StaleAnalysisBanner component ([fdb057a](https://github.com/y0ngha/siglens/commit/fdb057a1e39ead6b3b42bba015866dbaedbfce2a))
* **analysis:** add timeframe-aware stale threshold helper ([00e95e1](https://github.com/y0ngha/siglens/commit/00e95e17721b3516fe59fb3ab41356d343d91772))
* **analysis:** show analyzedAt timestamp in AnalysisPanel header ([7cff4f9](https://github.com/y0ngha/siglens/commit/7cff4f916c163ae0b7f17706d22e28623da54d0c))
* **analysis:** show stale banner when analysis exceeds timeframe-aware threshold ([0690dab](https://github.com/y0ngha/siglens/commit/0690dabdcdd0240decd67f70d920d6e55fbdeca9))
* announce delete-account suspense fallback to screen readers (role=status aria-live) ([0198890](https://github.com/y0ngha/siglens/commit/0198890d23b975a8fa8556170be4b7068ae9b164))
* **db:** PR [#449](https://github.com/y0ngha/siglens/issues/449) round 1 — withRetry → infrastructure/utils + proportional jitter + jest.mock 호이스트 + Pick 제거 ([eab6f50](https://github.com/y0ngha/siglens/commit/eab6f505b262d5ab077da3cdb490c93d645f2e3b))
* **db:** PR [#449](https://github.com/y0ngha/siglens/issues/449) round 2 — isNeonTransientError 캐스트 제거 + newsRepository jest.mock 호이스트 + 5개 repo retry wire-up 테스트 ([d468ff7](https://github.com/y0ngha/siglens/commit/d468ff7711bf2d8798d786d47459edaee6aefa1c)), closes [#issuecomment-4518994127](https://github.com/y0ngha/siglens/issues/issuecomment-4518994127) [#issuecomment-4519282114](https://github.com/y0ngha/siglens/issues/issuecomment-4519282114)
* **db:** PR [#449](https://github.com/y0ngha/siglens/issues/449) round 3 — jest.setup cast guarantee 코멘트 + makeNeonError intersection 캐스트 제거 ([f4d573a](https://github.com/y0ngha/siglens/commit/f4d573adb0438c5910bac29e384dc90e96d531a7))
* **db:** withRetry + Neon transient error retry를 모든 upsert 경로에 적용 ([b37060b](https://github.com/y0ngha/siglens/commit/b37060b53734404436ddef4f0db00ee1d8855e83))
* **db:** withRetry 9개 DB write 경로 확장 + transient error 개선 + budget 옵션 ([70e6a5a](https://github.com/y0ngha/siglens/commit/70e6a5a60f462d0314e5268d3ce8cbada0e3616b))
* **lib:** formatAnalyzedAt KST 표기 변환 + const ternary 리팩터 ([4aa9001](https://github.com/y0ngha/siglens/commit/4aa9001924e1fa0c3651110c9d09663312077bf2))
* **options:** add '옵션' tab to SymbolTabs navigation ([bc3a453](https://github.com/y0ngha/siglens/commit/bc3a4538036e801ab563b59e3e04cf6b1728947c))
* **options:** add /[symbol]/options RSC page + loading + opengraph + page-client/empty-state stubs ([eeb984d](https://github.com/y0ngha/siglens/commit/eeb984df949b3fc0ba587e0b246e4f29145702ec))
* **options:** add buildSymbolOptionsSeoContent ([8e111e3](https://github.com/y0ngha/siglens/commit/8e111e3a922a2f659d4c3196e703b7ea4f46b2b4))
* **options:** add cacheLife profiles (market-open/closed/weekend) and cache tag helpers ([6f5cac2](https://github.com/y0ngha/siglens/commit/6f5cac25428e542bd1a7de16bc865d35e99f6c25))
* **options:** add chart page OptionsSignalCards (ATM IV · P/C · Max Pain) ([37db080](https://github.com/y0ngha/siglens/commit/37db0804bd34e31c784ad63f1c6ddfdbf5b7fcd6))
* **options:** add data layer with 'use cache' + cacheLife profiles ([4ee576d](https://github.com/y0ngha/siglens/commit/4ee576d85735fe3aa828c6efd817ee5d562fadc9))
* **options:** add ExpirationSelector + AI analysis skeleton/error fallbacks ([9e9847d](https://github.com/y0ngha/siglens/commit/9e9847d62c425ea3235c7e36f7d2ee343b442a29))
* **options:** add OptionsAiAnalysis (summary + per-expiration commentary + signals) ([20210e3](https://github.com/y0ngha/siglens/commit/20210e3fc00b4c7be5500824ebc2d32b48397ad0))
* **options:** add OptionsChainTable (collapsible, mobile horizontal scroll, a11y headers) ([66934ad](https://github.com/y0ngha/siglens/commit/66934adb5f2c22086151533673ef1c88a9d1648a))
* **options:** add OptionsMetricsRow (4 cards) + OpenInterestChart (SVG, a11y) ([2d19c2b](https://github.com/y0ngha/siglens/commit/2d19c2bd1460444dee2ce08808957c528fd420e6))
* **options:** add React Query hooks + Server Actions for options analysis ([cfc4a7f](https://github.com/y0ngha/siglens/commit/cfc4a7fbb142c1d016c13555490225117e641a09))
* **options:** add YahooOptionsAdapter (OptionsDataProvider via yahoo-finance2) ([30d95f5](https://github.com/y0ngha/siglens/commit/30d95f5cd6d6dda7ef58f01eb94f86c773f6a05a))
* **options:** fetchOptionsSnapshot Upstash 크로스요청 캐시 + market-aware TTL + 옵션 병렬화 ([61bb91a](https://github.com/y0ngha/siglens/commit/61bb91adae01c1ab085c092309b6f1ed2c8268f2))
* **options:** include /{ticker}/options in sitemap ([a5dab18](https://github.com/y0ngha/siglens/commit/a5dab1837f641e752ce943fe9cc22a0400037255))
* **options:** wire OptionsPageClient + add options to CrossLinkCards (Phase 7.2 inlined) ([1f1f804](https://github.com/y0ngha/siglens/commit/1f1f804f7964b0691cb346f837016c63b3a1123d))
* **overall:** add OptionsSummary + ReanalyzeButton to OverallContent (4-axis layout) ([c0ff6f5](https://github.com/y0ngha/siglens/commit/c0ff6f5e61ed14cf73f2c87de8b2ba64673c89d8))
* **overall:** add OptionsSummary section with stale badge + empty branch ([8094415](https://github.com/y0ngha/siglens/commit/80944154b20ca13f4e3adf1558c3dacd09073eab))
* **overall:** fetch options snapshot + stale check + force in server action ([3d407da](https://github.com/y0ngha/siglens/commit/3d407da5e7e9385f5e1e84350631973192814f4b))
* **overall:** polling/cancel/force for options axis in useOverallAnalysis ([0a285cc](https://github.com/y0ngha/siglens/commit/0a285cc7ca3d5bd7f110ba7837380d5f5c3d86e3))
* SEO follow-up audit (h1, OG, sitemap, classify, Pretendard) ([1980dd9](https://github.com/y0ngha/siglens/commit/1980dd9bf80eb68bf0e2b7eb79a231848866083f))
* sitemap index split + round-2 review suggestions ([2f85f10](https://github.com/y0ngha/siglens/commit/2f85f10ba15ef3041bb964f1f57bd03c49dea6c9))
* Vercel Analytics 적용 ([320aa7c](https://github.com/y0ngha/siglens/commit/320aa7ccd7b8d3022a4378f05770f458b867d9a8))

## [0.11.16](https://github.com/y0ngha/siglens/compare/v0.11.15...v0.11.16) (2026-05-21)


### Bug Fixes

* PR [#440](https://github.com/y0ngha/siglens/issues/440) Round 3 review 반영 — type alias 중복 제거 + 이슈 [#439](https://github.com/y0ngha/siglens/issues/439) 명시 ([b9f3952](https://github.com/y0ngha/siglens/commit/b9f3952d852802d8b3e70dbf3840e308b04e9925))


### Performance Improvements

* react.cache로 동일 요청 내 fundamental/news 페치 dedup 복원 ([429f8bd](https://github.com/y0ngha/siglens/commit/429f8bd91e81143964df63d3eb1e633663cabb0f))


### Reverts

* ppr 오류 개선 시도 (commit 6ad891ff) ([87ab934](https://github.com/y0ngha/siglens/commit/87ab93420a16435141e1411840b11f9071e65e19))

## [0.11.15](https://github.com/y0ngha/siglens/compare/v0.11.14...v0.11.15) (2026-05-21)


### Bug Fixes

* ppr 오류 개선 시도 ([6ad891f](https://github.com/y0ngha/siglens/commit/6ad891ff4d1642adc6cc2d7dcb10051b6e21c849))

## [0.11.14](https://github.com/y0ngha/siglens/compare/v0.11.13...v0.11.14) (2026-05-21)


### Bug Fixes

* **seo:** apply connection() to generateMetadata in params-only [symbol] routes + document rule ([102aad3](https://github.com/y0ngha/siglens/commit/102aad3d6033b76ee7f5df767595a827d8c555ba)), closes [#438](https://github.com/y0ngha/siglens/issues/438)
* **seo:** force dynamic metadata via connection() in 3 [symbol] routes + login og:url ([8579707](https://github.com/y0ngha/siglens/commit/8579707b90d74a6147debc47592cc69c23896814))

## [0.11.13](https://github.com/y0ngha/siglens/compare/v0.11.12...v0.11.13) (2026-05-21)


### Bug Fixes

* **seo:** canonical URL placeholder + ticker case normalization ([f8de751](https://github.com/y0ngha/siglens/commit/f8de751c69384ac4b9fe5f4c637c3fbe3b8f9617))

## [0.11.12](https://github.com/y0ngha/siglens/compare/v0.11.11...v0.11.12) (2026-05-19)


### Bug Fixes

* FinancialHealthCard 전부 null 케이스 빈 상태 UI 처리 ([397f100](https://github.com/y0ngha/siglens/commit/397f10046410aeefa37c137a70024a683582c6ec))
* fundamental Section wrapper null 분기 제거 및 descriptionSlot Suspense 항상 렌더 ([b28ad7d](https://github.com/y0ngha/siglens/commit/b28ad7d44812b742ef7e1c7a8115a6ff3798bb92))
* FutureDirectionCard 전부 null 케이스 빈 상태 UI 처리 ([13e4ca5](https://github.com/y0ngha/siglens/commit/13e4ca51b22a9c0ed291c2432a3beec8f1355367))
* GrowthChart growth null 케이스 빈 상태 UI 처리 ([78eb8b8](https://github.com/y0ngha/siglens/commit/78eb8b8ed2836dce5c00f3a83b412b892aa04262))
* PeersTable 빈 배열 케이스 빈 상태 UI 처리 ([50438c6](https://github.com/y0ngha/siglens/commit/50438c65a66ff93c0fcd1c3f144ff68c3977f564))
* ProfileCard profile null 케이스 빈 상태 UI 처리 ([f912238](https://github.com/y0ngha/siglens/commit/f912238471b797b09b6f8889d8cee1d8d7232730))
* ProfitabilityCard ratios null 케이스 빈 상태 UI 처리 ([12da0a4](https://github.com/y0ngha/siglens/commit/12da0a435c7a139346988d072a955fc83c6dbfc7))
* ValuationCard metrics null 케이스 빈 상태 UI 처리 ([372ee40](https://github.com/y0ngha/siglens/commit/372ee40c8ad70c993d91fc7a61859118c42b0716))

## [0.11.11](https://github.com/y0ngha/siglens/compare/v0.11.10...v0.11.11) (2026-05-11)

## [0.11.10](https://github.com/y0ngha/siglens/compare/v0.11.9...v0.11.10) (2026-05-11)


### Bug Fixes

* 분석 진행시 초기 모델 불러올 때 오류로 표현되는 부분 수정 ([b4c6bf7](https://github.com/y0ngha/siglens/commit/b4c6bf7b1114f049c294dec90dd57f00c3f0ecee))

## [0.11.9](https://github.com/y0ngha/siglens/compare/v0.11.8...v0.11.9) (2026-05-11)


### Bug Fixes

* address PR [#433](https://github.com/y0ngha/siglens/issues/433) round-2 review (exceptions folder, skipEnqueueIfMiss assertions, label cleanup) ([08b6505](https://github.com/y0ngha/siglens/commit/08b65053e8caeb707e9ddc315f754c469dd90990))
* connection 오류 및 JSON 오류 수정 ([ef97ba4](https://github.com/y0ngha/siglens/commit/ef97ba43283abdd78f60e2f71d0dfff012d7b0b1))


### Features

* Add BotBlockedNotice fallback component ([ef98a2e](https://github.com/y0ngha/siglens/commit/ef98a2e81e5092441a19ac9802f95580887d60fe))
* Add isBot utility and bump siglens-core to 0.10.0 ([e445174](https://github.com/y0ngha/siglens/commit/e4451745c0f363e02478f6ccb5b7b8cc4e5b06a8))
* Gate chart analysis Server Action against bot traffic ([02f5c90](https://github.com/y0ngha/siglens/commit/02f5c90f91f73f78cc33f1c78ff868bf24f4d9e3))
* Gate fundamental analysis Server Action against bot traffic ([d5dd2a0](https://github.com/y0ngha/siglens/commit/d5dd2a0e131993a85dfba414fe0b3da85269600c))
* Gate news analysis Server Action against bot traffic ([cbfea68](https://github.com/y0ngha/siglens/commit/cbfea6818fe6a1bae49e9c7e1ca8c7880cee1893))
* Gate overall analysis Server Action against bot traffic ([19d657f](https://github.com/y0ngha/siglens/commit/19d657fc264a7b6303b59840a6378e05ac7f26f6))

## [0.11.8](https://github.com/y0ngha/siglens/compare/v0.11.7...v0.11.8) (2026-05-10)

## [0.11.7](https://github.com/y0ngha/siglens/compare/v0.11.6...v0.11.7) (2026-05-10)


### Bug Fixes

* sitemap.xml 라우팅 우선순위 문제 해결 ([499a402](https://github.com/y0ngha/siglens/commit/499a402a7c05146146a6eb4c4a8dca99b0a65c52))

## [0.11.6](https://github.com/y0ngha/siglens/compare/v0.11.5...v0.11.6) (2026-05-10)


### Bug Fixes

* sitemap 인덱스 자동 생성 안 되는 문제 수정 ([1a5d8d9](https://github.com/y0ngha/siglens/commit/1a5d8d9c30490f0fd32d026a9d85501db59b9bf4))

## [0.11.5](https://github.com/y0ngha/siglens/compare/v0.11.4...v0.11.5) (2026-05-10)


### Bug Fixes

* 어닝 캘린더 갖고올 때 오류 수정 ([6981dd3](https://github.com/y0ngha/siglens/commit/6981dd3a40b8449c42fd0ddf4fbbbbc786d0ffaf))
* tailwind 수정 ([813d3c4](https://github.com/y0ngha/siglens/commit/813d3c436c6bd80b34220976b7077687b41e95ca))


### Features

* 어닝 리포트 비교 데이터 연동 ([7f3db02](https://github.com/y0ngha/siglens/commit/7f3db024b74a4e62d74ab373b499d7095a27be3a))

## [0.11.4](https://github.com/y0ngha/siglens/compare/v0.11.3...v0.11.4) (2026-05-10)


### Bug Fixes

* 신뢰도 툴팁 z-index, 스피너 CSS, 번역 캐시, 뉴스 해시 충돌 4건 버그 수정 ([824ed83](https://github.com/y0ngha/siglens/commit/824ed83c447b5d9cc782e06c2405937cf3b5da66))


### Features

* AI 분석 뉴스 30일로 다시 변경 ([b703be2](https://github.com/y0ngha/siglens/commit/b703be22e76024aef648402ecb6166b309bf013b))

## [0.11.3](https://github.com/y0ngha/siglens/compare/v0.11.2...v0.11.3) (2026-05-08)


### Bug Fixes

* 뉴스 종합 분석 다시 진행 안하던 버그 수정 ([fcbe289](https://github.com/y0ngha/siglens/commit/fcbe289dd045156ce8bd4c33080492a50006f9ea))

## [0.11.2](https://github.com/y0ngha/siglens/compare/v0.11.1...v0.11.2) (2026-05-08)


### Bug Fixes

* 예외 로깅 추가 및 getCurrentUser try-catch 내부로 이동 ([8879173](https://github.com/y0ngha/siglens/commit/887917324a35e8b3492aedd9218e11b1f19fbb78))
* 훅 선언 순서 수정 및 작업 취소 API 검증 강화 ([8f1f0d1](https://github.com/y0ngha/siglens/commit/8f1f0d103ad98f69a2c8c8c4c0260690c591e44c))
* address PR [#430](https://github.com/y0ngha/siglens/issues/430) review (5 blockers + 2 suggestions) ([a99539c](https://github.com/y0ngha/siglens/commit/a99539c9c52529c128ae843b0b52fd13261548d1))
* address PR [#432](https://github.com/y0ngha/siglens/issues/432) review — extract usePageHideCancel, move types to domain ([33dd06f](https://github.com/y0ngha/siglens/commit/33dd06f929298224b8c10f6708a71ae0617e47d4))
* apply PR review feedback on cancel-job-on-page-unload ([abd6cb6](https://github.com/y0ngha/siglens/commit/abd6cb600773de06c2ea4169cf4e7d9e1815cfd8))
* cancel analysis jobs on page unload via pagehide + sendBeacon ([52a7d75](https://github.com/y0ngha/siglens/commit/52a7d758a3535fef51fc5ec634059afc455159ff))
* handle AnalysisGateBlockedResult in 3 consumer hooks + comment cleanup ([dbb99f4](https://github.com/y0ngha/siglens/commit/dbb99f41fabfe4c17f1cafc5c3105530a5e36046))
* handle key_error status in 3 consumer hooks ([82eae67](https://github.com/y0ngha/siglens/commit/82eae67210d088ac4a469678a227e902dba93e35))
* round 5 review (B1 test, S1-S4 cleanup, Q1 optimization) ([bbe7622](https://github.com/y0ngha/siglens/commit/bbe76222784737e2e666cca9d01bb224f7143b14))
* round 6 review (B1 cast comment, B2 import dedup, S1 domain types, S2 redundant comment) ([4733bb0](https://github.com/y0ngha/siglens/commit/4733bb00cb2f0caecae32ce495fc2d6470311917))
* round 7 review (B1 cast safety, B2-B5 import dedup, suggestion re-export cleanup) ([c1758d9](https://github.com/y0ngha/siglens/commit/c1758d937d3b0ccda7e5cf5713713abf6c9a86dd))


### Features

* extract shared tier+BYOK gate helper ([09c2bd8](https://github.com/y0ngha/siglens/commit/09c2bd8a78acf697180f5197b63ba6225178ef2b))
* **fundamental:** tier + BYOK forwarding to siglens-core ([56a0d48](https://github.com/y0ngha/siglens/commit/56a0d481c8c56e63c8811946faf123d6e89a0af1))
* **news:** tier + BYOK forwarding to siglens-core ([90014ca](https://github.com/y0ngha/siglens/commit/90014ca2c509d5b53f083f77cba0c41bf32f3dd9))
* **overall:** tier + BYOK forwarding to siglens-core ([60400e7](https://github.com/y0ngha/siglens/commit/60400e7f8693a8f02d37f133cccd4de2981fc163))


### Reverts

* Revert "refactor: delegate isFreeChatModel to siglens-core isFreeModel" ([8ac6b36](https://github.com/y0ngha/siglens/commit/8ac6b36fa3e73d187a9855b6fbb3ce35acfb2c5a))

## [0.11.1](https://github.com/y0ngha/siglens/compare/v0.11.0...v0.11.1) (2026-05-08)

# [0.11.0](https://github.com/y0ngha/siglens/compare/v0.10.2...v0.11.0) (2026-05-08)


### Bug Fixes

* 공포탐욕지수 페이지 챗봇 컨텍스트 미발행 오류 ([5ab2057](https://github.com/y0ngha/siglens/commit/5ab2057a8ce8305e240a22924557bc91e8a7da38))
* 리뷰 코멘트 반영 — 타입 중복 제거, 죽은 코드 정리 ([eda2afa](https://github.com/y0ngha/siglens/commit/eda2afab50f6bf203225f650b3ac336c8e7d4b54))
* 모달 제대로 안나오는 이슈 수정 ([d69d39d](https://github.com/y0ngha/siglens/commit/d69d39d5ed426a43c38d7128e157d8e129ac8c09))
* 모델 게이트 통합 + 모바일 바텀시트 클릭·z-index·헤더 수정 ([e0682c0](https://github.com/y0ngha/siglens/commit/e0682c0af479d866935a21ec6a95a4ba011e4965))
* 모바일 기기에서 챗봇 입력 상자 작동 불가 수정 ([5edfd08](https://github.com/y0ngha/siglens/commit/5edfd08250d86515db0470a600b93492112f101e))
* 모바일 환경 플로팅 버튼 버그 수정 ([d522ef3](https://github.com/y0ngha/siglens/commit/d522ef384b0f37e8dbb7ea892836f396a40429f5))
* 문의하기 완료 후 내용 개행 처리 ([afab200](https://github.com/y0ngha/siglens/commit/afab200b5fa706775959086f0015298032557b65))
* 비밀번호 검증 로직 도메인층 분리 및 UI 수정 ([311d1c2](https://github.com/y0ngha/siglens/commit/311d1c2c93582b8e7d7cc34aaec3d94541dfe8a2))
* 비밀번호 재설정 동일 비밀번호 오류 처리 개선 ([0cbf8e8](https://github.com/y0ngha/siglens/commit/0cbf8e8b3c8a966a9e5b9d57e8712436c87f481a))
* 비밀번호 재설정 토큰 검증 순서 및 TOCTOU 취약점 수정 ([44ce015](https://github.com/y0ngha/siglens/commit/44ce015832e3b2b8653c372b464b53ec5e586a88))
* 비밀번호 초기화 폼에서 입력값 오류 시 유효성 검사 상태 초기화 ([2d4d5b5](https://github.com/y0ngha/siglens/commit/2d4d5b5d5657ee3bcd50971d0aac1bfeea8817a8))
* 빌드 오류 해결 ([f32cc71](https://github.com/y0ngha/siglens/commit/f32cc71891d534c8171a4c41674f989d1d87db7f))
* 섹터 성과 API 호출 정리 ([182851a](https://github.com/y0ngha/siglens/commit/182851ad6b77c667137335bfbb2b46dbcc9fd37b))
* 소셜 로그인 OAuth 콜백 에러 처리 및 테스트 추가 ([43926d1](https://github.com/y0ngha/siglens/commit/43926d176d395efbd85b24626492c52941dcdb82))
* 연락처 폼 에러 메시지 처리 개선 ([25c3cd9](https://github.com/y0ngha/siglens/commit/25c3cd971fd754a5d43da0609b3bd820dd4f56bb))
* 이메일/비밀번호 trim 처리 일관성 및 LoginUserErrorCode 타입 정확화 ([022c4a9](https://github.com/y0ngha/siglens/commit/022c4a969d5a8731a53dd6b3a923ba6bfea2d5e9))
* 장식용 체크마크에 aria-hidden 추가 ([69d000a](https://github.com/y0ngha/siglens/commit/69d000aabfec353663d1b49787399b2fa4ff650f))
* 종합 분석 진행시 계속해서 AI 분석 요청 날리는 버그 수정 ([5adb891](https://github.com/y0ngha/siglens/commit/5adb8912791caf2f3bbcfbdcbea6488092d27a7d))
* 채팅 패널 열 때 저장된 값 사용 안하는 버그 수정 ([53c5219](https://github.com/y0ngha/siglens/commit/53c5219577f21553ac93549ac5b926275a41614f))
* 채팅/분석 API 키 라우팅 수정 및 채팅 말풍선 너비 개선 ([58e81e6](https://github.com/y0ngha/siglens/commit/58e81e60903c7ec8d0cf95be30e523b8d75fb939))
* 코드 리뷰 피드백 반영 - 타입 및 구조 개선 ([5009556](https://github.com/y0ngha/siglens/commit/50095560a47f9b0c976e32cae61d1f05c09b7479))
* 타입 오류 해결 ([35f3223](https://github.com/y0ngha/siglens/commit/35f322390d8ffbf14366b429faf0c17912bbc7a1))
* 펀더멘털 + 종합에서 사용되는 API 오류 수정 ([cf1e1c2](https://github.com/y0ngha/siglens/commit/cf1e1c28340683249088d381d8c1c391a71588ca))
* 프로필 카드 slot으로 변경 및 useChat 버그 수정 ([905e540](https://github.com/y0ngha/siglens/commit/905e54073978679baa21b0e17e81d1a58fb73553))
* 헤더 인증 상태 깜박임 원천 제거 (two-level Suspense) ([df4c095](https://github.com/y0ngha/siglens/commit/df4c095ad56687949614188f15a782ef2a91b1c0))
* 헤더 인증 상태 깜빡임 제거 ([677664b](https://github.com/y0ngha/siglens/commit/677664b447f4d982003eee8657c3dbbaae221ffc))
* 헤더 인증 상태 플래시 및 Navigation 블로킹 에러 해결 ([65f1c8e](https://github.com/y0ngha/siglens/commit/65f1c8e495dc81f6f5d81a09f16cb677f0d30654))
* 헤더 인증 상태 플래시 및 Navigation 블로킹 에러 해결 ([31c51b0](https://github.com/y0ngha/siglens/commit/31c51b0f04b72bbb41e7ae61929af11d2d7c8c16))
* 회원가입 폼 '표시 이름' 필드 제어 입력 구현 ([26b4544](https://github.com/y0ngha/siglens/commit/26b45446058a900468b4229705864f065dde7357))
* 회원가입 플로우 버그 수정 (이메일 검증 토큰 재시도 지원 및 비밀번호 상태 동기화) ([ac1e3cb](https://github.com/y0ngha/siglens/commit/ac1e3cb6a64dacbc7cd2b472a8172ac4e2bd95a9))
* 훅 선언 순서 수정 및 WHAT 주석 제거 ([ab1a9e5](https://github.com/y0ngha/siglens/commit/ab1a9e51fd28ed20d3a5559229b51cbae78e9b64))
* abort error는 console에 안찍도록 수정 ([f1045a5](https://github.com/y0ngha/siglens/commit/f1045a5575bdc6cfae3731d19a95471b90004ebe))
* address PR [#411](https://github.com/y0ngha/siglens/issues/411) review comments ([013bf50](https://github.com/y0ngha/siglens/commit/013bf502b2765ce4d3bc8cd746d9581f49117d0e))
* address PR [#411](https://github.com/y0ngha/siglens/issues/411) round 2 review comments ([105277f](https://github.com/y0ngha/siglens/commit/105277ff8269cce4b4c43e5ac7c90b1c45717009))
* address PR [#411](https://github.com/y0ngha/siglens/issues/411) round 3 review comments ([8ed5d18](https://github.com/y0ngha/siglens/commit/8ed5d1889d7d8424df8b32f2183a361276e206ef))
* address PR [#412](https://github.com/y0ngha/siglens/issues/412) review comments ([1844834](https://github.com/y0ngha/siglens/commit/184483494ff3ed2cdc3ef7c7f4f1b2f0eeac9e8b))
* address PR [#412](https://github.com/y0ngha/siglens/issues/412) round 2 review comments ([32c8091](https://github.com/y0ngha/siglens/commit/32c8091cb08dc2fd2b5b2f7bbd64ffb6cc89d4b4))
* address PR [#412](https://github.com/y0ngha/siglens/issues/412) round 3 review comments ([fc723c5](https://github.com/y0ngha/siglens/commit/fc723c506b37e0fe0f610a1b857e3c81f6568b95))
* address PR [#414](https://github.com/y0ngha/siglens/issues/414) review comments (round 1) ([c5ca6d9](https://github.com/y0ngha/siglens/commit/c5ca6d94f8fa03d7b4ee82af33dfc6345c294e88)), closes [#0](https://github.com/y0ngha/siglens/issues/0) [#4](https://github.com/y0ngha/siglens/issues/4)
* address PR [#414](https://github.com/y0ngha/siglens/issues/414) review comments (round 2) ([7502ec2](https://github.com/y0ngha/siglens/commit/7502ec209432a214ddbbfefac09d7bea7fa97cfa)), closes [#4](https://github.com/y0ngha/siglens/issues/4) [#15](https://github.com/y0ngha/siglens/issues/15)
* address PR [#414](https://github.com/y0ngha/siglens/issues/414) review comments (round 3) ([44df35f](https://github.com/y0ngha/siglens/commit/44df35f852c8ac2b140ee53aa211e060101f2c9f)), closes [#4](https://github.com/y0ngha/siglens/issues/4) [#1](https://github.com/y0ngha/siglens/issues/1)
* address PR [#414](https://github.com/y0ngha/siglens/issues/414) review comments (round 4) ([94363d1](https://github.com/y0ngha/siglens/commit/94363d132a18c30ea4d3ca024410ba757a9b785f)), closes [#4](https://github.com/y0ngha/siglens/issues/4) [#14](https://github.com/y0ngha/siglens/issues/14)
* address round 4 PR review comments ([a03e22d](https://github.com/y0ngha/siglens/commit/a03e22df0b0d41174db3b115ac76c374d40ea60b))
* address round 4 PR review suggestions ([551ebc0](https://github.com/y0ngha/siglens/commit/551ebc053b3cc473f8eacc4d0e2754277c4ebb32))
* address round 5 PR review comments ([9d27598](https://github.com/y0ngha/siglens/commit/9d275985c22620ddaadc3fcffac874f20aa65c36))
* address round 5 PR review suggestions ([e99084c](https://github.com/y0ngha/siglens/commit/e99084c397f1d70f9c02284a8bacfd4a2f0e5f9b))
* address round 6 PR review comments ([207739a](https://github.com/y0ngha/siglens/commit/207739ad4717702a780267fcf0141b9f70734751))
* address round 6 PR review suggestions ([a6f42be](https://github.com/y0ngha/siglens/commit/a6f42be963e593df56976e7dea097e3f37a85af5))
* address round 7 PR review comments ([bc7e3de](https://github.com/y0ngha/siglens/commit/bc7e3deb7e357898ed45a3b02db89fa9a9407b57))
* address round 7 PR review suggestions ([5b4933e](https://github.com/y0ngha/siglens/commit/5b4933eff7e30dd62b325cf59ee7ad886b4bc22f))
* address round 8 PR review suggestions ([c03611e](https://github.com/y0ngha/siglens/commit/c03611eca312bd312f9fe8168d11875198b4a0cb))
* AI 분석 진행시 localStorage에 있는 값 다 불러온 후 진행될 수 있도록 처리 ([0737edc](https://github.com/y0ngha/siglens/commit/0737edcc128a2b9506da6c25e455a1e5ddf0583c))
* ai provider 형식 변경 후 오류나는 부분 수정 ([cbbd8e6](https://github.com/y0ngha/siglens/commit/cbbd8e6b9a770aecbcdd42d4bd8e692c62d01d52))
* apply review feedback - hook order, readonly array, model variant formatting, and spacing ([99dae22](https://github.com/y0ngha/siglens/commit/99dae221a141464598b342ed188779799ef6484a))
* apply review-agent round 1 findings for issue [#396](https://github.com/y0ngha/siglens/issues/396) ([67cce33](https://github.com/y0ngha/siglens/commit/67cce332245024280379bee09e61146342fb8403))
* apply review-agent round 2 findings for issue [#396](https://github.com/y0ngha/siglens/issues/396) ([f938565](https://github.com/y0ngha/siglens/commit/f9385652c508a9cf81b7558d93f3af0825995ebd))
* aria-label 접근성 수정 ([e0eca96](https://github.com/y0ngha/siglens/commit/e0eca963ea7e22e2539fed6f41b16b5e559098a1))
* **auth:** apply PR [#420](https://github.com/y0ngha/siglens/issues/420) review feedback ([2288469](https://github.com/y0ngha/siglens/commit/22884699e57c6ae5cd68ce6c1d2b0339d0d3d358))
* cleanup footer styles and update MISTAKES.md ([ace0ced](https://github.com/y0ngha/siglens/commit/ace0ced8de7e8a96f3287d936169c6461fce448d)), closes [#1](https://github.com/y0ngha/siglens/issues/1)
* collectMdFiles ENOENT 시 빈 배열 반환 (skills 디렉토리 lazy 생성 허용) ([7d3ae82](https://github.com/y0ngha/siglens/commit/7d3ae82aa7dd2bba626321549c1cd85531c92fc2))
* comprehensive review fixes for 28 findings since 980c37c ([b15686b](https://github.com/y0ngha/siglens/commit/b15686bd7b2ca88ec3e0db5a06a214eae407ccb7)), closes [#407](https://github.com/y0ngha/siglens/issues/407)
* contact form accessibility and safety fixes ([57407b5](https://github.com/y0ngha/siglens/commit/57407b5b68606519f75ee0a9d067a1e17a96db25))
* deleteAccountAction 테스트 케이스 수정 ([164d352](https://github.com/y0ngha/siglens/commit/164d352749309eb804270388cf39628cf157ce63))
* **design:** tailWind 스타일 오류 수정 ([8062b56](https://github.com/y0ngha/siglens/commit/8062b56806bcc62e9c7c0714e10fc872a05786e5))
* error boundary 오류 수정 ([bd20216](https://github.com/y0ngha/siglens/commit/bd20216f462fe4f9a3ab1b99f299f89b0c83d787))
* **fearGreed:** address ComparisonGauges review findings ([ed17b4a](https://github.com/y0ngha/siglens/commit/ed17b4ae9cc30aa24675dc91a81107eb47cb75af))
* **fearGreed:** address fear-greed route shell review findings ([efe4f2c](https://github.com/y0ngha/siglens/commit/efe4f2c1c865106f8db8b842307962e892b1bf1c))
* **fearGreed:** address FearGreedCard review findings ([2dd2cf2](https://github.com/y0ngha/siglens/commit/2dd2cf2073136e94ca496d3f5cbd44ed7cd83d6f))
* **fearGreed:** address FearGreedHeaderChip review findings ([310be3b](https://github.com/y0ngha/siglens/commit/310be3bed7e17c96bb75cbd6c1b99955c7085112))
* **fearGreed:** address GroupBar review findings (a11y + style) ([cb9c127](https://github.com/y0ngha/siglens/commit/cb9c127b4eab604d2ad8af3367deb8314b43c1ce))
* **fearGreed:** address labels review (utils/ + Korean label + return type) ([2d9ce1e](https://github.com/y0ngha/siglens/commit/2d9ce1e661bf14e713df253dbf51ade358fe1aed))
* **fearGreed:** address PR [#428](https://github.com/y0ngha/siglens/issues/428) review (4 blockers + 4 suggestions) ([1e1cea3](https://github.com/y0ngha/siglens/commit/1e1cea3786e826ba79677d7460a588fdfb0c250b))
* **fearGreed:** address PR [#428](https://github.com/y0ngha/siglens/issues/428) round 2 review (1 blocker + 3 suggestions) ([cc30a1b](https://github.com/y0ngha/siglens/commit/cc30a1bca7362aeb1e44937d14ad4012241c1647))
* **fearGreed:** address SelfNormWarningBadge review findings ([b3537c7](https://github.com/y0ngha/siglens/commit/b3537c7c4d09443932994e0549e092171695ae6a))
* **fearGreed:** address useFearGreed review findings ([2008b49](https://github.com/y0ngha/siglens/commit/2008b49f7776c3eded1f49d56ee134383b77cd02))
* **fearGreed:** extract shared LABEL_TEXT + Hero magic numbers ([2e45f84](https://github.com/y0ngha/siglens/commit/2e45f84f7d4856c46a6c38dc38bc7dadd5a4b2a8))
* **fearGreed:** wire FearGreedCard through 1Day-only mounted wrapper ([1f7317d](https://github.com/y0ngha/siglens/commit/1f7317d9e351392b1158ae97bb25320514d3ec67))
* **feat:** proxy 동작 안하던 이슈 수정 및 path 추가 ([e77a658](https://github.com/y0ngha/siglens/commit/e77a65851e9645dcf483744d644f60eab8135aaf))
* FMP 섹터 성능 API 불안정성으로 SectorDirectionCard 제거 ([05eca28](https://github.com/y0ngha/siglens/commit/05eca2871a1363d785b468edceb850de65f87854))
* from 정리할 때 ?? > ||으로 변경 ([e12996f](https://github.com/y0ngha/siglens/commit/e12996f316f2935a888c5dfad29a34080930666c))
* getAssetInfo에서 translate 이후 저장이 잘 될 수 있도록 waitUntil 처리 ([1787dc5](https://github.com/y0ngha/siglens/commit/1787dc5c1269b0e839eb7c17475417246b4e3580))
* getBars 하이드레이션 오류 수정 및 극공포, 극탐욕 단어 수정 ([587a01d](https://github.com/y0ngha/siglens/commit/587a01dca94dd34c7807b9d389a7c67524848902))
* improve type safety and clean up submitContactAction ([38483ae](https://github.com/y0ngha/siglens/commit/38483ae2df1687a415993996037899c105f3ce25))
* merge duplicate @y0ngha/siglens-core imports ([90e1292](https://github.com/y0ngha/siglens/commit/90e129286d3a896f81a4e1e4598dc171bd804d3c))
* move overflow-hidden + rounded-xl to ChatPanel to preserve visual corners ([60e026e](https://github.com/y0ngha/siglens/commit/60e026e87f3a2895b8b07fbd5139536fa894ebe9))
* neon-http 드라이버 트랜잭션 미지원 오류 해결 ([45679f9](https://github.com/y0ngha/siglens/commit/45679f9b33eedf2876e0674e1a4fd270c2976de1))
* Next.js 16 PPR — usePathname/cookies/searchParams 컴포넌트 Suspense wrap (prerender 오류 해소) ([b7df1c0](https://github.com/y0ngha/siglens/commit/b7df1c05927e542dd849706f6f4cf563656c5183))
* openai 오류 수정 ([9588075](https://github.com/y0ngha/siglens/commit/95880759189211ee513e48c7347268bcb6a22728))
* post-9e88a2f9 audit — drizzle/모델/폴링/AI provider 안전성 ([1808355](https://github.com/y0ngha/siglens/commit/180835553bc40b22709b71e2ab31b562174701c6))
* PR [#391](https://github.com/y0ngha/siglens/issues/391) 리뷰 코멘트 반영 ([15eb634](https://github.com/y0ngha/siglens/commit/15eb63446ad8e638ea33629c153486363e57050f))
* PR [#391](https://github.com/y0ngha/siglens/issues/391) 리뷰 코멘트 반영 ([6e3a303](https://github.com/y0ngha/siglens/commit/6e3a3036784635afc882f0c8559c61bbfe64bccb))
* PR [#395](https://github.com/y0ngha/siglens/issues/395) 리뷰 코멘트 반영 ([d6b1dc7](https://github.com/y0ngha/siglens/commit/d6b1dc75c32cb2731d1290a69112c19c8219c141))
* PR [#395](https://github.com/y0ngha/siglens/issues/395) 리뷰 코멘트 반영 ([4ed8881](https://github.com/y0ngha/siglens/commit/4ed8881ae6269224ce250cf82dbe0ec9676a6b21))
* PR [#395](https://github.com/y0ngha/siglens/issues/395) 리뷰 코멘트 반영 ([ef0c736](https://github.com/y0ngha/siglens/commit/ef0c7363b9e246b01297978ef0c6f84f081edde2))
* PR [#395](https://github.com/y0ngha/siglens/issues/395) 리뷰 코멘트 반영 ([e775000](https://github.com/y0ngha/siglens/commit/e775000125fa33ee868ab93e1aa8a62b0bf57d83))
* PR [#395](https://github.com/y0ngha/siglens/issues/395) 리뷰 코멘트 반영 ([a0c7cc3](https://github.com/y0ngha/siglens/commit/a0c7cc3e22318ca042ad458d4a257db3bb2bc926))
* PR [#395](https://github.com/y0ngha/siglens/issues/395) 리뷰 코멘트 반영 (테스트 assertion, import 수정) ([d39b251](https://github.com/y0ngha/siglens/commit/d39b25121d7736a760caa1ce0bb54d2098acf4e5))
* PR [#405](https://github.com/y0ngha/siglens/issues/405) review comments ([80bfbbc](https://github.com/y0ngha/siglens/commit/80bfbbc50378cf8abe2ef7abb1cbca699f4ad047)), closes [#4](https://github.com/y0ngha/siglens/issues/4)
* PR [#405](https://github.com/y0ngha/siglens/issues/405) round 2 — invert AuthUserRecord layer + JSDoc cleanup ([853b7fd](https://github.com/y0ngha/siglens/commit/853b7fd387125e08af34ef9039cb7af458a01cd5))
* PR [#405](https://github.com/y0ngha/siglens/issues/405) round 3 — alias imports + single-line JSDoc + re-export chain ([4bdb08d](https://github.com/y0ngha/siglens/commit/4bdb08da6df03afe4ff57c04b7d290531174ce50))
* PR [#405](https://github.com/y0ngha/siglens/issues/405) round 4 — single-line JSDoc + Promise.allSettled ([ac0e215](https://github.com/y0ngha/siglens/commit/ac0e2158276a892c54b3c35139a651fbee8c56ce))
* PR [#413](https://github.com/y0ngha/siglens/issues/413) 검토 후속 — chat/header layout 공통화 + 캐시-only NewsAugment + breadcrumb/error 처리 정리 ([9e31d5f](https://github.com/y0ngha/siglens/commit/9e31d5f2fea4fab4ecdc5b8c4d17522acca8e6f0))
* PR [#413](https://github.com/y0ngha/siglens/issues/413) Gemini A-1 — CRON_SECRET undefined bypass 차단 + GET→PATCH + 테스트 ([a775c91](https://github.com/y0ngha/siglens/commit/a775c91c49a50b455c8479e36d766a49f367e39a))
* PR [#413](https://github.com/y0ngha/siglens/issues/413) Gemini A-2 — FMP fetch에 AbortSignal.timeout(10s) 추가 ([6f8dabd](https://github.com/y0ngha/siglens/commit/6f8dabd9490580a23988c533ac240047085cbcae))
* PR [#413](https://github.com/y0ngha/siglens/issues/413) Gemini A-4 — ensureNewsCardsAnalyzedAction을 waitUntil로 감싸기 ([4e95cae](https://github.com/y0ngha/siglens/commit/4e95cae2c205363968d2084ef06cdd60e36827a5))
* PR [#413](https://github.com/y0ngha/siglens/issues/413) R24 — SKILL_CATEGORIES에 fundamental/news 추가 + RANGE_TO_HOURS 의도 노출 + submitted 케이스 주석 보완 ([7be0ba2](https://github.com/y0ngha/siglens/commit/7be0ba21b39707dc785141e88a6ec19fbb115438))
* PR [#413](https://github.com/y0ngha/siglens/issues/413) R3 B3 — domain/types.ts import 최상단으로 이동 ([dbe5a03](https://github.com/y0ngha/siglens/commit/dbe5a036edf6293c0fb9b3cdf84047768a7d7937))
* PR [#417](https://github.com/y0ngha/siglens/issues/417) R1 리뷰 반영 — lib layer, JSDoc, datePublished, 매직 넘버 ([f94466a](https://github.com/y0ngha/siglens/commit/f94466a4f04cbb7479f465274918b7b1216fec3f)), closes [#1](https://github.com/y0ngha/siglens/issues/1) [#2](https://github.com/y0ngha/siglens/issues/2)
* PR [#417](https://github.com/y0ngha/siglens/issues/417) R2 리뷰 반영 — 매직 넘버, 인라인 타입, OG image 중복 ([2d8faba](https://github.com/y0ngha/siglens/commit/2d8fabaec037c78c9eefdc307401152827e5e4de))
* PR [#417](https://github.com/y0ngha/siglens/issues/417) R3 리뷰 반영 — infra 테스트 보강 + ARIA 시맨틱 정리 ([67d4211](https://github.com/y0ngha/siglens/commit/67d4211ea59e6418750fd2858931593801ff3d01))
* PR [#417](https://github.com/y0ngha/siglens/issues/417) R4 리뷰 반영 + 레이어 규칙 갱신 ([eb07b1e](https://github.com/y0ngha/siglens/commit/eb07b1e713b009d5ee174376f84a7e3e61414042)), closes [#0](https://github.com/y0ngha/siglens/issues/0)
* PR [#417](https://github.com/y0ngha/siglens/issues/417) R5 리뷰 반영 — getAssetInfoCached 테스트 + 워크트리 CLAUDE.md 갱신 ([bd7d673](https://github.com/y0ngha/siglens/commit/bd7d67398b64b6f26df1e2c7121909a3d77f124c))
* PR [#417](https://github.com/y0ngha/siglens/issues/417) R6 비필수 Suggestion + Question 반영 ([91f26fb](https://github.com/y0ngha/siglens/commit/91f26fb2eac0388a89d2d349b8c5852dd0c71b8a))
* PR [#418](https://github.com/y0ngha/siglens/issues/418) R2 — context hook 분리 + flicker 가드 + drift 트랩 제거 ([2d2d44a](https://github.com/y0ngha/siglens/commit/2d2d44a2723dff27a612c85902f3f06ebe4c32b6)), closes [#15](https://github.com/y0ngha/siglens/issues/15)
* PR [#418](https://github.com/y0ngha/siglens/issues/418) R3 — Suspense fragment wrapper 제거 + R3 reviewer Blocker 거부 기록 ([4888d93](https://github.com/y0ngha/siglens/commit/4888d93389d05877e496f7acadc8adf20b8b1647))
* PR [#418](https://github.com/y0ngha/siglens/issues/418) R4 — utility 폴더 이동 + props drilling 제거 + buildChatState 추출 + cache-only 회귀 테스트 ([9e1d081](https://github.com/y0ngha/siglens/commit/9e1d081833a2bc1f16f70db0e6245df781c9db98))
* PR [#418](https://github.com/y0ngha/siglens/issues/418) R5 — hook 선언 순서 정리 + buildChatState utils/ 분리 + 단언 강화 ([8e03256](https://github.com/y0ngha/siglens/commit/8e03256d464e7c31f6528aec7c32c749178a5b6b))
* PR [#418](https://github.com/y0ngha/siglens/issues/418) R6 — types 분리 + hook 선언 순서 예외 WHY 주석 + test mock reset ([961092a](https://github.com/y0ngha/siglens/commit/961092abc051fdb929458ff55bd231c7197bc515))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 10 — 시멘틱 토큰·expect 명시화·TermsKind·반환타입·중복슬러그 테스트 ([13f80d2](https://github.com/y0ngha/siglens/commit/13f80d2899cd75c60b8874ab259469084038732b))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 11 — outer try-catch·a11y aria 수정·선언형 패턴·훅 이동 ([87291bf](https://github.com/y0ngha/siglens/commit/87291bf163cd7b6e9a01ba80528afc634ac224f6))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 12 — role=status 테스트 동기화·불필요한 mock 제거·WHAT 주석 삭제 ([d14ca79](https://github.com/y0ngha/siglens/commit/d14ca79be5871cf573f852d2e1f4b085b6fe8080))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 13 — createOAuthUser null 브랜치 커버리지·픽스처 정합·병렬 시드 ([fc4e7d1](https://github.com/y0ngha/siglens/commit/fc4e7d18d9e7ed1ce97ff91b51ce8110e75d296e))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 14 — expect 명시화·@/ 임포트·ring-offset·Suspense fallback ([89121a9](https://github.com/y0ngha/siglens/commit/89121a959d653d23a678cc2eb5a3b19990f1a29d))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 15 — redirect mock·OR분기 테스트·FinalizeOAuthSignupError 타입 추출 ([1e59150](https://github.com/y0ngha/siglens/commit/1e59150acf16913ca3e2fdec355ac7b644701192))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 16 — SocialLoginUser* 데드코드 제거·callback route 테스트 추가 ([a544032](https://github.com/y0ngha/siglens/commit/a544032364968da01b2663d92ae65de2ddb1aec3))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 17 — pendingStore null 테스트·created null 명시·섹션 주석 제거 ([45f356d](https://github.com/y0ngha/siglens/commit/45f356d9e0a309081e0746b07b1b1887f1f77dd2))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 18 — outer catch 2번째 분기 테스트·migrate 반환 타입 추가 ([d937387](https://github.com/y0ngha/siglens/commit/d937387cf6f216268129de03a4e73c7df9e85264))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 2 — 아키텍처·타입·slugger 수정 ([b409535](https://github.com/y0ngha/siglens/commit/b4095357eb8e56d222b4021ebd241c65ff80d137))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 3 — 레이어 위반·중복 상수·Redis 예외 처리 ([0759152](https://github.com/y0ngha/siglens/commit/0759152f625955eccb1381ddee29b35ec2ecf04e))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 4 — 에러 URL 상수 추출 + 테스트 분기 추가 ([a7ee050](https://github.com/y0ngha/siglens/commit/a7ee05023bfebca818d69b006e78c00e961754cb))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 5 — formError dead code 제거 + re-export 정리 ([75dddfa](https://github.com/y0ngha/siglens/commit/75dddfae4296417a6a54bc5ea189be3cf2f8f3d9))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 6 — 타임존 버그·re-export·atomic getdel·CSS casing ([6245fef](https://github.com/y0ngha/siglens/commit/6245feffa784cf692003ab3bf2145bf053fc8fc8))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 7 — isSecureCookieEnv 중복 호출 제거 ([53644de](https://github.com/y0ngha/siglens/commit/53644de82c6e8e36b9e6e3b7bdfdd8fdf95f4c3c))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 8 — tryParse 커버리지·termsRepo mock·registerAction db 검증 ([67359cd](https://github.com/y0ngha/siglens/commit/67359cd047d9b1e249bc5c23072e19380ae1e6b4))
* PR [#420](https://github.com/y0ngha/siglens/issues/420) Round 9 — catch 블록 에러 로깅 추가 ([3447dc0](https://github.com/y0ngha/siglens/commit/3447dc00ae0cc45ca791412ac3f157049acad346))
* PR [#422](https://github.com/y0ngha/siglens/issues/422) R1 — 인터페이스 추출 / NEXT_PUBLIC 제거 / hook 순서 / as-cast 보증 ([e916f69](https://github.com/y0ngha/siglens/commit/e916f69c80c11b050233625724a00fdf0889621c)), closes [hi#impact](https://github.com/hi/issues/impact)
* PR [#422](https://github.com/y0ngha/siglens/issues/422) R2 — enum mirror exhaustiveness / 매직넘버 제거 / 상수 export ([03175bb](https://github.com/y0ngha/siglens/commit/03175bb287d4df20d1f8ea167a7a288ef6cfc01f))
* PR [#422](https://github.com/y0ngha/siglens/issues/422) R3 — shared news polling constants + remove infrastructure console.log ([80c1b54](https://github.com/y0ngha/siglens/commit/80c1b54969e54f611cdbd3e070174bc52b160341))
* PR [#423](https://github.com/y0ngha/siglens/issues/423) R2 — hook declaration order, thinkingBudget test assertions, queryConfig return type ([be29dc6](https://github.com/y0ngha/siglens/commit/be29dc6667328c9214806e183a42bb2d716f989d))
* PR [#423](https://github.com/y0ngha/siglens/issues/423) R3 — countEnriched dual-field check, QueryClientProvider in NewsList tests, onPollingComplete coverage ([71bfd9f](https://github.com/y0ngha/siglens/commit/71bfd9f0a7a798039b412e06f695b22cd56da1fe))
* PR [#423](https://github.com/y0ngha/siglens/issues/423) R4 — export MAX_POLL_DURATION_MS + countEnriched reuses isPendingAnalysis ([196a757](https://github.com/y0ngha/siglens/commit/196a7574984628c47dd057b9edc0f36d42420d3d))
* PR [#423](https://github.com/y0ngha/siglens/issues/423) R5 — reset visibleCount on symbol change + onPollingComplete negative test cases ([c2042d4](https://github.com/y0ngha/siglens/commit/c2042d477675a65b09290486fac3784945835e29))
* PR [#423](https://github.com/y0ngha/siglens/issues/423) R6 — hook order + spy assertions + EMPTY_SNAPSHOT_MAX_POLLS + DISABLED_THINKING_BUDGET ([2c7eb19](https://github.com/y0ngha/siglens/commit/2c7eb19df103fb401afe9675659817544bedbe02))
* PR [#423](https://github.com/y0ngha/siglens/issues/423) Round 1 — hook declaration order, useState for initialEnrichedCount, prevSymbol render reset ([cab7a45](https://github.com/y0ngha/siglens/commit/cab7a45fc67f50b10ce285a9da080a1d120f36d7))
* PR [#424](https://github.com/y0ngha/siglens/issues/424) review blockers — extract key-fallback helper, add repo tests, fix journal timestamp ([52f41dc](https://github.com/y0ngha/siglens/commit/52f41dca124461f20439db128ae4e89f166cb183))
* PR [#425](https://github.com/y0ngha/siglens/issues/425) 리뷰 반영 — listBySymbol mock 추가 및 DB-first 필터링 테스트 ([eafc064](https://github.com/y0ngha/siglens/commit/eafc064f65c53ec7a0cf3043ba93afa40bb562e9))
* PR [#425](https://github.com/y0ngha/siglens/issues/425) round 2 — listBySymbol 호출 검증, fresh 빈 배열 early return ([906b40b](https://github.com/y0ngha/siglens/commit/906b40b370fd0c8885f63da5e96bcafaba135851))
* PR [#425](https://github.com/y0ngha/siglens/issues/425) round 3 — listBySymbol 실패 테스트 추가, WHAT 주석 정리 ([a51181d](https://github.com/y0ngha/siglens/commit/a51181df96c460516033d596fb523e309e6dfa88))
* PR [#429](https://github.com/y0ngha/siglens/issues/429) 리뷰 코멘트 반영 (race condition, 동시성, 매직 넘버, 인라인 타입) ([fae7ec5](https://github.com/y0ngha/siglens/commit/fae7ec59e77635c5153d1b13f5c7282663a0b11e))
* PR 리뷰 코멘트 반영 — 누락된 유틸 추가, 타입 정의, 테스트 설명 수정 ([37ed3b7](https://github.com/y0ngha/siglens/commit/37ed3b74776bb6d69e30ce2c18c0dbd4557eebaf))
* PR review comment 반영 ([868e736](https://github.com/y0ngha/siglens/commit/868e736b9f2fd1f7c2baea81e87c3ad2d53894ba))
* PR review comment 반영 ([18b9938](https://github.com/y0ngha/siglens/commit/18b99388ac46219e2e8baeb20bad71156aa57f5d))
* PR review comment 반영 ([e6a5c55](https://github.com/y0ngha/siglens/commit/e6a5c557ba3c65b22c30a1d28648f0e44421d973))
* PR review comment 반영 ([8be913f](https://github.com/y0ngha/siglens/commit/8be913f861d0638623223e0a2bafa1922fa4d67d))
* PR review comment 반영 ([dd0f1d1](https://github.com/y0ngha/siglens/commit/dd0f1d1b0c20e4b1e8a3abe74b3374e5b16edd41))
* PR review comment 반영 (라운드 7) ([dbff7af](https://github.com/y0ngha/siglens/commit/dbff7af1498a9a4fd702177a54507469b3cf7e67))
* pr review fix ([5edc47c](https://github.com/y0ngha/siglens/commit/5edc47c7623f61e32618d1f29160f0c30803c14d))
* PR Round 1 fix Task 2.11 — 'use client' + timeframe 검증 + retry 상한 + focus ring ([1ae399c](https://github.com/y0ngha/siglens/commit/1ae399ccfaa1c56a8e044085db756b7f235a85d9))
* PR Round 1 fix Tasks 2.12 — cn() + 고아 border 클래스 제거 ([dde2af8](https://github.com/y0ngha/siglens/commit/dde2af81b21c54ffb895e0b318d40470634af6cb))
* pr-reivew fix ([ce9dd64](https://github.com/y0ngha/siglens/commit/ce9dd64dcf1c63855d9ec149d8da849b8fbc0c69))
* pr-review fix ([044e6f8](https://github.com/y0ngha/siglens/commit/044e6f8e09ecc5853b4eaf54a19d5f9ac6540c72))
* Pro 티어 게이트 모달, 모바일 탭 클릭, 뱃지 레이아웃 수정 ([8a8c891](https://github.com/y0ngha/siglens/commit/8a8c8919f3b4239aaee442307962a532843e4bdf))
* pwa 배너 안보여줄 때 null 반환하도록 수정 ([cfb9b74](https://github.com/y0ngha/siglens/commit/cfb9b74a1308d58d603c8efdee97dd3d8360a042))
* **pwa:** remove unnecessary ts-expect-error in manifest ([834cb6a](https://github.com/y0ngha/siglens/commit/834cb6a89d8ce653be9a5f696312fd840fafbd6c))
* **pwa:** replace img with next/image in IosInstallModal ([e7b55a9](https://github.com/y0ngha/siglens/commit/e7b55a9db5e5a204bf42dfa662b2849d7c09477a))
* Redis cache 마이그레이션 테스트 수정 ([11d1090](https://github.com/y0ngha/siglens/commit/11d1090d3f1be783c60da691a0d900c7d30c630a))
* registerAction 오류 로직 개선 ([ef4116d](https://github.com/y0ngha/siglens/commit/ef4116da7ea7e15abc362155cf7885d1e015a18d))
* remove console.error and wire isPending to submit button in OAuth consent form ([464a1c3](https://github.com/y0ngha/siglens/commit/464a1c33b697b60656854392683e7f472ab6b1e1))
* remove unnecessary 'use client' from RSC card components + fix 컨센서스 tooltip text ([53470c2](https://github.com/y0ngha/siglens/commit/53470c295139e07fbff8ebb98e76f6ac9bb542ed))
* replace raw Tailwind colors with design system tokens ([0421d02](https://github.com/y0ngha/siglens/commit/0421d0249a4f4bdf9a56e5dd76a02fe6a2c8a3e2))
* resolve PR [#428](https://github.com/y0ngha/siglens/issues/428) review (extract magic numbers + branch coverage) ([f47184f](https://github.com/y0ngha/siglens/commit/f47184fb9849e3579d3b970e400ed90c48307ef5))
* resolve PR [#428](https://github.com/y0ngha/siglens/issues/428) review comments (merge conflict, path aliases, score boundaries, ARIA) ([cced65d](https://github.com/y0ngha/siglens/commit/cced65dbb424213a4e023d8ade57632121882b46))
* resolve PR [#428](https://github.com/y0ngha/siglens/issues/428) round 10 review (BOUNDARIES → domain/, FAQ 하드코딩 제거, 단위 테스트 신규) ([ccd0d5e](https://github.com/y0ngha/siglens/commit/ccd0d5e72440f3906af55ad3ccd8e6bb33009040))
* resolve PR [#428](https://github.com/y0ngha/siglens/issues/428) round 11 review (Tests §13 — import shared labels instead of literal hardcode) ([c3b1624](https://github.com/y0ngha/siglens/commit/c3b1624a3d26614cfd32090ed0aaf0b0d02d1b8a))
* resolve PR [#428](https://github.com/y0ngha/siglens/issues/428) round 12 review (SnapshotConfidence → domain/types, TICK_VALUES boundary 상수) ([f45f466](https://github.com/y0ngha/siglens/commit/f45f466a60391ff69e6c2a15485a9a31619a9b8b))
* resolve PR [#428](https://github.com/y0ngha/siglens/issues/428) round 13 review (CONFIDENCE_LIMITED_LABEL import + 가운뎃점 잔여 제거) ([66abfd3](https://github.com/y0ngha/siglens/commit/66abfd37e6255b94550f027f86a66bbf14679e95))
* resolve PR [#428](https://github.com/y0ngha/siglens/issues/428) round 14 review (import/first + useFearGreedFromSymbol shared hook + JSDoc 정리) ([2988311](https://github.com/y0ngha/siglens/commit/298831185371349b294fe91907c4f738033b0d06))
* resolve PR [#428](https://github.com/y0ngha/siglens/issues/428) round 15 review (named type aliases + UseFearGreedResult 단일화) ([e880479](https://github.com/y0ngha/siglens/commit/e88047921152e386a1cd55edd169479cb1612a8f))
* resolve PR [#428](https://github.com/y0ngha/siglens/issues/428) round 6 review (extract classifyScore + formatConfidenceFooter, FearGreedLabel import) ([7a8cb1d](https://github.com/y0ngha/siglens/commit/7a8cb1dac485dda8359adfbaf6a802e111443648))
* resolve PR [#428](https://github.com/y0ngha/siglens/issues/428) round 7 review (4축 라벨, drift 주석, Suspense 의도) ([abada9b](https://github.com/y0ngha/siglens/commit/abada9b87e4e4545200974efe70d007e9e1af369))
* resolve PR [#428](https://github.com/y0ngha/siglens/issues/428) round 8 review (labels.ts → lib/, JSDoc/magic-number cleanup) ([4ecc0e1](https://github.com/y0ngha/siglens/commit/4ecc0e16d7d2993b676ebec270c7dfd61f5d38b1))
* resolve PR [#428](https://github.com/y0ngha/siglens/issues/428) round 9 review (SEGMENTS boundaries import + SnapshotConfidence type) ([8ae0b1e](https://github.com/y0ngha/siglens/commit/8ae0b1e1d799592bb4fa2ba556b5fc970f85f668))
* review fix ([70e5674](https://github.com/y0ngha/siglens/commit/70e5674a1afa3231b93fec92eb295b3527099f55))
* RootLayout — getCurrentUser를 HeaderWithUser Suspense 컴포넌트로 추출 ([7aff228](https://github.com/y0ngha/siglens/commit/7aff2289896a5c8c4e19f084cafa2a4d8222849f))
* SigLens > Siglens ([5e1c1f1](https://github.com/y0ngha/siglens/commit/5e1c1f1fa619edd2294b2cbbc5e6a6026b42e3bf))
* SubmitButton focus-visible ring offset for WAI-ARIA consistency ([30694a3](https://github.com/y0ngha/siglens/commit/30694a36c13080ade16e4c4419068ed0b7f891da))
* terms upsert 진행시 conflict 발생했을 때 doNothing으로 교체 ([f3ed347](https://github.com/y0ngha/siglens/commit/f3ed3475e0a3f56e0a2c93758daf99dde3f165cf))
* TS 오류 수정 ([a3fd211](https://github.com/y0ngha/siglens/commit/a3fd211bd9b15f64c25ba637f7f46f943d7e5de9))
* upsert 오류 수정 ([d4882e6](https://github.com/y0ngha/siglens/commit/d4882e63063529fe2aa04d28be6343c55f073d7b))
* upstash 직렬화 버그 수정 ([14ac217](https://github.com/y0ngha/siglens/commit/14ac2177f20508089e3ce57c0c6e53638a118a48))
* wrap API calls in try-catch for error handling ([d928ab3](https://github.com/y0ngha/siglens/commit/d928ab3829557ce6059a3ef4fa911de7232d4676))


### Features

* /[symbol]/fundamental 페이지 + 9개 섹션 컴포넌트 (RSC + Suspense) ([6e376fa](https://github.com/y0ngha/siglens/commit/6e376fad5745b500a9cfc42b31ef76d1edd990e8))
* /[symbol]/news 페이지 + sentiment 뱃지 + 종합 AI 분석 ([e199372](https://github.com/y0ngha/siglens/commit/e19937245f84bdf211568368c4eebeae7f549831))
* /[symbol]/overall 페이지 + 명시 트리거 + 의존성 진행 UI ([c33336a](https://github.com/y0ngha/siglens/commit/c33336afe91db4a5fe43ed64229de577f5984c16))
* /account 페이지 추가 ([652963b](https://github.com/y0ngha/siglens/commit/652963bee47c1dd5da618065361e74fcf35e041d))
* 계정 설정 페이지에 스켈레톤 추가 ([22ee10d](https://github.com/y0ngha/siglens/commit/22ee10d5abef265fe6736d2b4d9cd08e7b931530))
* 계정 설정 화면에서 Tier > 회원 등급으로 변경 ([4d65bb8](https://github.com/y0ngha/siglens/commit/4d65bb8d126cc9b6b254920ac11e9a60e647e85a))
* 공포 지수 > 공포 탐욕 지수로 변경 및 뱃지 위치 변경 ([80b9d2d](https://github.com/y0ngha/siglens/commit/80b9d2d3f28be7f3db15f95db03f76efbb214817))
* 공포/탐욕 지수 페이지 오류 수정 및 최적화 ([45f3c48](https://github.com/y0ngha/siglens/commit/45f3c48aea4b3970efad1c58c5255e21de6b453c))
* 구글 로그인 버튼 logo text > svg로 변경 ([26eee85](https://github.com/y0ngha/siglens/commit/26eee8545451046ae36bac9773905527c67a6872))
* 뉴스 페이지 사용성 개선 ([7da7267](https://github.com/y0ngha/siglens/commit/7da726757c71eb6b311c68f5a74dbf30c4821a60))
* 메인화면 정리 및 버튼 정리 ([08f27ce](https://github.com/y0ngha/siglens/commit/08f27ce80b40bc3ec0505eca1f5eda8d8a8de7e6))
* 모든 심볼 페이지 탭에서 AI 모델 선택 통합 ([b84bf13](https://github.com/y0ngha/siglens/commit/b84bf13b479ed025f7820e5ef2fd27b06de3be97))
* 모바일 바텀 시트 모바일 환경 & 하이드레이션 완료 후 나오도록 처리 ([16dbc74](https://github.com/y0ngha/siglens/commit/16dbc74476f5a94f5521d4d11f74bdb4555742b6))
* 분석 페이지에 모델 선택 UI 통합 ([f544781](https://github.com/y0ngha/siglens/commit/f54478104bd0a21bb5a718d0976aa05d56122aae))
* 분석 훅 cancel 로직 추가 ([983a2d4](https://github.com/y0ngha/siglens/commit/983a2d4129846ce21bc76826fd7e3f6ab8509194))
* 비밀번호 강도 힌트 가로배치로 변경 ([f63b9e8](https://github.com/y0ngha/siglens/commit/f63b9e883f63863c02a4d899d6bdd2a40a168a51))
* 비밀번호 재설정 확인 필드 및 동일 비밀번호 검증 추가 ([09007a1](https://github.com/y0ngha/siglens/commit/09007a1dee24865c150b10376c7d5baee1503d9d))
* 비밀번호 재설정 UI 및 siglens-core 0.1.14 연동 ([4d872e7](https://github.com/y0ngha/siglens/commit/4d872e7c3638d62fb0acf6f9918194920cbf5e90))
* 비밀번호 재설정 V2 마이그레이션 (Redis 기반) ([d8e35c8](https://github.com/y0ngha/siglens/commit/d8e35c80038a46411bb497dccd290d10a1bf5bbc))
* 새 분석 9개 Server Action (submit/poll/cancel × Fundamental/News/Overall) ([767aa40](https://github.com/y0ngha/siglens/commit/767aa40fbda379691338fd81e0d585e58cdd0b5b))
* 소셜 로그인 UI 구현 ([#369](https://github.com/y0ngha/siglens/issues/369) PR-2) ([2827d55](https://github.com/y0ngha/siglens/commit/2827d55e93159c2e34057842f1c38c66e9413878))
* 아바타 URL이 있는 경우 아바타 로딩하도록 추가 ([cc4e099](https://github.com/y0ngha/siglens/commit/cc4e09986c564cf2d9d1ff324c10fb16e35e1329))
* 영어 안내 메시지 > 한국어로 변경 ([ed3a534](https://github.com/y0ngha/siglens/commit/ed3a534aa881082720aa136a975446d4daa10cc1))
* 유명 티커 업데이트 스크립트 실행 ([cfd110f](https://github.com/y0ngha/siglens/commit/cfd110f476b7a9045ae3e71f23b6401d41892dfd))
* 이메일 인증 가입 흐름 (3단계) 구현 ([fd34f03](https://github.com/y0ngha/siglens/commit/fd34f0372a2fe94146d12fc6eddb50d338388e6b)), closes [siglens-core#55](https://github.com/siglens-core/issues/55)
* 이메일 인증 UI 구현 ([#369](https://github.com/y0ngha/siglens/issues/369)) ([0443801](https://github.com/y0ngha/siglens/commit/044380103a0452d50d352255bd3bff10a1c54f39))
* 이메일 전송시 얼만큼 유효한지 메일에 추가 ([b0fca08](https://github.com/y0ngha/siglens/commit/b0fca083ab63b9db63122b4b9de87aee874c8527))
* 종목 페이지 헤더 세그먼트 탭 (차트/뉴스/펀더/종합) ([6b1a811](https://github.com/y0ngha/siglens/commit/6b1a81100a52d0cdfb4ffd4838b96cdf1c661a6b))
* 차트 페이지에 뉴스 자료 종합 보강 섹션 추가 (A2+A3) ([b96a994](https://github.com/y0ngha/siglens/commit/b96a99461e9880ca7ce625d90abaab832c591072))
* 챗봇 멀티 provider 모델 선택 (Claude/Gemini/ChatGPT) ([734fa82](https://github.com/y0ngha/siglens/commit/734fa82480bfe065e3fb85a0ea5234275fe5cf98))
* 챗봇 페이지 전환 시 컨텍스트 시스템 메시지 추가 (usePathname 감지) ([7f568e2](https://github.com/y0ngha/siglens/commit/7f568e2c9d7b5e11ae4bb7448ce8872f9bb6071a))
* 카카오 로그인 임시 비활성화 ([ea487a1](https://github.com/y0ngha/siglens/commit/ea487a10d29c02d843e82dee83d4b23899f43cc5))
* 크로스링크 카드 내용 변경 ([8791e19](https://github.com/y0ngha/siglens/commit/8791e192621d410473a5349c843397baae9ce0bf))
* 테이블 변경사항 마이그레이션 ([e3fd6af](https://github.com/y0ngha/siglens/commit/e3fd6af9d8c514568c46dbf0e2992278188e17fe))
* 패스워드 재설정 내용 보여줄 때 개행되어서 보여줄 수 잇도록 변경 ([d6eab07](https://github.com/y0ngha/siglens/commit/d6eab07862141d0837d6bc686fd4b9a60b73350a))
* 펀더 -> 펀더멘털로 정정 ([ddff885](https://github.com/y0ngha/siglens/commit/ddff885f9e750ed7008b1eb5d2d8f2dbf28927b8))
* 페이지 끝 cross-link 카드 컴포넌트 + 설명 문구 ([42a34f2](https://github.com/y0ngha/siglens/commit/42a34f261ac88f362fb3e6046f510e939f5bd978))
* 헤더 버튼 크기 맞추기 및 TickerAutocomplete CSS 오류 수정 ([cb5d512](https://github.com/y0ngha/siglens/commit/cb5d5125923c3db94049f3b5d2fc1abdba4dd784))
* 헤더에 아바타 URL 전달 ([8042b63](https://github.com/y0ngha/siglens/commit/8042b634fa94a20759a0e4fac212da0ccf52af15))
* 회사 설명 한글 번역 및 thinking budget 지원 ([e06d18f](https://github.com/y0ngha/siglens/commit/e06d18fef90c1f85808b21cf32ed7520bb92b229))
* 회사 설명 한글 번역 및 thinking budget 지원 ([2032596](https://github.com/y0ngha/siglens/commit/2032596aba41c0d3401fe16ea981b929ae7fe66e))
* 회원 탈퇴 영역에 '위험존' 제거 ([08afedb](https://github.com/y0ngha/siglens/commit/08afedb4801df9ca15e0b7de92530fd92b502de8))
* 회원탈퇴 액션 및 UI 구현 ([3f28027](https://github.com/y0ngha/siglens/commit/3f2802710db0501710997b581f495ae7a028d281))
* 회원탈퇴 UI 통합 및 법률 페이지 갱신 ([c9630d8](https://github.com/y0ngha/siglens/commit/c9630d8258518084da390111b7b672211a5f353f))
* account API key management UI (ApiKeySection) ([8c2dbf1](https://github.com/y0ngha/siglens/commit/8c2dbf1e4b3f760ba6c121e1f26ac0cd71c413ab))
* add InfoTooltip to fundamental cards and fix mobile UX issues ([36cf3f2](https://github.com/y0ngha/siglens/commit/36cf3f23d043a77b6e3d5fcf6cec433248fef9de))
* add priceImpact to news DB schema and domain types ([49993fc](https://github.com/y0ngha/siglens/commit/49993fcf8985ad707c2d5966949178bb255a2ee3))
* AI 모델 기본값 및 스토리지 키 도메인 로직 ([13c3680](https://github.com/y0ngha/siglens/commit/13c3680bc9999906c998eefd9c847931e207fc21))
* AI 모델 선택 UI 컴포넌트 및 훅 구현 ([7a90cf2](https://github.com/y0ngha/siglens/commit/7a90cf20f91e5b7b791d6a9658b7504e48fda460))
* API Key Field 생성 ([ab120da](https://github.com/y0ngha/siglens/commit/ab120da2c7f05440472d1e6fe6dc31fcbd1c2599))
* API Key Section 문구 변경 ([d543813](https://github.com/y0ngha/siglens/commit/d5438132505199084212491d4af25fdf6b1bb788))
* auth 에러 메시지 한국어 통일 및 이메일 인증 enumeration 회피 복원 ([58a510a](https://github.com/y0ngha/siglens/commit/58a510a6ef72404ff92a05529e6f1cd3232a90bb))
* **auth:** add ConsentCheckboxGroup component ([a5218f6](https://github.com/y0ngha/siglens/commit/a5218f662460f523171fe0c62ff8389186f1c229))
* **auth:** add OAuth consent flow for new social login users ([a20d5a5](https://github.com/y0ngha/siglens/commit/a20d5a5506a98053c9ace903de0cb6390ec9c9b0))
* **auth:** integrate consent collection into email signup flow ([cc46fad](https://github.com/y0ngha/siglens/commit/cc46fad9e8e727b9bb439c591ebc36289da3fb1c))
* **auth:** integrate terms consent into email signup flow ([3b54661](https://github.com/y0ngha/siglens/commit/3b54661263be687267c7cc6f73ca454d9f48637a))
* Contact Us 페이지를 구조화된 문의 폼으로 대체 ([#398](https://github.com/y0ngha/siglens/issues/398)) ([a4627cb](https://github.com/y0ngha/siglens/commit/a4627cb052bc629b0ef80b702787079f6bfe8089))
* **db:** add agreementRepository with insertMany ([88477c2](https://github.com/y0ngha/siglens/commit/88477c20a9ac45e0b2e22e39af1716928caf950f))
* **db:** add terms and agreements tables ([f73d8d0](https://github.com/y0ngha/siglens/commit/f73d8d03e70270e5ce5cdc22bdf4f98a07f5717d))
* **db:** add TERMS_KIND_VALUES constant ([c17de66](https://github.com/y0ngha/siglens/commit/c17de66c292015d4260909fd4e3b4a265adfe033))
* **db:** add termsRepository with findActive and upsertFromSeed ([7af7d27](https://github.com/y0ngha/siglens/commit/7af7d27d13423321bbeaa53a6085bc6fedcabf1f))
* DEFAULT_SITE_URL 상수 export ([61af34d](https://github.com/y0ngha/siglens/commit/61af34d77d0ae7ce2400fc38b3c3e8d32ecf7853))
* **design:** Api Key Section 저장된 이후 삭제와 같은 라인에 보이도록 UI 수정 ([2ebed57](https://github.com/y0ngha/siglens/commit/2ebed57da963e9d1f16845f50a6ca3636a4b8cca))
* domain/llm modelTier + infrastructure/llm Server Actions + tests ([87c5702](https://github.com/y0ngha/siglens/commit/87c570243b5b32ab1d21d9b37efd9d3649519563))
* **domain:** add legal/termsKind re-export ([4e661f4](https://github.com/y0ngha/siglens/commit/4e661f4d88fb210c20660d9bc55e4e76d0907bd4))
* earnings-calendar Cron sync (Vercel Cron 06:00 UTC) ([c5862b5](https://github.com/y0ngha/siglens/commit/c5862b51dcbb6c95ecc472302e62790e34cd6481))
* **fearGreed:** a11y + i18n polish (SVG warning icon, Intl.NumberFormat, empty-state copy, chart aria-label) ([05be0c3](https://github.com/y0ngha/siglens/commit/05be0c3556f060c2b6844adc56a4ae9ae1113344))
* **fearGreed:** add '공포 지수' tab to TABS (before '종합') ([dbed8da](https://github.com/y0ngha/siglens/commit/dbed8dad853a6f9a464c7a18935f426e88b7af46))
* **fearGreed:** add /[symbol]/fear-greed route shell + stub page ([1c00132](https://github.com/y0ngha/siglens/commit/1c00132bac0060707ea92b483eb1062ff7bb4d82))
* **fearGreed:** add factor label/format helpers ([65dcb44](https://github.com/y0ngha/siglens/commit/65dcb44adbb698f8578b9ee0d4ae19d3563e254f))
* **fearGreed:** add FearGreedCard for analysis panel ([9e4d0c2](https://github.com/y0ngha/siglens/commit/9e4d0c206274add2fbccde132664e7ab68040581))
* **fearGreed:** add FearGreedComparisonGauges (Now/1W/1M/1Y) ([cf8ff6f](https://github.com/y0ngha/siglens/commit/cf8ff6f4511d227316bd137a1e7be7c5b40b3538))
* **fearGreed:** add FearGreedGroupBar with factor breakdown ([97a54d2](https://github.com/y0ngha/siglens/commit/97a54d27f64432b98b05f77142730c854203c997))
* **fearGreed:** add FearGreedHero semicircle gauge ([ca36ff6](https://github.com/y0ngha/siglens/commit/ca36ff6b04b21cc80a0178325efd86adcbd50b35))
* **fearGreed:** add FearGreedHistoricalChart line chart ([912fdab](https://github.com/y0ngha/siglens/commit/912fdabf674cc3bdfada579f371df273fa949d26))
* **fearGreed:** add header chip ([30c9430](https://github.com/y0ngha/siglens/commit/30c943037aa395990cccefd29b7742f2b1ad2d9a))
* **fearGreed:** add OG/Twitter meta + WebPage/Breadcrumb/FAQ JSON-LD ([c163610](https://github.com/y0ngha/siglens/commit/c1636105b311cabd41d3e975de45c929af5ce441))
* **fearGreed:** add QUERY_KEYS.fearGreed factory ([53caa44](https://github.com/y0ngha/siglens/commit/53caa440fa92e6628e77a7e8b47454dcdad3db07))
* **fearGreed:** add SelfNormWarningBadge ([66ff023](https://github.com/y0ngha/siglens/commit/66ff023375061a590dea31a10d33de9494ffc646))
* **fearGreed:** add useFearGreed hook ([4171018](https://github.com/y0ngha/siglens/commit/41710181ac96b62e47b94d4a063ba34127cf6b17))
* **fearGreed:** compose FearGreedPage with Hero + Comparison + Groups + Historical ([0182862](https://github.com/y0ngha/siglens/commit/0182862be1f93f5281c2944f87116662dbae93b1))
* **fearGreed:** desktop 2-column layout (Hero+Comparison left, Groups right) ([e88e380](https://github.com/y0ngha/siglens/commit/e88e3807840d816d4d243b0f71072d6c234e5506))
* **fearGreed:** extract FearGreedGauge primitive + CNN-style mini gauges ([2b78ea9](https://github.com/y0ngha/siglens/commit/2b78ea938e32633dd6ce6d05ac02c75de96568b9))
* **fearGreed:** GroupBar score-color fill + bold extreme percentiles ([664652d](https://github.com/y0ngha/siglens/commit/664652d4eacadf606208f1d764da6ba192a22476))
* **fearGreed:** guide section + per-section h2 + CrossLinkCards expansion ([37f9807](https://github.com/y0ngha/siglens/commit/37f9807e9444ae496e800968aad6070163219bc4))
* **fearGreed:** hero gauge — needle indicator + tick labels + bigger sentiment label ([a621e06](https://github.com/y0ngha/siglens/commit/a621e066b94a11fe2f2e806c77c1b9c8637f28af))
* **fearGreed:** mount header chip in SymbolLayoutHeader ([36fdde1](https://github.com/y0ngha/siglens/commit/36fdde1d74b390d8c4dd4202de56c997ad47f159))
* **fearGreed:** replace NewsAugment with FearGreedCard in ChartContent ([a106317](https://github.com/y0ngha/siglens/commit/a106317728567e32553f81905aa9988b62a3edf1))
* **fearGreed:** SEO foundation (sr-only h1 + canonical helper + sitemap entry) ([4b837af](https://github.com/y0ngha/siglens/commit/4b837af0ec8748d2ccaeb554f023d3d5d9ae26b7))
* FMP Fundamental client (15 endpoint, FundamentalDataProvider 구현) ([2030fec](https://github.com/y0ngha/siglens/commit/2030fec7614651b78d0421c5aa0783abc3eccc84))
* FMP News + Earnings client (NewsProvider 구현) ([209c190](https://github.com/y0ngha/siglens/commit/209c19027403e6b2f5dece8bee9db5e94920be71))
* gpt, claude 변경될 형식에 맞춰 수정 ([be77a54](https://github.com/y0ngha/siglens/commit/be77a5445b6538724b1f274bb0a1180caa293d11))
* info tooltip 전체 영역에 대해 친절하게 개선 ([e30b156](https://github.com/y0ngha/siglens/commit/e30b156b07537bf07c23044e0a6837867487a7f8))
* InfoTooltip 보다 친절하게 개선 ([9a353a1](https://github.com/y0ngha/siglens/commit/9a353a1de92dd6a4587f2353aadd09a735b78f12))
* **legal:** add PolicyMarkdownBody component ([10b5063](https://github.com/y0ngha/siglens/commit/10b50632fe6c377279a92788909ceb6452480906))
* **lib:** add legal-toc extractor for h2 headings ([60cbea0](https://github.com/y0ngha/siglens/commit/60cbea060a6e4b0cf1676add9e80e2e38122b970))
* llm provider labels 변경 ([d268c0f](https://github.com/y0ngha/siglens/commit/d268c0fb0688594155f7a76157612170084796ed))
* news/earnings repository 구현 ([f5b2e12](https://github.com/y0ngha/siglens/commit/f5b2e12ff78488a86db2c2a5f74d2972fe2d51c6))
* news/earnings_calendar/earnings_reports Drizzle 스키마 + 마이그레이션 ([3aea8e8](https://github.com/y0ngha/siglens/commit/3aea8e8ac9a1344d507c02d981f0379b9b95dcbb))
* **news:** disable thinking budget for card analysis + refresh aggregate after new articles ([bb53db4](https://github.com/y0ngha/siglens/commit/bb53db4cdc3328e693f31f74b8076c2119dfc0ac))
* overall section markdown 적용 ([7d5f984](https://github.com/y0ngha/siglens/commit/7d5f984d7bd7e7dacf7ea84b3e075e19c533af66))
* premium model gate modal + useChat gating + chatAction guard ([dfe3966](https://github.com/y0ngha/siglens/commit/dfe39660c1589886944d467e118a8f7325c10c29))
* privacy에 gpt 추가 및 내용 수정 ([dbb4d48](https://github.com/y0ngha/siglens/commit/dbb4d48ba684d72f4ea2d065d07664539bafc819))
* **privacy:** render policy body from terms table ([f3f65dd](https://github.com/y0ngha/siglens/commit/f3f65dd542ba47ea9843b0ba3f20f0f2768609b7))
* PWA 기능 구현 (오프라인 지원, iOS 설치 가이드) ([a680b2e](https://github.com/y0ngha/siglens/commit/a680b2e93a8be983fa4d844ae3a68e3bb5423b03))
* **pwa:** add detectPwaEnvironment pure function with tests ([600460d](https://github.com/y0ngha/siglens/commit/600460dbb7f91066e00b9e2a715a2c235ba2e3db))
* **pwa:** add IosInstallModal with 3-step install guide ([b1f7af7](https://github.com/y0ngha/siglens/commit/b1f7af7996460bb47b2e504b894502c7e48a4759))
* **pwa:** add manual service worker with cache strategy ([80d19ef](https://github.com/y0ngha/siglens/commit/80d19ef6a11c2f094486673eb474b54c32530873))
* **pwa:** add offline fallback page and iOS install guide SVGs ([7791a35](https://github.com/y0ngha/siglens/commit/7791a3568b595fb5c6ca0cbd3646acbeeb4ffce1))
* **pwa:** add PwaBanner slim bar component ([a181457](https://github.com/y0ngha/siglens/commit/a18145757d962bd1b3b317f4dbf4ad8f47e258cd))
* **pwa:** add usePwaInstall hook with platform detection and install state ([752fd95](https://github.com/y0ngha/siglens/commit/752fd95b1fb2a93f8f146d464f1a2e5162bc47e7))
* **pwa:** dispatch pwa-trigger on analysis complete and 30s fallback ([fff08c5](https://github.com/y0ngha/siglens/commit/fff08c576a941ab49c838b6da259265767a107b1))
* **pwa:** enhance manifest with id, display_override, screenshots, shortcuts ([90dac6c](https://github.com/y0ngha/siglens/commit/90dac6c8cb50cdd0e97a72cd28a8338cd5b7347a))
* **pwa:** insert PwaBanner into root layout above Header ([3c814a2](https://github.com/y0ngha/siglens/commit/3c814a2056943d45dcf1310ac6a66e98b998bf67))
* rewrite news enrichment pipeline with poll-then-persist and client polling support ([9f41542](https://github.com/y0ngha/siglens/commit/9f4154279797f104335a777c26a725b4900c3cb4))
* rq로 리팩토링 및 회사명 추가 ([17f8efb](https://github.com/y0ngha/siglens/commit/17f8efb5d0fdc7bf06e60b19233ccb746b537771))
* **seed:** add privacy policy v1 markdown ([c9f3d35](https://github.com/y0ngha/siglens/commit/c9f3d358d3a711b796979bc27e8691276b7fae7a))
* **seed:** add seedTerms script with markdown parsing ([8a29431](https://github.com/y0ngha/siglens/commit/8a29431664d4c3960af161de8896bac752f6c170))
* **seed:** add terms of service v1 markdown ([36455ab](https://github.com/y0ngha/siglens/commit/36455abdc4dfc17c0b7e9442bf747cc7f0a20446))
* SEO 전면 개선 (49항목 / 4 Phase / 26 Task) ([e8ff0a6](https://github.com/y0ngha/siglens/commit/e8ff0a66291a2e5ea654e402874492e92745bd4e))
* **seo:** refresh sitewide SEO copy for fear-greed axis (4축 → 5축, sentiment → 분위기, 어닝/실적 동반) ([c4973a7](https://github.com/y0ngha/siglens/commit/c4973a7f68208beb607539b133ac1fb6f664ecdd))
* sign up은 force dynamic 처리 ([55a5da6](https://github.com/y0ngha/siglens/commit/55a5da6747b7f0ac346beacdc631ac1e8213b18a))
* Skills 카탈로그 fundamental/news 6종 추가 ([81456fc](https://github.com/y0ngha/siglens/commit/81456fc8b13e08fc1ca9fc6791cb67216dd460f7))
* **terms:** render terms body from terms table; drop unused effective date constant ([97a3675](https://github.com/y0ngha/siglens/commit/97a367589e3ddf4b61483b4c33a4c9d4fdbeb9c4))
* useEmailVerificationForms hook 추가 ([a89e76f](https://github.com/y0ngha/siglens/commit/a89e76fd0df77677bb1cc813844b326048d32c32))
* worker AI provider 고도화 — Claude/ChatGPT 추가 및 Gemini 파라미터화 ([3a40138](https://github.com/y0ngha/siglens/commit/3a40138868260b15f415a3f83f7e1dd8be67c0e1))

## [0.10.2](https://github.com/y0ngha/siglens/compare/v0.10.1...v0.10.2) (2026-04-28)

## [0.10.1](https://github.com/y0ngha/siglens/compare/v0.10.0...v0.10.1) (2026-04-28)


### Bug Fixes

* 모바일에서 헤더 티커검색 클릭이 안됨(검색 안되는 이슈 처리) ([db9e949](https://github.com/y0ngha/siglens/commit/db9e949be07b6dc0843b5fd9276b293feadb24f1))
* 심볼 분석 페이지 [SYMBOL]로 나는 이슈 처리 ([0f7e3e8](https://github.com/y0ngha/siglens/commit/0f7e3e89d398837a9bb074d33ccc49af96fc4d3e))

# [0.10.0](https://github.com/y0ngha/siglens/compare/v0.8.21...v0.10.0) (2026-04-27)


### Bug Fixes

* 350 리뷰 코멘트 반영 완료 ([9ac26ac](https://github.com/y0ngha/siglens/commit/9ac26acfc8d68952808fdb85c268542172e610ad)), closes [#7](https://github.com/y0ngha/siglens/issues/7)
* 383 리뷰 코멘트 반영 완료 ([b0d7eac](https://github.com/y0ngha/siglens/commit/b0d7eac5e00f5ad7d7716fb3231ed4987b2bb5a0))
* AI briefing retryDelay 제한 추가 및 유료 키 폴백 ([2bd5396](https://github.com/y0ngha/siglens/commit/2bd53961d93480207a935693e3e527c9bb6c4c00))
* briefing 재시도 딜레이 및 유료 키 폴백 로직 정리 ([389b137](https://github.com/y0ngha/siglens/commit/389b137830c74da7e2b46f1d5f9fda85d7fa9328))
* immutable pattern 및 import 통합 ([7a11cd7](https://github.com/y0ngha/siglens/commit/7a11cd714a60773a7aac8dd98be4187098cba161))
* MISTAKES.md violations (paradigm, error handling, test coverage) ([20be818](https://github.com/y0ngha/siglens/commit/20be8183cff297faa45441c819c14fb09245c62a)), closes [#21](https://github.com/y0ngha/siglens/issues/21) [#5](https://github.com/y0ngha/siglens/issues/5) [#2](https://github.com/y0ngha/siglens/issues/2)
* nameIsDiffrent 타입 오류 수정 ([4e66d7c](https://github.com/y0ngha/siglens/commit/4e66d7c6f84c889c2f9bceac63f72a7541599da6))
* PR [#345](https://github.com/y0ngha/siglens/issues/345) 리뷰 코멘트 반영 완료 ([443047a](https://github.com/y0ngha/siglens/commit/443047a07f511b5d9dc2bb4b2ffd06f2a718bec0))
* PR [#345](https://github.com/y0ngha/siglens/issues/345) 리뷰 코멘트 반영 완료 ([46bc618](https://github.com/y0ngha/siglens/commit/46bc618d0b8885b8bc6326c248f9fba4c839a2d1))
* PR [#379](https://github.com/y0ngha/siglens/issues/379) 리뷰 코멘트 반영 완료 ([e79ff8e](https://github.com/y0ngha/siglens/commit/e79ff8eac40716d55e9bf24f359e0cc953925f7b))
* PR [#380](https://github.com/y0ngha/siglens/issues/380) 리뷰 코멘트 반영 완료 ([2c4261b](https://github.com/y0ngha/siglens/commit/2c4261bd046331f3f73eb2c4f30dc89422408daf))
* PR [#380](https://github.com/y0ngha/siglens/issues/380) 리뷰 코멘트 반영 완료 ([0eda22e](https://github.com/y0ngha/siglens/commit/0eda22ef75c1c1aef4cd1e74653d0585feaff0a9))
* PR [#380](https://github.com/y0ngha/siglens/issues/380) 리뷰 코멘트 반영 완료 ([e501c56](https://github.com/y0ngha/siglens/commit/e501c56cab7b0adeb7fac0f13fe706f23cae065d))
* Restore domain/analysis modules and fix component/hook imports ([0354464](https://github.com/y0ngha/siglens/commit/0354464308425e3e755556639e6899726305b957)), closes [#384](https://github.com/y0ngha/siglens/issues/384)
* thinkingBudget 재시도 간 보존 및 Free→Paid 키 전환 시 상태 공유 ([#350](https://github.com/y0ngha/siglens/issues/350)) ([804871b](https://github.com/y0ngha/siglens/commit/804871b63b2a68b4f9182897f9c96891daca1234))
* 리뷰 코멘트 반영 완료 ([f40142c](https://github.com/y0ngha/siglens/commit/f40142c817ccb61c3d1b33203a76fb6353d5f931))
* 마켓 페이지 섹터 시그널 등락률 오류 ([05ebec2](https://github.com/y0ngha/siglens/commit/05ebec2fb6461cc4da62162948b95a8ec55dcf53))
* 백테스트 생성 스크립트 수정 ([a71ab47](https://github.com/y0ngha/siglens/commit/a71ab47fe02fa8bc9b0da967382c9e9dad52b3cb))
* 심볼 페이지 제목이 '[SYMBOL]' 플레이스홀더를 표시하는 문제 해결 ([4e7c1d2](https://github.com/y0ngha/siglens/commit/4e7c1d27c42cb50ea47aff4df9b5823004ad56e5))
* 재시도 로직 ESLint 위반 수정 ([#380](https://github.com/y0ngha/siglens/issues/380)) ([0179ddf](https://github.com/y0ngha/siglens/commit/0179ddf0d099a5e24586a1f516a30ca412e5a210))
* 중복 import 통합 및 dead code 제거 ([a115d46](https://github.com/y0ngha/siglens/commit/a115d46aaab7d785bcf03b9cbafb4b9a55e5035e))
* 채팅 모델 선택 UI 및 로직 개선 ([dc2c525](https://github.com/y0ngha/siglens/commit/dc2c525e9e1f43f6da016bb33b7f8da6e00c8656))
* 채팅 모델 선택기 유효성 검증 및 키보드 네비게이션 개선 ([cb161de](https://github.com/y0ngha/siglens/commit/cb161de58b1fab31e4c2a6acac3b704a46c43662))
* 채팅 패널 모델 선택 타이밍 버그 및 포커스 관리 개선 ([2384bfd](https://github.com/y0ngha/siglens/commit/2384bfdf63f83315a784bc1c9adf6e603ae20684))


### Features

* chatAction — model 파라미터 추가, server_busy(503) 에러 처리 ([91b6aa1](https://github.com/y0ngha/siglens/commit/91b6aa1384c2f7a256aaebda0d598f59748de25c))
* ChatModel 타입, server_busy 에러코드 추가 ([574a8eb](https://github.com/y0ngha/siglens/commit/574a8ebb35f8b210555a44686e8c1f17db3e73a4))
* ChatPanel 모델 선택 드롭다운 UI 및 접근성 개선 ([acbd165](https://github.com/y0ngha/siglens/commit/acbd165f1e354185e04ff5e8e9c20a9cba83016a))
* Gemini 모델 ID 상수 정의 (chatModels) ([3edb986](https://github.com/y0ngha/siglens/commit/3edb9866566aba894c71f912181d59628cc80001))
* Migrate core/infrastructure modules to @y0ngha/siglens-core ([ed16346](https://github.com/y0ngha/siglens/commit/ed16346a2f5d5bfacb6772edf54aad375f8bfeb8))
* useChat — selectedModel 상태 추가, server_busy 에러 메시지 ([50844f4](https://github.com/y0ngha/siglens/commit/50844f4461980958587af43b7d902678405a8eb6))
* worker gemini retry 허용 시간 30초로 변경 ([8315997](https://github.com/y0ngha/siglens/commit/8315997ff5938037f260c7029dcbf16d6f88909e))
* worker gemini 응답 분기 수정 ([cd90b17](https://github.com/y0ngha/siglens/commit/cd90b17f32b5f5bc7fbe0a067a15f6275b8c4b35))
* 로컬 지표 상수 및 신호 함수 마이그레이션, 안정성 강화 ([58257fd](https://github.com/y0ngha/siglens/commit/58257fdd273b0e52463453da7af9d6103c1a5dd9))
* 분석 패널 및 채팅 패널 마크다운 개선 ([5d71793](https://github.com/y0ngha/siglens/commit/5d717931514dc9219a3fe9bd8ac5357033853e9e))
* 이번 주 할 일 불러올 때 markdown도 제대로 불러오도록 처리 ([e9b529c](https://github.com/y0ngha/siglens/commit/e9b529ce71599b6538f596cd00f2180cb69d6efa))

# [0.9.0](https://github.com/y0ngha/siglens/compare/v0.8.21...v0.9.0) (2026-04-27)


### Bug Fixes

* 350 리뷰 코멘트 반영 완료 ([9ac26ac](https://github.com/y0ngha/siglens/commit/9ac26acfc8d68952808fdb85c268542172e610ad)), closes [#7](https://github.com/y0ngha/siglens/issues/7)
* 383 리뷰 코멘트 반영 완료 ([b0d7eac](https://github.com/y0ngha/siglens/commit/b0d7eac5e00f5ad7d7716fb3231ed4987b2bb5a0))
* AI briefing retryDelay 제한 추가 및 유료 키 폴백 ([2bd5396](https://github.com/y0ngha/siglens/commit/2bd53961d93480207a935693e3e527c9bb6c4c00))
* briefing 재시도 딜레이 및 유료 키 폴백 로직 정리 ([389b137](https://github.com/y0ngha/siglens/commit/389b137830c74da7e2b46f1d5f9fda85d7fa9328))
* immutable pattern 및 import 통합 ([7a11cd7](https://github.com/y0ngha/siglens/commit/7a11cd714a60773a7aac8dd98be4187098cba161))
* MISTAKES.md violations (paradigm, error handling, test coverage) ([20be818](https://github.com/y0ngha/siglens/commit/20be8183cff297faa45441c819c14fb09245c62a)), closes [#21](https://github.com/y0ngha/siglens/issues/21) [#5](https://github.com/y0ngha/siglens/issues/5) [#2](https://github.com/y0ngha/siglens/issues/2)
* nameIsDiffrent 타입 오류 수정 ([4e66d7c](https://github.com/y0ngha/siglens/commit/4e66d7c6f84c889c2f9bceac63f72a7541599da6))
* PR [#345](https://github.com/y0ngha/siglens/issues/345) 리뷰 코멘트 반영 완료 ([443047a](https://github.com/y0ngha/siglens/commit/443047a07f511b5d9dc2bb4b2ffd06f2a718bec0))
* PR [#345](https://github.com/y0ngha/siglens/issues/345) 리뷰 코멘트 반영 완료 ([46bc618](https://github.com/y0ngha/siglens/commit/46bc618d0b8885b8bc6326c248f9fba4c839a2d1))
* PR [#379](https://github.com/y0ngha/siglens/issues/379) 리뷰 코멘트 반영 완료 ([e79ff8e](https://github.com/y0ngha/siglens/commit/e79ff8eac40716d55e9bf24f359e0cc953925f7b))
* PR [#380](https://github.com/y0ngha/siglens/issues/380) 리뷰 코멘트 반영 완료 ([2c4261b](https://github.com/y0ngha/siglens/commit/2c4261bd046331f3f73eb2c4f30dc89422408daf))
* PR [#380](https://github.com/y0ngha/siglens/issues/380) 리뷰 코멘트 반영 완료 ([0eda22e](https://github.com/y0ngha/siglens/commit/0eda22ef75c1c1aef4cd1e74653d0585feaff0a9))
* PR [#380](https://github.com/y0ngha/siglens/issues/380) 리뷰 코멘트 반영 완료 ([e501c56](https://github.com/y0ngha/siglens/commit/e501c56cab7b0adeb7fac0f13fe706f23cae065d))
* Restore domain/analysis modules and fix component/hook imports ([0354464](https://github.com/y0ngha/siglens/commit/0354464308425e3e755556639e6899726305b957)), closes [#384](https://github.com/y0ngha/siglens/issues/384)
* thinkingBudget 재시도 간 보존 및 Free→Paid 키 전환 시 상태 공유 ([#350](https://github.com/y0ngha/siglens/issues/350)) ([804871b](https://github.com/y0ngha/siglens/commit/804871b63b2a68b4f9182897f9c96891daca1234))
* 리뷰 코멘트 반영 완료 ([f40142c](https://github.com/y0ngha/siglens/commit/f40142c817ccb61c3d1b33203a76fb6353d5f931))
* 마켓 페이지 섹터 시그널 등락률 오류 ([05ebec2](https://github.com/y0ngha/siglens/commit/05ebec2fb6461cc4da62162948b95a8ec55dcf53))
* 백테스트 생성 스크립트 수정 ([a71ab47](https://github.com/y0ngha/siglens/commit/a71ab47fe02fa8bc9b0da967382c9e9dad52b3cb))
* 심볼 페이지 제목이 '[SYMBOL]' 플레이스홀더를 표시하는 문제 해결 ([4e7c1d2](https://github.com/y0ngha/siglens/commit/4e7c1d27c42cb50ea47aff4df9b5823004ad56e5))
* 재시도 로직 ESLint 위반 수정 ([#380](https://github.com/y0ngha/siglens/issues/380)) ([0179ddf](https://github.com/y0ngha/siglens/commit/0179ddf0d099a5e24586a1f516a30ca412e5a210))
* 중복 import 통합 및 dead code 제거 ([a115d46](https://github.com/y0ngha/siglens/commit/a115d46aaab7d785bcf03b9cbafb4b9a55e5035e))
* 채팅 모델 선택 UI 및 로직 개선 ([dc2c525](https://github.com/y0ngha/siglens/commit/dc2c525e9e1f43f6da016bb33b7f8da6e00c8656))
* 채팅 모델 선택기 유효성 검증 및 키보드 네비게이션 개선 ([cb161de](https://github.com/y0ngha/siglens/commit/cb161de58b1fab31e4c2a6acac3b704a46c43662))
* 채팅 패널 모델 선택 타이밍 버그 및 포커스 관리 개선 ([2384bfd](https://github.com/y0ngha/siglens/commit/2384bfdf63f83315a784bc1c9adf6e603ae20684))


### Features

* chatAction — model 파라미터 추가, server_busy(503) 에러 처리 ([91b6aa1](https://github.com/y0ngha/siglens/commit/91b6aa1384c2f7a256aaebda0d598f59748de25c))
* ChatModel 타입, server_busy 에러코드 추가 ([574a8eb](https://github.com/y0ngha/siglens/commit/574a8ebb35f8b210555a44686e8c1f17db3e73a4))
* ChatPanel 모델 선택 드롭다운 UI 및 접근성 개선 ([acbd165](https://github.com/y0ngha/siglens/commit/acbd165f1e354185e04ff5e8e9c20a9cba83016a))
* Gemini 모델 ID 상수 정의 (chatModels) ([3edb986](https://github.com/y0ngha/siglens/commit/3edb9866566aba894c71f912181d59628cc80001))
* Migrate core/infrastructure modules to @y0ngha/siglens-core ([ed16346](https://github.com/y0ngha/siglens/commit/ed16346a2f5d5bfacb6772edf54aad375f8bfeb8))
* useChat — selectedModel 상태 추가, server_busy 에러 메시지 ([50844f4](https://github.com/y0ngha/siglens/commit/50844f4461980958587af43b7d902678405a8eb6))
* worker gemini retry 허용 시간 30초로 변경 ([8315997](https://github.com/y0ngha/siglens/commit/8315997ff5938037f260c7029dcbf16d6f88909e))
* worker gemini 응답 분기 수정 ([cd90b17](https://github.com/y0ngha/siglens/commit/cd90b17f32b5f5bc7fbe0a067a15f6275b8c4b35))
* 로컬 지표 상수 및 신호 함수 마이그레이션, 안정성 강화 ([58257fd](https://github.com/y0ngha/siglens/commit/58257fdd273b0e52463453da7af9d6103c1a5dd9))
* 분석 패널 및 채팅 패널 마크다운 개선 ([5d71793](https://github.com/y0ngha/siglens/commit/5d717931514dc9219a3fe9bd8ac5357033853e9e))
* 이번 주 할 일 불러올 때 markdown도 제대로 불러오도록 처리 ([e9b529c](https://github.com/y0ngha/siglens/commit/e9b529ce71599b6538f596cd00f2180cb69d6efa))

## [0.8.21](https://github.com/y0ngha/siglens/compare/v0.8.20...v0.8.21) (2026-04-21)


### Bug Fixes

* 리포트 복사시 } 잘못 들어가는 것 수정 ([84d79f6](https://github.com/y0ngha/siglens/commit/84d79f6b8e5cd7065bf3ddb7ceb40a883c169d32))


### Features

* AI 분석 툴팁 문구 변경 ([e89d7e8](https://github.com/y0ngha/siglens/commit/e89d7e8752caa49f44df02a1753c38e2ecb6d7ef))

## [0.8.20](https://github.com/y0ngha/siglens/compare/v0.8.19...v0.8.20) (2026-04-21)


### Bug Fixes

* market에서 브리핑 안보이던 것 수정 ([4969868](https://github.com/y0ngha/siglens/commit/496986847d6602263ac5563e7b66d3240dafa8e4))
* 마켓 데이터 보여줄 때 등락률 제대로 안보여주던 것 수정 ([ee3cde7](https://github.com/y0ngha/siglens/commit/ee3cde73dc8841472cd2e573095436523532763c))

## [0.8.19](https://github.com/y0ngha/siglens/compare/v0.8.18...v0.8.19) (2026-04-21)


### Bug Fixes

* 브리핑 데이터 가져올 때 무한로딩 걸리는 버그 수정 ([05c6da6](https://github.com/y0ngha/siglens/commit/05c6da63c84aa6671e9ae98591be7ce62e051c28))

## [0.8.18](https://github.com/y0ngha/siglens/compare/v0.8.17...v0.8.18) (2026-04-21)


### Bug Fixes

* PR [#344](https://github.com/y0ngha/siglens/issues/344) Round 15 리뷰 코멘트 반영 (instanceof 타입 가드 적용, RiskBadge 타입 강화) ([a3f4d17](https://github.com/y0ngha/siglens/commit/a3f4d179252ac2dee60e9e67beb1458b498f78de))
* 라우팅 계층 리팩토링 Round 5 - 테스트 커버리지 및 코드 정리 ([06addb3](https://github.com/y0ngha/siglens/commit/06addb39bbf704edee10b3cb7b202529d47d9941))
* 리뷰 fix ([1e26c71](https://github.com/y0ngha/siglens/commit/1e26c71c3223e7d2d581109a65802f540b9a73cd))
* 리뷰 fix ([7f28fad](https://github.com/y0ngha/siglens/commit/7f28fad210daf7fc0f345880cda200f567df77eb))


### Features

* 백테스팅 datasetJsonLd license 추가 ([d420a35](https://github.com/y0ngha/siglens/commit/d420a359210b6a0fe03d923fa09a90d9d1bf7bcc))


### Reverts

* claude code review action ([3504cbc](https://github.com/y0ngha/siglens/commit/3504cbce173a3ac12c58e7584a0427b19f6056f5))
* claude code review action ([4e2ded0](https://github.com/y0ngha/siglens/commit/4e2ded094dfb309aac7613c4323a290adea50d3d))

## [0.8.17](https://github.com/y0ngha/siglens/compare/v0.8.16...v0.8.17) (2026-04-20)


### Bug Fixes

* address PR [#342](https://github.com/y0ngha/siglens/issues/342) review comments (round 8) ([a95091d](https://github.com/y0ngha/siglens/commit/a95091da590b3047f555213391530079528a4f13))
* ensure TP array ascending order after fallback substitution ([95602b5](https://github.com/y0ngha/siglens/commit/95602b506d341121f473fd1115722733d8f8d53d))
* getTooltipPosition 호출과 ReconciledLevelsBlockFromRecProps 인터페이스 추출 ([27bad02](https://github.com/y0ngha/siglens/commit/27bad02a288f58820cbbdb44b581ad37562ba23a))
* lint 오류 해결 ([9fb84bc](https://github.com/y0ngha/siglens/commit/9fb84bcc2600cea7c08ae085b6f3b4284f61cdb5))
* market 페이지 내 suspense boundary 오류 수정 ([db2a461](https://github.com/y0ngha/siglens/commit/db2a4614e13fb6a32e86fbcfd4824d5a37ecee90))
* PR [#342](https://github.com/y0ngha/siglens/issues/342) 리뷰 코멘트 반영 ([14fb3c2](https://github.com/y0ngha/siglens/commit/14fb3c23ca84f07e0e5235b13d72a70d3b287466))
* TP filter와 tooltip position 파라미터 정정 ([fa0dbf5](https://github.com/y0ngha/siglens/commit/fa0dbf5688be8275dfca7049991dde9078b5dd92))


### Features

* **analysis/ui:** add reconciled-levels block with tooltip in info panel ([1c8eb39](https://github.com/y0ngha/siglens/commit/1c8eb39c8f16e507ce08bbd2275600d943997363))
* **analysis:** add reconcileBullishActionRecommendation for production SL/TP safety ([7d2821e](https://github.com/y0ngha/siglens/commit/7d2821e377cf9dd73b92f62416a4d697b9ae9b9f))
* **analysis:** integrate SL/TP reconciliation into production AI pipeline ([091cdf6](https://github.com/y0ngha/siglens/commit/091cdf62cb11165db214b20d69da33233807378f))
* **backtest:** add AI SL/TP validation and ATR-based fallback resolver ([96dd49b](https://github.com/y0ngha/siglens/commit/96dd49b7a89181edb56b26ef9d6bd368ccc2b5f0))
* **backtest:** integrate SL/TP resolver into generate-backtest ([aea504d](https://github.com/y0ngha/siglens/commit/aea504dc12ffb47bb70b634e49faabfa1c65b459))
* **chart:** render reconciled SL/TP lines (dashed, "(보정)" label) ([4692113](https://github.com/y0ngha/siglens/commit/46921133ab12f6c6a731067c832895b1f0a0ef5d)), closes [#n](https://github.com/y0ngha/siglens/issues/n)
* **market:** add infoMessage prop and mixed variant to SignalSubsection ([a5428ed](https://github.com/y0ngha/siglens/commit/a5428edbcb8fad64301bd465c75cfb6d42382ac8))
* **market:** 섹터 신호 탐색 혼재 영역 추가 ([ef67a40](https://github.com/y0ngha/siglens/commit/ef67a40373710ec3ebe31022b012a9c9e848652e))
* **types:** add ReconciledActionLevels + reconciledLevels field on ActionRecommendation ([ca8b335](https://github.com/y0ngha/siglens/commit/ca8b335076eaf9f59d4226f35d70baf336364ac7))
* worker에서 retry 시간 이후 시도할 수 있다면, 시도하도록 처리 ([1eb842b](https://github.com/y0ngha/siglens/commit/1eb842b676b5c81bcf17285a84f839c22c72775c))
* worker에서 retry 허용 시간을 60초로 수정 ([3a81bf0](https://github.com/y0ngha/siglens/commit/3a81bf0103930d4e4309174c7e8bb20855c18038))

## [0.8.16](https://github.com/y0ngha/siglens/compare/v0.8.15...v0.8.16) (2026-04-20)


### Bug Fixes

* **#331:** address review round 2 blockers ([7414d0f](https://github.com/y0ngha/siglens/commit/7414d0fd0a653b9be7aa780821974adb33968221)), closes [#331](https://github.com/y0ngha/siglens/issues/331) [#7](https://github.com/y0ngha/siglens/issues/7)
* **#331:** address review round 3 blocker and suggestions ([303a38d](https://github.com/y0ngha/siglens/commit/303a38ddd60384d3ef8e7032c125f60557238959)), closes [#331](https://github.com/y0ngha/siglens/issues/331) [#5](https://github.com/y0ngha/siglens/issues/5)
* **#331:** move size-specific icons to public/ to avoid Next.js icon convention conflict ([de92280](https://github.com/y0ngha/siglens/commit/de922809085538246243658891bbfe4195ff999c)), closes [#331](https://github.com/y0ngha/siglens/issues/331)
* **#331:** preserve header logo transparency with unoptimized ([4825924](https://github.com/y0ngha/siglens/commit/4825924adcf547b7ecc3ec9241ebd207a226b311)), closes [#331](https://github.com/y0ngha/siglens/issues/331)
* **#331:** resolve header mobile overflow and lg indent misalignment ([536bfb2](https://github.com/y0ngha/siglens/commit/536bfb2f3bf0d76b680b6a6e3bd6aed1ee0f82f0))
* **#333:** apply PR review fixes — type import path, save-effect storageKey bug, expire NX, test coverage, as assertion ([f5bcef9](https://github.com/y0ngha/siglens/commit/f5bcef9d4407b5683fd477f09801fa58afc74424))
* address PR [#339](https://github.com/y0ngha/siglens/issues/339) review comments ([4689510](https://github.com/y0ngha/siglens/commit/4689510a72a3c4dd02cffea221a93ab48eb49ac0))
* address PR [#339](https://github.com/y0ngha/siglens/issues/339) review comments (round 3) ([fb945bd](https://github.com/y0ngha/siglens/commit/fb945bda42278bba70320eeba0aed82b36c0fc12))
* address PR [#339](https://github.com/y0ngha/siglens/issues/339) review comments (round 4) ([62cd300](https://github.com/y0ngha/siglens/commit/62cd300d868fc5d06ba6aefc824f3ecc7ffb4b4d))
* address PR [#339](https://github.com/y0ngha/siglens/issues/339) review comments (round 5) ([33aa32b](https://github.com/y0ngha/siglens/commit/33aa32bb71721aeffcad183189f4cb47754fcbb8))
* ai backtests thinking budget 수정 ([178dec2](https://github.com/y0ngha/siglens/commit/178dec2e5f79b4642126f1d9625893152f6598c8))
* AI 분석 시 인덱스 심볼 fmpSymbol 전달 누락 수정 ([2b0a861](https://github.com/y0ngha/siglens/commit/2b0a861dae9b5c090403a2c11f5bde000c58b2dc))
* **backtest:** FMP /stable returns flat array not {historical} ([47fc506](https://github.com/y0ngha/siglens/commit/47fc506b2844daf34f461beb8020631576df4983))
* **backtest:** retry on Gemini 503 with exponential backoff ([83be2b4](https://github.com/y0ngha/siglens/commit/83be2b40a9fa929301a105dcc31814801de87994))
* **backtest:** switch to paid Gemini API (GEMINI_CHAT_API_KEY) ([6d5cd92](https://github.com/y0ngha/siglens/commit/6d5cd92d2b0796f4e17e5c5a5cd4c7615ccb6eb9))
* **backtest:** truncate AI summary at sentence boundary (250 chars) ([6a44c51](https://github.com/y0ngha/siglens/commit/6a44c51da2a9220842bef430d868e680ee7fee3b))
* barsApi 날짜 형식을 RFC3339으로 표준화 ([96a3cb2](https://github.com/y0ngha/siglens/commit/96a3cb236f4c67c1c6e0706521ab61ce3229a234))
* cap stored chat messages at 40; fix vaul aria-hidden hydration mismatch ([28ee730](https://github.com/y0ngha/siglens/commit/28ee730625f89e42e1caf6c0e8190622292e3747))
* **chat:** export token constants, remove console.error, deduplicate test setup ([bab5515](https://github.com/y0ngha/siglens/commit/bab5515b274555698b1dc1d3c6d7b64f2af3a14e))
* **chat:** move ChatPromptPayload to domain/types, fix test placement, add branch coverage ([1baa314](https://github.com/y0ngha/siglens/commit/1baa314f9151019ab31c7afcdd2afd63fedfb46a))
* **chat:** remove dead mock, add response.text null branch test ([ae15769](https://github.com/y0ngha/siglens/commit/ae15769e78e00ef96dad01dab58f0c45a7fb05f8))
* **chat:** remove unused LOADING_MESSAGES constant from useChat ([5861649](https://github.com/y0ngha/siglens/commit/586164998688a9489b851935b7dceb381cf77e6f))
* **chat:** reorder key check, extract fallback helper, add 429 fallback test ([1a45cda](https://github.com/y0ngha/siglens/commit/1a45cdaf745b6ed931721054e4c8692270d7d72a))
* drawerEl 스타일 리셋으로 인한 바텀시트 숨김 버그 수정 ([d7789c3](https://github.com/y0ngha/siglens/commit/d7789c3978f998421b3194b53800239266ba1698))
* lint & hydration error 수정 ([b31974c](https://github.com/y0ngha/siglens/commit/b31974c409f60e87ea7f06c61ea73e252726d9ea))
* PR [#326](https://github.com/y0ngha/siglens/issues/326) 리뷰 코멘트 반영 — translateAndCache fmpSymbol 누락 수정 및 코드 개선 ([c316872](https://github.com/y0ngha/siglens/commit/c316872d2dc7f59e3089053889591cc8724e04ad))
* PR [#326](https://github.com/y0ngha/siglens/issues/326) 리뷰 코멘트 반영 — useTimeframeChange hook 선언 순서 수정 ([4704a82](https://github.com/y0ngha/siglens/commit/4704a82299a85203b0384803d590e013ec0fdf19))
* restore CHAT_MODEL_DISPLAY_NAME constant value in ChatPanel ([aacd7d2](https://github.com/y0ngha/siglens/commit/aacd7d2b60fc12e2800b900b1a8476b4bc7fa2ed))
* review comments round 3 — eslint-disable removal, type assertions, and test coverage ([f9cae2b](https://github.com/y0ngha/siglens/commit/f9cae2b92be9e60f2ac5f856a1c1799f4ded0ec2))
* **signals:** reuse buildBarsWithCloses helper and add phase assertion ([e24d348](https://github.com/y0ngha/siglens/commit/e24d348dd9e748a2bed13ec6195f59196621c7e9))
* smc 스킬 잘못된 구조로 반환되던 문제 수정 ([02513d5](https://github.com/y0ngha/siglens/commit/02513d5269dab96d1c5c24e39c66d6adeecdf1dd))
* symbol 페이지 이탈 시 스크롤 복원 및 가격 달러 표시 추가 ([642224b](https://github.com/y0ngha/siglens/commit/642224bc3f0c70950b3df926e118213f1ecd69a6))
* update popular tickers scripts toSorted > sort ([9bee4a3](https://github.com/y0ngha/siglens/commit/9bee4a30ce3bddef689ecc4fed141ec13f31f774))
* update SignalBadge labels and validate schema for multi-signal backtest ([ccbe6b7](https://github.com/y0ngha/siglens/commit/ccbe6b78a08e0dc90f9b9e19aa6c10140cb55b26))
* 마켓 요약 패널 리뷰 피드백 반영 ([0868f7c](https://github.com/y0ngha/siglens/commit/0868f7c3e711c706f2b45b9b0cd5d92f48182924))
* 모바일 분석 sheet 높이 유지로 숨김 버그 해결 ([c53d30e](https://github.com/y0ngha/siglens/commit/c53d30eb6a135bca2242e54e815dad7e3cd7852d))
* 시장 브리핑 성능 최적화 및 타입 안정성 개선 ([353f3f3](https://github.com/y0ngha/siglens/commit/353f3f31ca50a6e97587c5afdca065fcc7087f9e))
* 차트 컨테이너 제거 시 autoSize ResizeObserver RAF 에러 수정 ([d456770](https://github.com/y0ngha/siglens/commit/d4567709f11fe4119fbfad266f59fc6e21f8fde4))
* 캐시된 마켓 브리핑 데이터 정규화 처리 ([2a7497f](https://github.com/y0ngha/siglens/commit/2a7497fd081a3016a6f3dc4f8dd15ab132263dbe))


### Features

* /backtesting 페이지 — AI 기술적 분석 백테스팅 결과 공개 ([b3b254f](https://github.com/y0ngha/siglens/commit/b3b254fb0c46b5e8b153cb11fe4138224498431f))
* **#329:** add /market OG image ([cf760be](https://github.com/y0ngha/siglens/commit/cf760be333a7c85bc9a7feea7a011b17b2aaf68b)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add /market RSC page with HydrationBoundary ([ac2ea55](https://github.com/y0ngha/siglens/commit/ac2ea55c77a3b4fb76e61ee747c19a95efa1613b)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add /market to sitemap and home link ([f0fcb61](https://github.com/y0ngha/siglens/commit/f0fcb61bfe21d374b349b879a7d64aa3ff0dd012)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add anticipation signal helpers (pivot/%B/slope/percentile) ([fce3838](https://github.com/y0ngha/siglens/commit/fce3838a9fd1a2b434149e3ea2b39d81cf2efa15)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add Bollinger bounce/breakout signal detectors ([83f4149](https://github.com/y0ngha/siglens/commit/83f414969d2aae7131612d8aa1cd2dde81965f81)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add Bollinger squeeze detectors (3-condition AND) ([879a7a1](https://github.com/y0ngha/siglens/commit/879a7a1cdb8ad1f4acd726284fea00cd7d65e339)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add classifyTrend for signal trend gate ([b9531b4](https://github.com/y0ngha/siglens/commit/b9531b4b02dd889b78cb9d6e8b9c335c2375152e)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add detectSignals aggregator and skip type re-export ([1e65937](https://github.com/y0ngha/siglens/commit/1e659374261b4464ee480ea309b07f4c6a201b2c)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add global header with search and navigation ([805b916](https://github.com/y0ngha/siglens/commit/805b91625fd50b9ddd70cc98141c9b63400619b2)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add Golden/Death cross signal detectors ([963692d](https://github.com/y0ngha/siglens/commit/963692d9134ca935d33cad6947239357d1c08c4a)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add MACD cross signal detectors ([d0cf622](https://github.com/y0ngha/siglens/commit/d0cf62220813f1c4a0c02bb9b2ca17bb0cafadf1)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add MACD histogram convergence detectors ([c9bc2d3](https://github.com/y0ngha/siglens/commit/c9bc2d389e65bea25f3ee3d81cf1141a2f24d78a)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add reduced-motion utility and sector-panel-bg ([54de6a6](https://github.com/y0ngha/siglens/commit/54de6a6ee0f2b888047a41c7a23001b665508d87)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add RSI over/oversold signal detectors ([bccaf54](https://github.com/y0ngha/siglens/commit/bccaf54ebdb24722f1add36c5ee241866a25fb66)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add RSI regular divergence detectors ([7ef26d5](https://github.com/y0ngha/siglens/commit/7ef26d54e3b9139b9111df8129065fe9612e1b43)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add SECTOR_STOCKS constant (68 stocks, 11 sectors) ([107c500](https://github.com/y0ngha/siglens/commit/107c500557b9c7b87357e49cb2a1fa5042e7b288)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add SectorSignalPanel main client logic ([5e0d292](https://github.com/y0ngha/siglens/commit/5e0d292b4b41b050c3568c2fe11720c2ec3f6ebd)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add SectorSignalPanelContainer RSC ([baea5db](https://github.com/y0ngha/siglens/commit/baea5db1446982c0122042bde43f6df3d189e7ca)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add SectorSignalPanelSkeleton ([8950215](https://github.com/y0ngha/siglens/commit/8950215444c29874091f355058ae72d0e619585e)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add sectorSignalsApi infrastructure layer ([696b658](https://github.com/y0ngha/siglens/commit/696b6584081ec1bfdac6d4f1d13e5721b69abb3f)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add SectorTabs component ([484c41e](https://github.com/y0ngha/siglens/commit/484c41eb11610c90f640ae10fa4530f5026f9306)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add signal detection constants ([1073d12](https://github.com/y0ngha/siglens/commit/1073d123a257ed4a150dcdbed11b02dece834af9)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add signal domain types ([b95a7e5](https://github.com/y0ngha/siglens/commit/b95a7e5a745ed1bdea8467cfc87f6308613fcfbd)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add SignalBadge component ([e651317](https://github.com/y0ngha/siglens/commit/e65131726a9f6113548531ff04e46e8bd89dbf3e)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add SignalStockCard component ([a6b4aea](https://github.com/y0ngha/siglens/commit/a6b4aea96f38d337e53caf5a8fe1a84c203f0d48)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add SignalSubsection component ([4169d1a](https://github.com/y0ngha/siglens/commit/4169d1a4e7b0f8b9ac24b13b3509f3552ea57c6b)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add SignalTypeGuide for SEO thin-content ([c31dce2](https://github.com/y0ngha/siglens/commit/c31dce2543bd9d35b67b13935089d85a27bf73ab)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add StrictModeToggle component ([4ec21ca](https://github.com/y0ngha/siglens/commit/4ec21ca70c8518a8ef38b1b6948e27131136c87d)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add support/resistance proximity detectors ([cc3bf23](https://github.com/y0ngha/siglens/commit/cc3bf23cf2ec425ed47c1825d87039b97eeb6f96)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#329:** add timeframes, quantum sector, and review fixes ([b345aa8](https://github.com/y0ngha/siglens/commit/b345aa872537d7a1947b0a30d0cf978e61f61081)), closes [#329](https://github.com/y0ngha/siglens/issues/329) [#331](https://github.com/y0ngha/siglens/issues/331)
* **#329:** add useStrictModeToggle hook ([f6702ce](https://github.com/y0ngha/siglens/commit/f6702cec2d639740eb219557c4714693b44264b9)), closes [#329](https://github.com/y0ngha/siglens/issues/329)
* **#332:** add ChatPanel component ([cbeeb98](https://github.com/y0ngha/siglens/commit/cbeeb982271293956c600db42f90f31cd40809dd)), closes [#332](https://github.com/y0ngha/siglens/issues/332)
* **#332:** fix ChatPanel hook order, inline styles, inputRef ([b1a5a5c](https://github.com/y0ngha/siglens/commit/b1a5a5c59608106cc61f9565e8b5e74457ad35c5))
* **#332:** implement useChat hook with chatStorage utils ([717d525](https://github.com/y0ngha/siglens/commit/717d5255069b0107a0018fd5b5b1fbf8835112c2)), closes [#332](https://github.com/y0ngha/siglens/issues/332)
* **#332:** integrate ChatPanel desktop/mobile and update privacy policy ([03aaf8a](https://github.com/y0ngha/siglens/commit/03aaf8a0ad87755731768c5f9a86f26df69b10bc)), closes [#332](https://github.com/y0ngha/siglens/issues/332)
* **#332:** replace inline chat panel with floating chatbot widget on desktop ([e8e8e9e](https://github.com/y0ngha/siglens/commit/e8e8e9e21d6ae4aa3f2cebcae38e6ed4128c04d8)), closes [#332](https://github.com/y0ngha/siglens/issues/332)
* **#332:** show analysis-updated banner only when analysis is newer than last chat; show remaining tokens on mount ([180aeae](https://github.com/y0ngha/siglens/commit/180aeae4e9188451fe2358c2188482f7d4b4e024)), closes [#332](https://github.com/y0ngha/siglens/issues/332)
* **#332:** show remaining daily question count in chat input label ([74de4c8](https://github.com/y0ngha/siglens/commit/74de4c868b0f86c4178f57485cca685584f0965f)), closes [#332](https://github.com/y0ngha/siglens/issues/332)
* add /backtesting page with components and SEO metadata ([8d4a55a](https://github.com/y0ngha/siglens/commit/8d4a55a2d428a307af0c850d16d6b6923201a2a7))
* add /backtesting to sitemap with priority 0.9 ([da28603](https://github.com/y0ngha/siglens/commit/da2860308b023fccd8a3a419558cb581595d2e46))
* add BacktestCase, BacktestData types to domain/types ([47a0e24](https://github.com/y0ngha/siglens/commit/47a0e2416778607bde5e854e829b1c303dc62fee))
* add BacktestCaseCard component ([e6cc1bf](https://github.com/y0ngha/siglens/commit/e6cc1bf9cf360efaea87252986ab066b37d5292b))
* add BacktestCaseList component with monthly grouping ([2425ad6](https://github.com/y0ngha/siglens/commit/2425ad624d89ac528df13f6ab9f94fbe0a15e938))
* add BacktestHero component ([a891693](https://github.com/y0ngha/siglens/commit/a8916932ee1371128f44ad5c6b246108bd8d3eaf))
* add backtesting CTA banner to homepage ([a0d9a1f](https://github.com/y0ngha/siglens/commit/a0d9a1f98454e6b9d6651ec9160f061ba52f2c06))
* add backtesting SEO constants ([535406a](https://github.com/y0ngha/siglens/commit/535406ad632b5c0e2e91b7973f6644fa234e7b04))
* add BacktestTabs client component with a11y and URL state ([b7a24fb](https://github.com/y0ngha/siglens/commit/b7a24fba0a10b422cd4eb76b25e924c86a4366a9))
* add callGeminiScript with MAX_TOKENS handling and generate-backtest script ([c4c5fbb](https://github.com/y0ngha/siglens/commit/c4c5fbb7cbd497e182516d0d723121fa95d666c8))
* add markdown rendering for AI chat assistant messages ([3c85308](https://github.com/y0ngha/siglens/commit/3c853088ea39189632633d51b1455d467aaaba01))
* add validateBacktestData with tests ([4c78d94](https://github.com/y0ngha/siglens/commit/4c78d942b287d5fa66a71cb80f42255a0da0ae26))
* AI 대화·시장 현황 기능 반영 SEO 최적화 ([de9fe16](https://github.com/y0ngha/siglens/commit/de9fe16981b3f8da48a4f09022d4e3b58b5c0cd1))
* AI 브리핑 생성 시각 표시 추가 ([3608f66](https://github.com/y0ngha/siglens/commit/3608f66354e98f205f690561a9f8cdf6bc12b148))
* AssetInfo.fmpSymbol로 지수 심볼 bars 조회 구현 ([9f264f8](https://github.com/y0ngha/siglens/commit/9f264f8e6b0c4a161e91ce6d53ee2fa78fd786e4))
* **backtest:** add disclaimer "실제 데이터 기반 회귀 테스트" ([5f694b3](https://github.com/y0ngha/siglens/commit/5f694b31e7ff9608dafbf98143ded7ca571e7be9))
* **backtest:** add signalTypeToTagLabel with bullish-only map ([d14e9bf](https://github.com/y0ngha/siglens/commit/d14e9bfb9feb674102c861160602cac0f1f8a7b4))
* **backtest:** add simulateExit pure function with SL/TP/time ([32749a3](https://github.com/y0ngha/siglens/commit/32749a3ec5e01059a758c2717a9277854fa2579e))
* **backtest:** extend BacktestAiAnalysis with AI price predictions for UI trust viz ([2c3988d](https://github.com/y0ngha/siglens/commit/2c3988d93a7709eb1785c60d64eed320f0389788))
* **backtest:** extend period to 2 years (2024.04 – 2026.04) ([5b5d58a](https://github.com/y0ngha/siglens/commit/5b5d58a3e852656150e7e5da7882f626fdae25bd))
* **backtest:** replace CRWD with LLY (partial re-run to preserve other tickers) ([0dcbd10](https://github.com/y0ngha/siglens/commit/0dcbd10d334137cc5f5faa8bab1b4e359c1ffb07))
* **backtest:** replace MSFT with WMT (partial re-run) ([643295c](https://github.com/y0ngha/siglens/commit/643295c5239714d0490040d71a40a79ed2a4ef6d))
* **backtest:** replace MSTR with AVGO (more stable market leader) ([0cf5121](https://github.com/y0ngha/siglens/commit/0cf5121e235dd2c412a07c79512f9fe431e15c29))
* **backtest:** reword hero copy to emphasize trust (same AI, real data) ([df0320b](https://github.com/y0ngha/siglens/commit/df0320b3d609c552e03d745e29fe80f842d0207d))
* **backtest:** rewrite generate-backtest with multi-signal confluence + AI SL/TP exit sim ([50a864f](https://github.com/y0ngha/siglens/commit/50a864f31e0b244e8d752c071c40ce18d645fc8e))
* **backtest:** tighten entry filters and boost AI decisiveness (Option D) ([03b80f2](https://github.com/y0ngha/siglens/commit/03b80f2905c8db9e9466ee2ab9dacfa764d90353))
* **backtest:** visualize AI price predictions in BacktestCaseCard ([8c9c0f5](https://github.com/y0ngha/siglens/commit/8c9c0f5d1e577cec52abea2bf62f5c896573ce5d))
* **chat:** add buildChatPrompt pure function with tests ([0f7b0eb](https://github.com/y0ngha/siglens/commit/0f7b0eb4ec9930321cc657f6e25f73203371b83a))
* **chat:** add chatAction Server Action with free/유료 키 fallback ([06a48ef](https://github.com/y0ngha/siglens/commit/06a48ef46480beb19ff17c6c959cbcd9b47f6a08))
* **chat:** add chatAction Server Action with free/유료 키 fallback ([5f03dd1](https://github.com/y0ngha/siglens/commit/5f03dd1a74f82f1bd5e28ecf3c5c8e5c339002ad))
* **chat:** add domain types for AI chat feature ([7d0151d](https://github.com/y0ngha/siglens/commit/7d0151d73ef17b4e35bd3062312e638dde0852b5))
* **chat:** add Redis token store with IP hashing ([5629eee](https://github.com/y0ngha/siglens/commit/5629eeef33ee85f0fee1897882907b2f4b98fa16))
* **chat:** add useChat hook with localStorage persistence and loading phases ([69401cb](https://github.com/y0ngha/siglens/commit/69401cb7b3ae7d9dd1026c27a70a6f75847a1734))
* extend BacktestCase with aiResult=neutral and exit reason enum ([f9b9899](https://github.com/y0ngha/siglens/commit/f9b9899d1cfccce66b8e638ae62cfb2a02ab55b2))
* image icon 해상도 upscaling ([fbddc80](https://github.com/y0ngha/siglens/commit/fbddc80d3dc770a758217d682468d989ec2faf26))
* market opengraph-image.tsx 삭제 후 실제 이미지 삽입 ([7b03434](https://github.com/y0ngha/siglens/commit/7b03434fd008148906042a0d573ba6530cffbe53))
* opengraph-image.tsx 삭제 후 실제 이미지 삽입 ([f604daa](https://github.com/y0ngha/siglens/commit/f604daab1ce32cd9ba748b17ac038e68337ba2e8))
* privacy opengraph 이미지 삽입 ([e9e9bd7](https://github.com/y0ngha/siglens/commit/e9e9bd7763b6973138c66ed9ef7762691223612e))
* **signals:** add detectCciBullishCross detector ([1da2fef](https://github.com/y0ngha/siglens/commit/1da2fef0e848d1e79187afcbf3df487c22a64f34))
* **signals:** add detectCmfBullishFlip detector ([2e015d0](https://github.com/y0ngha/siglens/commit/2e015d0cac69a84b741fc496eb8c995ae39b705e))
* **signals:** add detectDmiBullishCross detector ([c07ccc0](https://github.com/y0ngha/siglens/commit/c07ccc08b6d3e0aee41c64e592da973631afa7f5))
* **signals:** add detectIchimokuCloudBreakout detector ([3072e0b](https://github.com/y0ngha/siglens/commit/3072e0b9f3f0d62f5914b8eedb0ee96575b74d84))
* **signals:** add detectKeltnerUpperBreakout detector ([18d1c38](https://github.com/y0ngha/siglens/commit/18d1c381b2fc8e75ab2f81d79bdf10ee6a7e0a73))
* **signals:** add detectMfiOversoldBounce detector ([892dda9](https://github.com/y0ngha/siglens/commit/892dda91aebadfc3dc0b104764325bd4ef662a33))
* **signals:** add detectParabolicSarFlip detector ([15aa3fa](https://github.com/y0ngha/siglens/commit/15aa3fafafda466470a6888954f19eeb15078b34))
* **signals:** add detectSqueezeMomentumBullish detector ([9927544](https://github.com/y0ngha/siglens/commit/99275441460f8bcb154a800812803a78ac0ee1c3))
* **signals:** add detectSupertrendBullishFlip detector ([fb68168](https://github.com/y0ngha/siglens/commit/fb68168d9069961e68087441509ca033eb38f359))
* **signals:** add thresholds for new bullish detectors ([dc9ade3](https://github.com/y0ngha/siglens/commit/dc9ade36b1622314e6c8b7d82a7ab1bcf7f336f7))
* **signals:** register 9 new bullish detectors in DETECTORS ([d63c567](https://github.com/y0ngha/siglens/commit/d63c567df59b159d544756bd9fd2c35556ca0a79))
* terms opengraph 이미지 삽입 ([f7af773](https://github.com/y0ngha/siglens/commit/f7af773a333eb36c608d3a6a24ff43006486ab2c))
* 메인 페이지에 시장 현황 패널 추가 ([#328](https://github.com/y0ngha/siglens/issues/328)) ([33daa06](https://github.com/y0ngha/siglens/commit/33daa0648412b3c8a0611d149fc9312a595cb8e4))
* 메인화면 H1·SEO 메타 서비스 확장 범위 반영하여 수정 ([#336](https://github.com/y0ngha/siglens/issues/336)) ([fa52aa1](https://github.com/y0ngha/siglens/commit/fa52aa1239e3ec7ad0185d269506c52cf41f2e66))
* 메인화면 SubTitle 서비스 확장 범위 반영하여 수정 ([#334](https://github.com/y0ngha/siglens/issues/334)) ([1599364](https://github.com/y0ngha/siglens/commit/1599364df5873af0fcf4c509959137a94bc9f5a4))
* 봉 > 타임프레임으로 변경 ([9453e3a](https://github.com/y0ngha/siglens/commit/9453e3ae14f384e361040251cd561d7ffe8164b0))
* 상단 네비게이션 '시장 개요' > '시장 분석' 으로 변경 ([0854cab](https://github.com/y0ngha/siglens/commit/0854cab64841ffe8730536893c78ec9885316e33))
* 상단 네비게이션 '시장' > '시장 개요'로 명칭 변경 ([3026bfe](https://github.com/y0ngha/siglens/commit/3026bfedbb809a450bb218dde1ed33b97144b71d))
* 시장 브리핑 JSON 정규화 및 구조화 UI 표시 ([d90d9d5](https://github.com/y0ngha/siglens/commit/d90d9d57675088f80b2d77d5bf567305467de675))
* 시장 브리핑 데이터 정규화 및 AI 인프라 리팩토링 ([bb915d7](https://github.com/y0ngha/siglens/commit/bb915d77141c24e17887791530da155ea6fc7cf6))
* 차트 안내 메시지 추가 ([6a90daa](https://github.com/y0ngha/siglens/commit/6a90daaacb2b6cba238441d8ae5ac345d305c656))
* 플로팅 버튼에 툴팁 추가 ([02fa842](https://github.com/y0ngha/siglens/commit/02fa8420c7040bc19dab6166c6ecee3042cd2c4a))


### Reverts

* restore accidentally deleted opengraph-image.tsx files ([471f33d](https://github.com/y0ngha/siglens/commit/471f33dba3e5deb778063d65e7b93d41c15a47c6))

## [0.8.15](https://github.com/y0ngha/siglens/compare/v0.8.14...v0.8.15) (2026-04-17)


### Bug Fixes

* SSR hydration mismatch - MobileAnalysisSheet 렌더링 타이밍 수정 ([23da1ec](https://github.com/y0ngha/siglens/commit/23da1ecd3ea831b2390aaa9039e7c378989c5a78))
* 모바일 Bottom Sheet 컴포넌트 사라지는 문제 해결 ([7c358bf](https://github.com/y0ngha/siglens/commit/7c358bf179bd8c577a44310cc93e3d93325de961))
* 모바일 바텀시트 사라짐 문제 근본 해결 ([338c898](https://github.com/y0ngha/siglens/commit/338c898bfed5014c6c2136edbc8463d8f6f5698a))

## [0.8.14](https://github.com/y0ngha/siglens/compare/v0.8.13...v0.8.14) (2026-04-16)


### Bug Fixes

* 메인화면 스크롤 안되던 문제 해결 ([6c5e66c](https://github.com/y0ngha/siglens/commit/6c5e66c925ef6cdba34290b358bc9198cf8d8a55))

## [0.8.13](https://github.com/y0ngha/siglens/compare/v0.8.12...v0.8.13) (2026-04-16)


### Bug Fixes

* AdBanner 최적화 - 불필요한 상태 제거 ([7d98268](https://github.com/y0ngha/siglens/commit/7d982688e2d011b2bcb4807d6afa13af37ee1376))
* body height 제약으로 AdSense 광고 요소의 문서 스크롤 방지 ([4b1177c](https://github.com/y0ngha/siglens/commit/4b1177c23a5dfcbd6b722be443062f1173b0fa97))
* **design:** adsense scripts가 css를 파괴하지 못하도록 설정 ([5505cd4](https://github.com/y0ngha/siglens/commit/5505cd495408015e95deb771bdeac39742d39bd2))
* PriceScenario 필드의 null 처리 추가 ([9961e6d](https://github.com/y0ngha/siglens/commit/9961e6d7321c9229e5018c8315550bc727be4701))
* **refactor:** layout이 다 그려진 후 adsbygoogle을 넣도록 처리 ([33f6ce1](https://github.com/y0ngha/siglens/commit/33f6ce1c56ba622ec32e7653484fbf37a346483a))
* 메인 페이지 스크롤 복원 ([2887629](https://github.com/y0ngha/siglens/commit/2887629b18628aae22ee6dd4e64242371c9c327c))
* 애드센스 배너 광고 버그 수정 ([34d5b18](https://github.com/y0ngha/siglens/commit/34d5b18d6b14e4082cb4299c0a5f276f587080e9))
* 애드센스 배너 성능 및 배치 최적화 ([75073f5](https://github.com/y0ngha/siglens/commit/75073f51f302fddb64a51b7c14e8be2838bd5847))


### Features

* adsense scripts 추가 ([a4189a8](https://github.com/y0ngha/siglens/commit/a4189a8c5a0a5788c3e6bad9bc8c2fdd51d64e3b))
* Google AdSense 배너 광고 구현 ([357da01](https://github.com/y0ngha/siglens/commit/357da016f2aec35700c48055939dd783fee4c6dd))

## [0.8.12](https://github.com/y0ngha/siglens/compare/v0.8.11...v0.8.12) (2026-04-14)


### Bug Fixes

* PR [#313](https://github.com/y0ngha/siglens/issues/313) 리뷰 코멘트 반영 (fetch 타임아웃, 카운트다운 단순화, 함수형 스타일) ([e49aca2](https://github.com/y0ngha/siglens/commit/e49aca209cf9ba34005d730c0de64c2ea4fd8293))


### Features

* AbortController로 AI 호출 중간 취소 지원 (단일 인스턴스) ([b64f414](https://github.com/y0ngha/siglens/commit/b64f414d947f904815023a678422bb33dfc76669))
* 타임프레임 변경 시 진행 중인 분석 작업 취소 ([6cc2ab4](https://github.com/y0ngha/siglens/commit/6cc2ab4365c331454e3df1bc4fd349f77d6eed46))

## [0.8.11](https://github.com/y0ngha/siglens/compare/v0.8.10...v0.8.11) (2026-04-14)


### Bug Fixes

* FMP daily bar 날짜 오류 및 당일 실시간 quote 추가 ([687548a](https://github.com/y0ngha/siglens/commit/687548afa3fc6b2c9773af7bca3b7c436536a4ab))
* FMP intraday 타임스탬프 ET→UTC 변환 (DST 자동 처리) ([6df3032](https://github.com/y0ngha/siglens/commit/6df3032c6352e32d00fa99d3f1b5dcbffb4a19cf))
* **lint:** style lint 오류 수정 ([4929a91](https://github.com/y0ngha/siglens/commit/4929a91fbaec1b56e095b703e3f5c53c26d4b73f))
* PR [#308](https://github.com/y0ngha/siglens/issues/308) 리뷰 코멘트 반영 (상수 추출, 패턴 통일, 주석 보강) ([3184ebf](https://github.com/y0ngha/siglens/commit/3184ebf96c38e01f792f470efdadb8a7ac1e7b31))
* PR [#309](https://github.com/y0ngha/siglens/issues/309) 리뷰 코멘트 반영 (테스트 1Min→5Min 통일, 타임프레임 포맷 개선) ([d9048bb](https://github.com/y0ngha/siglens/commit/d9048bb5eec709a7f3e8adbee1e44ec0c8d95fe8))
* 리포트 생성시 } 생기는 문제 해결 ([c57fe08](https://github.com/y0ngha/siglens/commit/c57fe08be0c22a25e36efa05a69a04bb08ee419d))


### Features

* max_token 오류 걸리면 점차 줄여나가며 시도 ([7714b7a](https://github.com/y0ngha/siglens/commit/7714b7a5bcde4a2956e7701739e1b58af5bc545a))
* 차트 영역에 15분 데이터 지연 안내 문구 추가 ([ea7fbef](https://github.com/y0ngha/siglens/commit/ea7fbef4d3e2086882bb93bbd7d8bd76c33fbdbf))
* 타임프레임 확장 (5분, 15분, 30분, 1시간, 4시간, 일봉) ([9ef4bc6](https://github.com/y0ngha/siglens/commit/9ef4bc6e396f2e23fe6683a10dac406d77819e3a))

## [0.8.10](https://github.com/y0ngha/siglens/compare/v0.8.9...v0.8.10) (2026-04-14)


### Bug Fixes

* gemini thinkingBudget 문제 해결 ([a3e2880](https://github.com/y0ngha/siglens/commit/a3e2880c05132b037c18c8369cf8df34e7c4a447))
* 심볼 페이지에서 assetInfo 못불러왔을 때 notfound() 메타데이터 리턴되던 문제 해결 ([7062ebb](https://github.com/y0ngha/siglens/commit/7062ebb07adf909665fbbe48e23926b69d019a23))


### Features

* 리포트 복사시 정확한 정보를 그대로 복사할 수 있도록 처리 ([edcff44](https://github.com/y0ngha/siglens/commit/edcff4469492776a47bda63d3c9c1a494be495a2))

## [0.8.9](https://github.com/y0ngha/siglens/compare/v0.8.8...v0.8.9) (2026-04-14)


### Bug Fixes

* 재분석시 step 6부터 진행하던 버그 수정 및 버그 개선을 위한 로그 추가 ([2f1a225](https://github.com/y0ngha/siglens/commit/2f1a22518faca2cbaf3686665e327e5fa4a54688))

## [0.8.8](https://github.com/y0ngha/siglens/compare/v0.8.7...v0.8.8) (2026-04-14)


### Features

* 리포트 복사 기능 추가 ([7fbe576](https://github.com/y0ngha/siglens/commit/7fbe5765675fe6912b06735b30324b6629c0425e))
* 리포트 복사기능에 출처 명시 ([6e2ddba](https://github.com/y0ngha/siglens/commit/6e2ddba79eeda2ae40557a678170cbff2426107d))

## [0.8.7](https://github.com/y0ngha/siglens/compare/v0.8.6...v0.8.7) (2026-04-14)


### Bug Fixes

* keyLevels 방어로직 추가 및 prompt 개선 ([3287d18](https://github.com/y0ngha/siglens/commit/3287d184a72260bf3f31090c6abfd49ea00e0ce6))
* MobileAnalysisSheet null guard ordering and DOM cleanup ([aca561a](https://github.com/y0ngha/siglens/commit/aca561a8dc4099d5fbdc51ff43776ba08fc3aa7c))
* **mobile:** 바텀시트 핸들 사라짐 버그 수정 및 네이티브 스와이프 UX 개선 ([4ef3bd8](https://github.com/y0ngha/siglens/commit/4ef3bd8291b5104caa952cdeab0e0b691fc43712)), closes [#299](https://github.com/y0ngha/siglens/issues/299)
* Signal 강도 누락 시 보조지표 UI 정렬 깨짐 ([fe1fd50](https://github.com/y0ngha/siglens/commit/fe1fd50b615f445ed2910878fe55543d0565f226))
* Signal.strength 선택사항화 및 유효성 검증 개선 ([e2bd70b](https://github.com/y0ngha/siglens/commit/e2bd70b0a8d9c22cb38ce8b8c5b767633ca4c6d5))
* SignalItem 배지 영역 고정 너비 적용으로 정렬 통일 ([065543c](https://github.com/y0ngha/siglens/commit/065543c98a4cd2b7e686ecdf081c1dd99a281801))
* Trend 데이터 누락 시 보조지표 화면 깨짐 ([3653907](https://github.com/y0ngha/siglens/commit/3653907492e742bb936c968133b6f4a8dc697835))
* Trend 디스플레이 데이터 단일 객체로 통합 ([72452f3](https://github.com/y0ngha/siglens/commit/72452f35e19dc60e95a41345ea49af3ce85ba713)), closes [#1](https://github.com/y0ngha/siglens/issues/1)
* 매매전략 단계별 문서 일관성 및 AI 프롬프트 수정 ([31cf01a](https://github.com/y0ngha/siglens/commit/31cf01a428ec9abcd84878bd0bad375fb2ae2c6e))
* 캐시 만료 시간 재계산 및 테스트 안정화 ([d68a60f](https://github.com/y0ngha/siglens/commit/d68a60f9643f29cbdfa3e72504349e70955b36ff))


### Features

* 매매 전략에서 롱(매수) 포지션만 표시 ([c9083e6](https://github.com/y0ngha/siglens/commit/c9083e6fa47560a554736a4c1e11afacdb0b035b))
* 캐시 만료 시간(KST 17:00) 기반 자동 초기화 ([6f71531](https://github.com/y0ngha/siglens/commit/6f7153169d975318b7e85bee69014593ca50b9ad))

## [0.8.6](https://github.com/y0ngha/siglens/compare/v0.8.5...v0.8.6) (2026-04-13)


### Features

* 비용 최적화를 위해 gemini를 사용할 때 무료버전 > 유료버전 순으로 사용하도록 처리 ([a84f04b](https://github.com/y0ngha/siglens/commit/a84f04ba4a0c788ec38a7b3dda8d788488797ac3))

## [0.8.5](https://github.com/y0ngha/siglens/compare/v0.8.4...v0.8.5) (2026-04-13)


### Features

* 지수백오프 적용 및 gemini ai 모델 fallback model 추가 ([795858d](https://github.com/y0ngha/siglens/commit/795858d57e7215116a66398ea4eef275dde8ba60))

## [0.8.4](https://github.com/y0ngha/siglens/compare/v0.8.3...v0.8.4) (2026-04-13)


### Bug Fixes

* 매직넘버 100을 PRICE_DECIMAL_FACTOR 상수로 추출 및 배열 접근 시 non-null assertion 추가 ([1c18416](https://github.com/y0ngha/siglens/commit/1c184160aa712076da35057a2259e043b9d3af81))
* 서포트 레벨 내림차순 정렬 (현재가 가까운 순서대로 표시) ([00618b1](https://github.com/y0ngha/siglens/commit/00618b15a703bd9d3be94835fe93d96131dfbb28))
* 툴팁 위치 계산 및 접근성 개선 (viewport 경계 체크, aria-describedby 추가, 초기 깜빡임 제거, React key에 index 추가) ([4c7fde9](https://github.com/y0ngha/siglens/commit/4c7fde9bb4bddbec97c2550da014293cea5f9e8c))


### Features

* 서포트/레지스턴스 키레벨 밀집도 기반 클러스터링 ([eb17ee7](https://github.com/y0ngha/siglens/commit/eb17ee77162bb373d95629d33b26152f3b2eaad6))
* 프로그레스 돌아갈 때 분석버튼 못누르도록 수정 ([a01d10c](https://github.com/y0ngha/siglens/commit/a01d10c050bf954fb2bae134baa541fab75b71d6))

## [0.8.3](https://github.com/y0ngha/siglens/compare/v0.8.2...v0.8.3) (2026-04-13)


### Features

* 모바일 사용성 개선 ([9ff8af4](https://github.com/y0ngha/siglens/commit/9ff8af4744e06968bf75a52982367814160d5e5e))

## [0.8.2](https://github.com/y0ngha/siglens/compare/v0.8.1...v0.8.2) (2026-04-12)

## [0.8.1](https://github.com/y0ngha/siglens/compare/v0.8.0...v0.8.1) (2026-04-12)


### Bug Fixes

* AnalysisProgress 상태를 ChartContent로 lift-up하여 모바일 remount 초기화 수정 ([a4d5a36](https://github.com/y0ngha/siglens/commit/a4d5a360f8fb1d8b99f5de91767a8bd7376b9468))
* Upstash 직렬화 문제 해결 및 쿨다운 로직 수정 ([3ab7336](https://github.com/y0ngha/siglens/commit/3ab7336826f095266624bc3049449a6fa06ebe86))


### Features

* Add trend direction badge to indicator signals and clarify strength labels ([0d4ae9b](https://github.com/y0ngha/siglens/commit/0d4ae9be97de212c80ad9601ec60d9fc6505b7c7))
* AI API 재시도 로직 및 에러 처리 개선 ([06b76f1](https://github.com/y0ngha/siglens/commit/06b76f12374dcc421596832955ab74629a88dfc1))
* Cloud Run worker 배포환경 조성 ([534c8f3](https://github.com/y0ngha/siglens/commit/534c8f36e4af210b558a10a21ca12979252dcbf2))
* tip 내용 수정 ([6812ae3](https://github.com/y0ngha/siglens/commit/6812ae34c933fb3f7a9df3e658dde1d2178e835c))

# [0.8.0](https://github.com/y0ngha/siglens/compare/v0.7.0...v0.8.0) (2026-04-12)


### Bug Fixes

* pollAnalysisAction parseJsonResponse try-catch 추가 및 테스트 케이스 추가 ([cf1e64c](https://github.com/y0ngha/siglens/commit/cf1e64cfae370dd06a9fc8d36588d08b05554778))
* PR 코멘트 반영 - import/first 위반 해결 및 as-cast 주석 추가 ([eae0ae8](https://github.com/y0ngha/siglens/commit/eae0ae88215e92c596c8430d4205b1d6aa75fd39))
* PR 코멘트 반영 - Promise.all race condition, JSON 파싱, hook 순서, useAnalysis 로직 ([ab38aba](https://github.com/y0ngha/siglens/commit/ab38abaf5e573979a7bfbce99a7849b4218ccd3a))
* PR 코멘트 반영 - skillsDegraded 위치 이동, 환경변수 검증 위치 조정, HTTP 상수화, 테스트 정리 ([332c226](https://github.com/y0ngha/siglens/commit/332c2261b688df7a1f95680fa6cbc60d9803dcc6))
* 아키텍처 위반 - SubmitAnalysisResult/PollAnalysisResult 도메인 타입으로 이동 ([a25e4b2](https://github.com/y0ngha/siglens/commit/a25e4b2124881b19b9afa15af2c85de8558cdd50))


### Features

* Gemini 분석을 Cloud Run 워커로 분리 - 외부 작업 큐 및 Redis 폴링 도입 ([a236e58](https://github.com/y0ngha/siglens/commit/a236e589accf6ca438f9d96668944a50fac32968)), closes [#291](https://github.com/y0ngha/siglens/issues/291)
* Worker /analyze 엔드포인트 및 submitAnalysisAction에 X-Worker-Secret 인증 추가 ([6f8e49c](https://github.com/y0ngha/siglens/commit/6f8e49c654a238b36b6a79b8f8b68dea4bbb6fc2))
* worker에서 Claude/Gemini AI provider 지원 ([cc4b667](https://github.com/y0ngha/siglens/commit/cc4b667b1974c52cd0417ad1d7d2848c40efbe0d))
* 분석 진행 UI 개선 - 팁 자동순환, 애니메이션, 15분 대기시간 확대 ([61d2cc8](https://github.com/y0ngha/siglens/commit/61d2cc8cd54c6e8dcbfc61aa49daccff54c33181))

# [0.7.0](https://github.com/y0ngha/siglens/compare/v0.6.1...v0.7.0) (2026-04-12)


### Bug Fixes

* buySellVolume 필드 추가, 차트 성능 최적화 ([f0c3437](https://github.com/y0ngha/siglens/commit/f0c34378765baea5f4b9fe4371ea2208cf2d492a))
* ChartSkeleton 위치 지정 오류 수정 (VolumeChart relative 추가) ([8b2ff19](https://github.com/y0ngha/siglens/commit/8b2ff198001c27d5299ebc2456468ef92ee9d584))
* classifyPriceZone zone boundary logic 설명 추가 및 테스트 커버리지 강화 ([2d81e68](https://github.com/y0ngha/siglens/commit/2d81e68917ec879ea1be43201e6cec6c95669c6e))
* ESLint violations and missing exports in SMC implementation ([d143ae6](https://github.com/y0ngha/siglens/commit/d143ae679a8d0d09453f07d0f4a739c7307a85f7))
* **home:** apply Gemini review — touch-manipulation, asymmetric padding, remove redundant borders ([1a583ce](https://github.com/y0ngha/siglens/commit/1a583cec5e2501fc1099d87ead182590d709c835))
* HowTo JSON-LD 동기 렌더링으로 SEO 개선 ([f51e6dc](https://github.com/y0ngha/siglens/commit/f51e6dcf63fb9f09f759faf6a94666b6d181abc8))
* **mobile:** 초기 스냅 SNAP_HALF 변경, 분석 중 시트 자동 올림 제거, 거래량 차트 padding 추가 ([6fa0a42](https://github.com/y0ngha/siglens/commit/6fa0a4234666c1c86775bc97733196e090ca63cf))
* overlayLabelUtils 테스트 mock에 신규 지표 필드 추가 ([e6fd6c7](https://github.com/y0ngha/siglens/commit/e6fd6c76d78a80af270543dc598b31f9a03b2d48))
* PR [#272](https://github.com/y0ngha/siglens/issues/272) 리뷰 반영 — countMdFiles 재귀화, 카운트 로직 통일, 테스트 추가 ([0ef4a58](https://github.com/y0ngha/siglens/commit/0ef4a588f65d7dc85d193df61a76a1bc02238159))
* PR [#274](https://github.com/y0ngha/siglens/issues/274) 리뷰 반영 — lastOf 헬퍼 재사용, 명시적 priceScaleId 선언 ([dee5608](https://github.com/y0ngha/siglens/commit/dee560827b759616219f0aaf0a3af0983103a63c))
* PR [#280](https://github.com/y0ngha/siglens/issues/280) 리뷰 반영 — toSorted 적용, max_tokens 양수 검증 복원, 오타 수정 ([9f58f17](https://github.com/y0ngha/siglens/commit/9f58f1787680b5a20dd8ef28758d3e9b5a78feaa))
* PR 코멘트 반영 - JSON 파싱 주석, 순수 함수 패턴, 로직 개선 ([7f4a26a](https://github.com/y0ngha/siglens/commit/7f4a26a65985ca0757e8dded0b38900b8d80090b))
* PR 코멘트 반영 - SMC 도메인 불변성 및 타입 정의 준수 ([de66b47](https://github.com/y0ngha/siglens/commit/de66b47e562f2d44fefebad313af413fcf2e3175))
* PR 코멘트 반영 - 스크립트 안정성 및 규칙 준수 ([e6472ff](https://github.com/y0ngha/siglens/commit/e6472ff492f353e2502ad24085e907a22e753429)), closes [#5](https://github.com/y0ngha/siglens/issues/5)
* **refactor:** useOnClickOutside 통합 및 버그 수정 ([55b2ebb](https://github.com/y0ngha/siglens/commit/55b2ebb4a4801ab8489de9974333fdb3cfdfbfc1))
* Remove blocking awaits from Home() and wrap async operations in Suspense ([4cb3a07](https://github.com/y0ngha/siglens/commit/4cb3a071f6e91117f18ab99dd62446b07f9e9608))
* SEO audit — meta/schema/structure improvements (closes [#282](https://github.com/y0ngha/siglens/issues/282)) ([20ea8f3](https://github.com/y0ngha/siglens/commit/20ea8f3af60ea4c5d57228a3bddb2f7892ed6e13))
* SEO 및 접근성 개선 사항 반영 ([649a119](https://github.com/y0ngha/siglens/commit/649a1190d5ff61f726c37d27f3269095ba2ddb65))
* useFocusTrap 의존성 배열 린트 위반 수정 ([9cdb59f](https://github.com/y0ngha/siglens/commit/9cdb59fea4029ab6821938c5f9a35dd86d114080))
* WAI-ARIA roving tabindex와 컬러 토큰 통합 ([dddd1e0](https://github.com/y0ngha/siglens/commit/dddd1e09fa69a4c076d9a5c5956e984531e85205))
* 개인정보처리방침 및 이용약관 페이지 접근성 및 구조 개선 ([29f370f](https://github.com/y0ngha/siglens/commit/29f370f349e8e67e9ab36d99fd0cabbed828abb0))
* 리뷰 코멘트 반영 — PSARNextStateResult 인터페이스 추출, non-null 단언 교체, 가독성 개선, 테스트 케이스 보강 ([f2b1e81](https://github.com/y0ngha/siglens/commit/f2b1e81d42c775c3fa4fedeffcbe863f7c249578))
* 모바일 바텀시트 차트 렌더링 및 시트 자동 확장 버그 수정 ([863a902](https://github.com/y0ngha/siglens/commit/863a90208cafb1f85e37e597e36b4bc3183b8149))
* 바텀시트 강제 닫기 제거 ([03d030e](https://github.com/y0ngha/siglens/commit/03d030e38cd4eb7e0c8e9a11f3eb964a23265fa4))
* 불필요한 훅 제거 및 바텀시트 높이 CSS 변수 적용 ([e63ef94](https://github.com/y0ngha/siglens/commit/e63ef94724341f8f50f356d8c3a40b85dd75117a))
* 온도/상위P 범위 검증 추가 및 테스트 통합 ([8334b81](https://github.com/y0ngha/siglens/commit/8334b812fbf653128b4b6ed6477af11fc24dc826))
* 전략 스킬 리뷰 코멘트 반영 (mean-reversion, multi-timeframe, wyckoff) ([ab0807d](https://github.com/y0ngha/siglens/commit/ab0807d4334b98cfe0752263c98f40d682c7768d))
* 접근성 개선 - aria-label 제거, aria-hidden 추가, 색상 대비율 수정 ([cec98ce](https://github.com/y0ngha/siglens/commit/cec98cea956ba89ef0ba4f4e238620628c4eab1e))
* 접근성 및 UI/UX 가이드라인 위반 사항 개선 ([106dab8](https://github.com/y0ngha/siglens/commit/106dab8560e4939f24ffbcec62ddac85777c0160))
* 접근성 위반 사항 수정 ([f8b0fd4](https://github.com/y0ngha/siglens/commit/f8b0fd40bbd4ca4a2f2408be36e380fe82c17b63))
* 접근성 위반 사항 수정 (포커스 트랩, 훅 선언 순서) ([861d743](https://github.com/y0ngha/siglens/commit/861d743519ef66e0656d896d4660c93b2ad554df))
* 차트 패턴 스킬 카테고리 및 keyPrices 수정 ([e5c91e7](https://github.com/y0ngha/siglens/commit/e5c91e790d0a62a0fbed48d89b32c5f537592edf))


### Features

* 9종 보조지표 domain 계산 로직 구현 ([a9d31bf](https://github.com/y0ngha/siglens/commit/a9d31bf8c4cf05052363b6722304efbabb6ddea1))
* buy/sell volume chart에 buy/sell labels 추가 ([b2ac419](https://github.com/y0ngha/siglens/commit/b2ac419aed1a36decd1267191ed6ffcdab397e39))
* Buy/Sell Volume 인디케이터 구현 ([26e76a4](https://github.com/y0ngha/siglens/commit/26e76a4198c636d64ba747f80d22167370293cd9))
* Buy/Sell Volume을 기존 Volume 오버레이로 적용 ([8db2197](https://github.com/y0ngha/siglens/commit/8db2197147096671cd944eab8ed7b16ab07b8c2f))
* Candlestick Patterns 스킬 신규 카테고리 추가 ([56dfdf9](https://github.com/y0ngha/siglens/commit/56dfdf94e0d773915c015b407fa05344a811d296))
* EntryRecommendation 진입 추천 여부 추가 ([eed55a6](https://github.com/y0ngha/siglens/commit/eed55a6fc1bc785f30367d3bb7020beec756eec5))
* **home:** Suspense 기반 로딩 및 스켈레톤 추가 ([be6e89b](https://github.com/y0ngha/siglens/commit/be6e89ba4d5125240cc021816e6b8eee1971c7ca))
* HowItWorks 설명 업데이트 ([791bd8f](https://github.com/y0ngha/siglens/commit/791bd8f5381520919fa87d66b326d59e5f1a2ff1))
* Indicators 보조지표 스킬 추가 (ATR, OBV, Parabolic SAR, Williams %R, Supertrend, MFI, Keltner Channel, CMF, Donchian Channel) ([fe53616](https://github.com/y0ngha/siglens/commit/fe53616f18c3af7f48c4f34821dd259968d38b8a))
* JSON-LD HowTo 스키마 추가 ([cba00b9](https://github.com/y0ngha/siglens/commit/cba00b9e4bd1ff0e6e536fcc2e3b8050950baf9a))
* Naver SEO 메타태그 및 설명 개선 ([f595e2e](https://github.com/y0ngha/siglens/commit/f595e2ed2d5f02ea9f9032f9f58d88028786d6ba)), closes [#248](https://github.com/y0ngha/siglens/issues/248) [#249](https://github.com/y0ngha/siglens/issues/249)
* Patterns 차트 패턴 스킬 추가 ([4bd348b](https://github.com/y0ngha/siglens/commit/4bd348bdcecb23f1f858e13998af1171d1fa1e43))
* Privacy Policy / Terms 페이지 추가 (YMYL/E-E-A-T SEO) ([2d9097f](https://github.com/y0ngha/siglens/commit/2d9097f21275c7cc79d8892738bf6266df2114bc))
* **prompt:** SMC 섹션 및 스퀵 모멘텀 강화 추가 ([c2b58ae](https://github.com/y0ngha/siglens/commit/c2b58ae0c22fa9840274d4c48e37ee366d6e7caf))
* section sr-only에 aria-hidden 추가 ([3cb44e7](https://github.com/y0ngha/siglens/commit/3cb44e7608180af5875dd73a8f28a403cff8a22d))
* SEO 개선 - iOS 홈화면 아이콘, HSTS 헤더 설정 ([a5f35b6](https://github.com/y0ngha/siglens/commit/a5f35b6132eea51535a6804907f11c067364c979))
* SMC(Smart Money Concepts) 보조지표 및 Skills 파일 추가 ([2fddd24](https://github.com/y0ngha/siglens/commit/2fddd244504bee9df8a086e74f2b9814535ed908))
* Squeeze Momentum 인디케이터 추가 ([22499c2](https://github.com/y0ngha/siglens/commit/22499c27dbfc97cbae2e0ec6fc7cee03e6bdcc6b))
* Strategies 전략 스킬 추가 (Wyckoff, Divergence, Fibonacci, Breakout, Mean Reversion, Multi-Timeframe) ([aa8e397](https://github.com/y0ngha/siglens/commit/aa8e3971586da746144187ce36209c0cb885f804))
* Support/Resistance 지지/저항 도구 스킬 신규 카테고리 추가 ([698af5e](https://github.com/y0ngha/siglens/commit/698af5ef100c4a85374d90f37e083db4414f2960))
* 공통으로 사용할 useOnClickOutside 작성 ([425472c](https://github.com/y0ngha/siglens/commit/425472c202dd02bca87bc97c8e08551e41dc15d8))
* 마켓 상수 및 타임프레임 검증 추가 ([9896048](https://github.com/y0ngha/siglens/commit/9896048f2c544b450c2c2d285334129256cffbef))
* 모바일 AI 분석 패널 바텀시트 UX 개편 ([ed55533](https://github.com/y0ngha/siglens/commit/ed55533156ad710c207d6eaa5f385b5634a83e67))
* 바텀시트 snap_half 55%로 변경 ([d9a73d0](https://github.com/y0ngha/siglens/commit/d9a73d018a793c48e0354b9de49cccadedef1b43))
* 사이트맵 커버리지 확장 (20개 → 100개+) ([10e3501](https://github.com/y0ngha/siglens/commit/10e350151bba203dc2d1bc52e37c4b7a2d0adcc9))
* 심볼별 OG 이미지 생성 및 크롤러 텍스트 추가 ([46ada9a](https://github.com/y0ngha/siglens/commit/46ada9a8d91cad9ffd7e551014cd280fe1c9e4c5))
* 인기 종목 자동 업데이트 스크립트 추가 ([9f86bcf](https://github.com/y0ngha/siglens/commit/9f86bcf657e44198a3a17180961a3e8303d6c920))
* 카테고리 > 섹터로 명칭 변경 ([3bba12a](https://github.com/y0ngha/siglens/commit/3bba12a8929fe1911ca3373a1adb545b65fc3be5))
* 카테고리별 종목 섹션 추가 ([77c90cf](https://github.com/y0ngha/siglens/commit/77c90cf21eca85e68f1d8e1015aa38100479a8e6))
* 타임프레임 URL 파라미터 검증 및 서버-클라이언트 동기화 ([2725fc2](https://github.com/y0ngha/siglens/commit/2725fc2ea716b5da93dfacbff1db2f34f4f11a3b))


### Performance Improvements

* 차트 라이브러리 dynamic import로 모바일 TTI 개선 ([8987839](https://github.com/y0ngha/siglens/commit/89878390d2ad781432c82fc5690fc4d67ed60a41))

## [0.6.1](https://github.com/y0ngha/siglens/compare/v0.6.0...v0.6.1) (2026-04-10)


### Features

* add contact/error-report dialog to footer and not-found page ([212e8da](https://github.com/y0ngha/siglens/commit/212e8da0f01339d91e1c33aea262354b1bd835a2))
* add notFound routing for invalid/unknown tickers ([7e060fb](https://github.com/y0ngha/siglens/commit/7e060fbe08fd6a73f48efd391c6c4d5a260297c6))
* Assets 저장시 한국어가 있을 경우 365일 저장, 없을 경우 12시간 저장으로 변경 ([9a118a3](https://github.com/y0ngha/siglens/commit/9a118a3390e77f9b749fb565d8d7b4cef4b47868))
* invalid ticker format validation and safe FMP caching ([a09de3c](https://github.com/y0ngha/siglens/commit/a09de3c3e9048118f1478b3e14fcaa0bd8ddf2e3))

# [0.6.0](https://github.com/y0ngha/siglens/compare/v0.5.0...v0.6.0) (2026-04-10)


### Bug Fixes

* Correct action recommendation colors per DESIGN.md ([3d7c9c8](https://github.com/y0ngha/siglens/commit/3d7c9c88010deaf083ec425234752639b8e2e6b3)), closes [#f87171](https://github.com/y0ngha/siglens/issues/f87171) [#ef5350](https://github.com/y0ngha/siglens/issues/ef5350) [#4ade80](https://github.com/y0ngha/siglens/issues/4ade80) [#26a69a](https://github.com/y0ngha/siglens/issues/26a69a)
* SEO 개선 사항 적용 (상수 통일, 스키마 수정, PWA 아이콘) ([960e1f3](https://github.com/y0ngha/siglens/commit/960e1f373b1517ab68f5ae41a125012dc989043a))


### Features

* ActionRecommendation 차트 가격선 오버레이 추가 ([d67c333](https://github.com/y0ngha/siglens/commit/d67c333883c96da65634e0afc7345dfba92469d0))
* Replace fire-and-forget patterns with waitUntil ([0f0b008](https://github.com/y0ngha/siglens/commit/0f0b0089184ba046056f5af8bc6ac34f443688bd))
* SEO 종합 개선 ([5ef8a85](https://github.com/y0ngha/siglens/commit/5ef8a85536137cae26f899584ea0f531e1badefd))
* Set actionPricesVisible default to true, improve styling ([f9c1d51](https://github.com/y0ngha/siglens/commit/f9c1d513a2ef7e16fdc69680ad78b952ba60ea35))

# [0.5.0](https://github.com/y0ngha/siglens/compare/v0.4.0...v0.5.0) (2026-04-09)


### Bug Fixes

* PR [#220](https://github.com/y0ngha/siglens/issues/220) 리뷰 반영 — 프롬프트 필드 목록 동기화, DOMAIN.md 문서 업데이트, 타입 명명화 ([e3c6334](https://github.com/y0ngha/siglens/commit/e3c63345b3b0e9e1df14556beaa4f64dbb892044))
* PR [#222](https://github.com/y0ngha/siglens/issues/222) 리뷰 반영 — dead code 뮤테이션 제거, hasCompanyName 단순화, AssetInfo 타입 배치 개선 ([1d1c9f0](https://github.com/y0ngha/siglens/commit/1d1c9f0167debfd18279891f3efe0a22f6632588))
* PR [#222](https://github.com/y0ngha/siglens/issues/222) 리뷰 반영 — 회사명 표시 버그 수정 및 API 캐시 갱신 ([c226134](https://github.com/y0ngha/siglens/commit/c2261344d21107b4bfe23c24f7d26a2283594476))
* summary 스키마 상세 지시 복원 및 가이드라인 ALL 키워드 유지 ([511c416](https://github.com/y0ngha/siglens/commit/511c4160129c9b07189b760c26941c7aa41797b2))
* TICKER_SEARCH_CACHE_TTL 24h로 복원, assetInfo 옵셔널 체이닝 적용 ([a7e4464](https://github.com/y0ngha/siglens/commit/a7e446442283efa214424f1b2e792a3675161a18))
* 뒤로가기 시 Object is disposed 에러 수정 — chart.remove() 전 구독 해제 ([a5447dd](https://github.com/y0ngha/siglens/commit/a5447dd16d9b32a4ed82dd51f0fe494d9c180c98))
* 심볼 페이지 쿼리 데이터 주입 최적화 및 코드 중복 제거 ([6a538cf](https://github.com/y0ngha/siglens/commit/6a538cfb3e0002044007b95b96f6d2ed0a0c322f))
* 심볼 페이지 회사명 중복 표시 방지 ([6b9f8b8](https://github.com/y0ngha/siglens/commit/6b9f8b866f161735b6d6e87927f1065900fdfe92))
* 프롬프트 지시 중복 제거 및 PR [#220](https://github.com/y0ngha/siglens/issues/220) 리뷰 반영 ([16225e2](https://github.com/y0ngha/siglens/commit/16225e2a0fae48d35b6087f617cacb6fbf72a479))


### Features

* AI 분석 Summary 접근성 개선 및 매매 전략(actionRecommendation) 필드 추가 ([#219](https://github.com/y0ngha/siglens/issues/219)) ([e910652](https://github.com/y0ngha/siglens/commit/e91065224151a6a2d6085942b6ec860f6400798e))
* 심볼 페이지 티커에 회사명 표시 ([d433b52](https://github.com/y0ngha/siglens/commit/d433b52517f4164558f0e94f74ebce6ba12704ae))

# [0.4.0](https://github.com/y0ngha/siglens/compare/v0.3.0...v0.4.0) (2026-04-09)


### Bug Fixes

* cache.get() 에러 처리 및 Korean translator 리팩토링 ([4cd311a](https://github.com/y0ngha/siglens/commit/4cd311a425414da4bfa4f89d849e9fea39d4d849))
* PR [#216](https://github.com/y0ngha/siglens/issues/216) 리뷰 3차 반영 ([b2efec0](https://github.com/y0ngha/siglens/commit/b2efec046a17020cbb272089fde43851aab4cf66))
* PR [#216](https://github.com/y0ngha/siglens/issues/216) 리뷰 반영 ([ae74389](https://github.com/y0ngha/siglens/commit/ae743895e0536a0b16077b7dddb68f1a1f2b622d))
* PR [#216](https://github.com/y0ngha/siglens/issues/216) 리뷰 반영 ([2aa516c](https://github.com/y0ngha/siglens/commit/2aa516cd1da219a8493580cbfe848afe55ecf693))
* PR [#216](https://github.com/y0ngha/siglens/issues/216) 리뷰 반영 ([f80d269](https://github.com/y0ngha/siglens/commit/f80d2691e528d07695fbea6abdc1944e17ef3844))
* PR [#216](https://github.com/y0ngha/siglens/issues/216) 리뷰 반영 ([aa6a4f3](https://github.com/y0ngha/siglens/commit/aa6a4f34dc79aef2aed29f4baec39d2b7e93a28f))
* PR [#216](https://github.com/y0ngha/siglens/issues/216) 리뷰 반영 ([1f8e99a](https://github.com/y0ngha/siglens/commit/1f8e99aef20e1be393b05fd6b2a24ed5f908d8bf))
* PR [#216](https://github.com/y0ngha/siglens/issues/216) 리뷰 반영 ([98fab19](https://github.com/y0ngha/siglens/commit/98fab19602229fadf374133ea71dd7eacb04e655))
* PR [#216](https://github.com/y0ngha/siglens/issues/216) 리뷰 반영 ([4b0e197](https://github.com/y0ngha/siglens/commit/4b0e1970b8870298b04c6ce316b3b207bbd702d3))
* PR [#216](https://github.com/y0ngha/siglens/issues/216) 리뷰 반영 - fetchFmpEndpoint 헬퍼 추출 및 테스트 추가 ([464c8c2](https://github.com/y0ngha/siglens/commit/464c8c24fb894eee7a78584a87455a85f771e34c))
* **search:** PR [#216](https://github.com/y0ngha/siglens/issues/216) 리뷰 2차 반영 ([d4a4aba](https://github.com/y0ngha/siglens/commit/d4a4abae4226fc82f34fed22536f07a900aaf9a3))
* **search:** PR [#216](https://github.com/y0ngha/siglens/issues/216) 리뷰 반영 ([b90de27](https://github.com/y0ngha/siglens/commit/b90de277bf539caadd30e74b33ec7fdf23604fc8))
* useMemo로 inputClass와 buttonClass 감싸기 ([f1b9ce2](https://github.com/y0ngha/siglens/commit/f1b9ce2513255fc95eb4aec10e40e46c0f664558))
* 재분석 버튼 활성화 및 상태 관리 개선 ([5aef6ee](https://github.com/y0ngha/siglens/commit/5aef6eecf0b61fec6e79439fbc6d0a53da7fabbf))


### Features

* ticker 페이지 로딩 성능 개선 ([e1ae8d1](https://github.com/y0ngha/siglens/commit/e1ae8d1cc100a63b8463f3fe6dc98db445f07067))
* 재분석 버튼 활성화 ([c9b02b9](https://github.com/y0ngha/siglens/commit/c9b02b9edad1377c77c9a325f7f42cf182483a1d))
* 티커 검색 도메인 타입 및 유틸리티 ([1a4f49d](https://github.com/y0ngha/siglens/commit/1a4f49df9edc5d523d8bcd76505f7478f6846b02))
* 티커 검색 인프라 레이어 구현 ([48fd0ce](https://github.com/y0ngha/siglens/commit/48fd0ce364975724456d408eba963aef26d76ae5))
* 티커 검색 캐시 및 쿼리 설정 ([4fcc56c](https://github.com/y0ngha/siglens/commit/4fcc56cf774b24a3dde0e09464bd02a94462dfd6))
* 티커 자동완성 UI 컴포넌트 ([0c77945](https://github.com/y0ngha/siglens/commit/0c77945905669191282f5de2f09a1c8124aa251a))
* 한국어 티커 데이터 동기화 스크립트 ([de6a450](https://github.com/y0ngha/siglens/commit/de6a4508ad6a14d54623a1b6eb7157a661973350))

# [0.3.0](https://github.com/y0ngha/siglens/compare/v0.2.5...v0.3.0) (2026-04-07)


### Features

* 최근 검색한 티커 저장 기능 추가 ([97e2b1c](https://github.com/y0ngha/siglens/commit/97e2b1c2076afcb73635c025f773bd790c941628))

## [0.2.5](https://github.com/y0ngha/siglens/compare/v0.2.4...v0.2.5) (2026-04-07)


### Bug Fixes

* 보조지표 pane 제거 실패 및 label 위치 미갱신 문제 해결 ([512a5fb](https://github.com/y0ngha/siglens/commit/512a5fbdd965b0970d5cbe976052d12ec212a3c9)), closes [#201](https://github.com/y0ngha/siglens/issues/201) [#212](https://github.com/y0ngha/siglens/issues/212)

## [0.2.4](https://github.com/y0ngha/siglens/compare/v0.2.3...v0.2.4) (2026-04-07)


### Bug Fixes

* **deploy:** Vercel ignoreCommand에서 git describe 제거 ([74fc36d](https://github.com/y0ngha/siglens/commit/74fc36dd3965a1cc81edb2f3b846acc6e6a028bd))

## [0.2.3](https://github.com/y0ngha/siglens/compare/v0.2.2...v0.2.3) (2026-04-07)

## [0.2.2](https://github.com/y0ngha/siglens/compare/v0.2.1...v0.2.2) (2026-04-07)


### Bug Fixes

* ai panel 기본 width는 640px로 고정 ([c6d2e59](https://github.com/y0ngha/siglens/commit/c6d2e599c1f5164b674da24c22d3b2d418a69cfd))
* seo site_url 잘못 되어있는 것 수정 ([c4db441](https://github.com/y0ngha/siglens/commit/c4db44149d5dc4478a12f5a268779267de55a7c8))
* 재분석 쿨다운 로직 수정 및 분석시 사용자 안내 추가 ([574d1cf](https://github.com/y0ngha/siglens/commit/574d1cf79b66243b9078bc6d7e30a857cd6e5f4b))

## [0.2.1](https://github.com/y0ngha/siglens/compare/v0.2.0...v0.2.1) (2026-04-07)

# 0.2.0 (2026-04-07)


### Bug Fixes

* address PR review findings on symbol-page hooks and client ([e28928d](https://github.com/y0ngha/siglens/commit/e28928dd80c8331e01a1a38404e08650a8288e10))
* AI 분석 패널 너비 드래그 조절 이슈 수정 ([bfc3a1a](https://github.com/y0ngha/siglens/commit/bfc3a1a3e0d41ad3a56c5a2cc7fab0d1f9d626de))
* AI 분석 패널 너비 조절 안정화 ([70591bf](https://github.com/y0ngha/siglens/commit/70591bf56737f3db1fe704dbadd2c923e52a618a))
* AI 분석 패널 독립 스크롤 영역 분리 - 차트 영역 높이 고정 ([982011f](https://github.com/y0ngha/siglens/commit/982011f02354c201cfc8638f43d767c373a39d5e))
* AI 분석 패널 드래그 기능 안정화 ([b9ef5cc](https://github.com/y0ngha/siglens/commit/b9ef5cc2615ec983379d7ffdc0a69087d626741b))
* AI 분석 패널 확장 시 차트 영역이 같이 움직이는 문제 수정 ([e0308d7](https://github.com/y0ngha/siglens/commit/e0308d7ca30befe82f8b250fcddd3d25718c3928))
* Alpaca getBars API 최신 데이터 반환 로직 수정 ([cea79ae](https://github.com/y0ngha/siglens/commit/cea79aeea09851ebfe2e1abf830ca26408c6a581))
* Alpaca getBars API 최신 데이터 반환 오류 수정 ([f7638aa](https://github.com/y0ngha/siglens/commit/f7638aa32155079d17cba68b3a153d3aa8f7c753))
* Alpaca getBars 최신 데이터 반환 로직 개선 ([bfd1d6c](https://github.com/y0ngha/siglens/commit/bfd1d6cdd297b47508ebc497cd842516b56a0bcb))
* Alpaca getBars 최신 데이터 반환 로직 개선 ([90b4713](https://github.com/y0ngha/siglens/commit/90b471321384696037c2099e165003dcba182e7b))
* Alpaca getBars 최신 데이터 반환 로직 수정 ([6e51102](https://github.com/y0ngha/siglens/commit/6e5110278c3a8e4153d4debeec73197921d12d05))
* Alpaca getBars 최신 데이터 반환하도록 수정 ([ca83405](https://github.com/y0ngha/siglens/commit/ca83405f8cdbec6706bfda446efb1a52aabb839a))
* Alpaca 마켓 데이터 조회 시 null 방어 처리 ([0f50c39](https://github.com/y0ngha/siglens/commit/0f50c3990c711f382ed276194e08c971d7ee9442))
* Alpaca/FMP provider에 start(from) 파라미터 추가로 bars null 반환 문제 해결 ([6336aa0](https://github.com/y0ngha/siglens/commit/6336aa00aed9b53aa39075bd08fff79c5cf37a11))
* AnalysisPanel EyeIcon 복원 및 신뢰도 설정 통합, 캐시 테스트 보강 ([057230e](https://github.com/y0ngha/siglens/commit/057230e049c509ef9078095e0beb32764c4a4e0b))
* AnalysisResponse 타입을 domain으로 이동, 레이어 위반 해소 ([e236d2a](https://github.com/y0ngha/siglens/commit/e236d2a48e8df65aab99758a19670f714d903455))
* any 타입 제거 및 tsconfig baseUrl 추가로 모듈 경로 오류 해결 ([a8a8bd5](https://github.com/y0ngha/siglens/commit/a8a8bd5933b83ac623eed920d0ff2959f984edc7))
* candle-labels 캔들 패턴 라벨 생성 로직 개선 ([19a434f](https://github.com/y0ngha/siglens/commit/19a434fc0e41b6774eaf7ad1786435ce41fe77cd))
* candle-labels 캔들 패턴 라벨 생성 로직 개선 ([294fcaf](https://github.com/y0ngha/siglens/commit/294fcafc6e71d1bd40a53bec130737487baf51c5))
* CCI 계산 로직 및 유틸 함수 수정 ([1577a8c](https://github.com/y0ngha/siglens/commit/1577a8cbd197daaf232f2e53dc0c30b41ad777ba))
* CCI 계산 로직 수정 및 fix-log 정리 ([dc36c27](https://github.com/y0ngha/siglens/commit/dc36c27c79bb1bd5f0197d197fc48f1ffb0dc033))
* CCI 인디케이터 계산 로직 수정 ([c3017f0](https://github.com/y0ngha/siglens/commit/c3017f046510a1bbe81c13407733e6223cb1d87d))
* Claude JSON 마크다운 코드블록 파싱 버그 수정 ([ce104b9](https://github.com/y0ngha/siglens/commit/ce104b9bed48996c2d79ef3b5d0c868ef007a4b1))
* Claude 응답 JSON 파싱 버그 - 마크다운 코드블록 처리 추가 ([f36455e](https://github.com/y0ngha/siglens/commit/f36455ebe5ba5b04104666e623e580f6cd8cfbcd))
* DEFAULT_TIMEFRAME과 DEFAULT_BARS_LIMIT을 domain/constants/market.ts로 이동 ([b6eb080](https://github.com/y0ngha/siglens/commit/b6eb0802b1ae50e8a8cb1093c812871b54f3bc5f))
* DOMAIN.md 삭제된 함수 참조 제거 및 skills EOF 개행 추가 ([35d3aa9](https://github.com/y0ngha/siglens/commit/35d3aa9cfaef7053d084d45520ee60db6fd7de5c))
* DOMAIN.md 잔존 PatternResult/patterns 참조 제거 및 CONVENTIONS.md EOF 규칙 추가 ([c61fffc](https://github.com/y0ngha/siglens/commit/c61fffc583dc99dae5c22d71ed46152c99021990))
* ElliottWave 스킬 및 분석 패널 로직 수정 ([dc507d5](https://github.com/y0ngha/siglens/commit/dc507d54123d8f87ebd41c5201ba760e6d9aed17))
* EMA 기간 선택 시 버튼 크기 자동 증가 문제 수정 ([71dc526](https://github.com/y0ngha/siglens/commit/71dc5269d66501e06947a230b0f01ce489cd5ef5))
* ESLint 오류 및 SymbolSearch Design 위반 수정 ([ee1d82c](https://github.com/y0ngha/siglens/commit/ee1d82c1d7c36d3048a86fa45501ba70fa2c3405))
* FMP provider URL 스펙 준수 및 Daily 타임프레임 분리 ([574bec1](https://github.com/y0ngha/siglens/commit/574bec16ac1e5844351547fbbe4d657ec7cef37b))
* FMP provider 마켓 데이터 API 에러 처리 개선 ([1b51750](https://github.com/y0ngha/siglens/commit/1b517507c2ad60aaef4ca4506eb7f4926dc50612))
* getBars API 최신 데이터 반환 오류 수정 ([60ce65c](https://github.com/y0ngha/siglens/commit/60ce65c29326e53d21d971560bc2135a8be149b4))
* Ichimoku Cloud 타입 오류 및 미사용 코드 정리 ([191f218](https://github.com/y0ngha/siglens/commit/191f218745fbed980e88afce8759205364eb9c81))
* Ichimoku 오버레이 로직 개선 ([5e0591d](https://github.com/y0ngha/siglens/commit/5e0591d2ba1ce9252688a448f0dc2b5895c70b66))
* import/first 규칙 위반 수정 및 CONVENTIONS.md ESLint 섹션 추가 ([d8beca1](https://github.com/y0ngha/siglens/commit/d8beca107a82475ac3c84a37a3af61f8dd138c7d))
* JSON.parse 에러 처리 및 process.env 복원 로직 수정 ([be8f45e](https://github.com/y0ngha/siglens/commit/be8f45e6babcdb4962cdafe7fc9ab30ac9c55a54))
* limit 검증 로직 회귀 ([9d8f46b](https://github.com/y0ngha/siglens/commit/9d8f46b0581f70bc2db1efdf0acd98a8e766b7b6))
* limit 음수 미검증 버그 수정 및 DOMAIN.md 타입 정의 추가 ([6147251](https://github.com/y0ngha/siglens/commit/61472517c6360b4690be9ed835179fbb40ca765e))
* MA/EMA 토글 버튼 크기 통일 및 초기 비활성 처리 ([a2b4989](https://github.com/y0ngha/siglens/commit/a2b49896b46b61431dc0fc1a5e4ea9a19a8fce91))
* MACD firstMacdIdx 일반화 및 calculateEMA 중복 가드 제거 ([3f14819](https://github.com/y0ngha/siglens/commit/3f148194737475ac3cd7ee927dbdc107010db5c4))
* MACD 대순환 분석 Skill 메타데이터 및 피드백 반영 ([fafaed7](https://github.com/y0ngha/siglens/commit/fafaed78a0dccbb3b0e42252af191c0e249f40cb))
* MACD 대순환 분석 스킬 수정 ([bbbda5f](https://github.com/y0ngha/siglens/commit/bbbda5f90e15861f3285563d508c4e7c88c1979d))
* MACD 대순환 분석 스킬 수정 ([33ebe95](https://github.com/y0ngha/siglens/commit/33ebe95728786ee8d57f225e5a1eb7bbdb6d8278))
* overlay legend hook 로직 수정 및 문서 업데이트 ([499173b](https://github.com/y0ngha/siglens/commit/499173b61f4d6865e96e0ec277bb6f266a7bdb86))
* overlay legend 타입 및 유틸 함수 정제 ([9f78509](https://github.com/y0ngha/siglens/commit/9f78509740905e0e868f84e639234dd88d501bc4))
* OverlayLegend 컴포넌트 레이아웃 및 로직 개선 ([19d20bd](https://github.com/y0ngha/siglens/commit/19d20bd332b43a8a6204f16fe8e7709d16cebf58))
* OverlayLegend 컴포넌트 상태 관리 및 테스트 개선 ([e089e18](https://github.com/y0ngha/siglens/commit/e089e187c10fd2ee90b6ff12c198f76ca9af32ce))
* Pane indicator 동적 index 계산 로직 개선 ([02b85c1](https://github.com/y0ngha/siglens/commit/02b85c100c1130d79c2eeaaa251f87b554ef0279))
* Pane Indicator에서 Label이 제대로 표시되지 않음 ([f613ee6](https://github.com/y0ngha/siglens/commit/f613ee68fe156f5a46e5d18cf127c52eb3a90836))
* Pane Indicator에서 Label이 제대로 표시되지 않음 ([f92c877](https://github.com/y0ngha/siglens/commit/f92c877628cc50eeae9073d594f7743fa2b7d197))
* PatternResult 신뢰도 변환 로직 개선 및 패턴 전달 ([4a23d2c](https://github.com/y0ngha/siglens/commit/4a23d2c9f2d88bf76e9ebc42a86d2fc5cc65ae46))
* period <= 0일 때 RangeError 방지 가드 추가 ([19d3dff](https://github.com/y0ngha/siglens/commit/19d3dff414ed328d76f58d19e0927967a3d66062))
* PR [#35](https://github.com/y0ngha/siglens/issues/35) 리뷰 반영 — IndicatorResult 정리 및 테스트 보완 ([d066dce](https://github.com/y0ngha/siglens/commit/d066dce371f331856bcb092ad36df5a82a6b4c3d)), closes [#9](https://github.com/y0ngha/siglens/issues/9)
* PR [#36](https://github.com/y0ngha/siglens/issues/36) 리뷰 반영 — IndicatorResult rsi/vwap 추가 및 테스트 보완 ([6d80042](https://github.com/y0ngha/siglens/commit/6d80042a281a6b7477c168ed695e255fdad2b73b))
* PR [#42](https://github.com/y0ngha/siglens/issues/42) 리뷰 반영 — window 예약어 변수명 수정 및 CONVENTIONS.md 규칙 추가 ([175f2d6](https://github.com/y0ngha/siglens/commit/175f2d6120d296b8be91a243f947e92804ca8374))
* PR [#42](https://github.com/y0ngha/siglens/issues/42) 리뷰 반영 — 불필요한 가드 제거 및 테스트 매직 넘버/누락 케이스 수정 ([cbdba36](https://github.com/y0ngha/siglens/commit/cbdba361ed0e32ef104864ef4726488e7ed4c9df))
* PR [#51](https://github.com/y0ngha/siglens/issues/51) 2차 리뷰 코멘트 처리 ([cfbd94a](https://github.com/y0ngha/siglens/commit/cfbd94a36b8910d1655272580f9e92fc70ec4a7b))
* PR [#51](https://github.com/y0ngha/siglens/issues/51) 3차 리뷰 코멘트 처리 ([cbfc6ff](https://github.com/y0ngha/siglens/commit/cbfc6ff6caf7a2758cab37902c618cda130a498c))
* PR [#51](https://github.com/y0ngha/siglens/issues/51) 4차 리뷰 코멘트 처리 ([4392497](https://github.com/y0ngha/siglens/commit/4392497958101d0e2ab7600b4c76cd9d7245af3c))
* PR [#51](https://github.com/y0ngha/siglens/issues/51) 리뷰 코멘트 처리 ([8803fbb](https://github.com/y0ngha/siglens/commit/8803fbb359757302cd3f935165793a08a031abbb))
* PR [#52](https://github.com/y0ngha/siglens/issues/52) 리뷰 코멘트 처리 ([8dcd098](https://github.com/y0ngha/siglens/commit/8dcd0984572425b222f03b80e5db5cb222dbc844))
* PR [#54](https://github.com/y0ngha/siglens/issues/54) 리뷰 코멘트 처리 ([2444b19](https://github.com/y0ngha/siglens/commit/2444b1950d1c22be58962bf5b37f392a180bfb77))
* PR [#55](https://github.com/y0ngha/siglens/issues/55) 리뷰 코멘트 처리 및 자체 리뷰 반영 ([c936c5c](https://github.com/y0ngha/siglens/commit/c936c5c7e174738b21d9b3018c32f1ffb27e9677))
* PR [#56](https://github.com/y0ngha/siglens/issues/56) 리뷰 코멘트 처리 ([3b1dd98](https://github.com/y0ngha/siglens/commit/3b1dd986a793693c3b63439b05933806ba1b0edb))
* PR [#60](https://github.com/y0ngha/siglens/issues/60) 리뷰 코멘트 반영 ([5972b1f](https://github.com/y0ngha/siglens/commit/5972b1fbb0c2fff6092e65764bd9ce65472dafda))
* PR [#60](https://github.com/y0ngha/siglens/issues/60) 리뷰 코멘트 반영 ([425710a](https://github.com/y0ngha/siglens/commit/425710aa87f8166e6edeed471720504f970b62db))
* PR [#62](https://github.com/y0ngha/siglens/issues/62) 리뷰 코멘트 반영 ([af2358b](https://github.com/y0ngha/siglens/commit/af2358b8c295d54b6d2373ef80e617f2c430a970))
* PR [#62](https://github.com/y0ngha/siglens/issues/62) 리뷰 코멘트 반영 ([bca1bec](https://github.com/y0ngha/siglens/commit/bca1becae9b50e4805f774eb67fe11f43247af90))
* PR [#62](https://github.com/y0ngha/siglens/issues/62) 리뷰 코멘트 반영 ([df10d8f](https://github.com/y0ngha/siglens/commit/df10d8f181c364207d68ca7fa73b41d7bd771cc3))
* pre-push에서 필요없는 명령 삭제 ([c9490c7](https://github.com/y0ngha/siglens/commit/c9490c7e1a0e3fa7d4b426adca11141359cf6008))
* prompt.test.ts 테스트 케이스 수정 ([f04f107](https://github.com/y0ngha/siglens/commit/f04f107e4791dd223d1f7b6dfd58acf8e23b0950))
* React key 속성 중복 오류 해결 ([d792d91](https://github.com/y0ngha/siglens/commit/d792d91454020260cf7265fb8f4c5070f8d3f6d5))
* React key 중복 오류 수정 ([e9ce76d](https://github.com/y0ngha/siglens/commit/e9ce76d0abe3bef8474fa3a68f31ee7ffaaa04e8))
* React key 중복 오류 수정 ([1cf454c](https://github.com/y0ngha/siglens/commit/1cf454c431410fa0a7613d4631f28d26bc2f2367))
* React key 중복 오류 수정 및 confidence 타입 개선 ([86ae991](https://github.com/y0ngha/siglens/commit/86ae99191034666459f53179809f7a1d3f1137ab))
* Redis 캐시 설정 및 분석 데이터 반환 로직 개선 ([688b21e](https://github.com/y0ngha/siglens/commit/688b21e847630bc96a3197b1daca6c9c1ec1d84d))
* RSI 리뷰 반영 — 매직 넘버 상수 추출 및 테스트 보강 ([1233bf7](https://github.com/y0ngha/siglens/commit/1233bf712d783e45b3f678313412d4c2832e51b2))
* RSI_PANE_INDEX 2로 변경 ([195c01c](https://github.com/y0ngha/siglens/commit/195c01c55dd726c86218fa8fc80ca84281e87e7a))
* rsi.ts, rsi.test.ts 파일 끝 개행 추가 ([6f9cfec](https://github.com/y0ngha/siglens/commit/6f9cfecd9854b78d16e6c792602d48bf80205f09))
* Signal.type 구체화, KeyLevels interface 분리, 테스트 구조 개선 ([59cafc7](https://github.com/y0ngha/siglens/commit/59cafc7f2cf41e7abf5f54e62c292d1334fc22d3))
* Skill.type 리터럴 타입 좁히기 및 테스트 상수명 명확화 ([eefb7c6](https://github.com/y0ngha/siglens/commit/eefb7c68c64f5a483e72fcce7743d7e201b7b4be))
* snake_case → camelCase, RSI(14) 매직 넘버 제거 ([6a42b25](https://github.com/y0ngha/siglens/commit/6a42b25b8dc2d407d2106e200ba044db10e040a8))
* standalone chart에 맞게 pane을 0으로 설정 ([7363f74](https://github.com/y0ngha/siglens/commit/7363f745d57d8a5592403a5edeaa4c1c56166b13))
* Stochastic 오실레이터 오버플로우 및 성능 개선 ([b63a031](https://github.com/y0ngha/siglens/commit/b63a03140e5a1733278baff3ffac76abd4b56904))
* symbol 페이지 초기 로딩 성능 개선 ([48bc7ce](https://github.com/y0ngha/siglens/commit/48bc7cec7f0fc153a190f62c8d7d651496a6ca77))
* union type alias 분리 및 CONVENTIONS 리터럴 규칙 명확화 ([bd14f18](https://github.com/y0ngha/siglens/commit/bd14f18970ec15ad8ede22a54801d0d8ca4d631b))
* useAnalysis 초기 마운트 시 분석 결과 초기화 로직 수정 ([9099cd4](https://github.com/y0ngha/siglens/commit/9099cd46a129e7da19c8b84d1fcf919994911340))
* useAnalysis 파라미터 주석 추가 및 pr-fix-agent 문서 업데이트 ([a3a79b4](https://github.com/y0ngha/siglens/commit/a3a79b43fdc32e644bc0b4d764010c3a757e213e))
* usePanelResize에 SSR 시 window 접근 가드 추가 ([bf48b1e](https://github.com/y0ngha/siglens/commit/bf48b1e9a966b4e3bea9e72361131b139fe0a9ea))
* Volume Profile 인디케이터 계산 로직 수정 ([c53f6f6](https://github.com/y0ngha/siglens/commit/c53f6f6f22bab18d35949e15e70d630804c1b5a4))
* Volume Profile 인디케이터 계산 로직 수정 ([7565f0b](https://github.com/y0ngha/siglens/commit/7565f0b71d4afe4fc2d36bd704d5b8a089dd54d3))
* Volume Profile 인디케이터 계산 로직 수정 ([7a952ad](https://github.com/y0ngha/siglens/commit/7a952adb6e11648a07f43123653fd6c4838ffaa3))
* Volume Profile 인디케이터 리뷰 코멘트 반영 ([0d6dc5a](https://github.com/y0ngha/siglens/commit/0d6dc5a54d173a66533ccc529f83d2f15a5252ea))
* Volume Profile 인디케이터 오버레이 로직 개선 ([62d39be](https://github.com/y0ngha/siglens/commit/62d39becbfda27c5bfeff03414d802a8d8abb76c))
* Volume Profile 인디케이터 재귀 함수 구조 개선 ([f1f7a55](https://github.com/y0ngha/siglens/commit/f1f7a55368b38bc19841d3cfccdda7313b52b2d5))
* Volume Profile 인디케이터 테스트 커버리지 및 코드 품질 개선 ([35bc200](https://github.com/y0ngha/siglens/commit/35bc2005f85224e12a23b8ebc98010a601c7a238))
* volume-profile 인디케이터 및 테스트 수정 ([8defe64](https://github.com/y0ngha/siglens/commit/8defe640c7b59faf3ec8af4f4b3bc3d90157051c))
* VolumeChart 데이터 클리어 및 SymbolPageClient 렌더링 패턴 개선 ([9dea90d](https://github.com/y0ngha/siglens/commit/9dea90d330f3cf6412ee93ac1e8473c7b38448b9))
* 기본 확장 false, 버튼 크기 유동적으로 변경 ([80f2d8b](https://github.com/y0ngha/siglens/commit/80f2d8bf2782b297063e8bf53070abe1a6268c0a))
* 동부 시간대 DST 변환 로직 수정 ([383cd44](https://github.com/y0ngha/siglens/commit/383cd44bb34bcafe812b78f8ac3de31f17abca64))
* 드래그 제스처 인식 안정화 및 패널 리사이징 로직 개선 ([a4ec980](https://github.com/y0ngha/siglens/commit/a4ec980bd72a588088b797c32299581466cd1496))
* 리뷰 반영 — constants.ts EOF 개행, Wilder 검증 강화, describe 레이블 수정 ([bed8a65](https://github.com/y0ngha/siglens/commit/bed8a65842cdda80039117664c661cedb310e94c))
* 리뷰 반영 — WilderState 외부 이동, Wilder smoothing 테스트 강화, 컨벤션 추가 ([1746cec](https://github.com/y0ngha/siglens/commit/1746cec348524b434aabe67b121ad446684bc3d3))
* 리뷰 코멘트 반영 - 도메인 경계값 추출 및 테스트 구조 정리 ([c8bb39e](https://github.com/y0ngha/siglens/commit/c8bb39eab82aae8ee9fbb9611ef683af38d45f62))
* 리뷰 코멘트 반영 - 타입 안정성 및 환경변수 일관성 개선 ([b6b32ec](https://github.com/y0ngha/siglens/commit/b6b32ec18144aec1ec79e82e1f3fc0118992b328))
* 리뷰 코멘트 반영 완료 ([a92d80f](https://github.com/y0ngha/siglens/commit/a92d80f4f4f50adca5ced7c9e28900f39cf374fe))
* 리뷰 피드백 반영 — 상수 응집도 개선 및 에러 상태 노출 ([b7ab6df](https://github.com/y0ngha/siglens/commit/b7ab6df333e008e49c514f379340db7d54c326bd))
* 매직 넘버를 상수로 교체 및 테스트 describe 이름 수정 ([8176968](https://github.com/y0ngha/siglens/commit/8176968849863858df65ae8e9b03956e5f259dbf))
* 메인 페이지 차트 empty state와 훅 선언 순서 정리 ([6e972b1](https://github.com/y0ngha/siglens/commit/6e972b16e7b72ddb7b7289405f0aefd14c893071))
* 모바일 UI 캐시 메시지 버그 수정 ([be45440](https://github.com/y0ngha/siglens/commit/be454406d3407f21f5de2931885213f8709d7939)), closes [#2](https://github.com/y0ngha/siglens/issues/2) [#3](https://github.com/y0ngha/siglens/issues/3)
* 모바일 UI, 캐시, 메시지 버그 4건 수정 ([34ddfb2](https://github.com/y0ngha/siglens/commit/34ddfb2f45480da386a1e7bd90fddb69f3143224))
* 미감지 스킬 숨기기 로직 개선 ([29bb5cf](https://github.com/y0ngha/siglens/commit/29bb5cfb6195e0d7ac9635b2565f774b1b174024))
* 배포 전 부족한 부분이나, 오류때문에 당장 힘든 부분 임시 비활성처리 ([cc5f6ce](https://github.com/y0ngha/siglens/commit/cc5f6ce81055147b25643f28d3865b26b68fd6f4))
* 보조지표 Pane 첫 번째 토글 시 제거되지 않는 버그 수정 ([c8dbae9](https://github.com/y0ngha/siglens/commit/c8dbae91d9349617b9ee4384c657820a179cf2f3))
* 보조지표 드롭다운 오버플로우 잘림 현상 해결 ([f3957c0](https://github.com/y0ngha/siglens/commit/f3957c05281216d5b1bd6623888c21bb91beff54))
* 보조지표 드롭다운 잘림 버그 수정 ([265fb17](https://github.com/y0ngha/siglens/commit/265fb17ab3ad6c29ad2bfbb7d4b842df6343e84a))
* 보조지표 레이블 렌더링 안정화 ([e8f3a1a](https://github.com/y0ngha/siglens/commit/e8f3a1a5d8052c1427f2107692fe4a634f254bff))
* 보조지표 레이블 렌더링 안정화 ([92d3413](https://github.com/y0ngha/siglens/commit/92d3413416c37739f2a5541a01af15abd9d33d68))
* 보조지표 레이블 렌더링 안정화 ([57aed78](https://github.com/y0ngha/siglens/commit/57aed78acb296621d34a11a1e17f970bb2fbceaa))
* 볼륨 프로필 인디케이터 테스트 및 오버레이 로직 개선 ([4f532ec](https://github.com/y0ngha/siglens/commit/4f532ec766433ad85558753238d77537e4768eb9))
* 분봉 차트 시간 표시 오류 및 ET 룩백 수정 ([77e2c03](https://github.com/y0ngha/siglens/commit/77e2c03330225929907ec801bd38b339874aee85))
* 분봉 차트 시간축 포맷 및 ET lookback 수정 ([4105b9c](https://github.com/y0ngha/siglens/commit/4105b9cf1428c55fea5afde56cae1797ce0afe39))
* 분봉 차트 시간축 포맷 및 ET lookback 수정 ([f258803](https://github.com/y0ngha/siglens/commit/f258803ad9b48481c708a2e4fd6e83d92b4c143a))
* 분봉 차트 시간축 포맷 및 ET lookback 수정 ([479a9ba](https://github.com/y0ngha/siglens/commit/479a9badcdcb6625fdca021a7f22547bb313cf2f))
* 분봉 차트 시간축 포맷 및 ET lookback 수정 ([114c0a0](https://github.com/y0ngha/siglens/commit/114c0a09b31c760073ed78053c4ebdeb26d5d299))
* 분석 패널 마운트 버그 수정 ([7b9c641](https://github.com/y0ngha/siglens/commit/7b9c641fb0bee8eff363d5c418a75d3a79f95e24))
* 빌드 및 린트 오류 수정 ([36c4969](https://github.com/y0ngha/siglens/commit/36c49690de2858681be54c398d1597d68dcf7a4d))
* 상승/하락 추세선 차트 표시 개선 ([a08a35b](https://github.com/y0ngha/siglens/commit/a08a35bc1efd1280d89ac6ecb463db006304794b))
* 서버 컴포넌트에서 new Date() 사용으로 인한 하이드레이션 경고 해결 ([38a8034](https://github.com/y0ngha/siglens/commit/38a80349f8f39e6ebc6d3143b26bf5600cefa1c3))
* 시간대 포맷 및 Alpaca lookback 계산 개선 ([fb72827](https://github.com/y0ngha/siglens/commit/fb728278931bc5df801772657be2d8e950ae6e14))
* 심볼 페이지 초기 로딩 성능 개선 ([3c720f9](https://github.com/y0ngha/siglens/commit/3c720f9d09d442dfb585210b92aaa42fed703353))
* 엘리어트 파동 스킬 신뢰도 필터링 적용 ([99530a7](https://github.com/y0ngha/siglens/commit/99530a7ae6b1778d69ebef4a1b04748aa82bcbc4))
* 이동평균선 대순환 분석 skill 수정 ([8ac0cf2](https://github.com/y0ngha/siglens/commit/8ac0cf2bdefadd72aa3cc491e89a6abca92bfbac))
* 이치모쿠 클라우드 오버레이 코드 품질 개선 ([eab1619](https://github.com/y0ngha/siglens/commit/eab1619fc845cb20772efec9c8904d2e94b7e271))
* 일목균형표 선행스팬 투영 및 구름 렌더링 수정 ([0647dc0](https://github.com/y0ngha/siglens/commit/0647dc03e9e987249873894b5d54d94885991eec))
* 종목 분석 페이지 안정성 및 에러 처리 개선 ([70bb90e](https://github.com/y0ngha/siglens/commit/70bb90e4a42c4a68038360198c7646b6761d1566))
* 중복 신뢰도 테스트 수정 및 Skill.pattern 미사용 필드 제거 ([4760e9f](https://github.com/y0ngha/siglens/commit/4760e9f63efacfadc053bb218100a83d7f62d5ee))
* 차트 패턴 감지되어도 차트에 표시되지 않는 문제 수정 ([45a0682](https://github.com/y0ngha/siglens/commit/45a0682c83dee75076138186a82dc6c1fd6a9a3c))
* 차트 패턴 오버레이 렌더링 오류 수정 ([fbf2b03](https://github.com/y0ngha/siglens/commit/fbf2b033d4d996912a78c4a36f20c7da9630ec8f))
* 차트 패턴 오버레이 매직 리터럴 및 구조적 문제 해결 ([6df9dc4](https://github.com/y0ngha/siglens/commit/6df9dc42fe70ccaf81cb0bfa40bf3ba3770389e0))
* 차트 패턴 오버레이 버그 수정 ([06330f1](https://github.com/y0ngha/siglens/commit/06330f1feec5689e1a68bc028727ab5d15dcca77))
* 차트 패턴 오버레이 신뢰도 필터링 및 계산 로직 수정 ([55e48ae](https://github.com/y0ngha/siglens/commit/55e48ae7c545a4c16ddf17a22f096f57941ab9e2))
* 차트 패턴 오버레이 표시 버그 수정 ([61635a8](https://github.com/y0ngha/siglens/commit/61635a8ef80bdca53a2135c7fde0914022490e7e))
* 차트 패턴 오버레이 표시 버그 수정 ([838985c](https://github.com/y0ngha/siglens/commit/838985c21091f794e782b2f8759b23bd29dfbe36))
* 차트 패턴 오버레이 표시 버그 수정 ([7d2dc1f](https://github.com/y0ngha/siglens/commit/7d2dc1f260a848442c3f825eb8e603646e5a61ec))
* 차트 패턴 오버레이 표시 버그 수정 ([1829a05](https://github.com/y0ngha/siglens/commit/1829a058d9f05df879e8af43449e36199c8ab8ae))
* 차트 패턴 오버레이 표시 버그 수정 ([5ff9aa7](https://github.com/y0ngha/siglens/commit/5ff9aa7eafdffcf34975641aa3634fddcab408b1))
* 차트 패턴 오버레이 표시 버그 수정 ([98ac851](https://github.com/y0ngha/siglens/commit/98ac8518c77f72c209b9c763993b4d1f8b63b1da))
* 차트 패턴 오버레이 표시 버그 수정 ([738bbad](https://github.com/y0ngha/siglens/commit/738bbadaacf5318245c9f62486338810f023c768))
* 차트 패턴 오버레이 표시 버그 수정 ([14477aa](https://github.com/y0ngha/siglens/commit/14477aa788e5ea9d3078d46400c9e4f7ff941e62))
* 차트 패턴 주요 가격대 텍스트 위치 및 표시 조정 ([88b04d1](https://github.com/y0ngha/siglens/commit/88b04d199be3157ea682f34614af2618fc5fd86f))
* 초기 마운트 시 API 중복 호출 방지 ([e4924df](https://github.com/y0ngha/siglens/commit/e4924dfc3ddbfbe8c83c7b0f6ce10056b499b7c8))
* 초기 페이지 로딩 시 AI 분석 실패하면 자동 재분석 실행 ([9241d3d](https://github.com/y0ngha/siglens/commit/9241d3d7c09bd632e572f2714c5f2ade6b71b937))
* 추세선 오버레이 후킹 로직 단순화 및 색상 문서화 ([5d6ed10](https://github.com/y0ngha/siglens/commit/5d6ed10ea6edae01065788c9606e84d6587ce3f7))
* 추세선 차트 렌더링 및 분석 오류 개선 ([690c7bd](https://github.com/y0ngha/siglens/commit/690c7bd6de3ed749b414fe0a87966ece2e1a8b9d))
* 캔들 트렌드 분석 및 프롬프트 테스트 수정 ([374a525](https://github.com/y0ngha/siglens/commit/374a525babb163702333d6349593834ac30e56d6))
* 캔들 패턴 감지 범위를 최근 15봉으로 제한 ([630c65a](https://github.com/y0ngha/siglens/commit/630c65aa1ee5e8e84cb41d7b6d29bc9fdfc98aeb))
* 캔들 패턴 감지 범위를 최근 15봉으로 제한 ([2d026f1](https://github.com/y0ngha/siglens/commit/2d026f121e2adc2b9ee78ffbacb657aa1137927e))
* 캔들 패턴 감지 범위를 최근 15봉으로 제한 ([8ba820e](https://github.com/y0ngha/siglens/commit/8ba820e8ee588dd4653487f1be2ab602527fbe7e))
* 캔들 패턴 감지 범위를 최근 15봉으로 제한 ([82ee8ed](https://github.com/y0ngha/siglens/commit/82ee8ede1a00bd5540148d40c2b154420dedbb1c))
* 캔들 패턴 감지 오류 및 프롬프트 구조 개선 ([8b837c0](https://github.com/y0ngha/siglens/commit/8b837c0d0556aa9d0c3be04fd9c3c5efb90b0ed9))
* 캔들 패턴 검출 로직 최적화 및 정확도 개선 ([f81954c](https://github.com/y0ngha/siglens/commit/f81954ce1423c7a63ee17a848396bca8e86b480a))
* 캔들 패턴 마커 표시 로직 개선 및 정확도 향상 ([e724492](https://github.com/y0ngha/siglens/commit/e7244923c708d7faf6e1c96e2ed5f73123487a24))
* 캔들 패턴 차트 시각화 개선 ([bb48aec](https://github.com/y0ngha/siglens/commit/bb48aece63162db0bf6536a7b06add93548cbe7d))
* 캔들 패턴 차트 표시 로직 개선 ([d885adb](https://github.com/y0ngha/siglens/commit/d885adb152eb22affa1113538383e8cbd43c150a))
* 타임프레임 변경 시 AI 분석 자동 업데이트 - 리뷰 피드백 반영 ([0edb89e](https://github.com/y0ngha/siglens/commit/0edb89e4746985b762048b3de7bd1cb2a8b46c82))
* 타임프레임 변경 시 AI 분석이 자동으로 업데이트되지 않는 버그 수정 ([fc0d227](https://github.com/y0ngha/siglens/commit/fc0d227d6034e96b0e6b108365cd1578036252cb))
* 타임프레임 변경 시 Suspense 경계 내 bars 로드 완료 후 분석 실행 ([6e6ddc3](https://github.com/y0ngha/siglens/commit/6e6ddc374b5a505eda515de76e56fd2f1075ad22))
* 테스트 내 매직 넘버 제거 및 CONVENTIONS.md 패턴 보완 ([e45cfbc](https://github.com/y0ngha/siglens/commit/e45cfbc8352edb88dd72d23d1ad210f8a7ca53bc))
* 테스트 파일 매직 넘버 14 → RSI_DEFAULT_PERIOD 교체 ([17b04a0](https://github.com/y0ngha/siglens/commit/17b04a0c3255bab5604a43fa5f40b326eaa56dc1))
* 패턴 오버레이 데이터 동기화 이펙트 불필요한 가드 제거 ([abc19ee](https://github.com/y0ngha/siglens/commit/abc19eeda5429ba0e53e4911b0f2a2ad7e5db2c9))
* 패턴 오버레이 의존성 정리 및 테스트 리팩토링 ([67d35bf](https://github.com/y0ngha/siglens/commit/67d35bf90d2688f2e991cc5c27c625bfaa4eccd9))
* 패턴 오버레이 주요 가격대 텍스트 렌더링 개선 ([a673f95](https://github.com/y0ngha/siglens/commit/a673f9514c4ddf78371aa07bd855623428dd4454))
* 프로덕션 console.log 제거 및 캐시 체크 로직 통합 ([a327156](https://github.com/y0ngha/siglens/commit/a32715664ffef301964249f9b29eeaaa79054097))
* 프롬프트 스키마 누락 필드 추가 및 에러 로깅 개선 ([d346575](https://github.com/y0ngha/siglens/commit/d346575170bcfa9a4eb264575d6bdac63bfcd4af))
* 프롬프트 스키마 누락 필드 추가 및 에러 로깅 개선 ([2de3576](https://github.com/y0ngha/siglens/commit/2de3576ffd0c233d49b77a9d8e4ca8e11d6623c2))
* 핵심 레벨 오버레이 로직 최적화 ([77c589f](https://github.com/y0ngha/siglens/commit/77c589fbed1252d137ea3f06141fcd8b55421f18))
* 핵심 레벨 차트 렌더링 및 패널 레이아웃 개선 ([4ae6f3e](https://github.com/y0ngha/siglens/commit/4ae6f3e1f5fc51d32012466adeceba5ea0807385))
* 핵심 레벨 차트 오버레이 렌더링 최적화 ([8a36e55](https://github.com/y0ngha/siglens/commit/8a36e55f3d3a15d2ec293595175ec273cf9fd23b))


### Features

* /api/bars Route Handler 구현 및 SIGLENS_API.md 추가 ([ea40805](https://github.com/y0ngha/siglens/commit/ea40805dc806333c7341ca9479c9932b61e77d72))
* 6개 패턴 Skills 파일에 category 및 display 필드 추가 ([a42e3bf](https://github.com/y0ngha/siglens/commit/a42e3bfe6136a11c950013afe13f06fa80336343))
* AI 분석 패널 기본 크기를 화면 너비의 1/3으로 확대 ([398d2ec](https://github.com/y0ngha/siglens/commit/398d2ecfdba2f79b49e30553685ddcf94670ba05))
* AI 분석 패널 너비 드래그 조절 ([9c4403c](https://github.com/y0ngha/siglens/commit/9c4403c335733f49a5d8957a13a52a39f250a779))
* AI 분석 패널 컴포넌트 구현 ([2b45e84](https://github.com/y0ngha/siglens/commit/2b45e84e5d89a61201346f1efaa7a2eeb1686242))
* AI 분석 패널에서 미감지 캔들 패턴 숨기기 ([15bfd0f](https://github.com/y0ngha/siglens/commit/15bfd0fa023f6fc88e160cfd1cf5fd09b31a111d))
* AI 분석 프롬프트에 Stochastic RSI 포함 ([5bf3b56](https://github.com/y0ngha/siglens/commit/5bf3b56e5fa5a20366ff7a5f0a104f59042988bc))
* AI 분석 프롬프트에 Stochastic 포함 ([c21abbf](https://github.com/y0ngha/siglens/commit/c21abbf0be2eee4469b0b32f20405a12bd653afd))
* AI 프롬프트 구성 로직 구현 ([#18](https://github.com/y0ngha/siglens/issues/18)) ([975b06a](https://github.com/y0ngha/siglens/commit/975b06a33a2756ecc522969728464e19017e0186))
* AIProvider 인터페이스 및 AnalysisResponse 타입 정의 ([b493e5b](https://github.com/y0ngha/siglens/commit/b493e5bf7726451a71853b12b7758753e96c0787))
* AlpacaProvider 구현 (data.alpaca.markets) ([0136cf9](https://github.com/y0ngha/siglens/commit/0136cf951cc911d0ed3cfa4e1277e608c9f4a929))
* AnalysisPanel 아코디언 토글 UI 구현 ([f998abb](https://github.com/y0ngha/siglens/commit/f998abb4d8b91f49367c57d806115c0ec43a80d1))
* AnalysisPanel에 근거 포함 지지/저항, 가격 목표 섹션 추가 ([7446e28](https://github.com/y0ngha/siglens/commit/7446e2870bb81475519389bdb156576f975db1af))
* AnalysisPanel에 신뢰도 배지 표시 ([769b3fd](https://github.com/y0ngha/siglens/commit/769b3fdcbbe9f340f445c63f76d17b4b0410fe9e))
* AnalysisResponse에 candlePatterns 필드 추가 및 UI 렌더링 ([ad32673](https://github.com/y0ngha/siglens/commit/ad326738ce5b80832d572aa6c9ba35cfbdf16485))
* analyzeAction에 Redis 캐싱 적용 ([f167f63](https://github.com/y0ngha/siglens/commit/f167f6388c3ae38be41fa113a553af0918a87c1b))
* CCI (Commodity Channel Index) 인디케이터 구현 ([bcdbaf9](https://github.com/y0ngha/siglens/commit/bcdbaf9003f9901b3548eac67beb53c79b566a51))
* CCI 색상 상수 추가 ([0b5d6b6](https://github.com/y0ngha/siglens/commit/0b5d6b6ab3fad0188eb5dfcd4da2990ca14e6e96))
* CCI 인디케이터 타입 및 상수 추가 ([4dd9b38](https://github.com/y0ngha/siglens/commit/4dd9b381ab8ab93777ef8124106f81d26919c4de))
* CCI 인디케이터를 AI 분석 프롬프트에 포함 ([7aac250](https://github.com/y0ngha/siglens/commit/7aac2501659a1e66a4e2a297ef4e3d1c25135e3f))
* CCI 인디케이터를 차트 UI에 통합 ([3032505](https://github.com/y0ngha/siglens/commit/3032505a1569e79fb61adce4b581ec98223eb14c))
* CCI 차트 훅 구현 ([782137f](https://github.com/y0ngha/siglens/commit/782137f2f124c6313a599e98581f2e10dcc73329))
* ClaudeProvider 구현 ([47a3348](https://github.com/y0ngha/siglens/commit/47a33480ad9793a2d1598dbbdf1c3fcce928fc9d))
* createMarketDataProvider 팩토리 함수 구현 ([ea79255](https://github.com/y0ngha/siglens/commit/ea79255e74a4326006b91b3f7375b9f247329a09))
* DMI 인디케이터 구현 ([#14](https://github.com/y0ngha/siglens/issues/14)) ([b57acf6](https://github.com/y0ngha/siglens/commit/b57acf6ad0e33bfb858f2b33e9239909411579b6))
* DMI 차트 훅 구현 ([aa936fc](https://github.com/y0ngha/siglens/commit/aa936fc9b1ed0350d6e71f8a126edaa418242edf))
* EMA 인디케이터 구현 ([38e753c](https://github.com/y0ngha/siglens/commit/38e753c9fdae4671a6f7eaeec40a255a6c75ce98))
* FmpProvider 클래스 구현 ([14a3bca](https://github.com/y0ngha/siglens/commit/14a3bcae002275a00aa3cf5213771d9f97c15335))
* Gemini AI 프로바이더 지원 추가 ([232dde7](https://github.com/y0ngha/siglens/commit/232dde7602689f09f7b80fbf2823246b61abd389))
* Ichimoku Cloud UI 및 분석 통합 ([e091134](https://github.com/y0ngha/siglens/commit/e09113473b7e802cd1723d7a495acc608cfb46ae))
* Ichimoku Cloud 인디케이터 구현 ([7bb9a01](https://github.com/y0ngha/siglens/commit/7bb9a011e50432cf21bfb794db2e940294ed97e2))
* JSON-LD XSS 방지를 위해 특수문자 이스케이프 처리 ([57a55bb](https://github.com/y0ngha/siglens/commit/57a55bb37ea0a12a616bee28fd023ca8d13933b9))
* KeyLevels/PriceTargets 타입 확장 및 AI 프롬프트 분석 가이드라인 추가 ([860391e](https://github.com/y0ngha/siglens/commit/860391ead84c19b7a3768ebb8bde1427246f89bc))
* layout.tsx에 ReactQueryProvider 추가 ([2900183](https://github.com/y0ngha/siglens/commit/290018317fa28c0d18b2248faf40c9d611ac0d4b))
* lineWidth를 훅 파라미터로 분리 ([bf7995a](https://github.com/y0ngha/siglens/commit/bf7995a96605e2ba7e2f16e0c95d91021c633add))
* MA 이동평균선 기간 추가 (5, 60, 120, 200일) 및 프롬프트 지표값 누락 수정 ([c8198bc](https://github.com/y0ngha/siglens/commit/c8198bcd27187e657a80b80af8072b3a911f1a5a)), closes [#145](https://github.com/y0ngha/siglens/issues/145) [#149](https://github.com/y0ngha/siglens/issues/149)
* MA 인디케이터 구현 ([20d46b5](https://github.com/y0ngha/siglens/commit/20d46b5a8e32e4215e634b36a0f8f709056bf887))
* MACD 대순환 분석 Skill 작성 ([40b078c](https://github.com/y0ngha/siglens/commit/40b078c2ba6c8ab2388e7737e19c831ba28b09a9))
* MACD 인디케이터 구현 ([fc825b3](https://github.com/y0ngha/siglens/commit/fc825b3ab2dff2b9e4215b98430dde8e54339341))
* MACD 차트 훅 구현 ([#28](https://github.com/y0ngha/siglens/issues/28)) ([3b4fa5b](https://github.com/y0ngha/siglens/commit/3b4fa5bbdaf9f57e978fa7a467963cf60601df47))
* MarketDataProvider 인터페이스 추가 ([34d8a8e](https://github.com/y0ngha/siglens/commit/34d8a8eaa5f4bf51a5fee52335544fc5529bde10))
* PatternResult 변환 및 patterns prop 전달 ([02fe904](https://github.com/y0ngha/siglens/commit/02fe9049ce004adf69ac899724728205a6f74c7c))
* PatternResult 변환 및 patterns prop 전달 ([a23c0a3](https://github.com/y0ngha/siglens/commit/a23c0a3ae21c579d3d292a7b3c97b412b5756cac))
* patternSummaries에 Skills 전용 지시 추가 ([0644fec](https://github.com/y0ngha/siglens/commit/0644fec86ceaddf3a51617f75a4abf7fdfd54db3))
* React Query API 레이어 구현 (barsApi, analysisApi, queryKeys) ([c97e931](https://github.com/y0ngha/siglens/commit/c97e9312a863ab976af4cdf03013c09910dd20cb))
* Redis 기반 AI 분석 결과 캐싱 인프라 구현 ([6138c31](https://github.com/y0ngha/siglens/commit/6138c3199ea5ab49b230a3724057fd16b48f5818))
* RSI 인디케이터 구현 ([a50c315](https://github.com/y0ngha/siglens/commit/a50c31587fd5743586f1b9029b4aca346db468a0))
* RSI 차트 훅 구현 ([91ade04](https://github.com/y0ngha/siglens/commit/91ade045f76363c9c60cc4b154de5c3f940fd97b))
* SEO 최적화 ([4b583b9](https://github.com/y0ngha/siglens/commit/4b583b9274ed303143ca7a9c45157daca8463c23))
* Skill 도메인 타입 확장 (SkillCategory, keyPrices, timeRange) ([3605589](https://github.com/y0ngha/siglens/commit/360558994abfd15c2ed2def481a3c3deeb3ba5f1))
* Skills 통합 기능 테스트 및 도메인 명세 추가 ([bbd172d](https://github.com/y0ngha/siglens/commit/bbd172d7c94c4d8cd63c7bd205c45e230b2f3144))
* Stochastic RSI 인디케이터 구현 ([6afaea2](https://github.com/y0ngha/siglens/commit/6afaea23e0b1f5786397f81ca7504319d7f11a9a))
* Stochastic RSI 지표 상수 및 내보내기 추가 ([105cd2c](https://github.com/y0ngha/siglens/commit/105cd2ce81c69b0f327f08a28b5d53a565505b85))
* Stochastic RSI 차트 UI 및 훅 구현 ([27cfea0](https://github.com/y0ngha/siglens/commit/27cfea0b68a22444eba4c9da3a1334fdda2867a2))
* Stochastic RSI 타입 및 색상 추가 ([4dc3627](https://github.com/y0ngha/siglens/commit/4dc3627ce793234b45d4bfed5ceba44775633d7e))
* Stochastic 오실레이터 구현 ([da299cd](https://github.com/y0ngha/siglens/commit/da299cdb79852868bcd98df0b5092187cc55ca07))
* Stochastic 차트 UI 및 훅 구현 ([f102b1f](https://github.com/y0ngha/siglens/commit/f102b1ff718943ddda781f9dcd3892002a52b2e2))
* StockChart 컴포넌트 구현 ([#23](https://github.com/y0ngha/siglens/issues/23)) ([6b4fd37](https://github.com/y0ngha/siglens/commit/6b4fd3732cf1bbe7c7ead6ee81289c67b55e9100))
* TIMEFRAME_LOOKBACK_DAYS 상수 추가 ([32f05a0](https://github.com/y0ngha/siglens/commit/32f05a08ea1ee615ac9ff28403d4e6536c783a0b))
* useAnalysis 훅 캐시 지원 추가 ([6ca777d](https://github.com/y0ngha/siglens/commit/6ca777da9b681ae9cc3587c8192fa0ea9cacda49))
* useBollingerOverlay 커스텀 훅 구현 ([#26](https://github.com/y0ngha/siglens/issues/26)) ([473fa45](https://github.com/y0ngha/siglens/commit/473fa45fe3a068c59b05b9418852997b229ee13a))
* useBollingerOverlay 훅 사용 추가 ([df7f350](https://github.com/y0ngha/siglens/commit/df7f3504e002662bdc7ba63126f6658aa4190bcd))
* useMAOverlay / useEMAOverlay 커스텀 훅 구현 ([#25](https://github.com/y0ngha/siglens/issues/25)) ([0410aba](https://github.com/y0ngha/siglens/commit/0410abafad25d6571f36eaaf4c24237d9f47c7f6))
* Volume Profile (VP) 인디케이터 구현 ([f85b80d](https://github.com/y0ngha/siglens/commit/f85b80d8d554169bacdf0bfbdbdbd83d1d77c656))
* VolumeChart 컴포넌트 구현 ([#24](https://github.com/y0ngha/siglens/issues/24)) ([ddaaf50](https://github.com/y0ngha/siglens/commit/ddaaf50190a31a3eb2c7ecea89721156b6e3dc4e)), closes [#26a69a80](https://github.com/y0ngha/siglens/issues/26a69a80) [#ef535080](https://github.com/y0ngha/siglens/issues/ef535080)
* VP 오버레이 및 차트 컴포넌트 통합 ([b0ebf8c](https://github.com/y0ngha/siglens/commit/b0ebf8c0295461fba85070ab2f1bfeb9eb76e91f))
* VP 인디케이터 타입 및 상수 추가 ([f17f445](https://github.com/y0ngha/siglens/commit/f17f445d9395a5a91ead9f67252207af537acddb))
* VWAP 인디케이터 구현 ([#15](https://github.com/y0ngha/siglens/issues/15)) ([7ff6b3f](https://github.com/y0ngha/siglens/commit/7ff6b3f9505cfa942eb76aab62d263744d93df93))
* 개발환경에서는 캐시 사용 안하도록 처리 ([9bbaae9](https://github.com/y0ngha/siglens/commit/9bbaae9dbe6c4471ecc91c9fc6daaac7eb2fa1e1))
* 도메인 공통 타입 정의 ([#5](https://github.com/y0ngha/siglens/issues/5)) ([0cc8a4b](https://github.com/y0ngha/siglens/commit/0cc8a4b2944843e194db4e7027828db52310a498))
* 메인 페이지 구현 ([b1a4f2d](https://github.com/y0ngha/siglens/commit/b1a4f2d6dc05cbee4ae6424cc8b27cb645325bd0))
* 메인 페이지 구현 ([7896415](https://github.com/y0ngha/siglens/commit/789641527751478654f3127973d3030417ba1e9e))
* 메인 페이지 구현 ([2d954a5](https://github.com/y0ngha/siglens/commit/2d954a5bfe28f0a8c3958cd65e1c78df2aae7f94))
* 메인 페이지 리디자인 및 AI 브랜딩 변경 ([2489f01](https://github.com/y0ngha/siglens/commit/2489f01197293e2999b2926eb5e8472139e8f897))
* 미감지된 스킬(패턴) AI 분석 패널에서 숨기기 ([d33fd25](https://github.com/y0ngha/siglens/commit/d33fd257c3756f3ad4089f324fb5378d7ad7eb71))
* 보조지표 13종 시그널 해석 skills 파일 추가 ([db6567c](https://github.com/y0ngha/siglens/commit/db6567cfc5c9a7f2dbe87a05f45db105d2280c26))
* 보조지표 indicator skills 시스템 구현 ([94102a8](https://github.com/y0ngha/siglens/commit/94102a87c44633c3bda5ef6981a0ac7dec3e2dcb))
* 보조지표 show/hide 토글 UI 개선 및 훅 분리 ([3b8f717](https://github.com/y0ngha/siglens/commit/3b8f7178a6163118a7ddc0de57ecdd1aa0c7e15b))
* 보조지표 Show/Hide 토글 UI 구현 ([fdb96a2](https://github.com/y0ngha/siglens/commit/fdb96a2ebc5ae1332de7ab9165142f1974a2612c))
* 보조지표 레이블 표시 ([3d4eb96](https://github.com/y0ngha/siglens/commit/3d4eb965c4e408cd0aa223439886ba59b0d9688e))
* 보조지표 툴바 접기/펼치기 기능 구현 ([b863b83](https://github.com/y0ngha/siglens/commit/b863b8310af9c6b662833ce1cafc13e780382d12))
* 볼린저 밴드 인디케이터 구현 ([#13](https://github.com/y0ngha/siglens/issues/13)) ([2a19c06](https://github.com/y0ngha/siglens/commit/2a19c060a9d9e7d9158d879b73172003fd47abd0))
* 분석 prompt 진행시 이유와 가격 정렬해서 내보내도록 수정 ([3eee749](https://github.com/y0ngha/siglens/commit/3eee749a13cb04eb4dd0d7fa15f9ed430b167d82))
* 분석 응답에 신뢰도 가중치 추가 및 한국어 패턴명 적용 ([fae6cd5](https://github.com/y0ngha/siglens/commit/fae6cd5551a0fd4b654ebac55effd9d7c7b405f1))
* 분석 프롬프트에 keyPrices, timeRange 스키마 추가 ([c17da11](https://github.com/y0ngha/siglens/commit/c17da1165e7db7b7712ea3da6c2b12357b87197b))
* 신규 지표 및 Skills AI 프롬프트 통합 ([195895f](https://github.com/y0ngha/siglens/commit/195895fe5599391cb606d0e35cdfd8318cbcea6f))
* 신뢰도 배지 및 한국어 패턴명 표시 기능 구현 ([e5978e2](https://github.com/y0ngha/siglens/commit/e5978e22b066f975f60515917545cea1a5cb50af))
* 에러 상태 노출 및 훅 마운트 최적화 ([8814952](https://github.com/y0ngha/siglens/commit/8814952cd9065944663e25267ad8b3ca44b8daac))
* 엘리어트 파동이론 Skill 구현 ([8fd28a9](https://github.com/y0ngha/siglens/commit/8fd28a99475e22c5e187c8a330ad2905173e871f))
* 이동평균선 대순환 분석 Skill 작성 ([ceebeab](https://github.com/y0ngha/siglens/commit/ceebeab61d5da0b715c8f39e26da9798fe7a7db4))
* 인디케이터 통합 calculateIndicators 함수 구현 ([d10b765](https://github.com/y0ngha/siglens/commit/d10b76559bd5d27d22f270f7f72d9224a3c92b5b))
* 종목 검색 컴포넌트 구현 ([2909f5d](https://github.com/y0ngha/siglens/commit/2909f5de8ea233f9f54b6c5aaeb91cc11ef6aafe))
* 중첩 YAML 파싱 및 display 필드 지원 (FileSkillsLoader) ([b25adb0](https://github.com/y0ngha/siglens/commit/b25adb01cf7de1b0e3a7264da76ff7c85aac4476))
* 차트 시간축 포맷팅 및 ET 타임존 지원 추가 ([b389437](https://github.com/y0ngha/siglens/commit/b389437f8c25c4b912b25f95bd83a0e864187d8c))
* 차트 오버레이 범례 컴포넌트 및 유틸 구현 ([53790c3](https://github.com/y0ngha/siglens/commit/53790c3d006cb5c0c83c89335361c8e213460a06))
* 차트 컬러 상수 및 기간별 컬러 반환 함수 정의 ([95f1980](https://github.com/y0ngha/siglens/commit/95f1980213a03529ae0c428366537413068409ee)), closes [#8](https://github.com/y0ngha/siglens/issues/8)
* 차트 패턴 감지 시 주요 가격대 텍스트 표시 ([ad65f2c](https://github.com/y0ngha/siglens/commit/ad65f2cdeb54861097d63c7d5e8f1fbd175a2ca8))
* 차트에 핵심 레벨 오버레이 표시 기능 추가 ([2646373](https://github.com/y0ngha/siglens/commit/2646373c25773440cd625367022e78aac07e527d))
* 추세선 분석 도메인 로직 구현 ([61b0705](https://github.com/y0ngha/siglens/commit/61b07054d1ad4a9e0cddb9ff61aaff17d6978276))
* 추세선 차트 오버레이 및 UI 컴포넌트 구현 ([aff0a1b](https://github.com/y0ngha/siglens/commit/aff0a1b71d7e32d2f6e2a69cdd27756539d8dce2))
* 캔들 패턴 감지 및 AI 프롬프트 강화 ([2463db8](https://github.com/y0ngha/siglens/commit/2463db8b1c8a4abe8a1dce4aba5d4b73b2f52fb7))
* 캔들 패턴 감지 시 차트에 시각적 표시 추가 ([48391b1](https://github.com/y0ngha/siglens/commit/48391b1b5dfa2fbc59d9e340af4a44e2116e24af))
* 캔들 패턴 차트 시각적 표시 기능 구현 ([2279daa](https://github.com/y0ngha/siglens/commit/2279daacc40653e3b4e50865aff5714b9f2af8a5))
* 타임프레임 셀렉터 컴포넌트 구현 ([c901a1e](https://github.com/y0ngha/siglens/commit/c901a1e649032ad2061a17a82a7dbc11d37f7786))
* 패턴 감지 스텁 및 skills 파일 추가 ([#17](https://github.com/y0ngha/siglens/issues/17)) ([e87242a](https://github.com/y0ngha/siglens/commit/e87242aed53c77b324805d8cbf5de791c2ae5182))
* 패턴 감지 전문 구현 — 거래량·캔들스틱 분석 통합 ([fa1012a](https://github.com/y0ngha/siglens/commit/fa1012abf2491889f86a3b2665eac1380dc69a4d))
* 패턴 및 기술 분석 렌더링 설정 타입 추가 ([9b3947d](https://github.com/y0ngha/siglens/commit/9b3947d73ebf8fb3c17b85558261829e254bcd1f))
* 패턴 오버레이 렌더링 (usePatternOverlay 훅) ([d9f982e](https://github.com/y0ngha/siglens/commit/d9f982eae188da24527390f9cfb8e41a431c3981))
* 핵심 레벨 검증 로직 구현 ([3853b96](https://github.com/y0ngha/siglens/commit/3853b964bbca3201c5635892bf0710573cf3a771))


### Performance Improvements

* reduce 누산기에서 allStates 전체 배열 누적 제거 ([b946597](https://github.com/y0ngha/siglens/commit/b946597830e25feaf654d3d3275c0fb087efe11b))


### Reverts

* Revert "chore: fix-log.md 정리" ([9f46b2e](https://github.com/y0ngha/siglens/commit/9f46b2ea250e235ada82bb76ff0773af1868c656))
* Revert "chore: fix-log.md 정리" ([208f929](https://github.com/y0ngha/siglens/commit/208f9296ba000ff8b0ab0bab10049f1f7d04d5bd))
* prompt.test.ts 롤백 (사람 관여해서 잘못됨) ([b2d382c](https://github.com/y0ngha/siglens/commit/b2d382cab20fb2fc85bbf852fac4b74b51475afe))
