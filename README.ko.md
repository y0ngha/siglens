# SIGLENS

<div align="center">

**보조지표를 하나하나 읽는 수고 대신, 차트의 흐름을 읽어 드립니다. 미국 주식·한국 주식·암호화폐를 위한 AI 분석.**

[![Release](https://img.shields.io/github/v/release/y0ngha/siglens?label=version)](https://github.com/y0ngha/siglens/releases)
[![License](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)
[![Nightly](https://github.com/y0ngha/siglens/actions/workflows/nightly.yml/badge.svg?branch=master)](https://github.com/y0ngha/siglens/actions/workflows/nightly.yml)

[![siglens.io](https://img.shields.io/badge/siglens.io-종목%20분석-2563eb?style=for-the-badge)](https://siglens.io)
[![ai.siglens.io](https://img.shields.io/badge/ai.siglens.io-AI에게%20묻기-7c3aed?style=for-the-badge)](https://ai.siglens.io)
[![English](https://img.shields.io/badge/README-English-white?style=for-the-badge)](./README.md)

</div>

---

## SIGLENS가 하는 일

차트를 제대로 읽는 일은 생각보다 손이 많이 갑니다. 보조지표를 하나씩 올리고, 거래량을 확인하고, 패턴을 찾고, 뉴스까지 훑은 뒤에야 전체를 종합해 판단할 수 있습니다. 대부분은 그 과정의 중간쯤에서 멈추게 됩니다.

SIGLENS는 그 해석을 대신합니다. 시세, 보조지표, 패턴, 뉴스, 시장 심리를 한데 모아 읽기 쉬운 문장의 리포트로 정리합니다. 종목 하나를 열어 분석을 읽을 수도 있고, 궁금한 것을 질문해 답을 받을 수도 있습니다.

SIGLENS는 주문을 넣지 않습니다. 분석만 제공하며, 투자 판단은 언제나 읽는 분의 몫입니다. 회원가입 없이도 바로 사용할 수 있고, 로그인하면 아래에 소개하는 몇 가지 기능이 더해집니다.

## 사용 방법

### siglens.io: 종목별 분석

`AAPL`, `005930.KS`, `BTCUSD` 같은 티커를 입력하면 보조지표가 얹힌 차트와 감지된 패턴, 그리고 실시간으로 작성되는 AI 리포트가 나타납니다. 차트 옆 탭에서는 뉴스, 공포·탐욕 지수, 종합 전망을 볼 수 있습니다. 주식은 펀더멘털과 재무제표를, 미국 주식은 옵션 시장, 의회 거래 동향, 프리마켓·애프터마켓 시세를 추가로 제공합니다. AI 리포트는 Claude Haiku·Sonnet·Opus 5.5, GPT-6 Luna·GPT-6 Sol·GPT-6.1 Sol, Gemini 4 Argon 중에서 골라 작성할 수 있습니다.

개별 종목 외에도 관심종목, 섹터 신호 대시보드, 시장 공포·탐욕 지수, 뉴스 허브, 거시경제 대시보드, 과거 AI 분석의 백테스팅 결과를 볼 수 있습니다.

```mermaid
flowchart LR
    A([티커 입력]) --> B[시장 판별]
    B --> C[차트와 보조지표]
    C --> D[AI 리포트]
    D --> E[뉴스·심리 등 탭]

    classDef step fill:#dbeafe,stroke:#2563eb,color:#1e3a8a
    classDef start fill:#1e3a8a,stroke:#1e3a8a,color:#ffffff
    class A start
    class B,C,D,E step
```

### ai.siglens.io: 질문으로 묻기

"비트코인 요즘 흐름 어때?"처럼 평소 말투로 물어보시면 됩니다. AI 에이전트가 필요한 정보를 스스로 판단해 시세, 차트, 기존 SIGLENS 분석, 최근 뉴스를 조회하고, 찾은 수치를 근거로 답합니다. 최근 분석이 없으면 새로 분석을 실행합니다. 에이전트가 거친 단계와 걸린 시간은 답변 위에 함께 표시됩니다.

비회원은 하루에 질문할 수 있는 횟수가 정해져 있습니다. 로그인하면 횟수 제한이 없어지고, 대화가 저장되며, 등록한 보유 종목을 바탕으로 답을 받을 수 있습니다.

```mermaid
flowchart LR
    Q([질문]) --> AG[AI 에이전트]

    subgraph LOOKUP[필요한 정보 조회]
        direction TB
        P[시세]
        CH[차트와 보조지표]
        N[뉴스]
    end

    subgraph ANALYSIS[분석 확인]
        direction TB
        S[저장된 SIGLENS 분석]
        F[없으면 새 분석]
        S -. 없음 .-> F
    end

    AG --> LOOKUP
    AG --> ANALYSIS
    LOOKUP --> R([답변])
    ANALYSIS --> R

    classDef io fill:#4c1d95,stroke:#4c1d95,color:#ffffff
    classDef agent fill:#ede9fe,stroke:#7c3aed,color:#4c1d95
    classDef item fill:#ffffff,stroke:#94a3b8,color:#1e293b
    class Q,R io
    class AG agent
    class P,CH,N,S,F item
    style LOOKUP fill:#f1f5f9,stroke:#94a3b8,color:#1e293b
    style ANALYSIS fill:#f5f3ff,stroke:#a78bfa,color:#1e293b
```

로그인한 회원은 관심 있는 종목의 분석을 정기 메일 리포트로 받을 수 있고, 비회원은 [샘플 페이지](https://siglens.io/email-report/sample)에서 어떤 메일이 오는지 미리 볼 수 있습니다.

## 백테스트

운영 AI 분석을 과거 2년치(2024-11-01 ~ 2026-11-02) 일봉에 매일 돌리고, 화면에 나온 진입 구간·목표가·손절가를 그대로 따랐을 때의 결과입니다. 대상은 미국 대형주 8개와 SPY·QQQ이고, 모델은 DeepSeek V4.1 Flash입니다.

| | AI 전략 | SPY 보유 |
|---|---|---|
| 2년 수익률 (10종목 균등 분할) | +29.1% | +31.7% |
| 최대 낙폭 (AI는 청산 기준, SPY는 일별 종가) | −9.3% | −19.0% |
| 매매 수 / 승률 | 690건 / 57.4% | — |

수수료·슬리피지는 넣지 않았고, 과거 결과는 앞으로의 성과를 보장하지 않습니다. 전략, 종목별 결과, 한계는 [백테스트 결과](./backtest-results/2026-11-daily-ai/README.ko.md)에 있습니다.

- 채점 기록: [`trades.csv`](./backtest-results/2026-11-daily-ai/trades.csv), [`decisions.csv`](./backtest-results/2026-11-daily-ai/decisions.csv), [`summary.json`](./backtest-results/2026-11-daily-ai/summary.json)
- 호출별 프롬프트·응답 전문: [Release 첨부파일](https://github.com/y0ngha/siglens/releases/tag/backtest-2026-11-daily-ai)
- 원본 데이터(일봉, 지표·패턴 계산 결과, 요청·응답 원문): [siglens-backtest-data](https://github.com/y0ngha/siglens-backtest-data)

## 지원 시장

모든 종목은 하나의 시장에 속하며, 시장에 따라 통화, 거래 시간, 사용할 수 있는 시간 단위, 보이는 탭이 정해집니다.

| | 미국 주식 | 한국 주식 | 암호화폐 |
|---|---|---|---|
| 예시 | `AAPL` | `005930.KS`, `247540.KQ` | `BTCUSD` |
| 통화 | 달러 | 원 | 달러 |
| 거래 시간 | NYSE·NASDAQ | KRX | 24시간 |
| 시세 | 실시간 | 20분 지연 | 실시간 |
| 펀더멘털·재무제표 | 제공 | 제공 | 미제공 |
| 옵션·의회 거래 | 제공 | 미제공 | 미제공 |

## 버전

현재 버전은 상단 배지에 표시됩니다. 릴리스별 변경 사항은 [Releases](https://github.com/y0ngha/siglens/releases) 페이지에서 확인할 수 있습니다.

## 개발자를 위한 안내

### 구성

```mermaid
flowchart LR
    U([브라우저]) --> CF[Cloudflare]
    CF --> APP

    subgraph APP[SIGLENS 앱]
        direction TB
        WEB[siglens.io]
        AI[ai.siglens.io]
    end

    APP --> CORE[siglens-core<br/>분석 도메인]
    APP --> DATA[시세·뉴스<br/>데이터]
    APP --> LLM[AI 모델]
    APP --> STORE[데이터베이스·캐시]

    classDef edge fill:#1e293b,stroke:#1e293b,color:#ffffff
    classDef dep fill:#ecfdf5,stroke:#10b981,color:#064e3b
    classDef site fill:#ffffff,stroke:#3b82f6,color:#1e3a8a
    class WEB,AI site
    class U,CF edge
    class CORE,DATA,LLM,STORE dep
    style APP fill:#eff6ff,stroke:#3b82f6,color:#1e3a8a
```

두 사이트는 하나의 애플리케이션이 제공하며, 접속한 호스트 이름에 따라 보여 줄 화면을 고릅니다. 보조지표 계산, 패턴 감지, 신호 판단, 프롬프트 구성은 분석 도메인을 담은 별도 패키지 `@y0ngha/siglens-core`에 있습니다. 분석 기법은 `skills/` 아래의 Markdown 파일로 작성하기 때문에, 계산 코드를 건드리지 않고도 새 기법을 추가할 수 있습니다.

### 로컬에서 실행하기

```bash
git clone https://github.com/y0ngha/siglens.git
cd siglens
yarn install
cp .env.example .env.local
yarn dev
```

앱은 `http://localhost:4200`에서 실행됩니다. Node.js는 `.nvmrc`의 버전을 사용하고, Yarn 버전은 `package.json`에 고정되어 있습니다. `@y0ngha/siglens-core`가 GitHub Packages에 배포되어 있어 의존성을 설치하려면 GitHub 토큰이 필요합니다. 환경변수는 `.env.example`에, 스크립트는 `package.json`에 모두 정리되어 있습니다.

### 문서

프로젝트 문서는 한국어로 작성되어 있으며, 공개 문서는 `docs/product/`와 `docs/conventions/`에 있습니다.

| 문서 | 내용 |
|---|---|
| [SERVICE.md](./docs/product/SERVICE.md) | 서비스가 하는 일과 대상 사용자 |
| [DOMAIN.md](./docs/product/DOMAIN.md) | 보조지표, 패턴, 비즈니스 규칙 |
| [CONVENTIONS.md](./docs/conventions/CONVENTIONS.md) | 코딩과 테스트 규칙 |
| [DESIGN.md](./docs/conventions/DESIGN.md) | 컬러 시스템과 UI 규칙 |

## 보안

취약점은 공개 이슈로 올리지 말고 [SECURITY.md](./SECURITY.md)의 절차를 따라 제보해 주세요.

## 기여

아직 외부 코드 기여는 받지 않습니다. 버그 제보와 제안은 [Issues](https://github.com/y0ngha/siglens/issues)에서 받습니다.

## 라이선스

[MIT License](./LICENSE)
