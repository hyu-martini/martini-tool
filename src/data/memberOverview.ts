// 로그인한 부원 한 사람의 자료: 볼 수 있는 행사와 내 신청, 내 대여 기록.
// 행사 탭, 상단의 알림, 내 정보 탭이 같은 자료를 쓰므로 한곳에서 불러오고 화면 기억(screenCache)에 둔다.
import { useEffect } from 'react';
import type { MemberSession } from '../auth/memberSession';
import { equipmentStore, type GearLoan } from './equipment';
import { eventStore, visibleToMember, type ClubEvent, type EventApplication } from './events';
import { useCached } from './screenCache';

export interface MemberEventRow {
  event: ClubEvent;
  mine: EventApplication | null; // 내 신청
}

type Who = Pick<MemberSession, 'semester' | 'studentId'>;

// 그 학기의 행사와 내 신청 여부. 내 신청은 못 읽어도 행사는 보여주고, 숨긴 행사는 내가 신청한 것만 남긴다.
export async function loadMemberEvents(member: Who): Promise<MemberEventRow[]> {
  const events = await eventStore.listForMember(member.semester);
  const all = await Promise.all(events.map(async (event) => ({ event, mine: await eventStore.myApplication(event, member.studentId).catch(() => null) })));
  return all.filter((row) => visibleToMember(row.event, row.mine !== null));
}

// 행사 목록을 화면 기억에서 읽고 쓴다. 행사 탭이 새로 받아 넣으면 알림과 내 정보도 같은 내용을 본다.
export function useMemberEvents(member: Who | null) {
  return useCached<MemberEventRow[]>(`member-events:${member?.semester}:${member?.studentId}`);
}

// 내 대여(실시간)와 행사. 아직 불러오지 않은 것은 null이다. 못 불러와도 화면을 막지 않는다.
export function useMemberOverview(member: Who | null): { loans: GearLoan[] | null; rows: MemberEventRow[] | null } {
  const [loans, setLoans] = useCached<GearLoan[]>(`my-loans:${member?.studentId}`);
  const [rows, setRows] = useMemberEvents(member);
  const studentId = member?.studentId;
  const semester = member?.semester;

  useEffect(() => {
    if (!studentId) return;
    return equipmentStore.watchMyLoans(studentId, setLoans, () => {});
  }, [studentId, setLoans]);

  // 행사 탭이 이미 불러왔으면 그 자료를 쓰고, 아니면 여기서 한 번 불러온다.
  const needEvents = rows === null;
  useEffect(() => {
    if (!studentId || !semester || !needEvents) return;
    let alive = true;
    loadMemberEvents({ semester, studentId }).then((loaded) => { if (alive) setRows(loaded); }).catch(() => {});
    return () => { alive = false; };
  }, [studentId, semester, needEvents, setRows]);

  return { loans, rows };
}
