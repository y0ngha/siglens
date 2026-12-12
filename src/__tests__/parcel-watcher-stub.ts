// Vitest stub for `@parcel/watcher` (뮤테이션 리뷰 전용, SIGLENS_VITEST_STUB_PARCEL_WATCHER=1).
// next.config.ts → next-intl/plugin → SourceFileWatcher가 네이티브 애드온을 import한다. Stryker의
// vitest 러너는 한 프로세스에서 테스트 파일마다 모듈 그래프를 다시 평가하므로 같은 watcher.node를
// 두 번 dlopen하다 "Module did not self-register"로 dry run이 죽는다. 테스트는 파일 감시를 쓰지 않으므로
// 시그니처만 같은 빈 구현으로 대체한다.
export async function subscribe(): Promise<{ unsubscribe(): Promise<void> }> {
    return { unsubscribe: async () => {} };
}
