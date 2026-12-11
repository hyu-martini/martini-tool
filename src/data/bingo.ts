// 빙고 이벤트 저장소의 입구. 화면은 이 파일만 가져온다.
// Firebase 설정값이 있으면 Firestore를, 없으면 브라우저 저장소를 쓴다.
import { logged } from './activity';
import { isFirebaseConfigured } from './firebaseConfig';
import { createFirestoreBingoStore } from './bingoFirestore';
import { createLocalBingoStore } from './bingoLocal';
import { itemOf, type BingoStore } from './bingoModel';

export * from './bingoModel';

const localStore = isFirebaseConfigured ? null : createLocalBingoStore();
const teamName = (bingo: { teams: { id: string; name: string }[] }, teamId: string) => bingo.teams.find((t) => t.id === teamId)?.name ?? '조';

export const bingoStore: BingoStore = logged(localStore ?? createFirestoreBingoStore(), {
  save: ([input], bingo) => ({ area: '빙고', text: `${bingo.title} 이벤트 ${input.id ? '수정' : '만들기'}` }),
  remove: ([bingo]) => ({ area: '빙고', text: `${bingo.title} 이벤트 삭제` }),
  saveRecord: ([bingo, input]) => ({ area: '빙고', text: `${bingo.title} ${teamName(bingo, input.teamId)}: ${itemOf(bingo, input)?.title ?? '미션'} ${input.id ? '기록 수정' : '기록'}` }),
  removeRecord: ([bingo, record]) => ({ area: '빙고', text: `${bingo.title} ${teamName(bingo, record.teamId)}: ${itemOf(bingo, record)?.title ?? '미션'} 기록 취소` }),
  saveAssignments: ([bingo, next]) => ({ area: '빙고', text: `${bingo.title} 조원 배정 ${next.length}명` }),
});

// 브라우저 저장소 모드에서만 있는 개발용 기능.
export const resetLocalBingo = localStore ? () => localStore.reset() : null;
