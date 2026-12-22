import { cn } from '@/shared/lib/cn';
import { firstSentence } from '@/shared/lib/firstSentence';
import { HEADING_SUBSECTION } from '@/shared/lib/typographyStyles';

/** 주제 하나로 묶인 쉬운 글. 제목은 호출부가 번역해 넘긴다. */
export interface PlainSection {
    readonly id: string;
    readonly title: string;
    readonly paragraphs: readonly string[];
}

/** 첫 구역에서 펼쳐 두는 문장 수. 쉬운 글은 기준 가격을 밝히는 문장으로 시작해서 그 한 문장만으로는 아직 이야기가 없다. */
const OPENING_LEAD_SENTENCES = 2;
const LEAD_SENTENCES = 1;

interface SplitLead {
    readonly lead: string;
    /** 접어 두는 나머지 문단. 첫 문단에서 떼고 남은 문장이 맨 앞에 온다. */
    readonly rest: readonly string[];
}

function splitLead(
    paragraphs: readonly string[],
    sentenceCount: number
): SplitLead {
    const [opening = '', ...others] = paragraphs;
    const remaining = Array.from({ length: sentenceCount }).reduce<string>(
        text => text.slice(firstSentence(text).length).trim(),
        opening
    );
    const lead = opening.slice(0, opening.length - remaining.length).trim();
    return {
        lead,
        rest: remaining.length > 0 ? [remaining, ...others] : others,
    };
}

/** 접히는 행과 접히지 않는 행이 같은 자리에 글을 놓도록 함께 쓴다. */
const BODY_TEXT = 'text-sm leading-7 text-secondary-200';

interface PlainSectionRowProps {
    section: PlainSection;
    leadSentences: number;
}

/**
 * 제목은 `<summary>` 밖에 둔다. `<summary>`는 버튼으로 읽혀서 화면 읽기 프로그램에 따라 안의 제목이 사라지고, 제목으로
 * 건너뛰며 읽는 사람이 접힌 주제만 놓친다. 대신 `<summary>`가 제목 자리까지 비워 두고(`pt-10`) 제목이 그 위에 얹혀,
 * 눈으로 보고 누르는 사람에게는 한 덩어리다.
 */
function PlainSectionRow({ section, leadSentences }: PlainSectionRowProps) {
    const { lead, rest } = splitLead(section.paragraphs, leadSentences);
    const heading = (
        <h3
            className={cn(
                HEADING_SUBSECTION,
                'pointer-events-none absolute top-3 left-0'
            )}
        >
            {section.title}
        </h3>
    );
    // 더 읽을 것이 없으면 누를 수 있는 모양을 만들지 않는다.
    if (rest.length === 0) {
        return (
            <>
                {heading}
                <p className={cn(BODY_TEXT, 'pt-10 pb-3')}>{lead}</p>
            </>
        );
    }
    return (
        <>
            {heading}
            <details className="group/section">
                <summary
                    className={cn(
                        BODY_TEXT,
                        'relative cursor-pointer list-none rounded pt-10 pb-3 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none [&::-webkit-details-marker]:hidden'
                    )}
                >
                    {lead}
                    <span
                        aria-hidden="true"
                        className="absolute top-3 right-0 text-base leading-6 text-primary-400"
                    >
                        <span className="group-open/section:hidden">+</span>
                        <span className="hidden group-open/section:inline">
                            −
                        </span>
                    </span>
                </summary>
                <div className="flex flex-col gap-3 pb-4">
                    {rest.map((paragraph, index) => (
                        <p
                            // AI 글을 나눈 정적 목록이라 정체성이 없고 재정렬되지 않는다.
                            // react-doctor-disable-next-line react-doctor/no-array-index-as-key
                            key={index}
                            className={BODY_TEXT}
                        >
                            {paragraph}
                        </p>
                    ))}
                </div>
            </details>
        </>
    );
}

interface PlainSectionListProps {
    sections: readonly PlainSection[];
}

/**
 * 주제별로 나눈 쉬운 글. 주제마다 제목과 첫 문장만 보이고, 누르면 나머지가 펼쳐진다.
 *
 * 긴 글을 통째로 펼치면 무엇에 관한 이야기인지 찾으며 내려가야 한다. 첫 문장은 대개 그 주제의 결론이라, 접힌 채로도
 * 한 화면에서 전체를 훑고 궁금한 것만 열 수 있다. 접힌 글도 HTML에 그대로 있어 검색 엔진과 페이지 안 찾기가 읽는다.
 */
export function PlainSectionList({ sections }: PlainSectionListProps) {
    return (
        <ul className="flex flex-col divide-y divide-secondary-700/70">
            {sections.map((section, index) => (
                <li key={section.id} className="relative">
                    <PlainSectionRow
                        section={section}
                        leadSentences={
                            index === 0
                                ? OPENING_LEAD_SENTENCES
                                : LEAD_SENTENCES
                        }
                    />
                </li>
            ))}
        </ul>
    );
}
