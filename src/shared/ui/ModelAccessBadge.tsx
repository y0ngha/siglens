'use client';

import { type ModelId } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { tryGetModelAccess } from '@/shared/lib/modelAccess';

interface ModelAccessBadgeProps {
    model: ModelId;
}

/**
 * 모델 선택 목록에서 접근 등급을 표시하는 뱃지.
 *
 * 등급이 셋(free / member / byok)이라 둘을 다르게 적는다. member 모델은 로그인만으로 서버 키가
 * 열리고("회원"), byok 모델은 사용자 키가 필요하다("내 키 필요"). 같은 표시로 묶으면 회원이
 * 키를 등록해야 한다고 오해한다. "BYOK"·"MEMBER" 같은 영문 토큰은 처음 보는 사람이 읽지 못해서
 * 로케일 문구로 적는다. "내 키 필요"는 계정 설정의 API 키 소개 문장과 같은 말이다.
 *
 * 뱃지는 목록 옵션(`role="option"`) 안에 있어 링크를 품지 않는다(옵션 안의 인터랙티브 요소는 보조기술이
 * 읽지 못한다). 키가 없는 회원이 byok 모델을 고르면 뜨는 안내 모달이 계정의 API 키 구역으로 보낸다.
 *
 * free는 뱃지를 붙이지 않는다(대다수라 노이즈만 된다).
 */
export function ModelAccessBadge({ model }: ModelAccessBadgeProps) {
    const t = useTranslations('shared.ui');
    // `getModelAccess`는 레지스트리에 없는 ID에 throw한다. 저장된 옛 모델이나
    // 배포 간 시차로 그런 값이 목록에 섞일 수 있는데, 렌더 중 throw는 뱃지 하나가
    // 아니라 모델 선택 UI 전체를 죽인다. 뱃지는 부가 정보이므로 조용히 생략한다.
    const access = tryGetModelAccess(model);
    if (access === null || access === 'free') return null;

    const isByok = access === 'byok';
    return (
        <span
            className={
                isByok
                    ? 'shrink-0 text-[10px] leading-none font-semibold whitespace-nowrap text-ui-warning-text'
                    : 'shrink-0 text-[10px] leading-none font-semibold whitespace-nowrap text-primary-300'
            }
        >
            {isByok ? t('ModelAccessBadge.byok') : t('ModelAccessBadge.member')}
        </span>
    );
}
