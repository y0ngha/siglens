/**
 * 2026-12-12 로컬 QA가 실제 글 28건(고유 기사 16건)에 매긴 판정 중 고유 (인물, 기사) 쌍. `keep`이 참이면 그 인물의 발언 기사이고
 * 거짓이면 오귀속이다(트럼프가 워시를 두고 한 말, 워시 기자회견 뒤 경제학자 반응, 제목에 트럼프 인용만 스친 비트코인 기사).
 * 제목·요약은 로컬 DB의 실제 행이다. 요약이 저장되지 않은 기사는 `summaryKo`가 null이다.
 */
export interface RemarkVerdict {
    speaker: string;
    outlet: string;
    titleEn: string;
    titleKo: string | null;
    summaryKo: string | null;
    keep: boolean;
}

export const REMARK_QA_VERDICTS: readonly RemarkVerdict[] = [
    {
        speaker: 'fed:Goolsbee',
        outlet: 'Reuters',
        titleEn:
            'Fed may need to get more aggressive if inflation worsens, Goolsbee says',
        titleKo:
            '굴스비 "인플레이션 악화되면 연준 더 공격적으로 나서야 할 수도"',
        summaryKo:
            '시카고 연방준비은행 총재로 알려진 굴스비가 인플레이션이 악화될 경우 연준이 더 공격적인 대응에 나서야 할 수 있다고 언급했다는 내용이 제목으로 전해졌어요. 다만 구체적인 발언 배경, 물가 지표 수준, 금리 경로에 대한 언급은 확인되지 않아 판단은 제목에만 근거한 것이에요. 기사 후반부의 세부 내용은 확보되지 않았어요.',
        keep: true,
    },
    {
        speaker: 'fed:Waller',
        outlet: 'Reuters',
        titleEn:
            "Fed's Waller says he supported quarter-point hike, with projections sending the right hawkish signal",
        titleKo:
            '월러 연준 이사, 0.25%포인트 인상 지지…점도표가 적절한 매파 신호 보냈다고 평가',
        summaryKo:
            '연준의 크리스토퍼 월러 이사가 0.25%포인트 금리 인상을 지지했다고 밝혔고, 이번 회의의 점도표가 시장에 적절한 매파 신호를 보냈다고 평가했어요. 금리 인상 폭 자체보다 향후 정책 경로를 담은 점도표를 매파적 신호로 본 점이 핵심이에요. 다만 기사 내용이 첫 문장에서 끊겨 인상 배경과 향후 금리 전망에 대한 구체적 언급은 확인되지 않아요.',
        keep: true,
    },
    {
        speaker: 'fed:Cook',
        outlet: 'Reuters',
        titleEn: "Fed's Cook says financial system resilient amid volatility",
        titleKo: '연준 쿡 이사, 변동성 속 금융 시스템 견조하다고 밝혀',
        summaryKo:
            '연준의 쿡 이사가 시장 변동성 속에서도 금융 시스템이 견조하다고 밝혔어요. 다만 기사 본문이 제목 외에 제공되지 않아 발언 배경이나 구체적 근거, 정책 시사점은 확인할 수 없어요.',
        keep: true,
    },
    {
        speaker: 'trump',
        outlet: 'Bloomberg Markets and Finance',
        titleEn: 'Trump Says US to Extend Trade Truce With China',
        titleKo: '트럼프, 미국이 중국과의 무역 휴전 연장한다고 밝혀',
        summaryKo:
            '트럼프 대통령이 기자들에게 미국이 중국과의 무역 휴전을 연장할 것이라고 밝혔어요. 이번 발언은 다음 주 마이애미 인근 G20 정상회의에서 시진핑 주석과 회담을 앞두고 나온 것이어요. 휴전 연장 시점과 기간, 구체적 조건은 기사에 나오지 않아요. 관세 인상 유예가 이어질지 여부가 향후 미중 무역 관련 자산의 방향을 가를 변수예요.',
        keep: true,
    },
    {
        speaker: 'trump',
        outlet: 'Fox Business',
        titleEn:
            "Trump SLAMS Fed rate hike: ‘NOBODY has the courage to do what should be done'",
        titleKo: null,
        summaryKo: null,
        keep: true,
    },
    {
        speaker: 'fed:Warsh',
        outlet: 'Market Watch',
        titleEn:
            "One more rate hike, two or three? Wall Street economists split after Kevin Warsh's Fed press conference.",
        titleKo: null,
        summaryKo: null,
        keep: false,
    },
    {
        speaker: 'fed:Warsh',
        outlet: 'Bloomberg Markets and Finance',
        titleEn: 'Fed Hikes as Warsh Signals Communication Changes',
        titleKo: null,
        summaryKo: null,
        keep: true,
    },
    {
        speaker: 'trump',
        outlet: 'New York Post',
        titleEn:
            "Trump blames Fed board for painful stock market losses: ‘INSANE!'",
        titleKo: null,
        summaryKo: null,
        keep: true,
    },
    {
        speaker: 'trump',
        outlet: 'Reuters',
        titleEn: "Fed's Warsh doesn't want to take on his Board, Trump says",
        titleKo: null,
        summaryKo: null,
        keep: true,
    },
    {
        speaker: 'trump',
        outlet: 'Bloomberg Markets and Finance',
        titleEn: 'Trump Says US Will Extend Its Trade Truce With China',
        titleKo: null,
        summaryKo: null,
        keep: true,
    },
    {
        speaker: 'fed:Warsh',
        outlet: 'Reuters',
        titleEn: "Fed's Warsh doesn't want to take on his Board, Trump says",
        titleKo: null,
        summaryKo: null,
        keep: false,
    },
    {
        speaker: 'fed:Warsh',
        outlet: 'CNBC',
        titleEn:
            "Trump says Fed Chairman Warsh ‘doesn't want to take on the board'",
        titleKo: null,
        summaryKo: null,
        keep: false,
    },
    {
        speaker: 'trump',
        outlet: '연합인포맥스',
        titleEn: '트럼프 "연준이 시장을 죽이고 있다"(상보)',
        titleKo: '트럼프 "연준이 시장을 죽이고 있다"(상보)',
        summaryKo:
            '트럼프가 연준이 시장을 죽이고 있다고 비판한 가운데 코스피가 4.9% 급락했어요. 미국 반도체주 지수가 4.7% 떨어진 여파로 SK하이닉스와 삼성전자 등 반도체 대형주가 큰 폭으로 밀렸고, 나스닥100 선물은 아시아 장 초반 0.6%, S&P500 선물은 0.2% 하락했어요. 기사 후반부의 구체적 배경과 추가 내용은 확인되지 않았어요.',
        keep: true,
    },
    {
        speaker: 'fed:Warsh',
        outlet: '폴리뉴스',
        titleEn:
            '워시 연준 의장 "주가 등락에 집중하지 않아"…월가 \'연준 풋\' 기대 약화',
        titleKo: null,
        summaryKo: null,
        keep: true,
    },
    {
        speaker: 'trump',
        outlet: 'KBS',
        titleEn: '추가 긴축·AI 불안감에 뉴욕증시 급락…트럼프 “연준 때문”',
        titleKo: '추가 긴축·AI 불안감에 뉴욕증시 급락…트럼프 “연준 때문”',
        summaryKo:
            '추가 긴축 우려와 AI 투자에 대한 의구심이 겹치면서 뉴욕증시가 급락했고, 트럼프는 그 원인으로 연준을 지목했어요. 국내 증시 약세의 배경으로는 AI 투자에 천문학적인 자금 조달이 계속될 수 있느냐는 시장 우려와 금리 인상이 부담을 키울 수 있다는 점이 악재로 작용하고 있다고 전해요. 다만 기사 후반부의 구체적인 지수 수치와 향후 전망은 확인되지 않아요.',
        keep: true,
    },
    {
        speaker: 'trump',
        outlet: '위키트리',
        titleEn:
            '비트코인, 사상 첫 10주 연속 하락 위기…트럼프 “연준이 시장 죽이고...',
        titleKo:
            '비트코인, 사상 첫 10주 연속 하락 위기…트럼프 “연준이 시장 죽이고...',
        summaryKo:
            '비트코인이 사상 처음으로 10주 연속 하락 위기에 놓인 가운데, 일본 닛케이와 한국 코스피가 각각 3% 안팎 내리는 등 위험자산 전반이 약세를 보였어요. 비트코인닷컴뉴스는 트럼프 대통령이 2월 다우지수가 처음 5만 선을 넘은 직후 임기 말까지 10만을 예측했던 점을 들어 현 상황의 아이러니를 짚었어요. 트럼프 대통령은 연준이 시장을 죽이고 있다는 취지로 비판한 것으로 제목에 나타나 있어요. 다만 엔비디아 관련 언급 이후의 내용과 기사 후반부의 구체적 수치, 시장 전망은 확인되지 않아요.',
        keep: false,
    },
];
