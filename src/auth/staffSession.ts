// 운영진 로그인에 딸린 것: 지난번에 확인된 권한을 기기에 기억해 두는 일과, 로그인 실패 문구.
import { toTitle, type Title } from '../data/staff';
import { MEMBER_NOT_FOUND } from './memberSession';

// 지난번에 확인된 운영진 권한을 기기에 적어 둔다. 앱을 다시 열 때 확인을 기다리지 않고 화면을 여는 데만 쓴다.
const STAFF_CACHE = 'martini-tool:staff';
export type StaffAccess = { isManager: boolean; title: Title; name: string };
export function rememberStaff(uid: string, staff: StaffAccess) {
  try { localStorage.setItem(STAFF_CACHE, JSON.stringify({ uid, ...staff })); } catch { /* 저장소를 못 쓰면 매번 확인을 기다린다 */ }
}
export function recallStaff(uid: string): StaffAccess | null {
  try {
    const saved = JSON.parse(localStorage.getItem(STAFF_CACHE) ?? 'null') as (StaffAccess & { uid: string }) | null;
    return saved?.uid === uid ? { isManager: saved.isManager === true, title: saved.isManager === true && !saved.title ? '' : toTitle('staff', saved.title), name: typeof saved.name === 'string' ? saved.name : '' } : null;
  } catch {
    return null;
  }
}
export function forgetStaff() {
  try { localStorage.removeItem(STAFF_CACHE); } catch { /* 지울 것이 없다 */ }
}

// 로그인 실패 문구. 부원으로 틀렸든 운영진으로 틀렸든 같은 문구를 보여준다.
// 이 화면에 운영진 로그인이 함께 있다는 것을 실패 문구로 알 수 없게 하기 위해서다.
// 틀린 입력과 상관없는 문제(연결, 잠시 막힘, 설정 꺼짐)만 따로 알린다.
export function loginFailureMessage(error: unknown): string {
  const code = (error as { code?: string }).code ?? '';
  if (code === 'unavailable' || code === 'auth/network-request-failed') return '서버에 연결하지 못했습니다. 네트워크를 확인하고 다시 시도해 주세요.';
  if (code === 'auth/too-many-requests') return '시도가 많아 잠시 막혔습니다. 조금 뒤에 다시 시도해 주세요.';
  if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') return '부원 로그인이 아직 켜져 있지 않습니다. 운영진에게 알려 주세요.';
  return MEMBER_NOT_FOUND;
}
