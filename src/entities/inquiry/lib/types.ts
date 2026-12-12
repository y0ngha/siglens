import type { EmailMessage } from '@/shared/email/types';
import type { ContactRepository } from '../api';

/**
 * 운영자 알림을 예약하는 함수. 액션은 응답 뒤로 미뤄 보내는 `scheduleOperatorNotification`을
 * 넘기므로 호출부는 발송을 기다리지 않고, 실패 처리도 그 안에서 끝난다.
 */
export type OperatorNotifier = (message: Omit<EmailMessage, 'to'>) => void;

/** `submitInquiry`가 요구하는 의존성. */
export interface SubmitInquiryDeps {
    contactRepository: ContactRepository;
    notifier: OperatorNotifier;
}
