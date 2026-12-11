// 한양대학교 ERICA캠퍼스의 단과대학과 학과(부).
// 출처: 한양대학교 홈페이지 "대학/학과 소개(ERICA)" https://www.hanyang.ac.kr/e_college_department-info (2026년 12월 확인)
// 학제가 바뀌면 이 목록만 고친다. 목록에 없는 예전 학과는 화면에서 직접 입력할 수 있다.
// 세부 전공과 소프트웨어융합대학의 융합전공은 넣지 않았다. 약학대학은 홈페이지에 학과가 따로 나와 있지 않고, LIONS칼리지의 계열은 운영진이 알려준 구분이다.

export interface College {
  name: string;
  departments: string[];
}

export const COLLEGES: College[] = [
  {
    name: '공학대학',
    departments: [
      '건축학부', '건설환경공학과', '교통·물류공학과', '전자공학부', '재료화학공학과', '배터리소재화학공학과', '기계공학과',
      '산업경영공학과', '로봇공학과', '에너지바이오학과', '해양융합공학과', '융합시스템공학과', '스마트융합공학부', '지능형로봇학과',
    ],
  },
  { name: '소프트웨어융합대학', departments: ['컴퓨터학부', 'ICT융합학부', '인공지능학과', '수리데이터사이언스학과', '융합보안학과'] },
  { name: '약학대학', departments: ['약학과'] },
  { name: '첨단융합대학', departments: ['차세대반도체융합공학부', '바이오신약융합학부', '국방지능정보융합공학부'] },
  { name: '글로벌문화통상대학', departments: ['글로벌문화통상학부', '한국언어문학과', '중국학과', '일본학과', '영미언어문화학과', '프랑스학과'] },
  { name: '커뮤니케이션&컬처대학', departments: ['광고홍보학과', '미디어학과', '문화인류학과', '문화콘텐츠학과'] },
  { name: '경상대학', departments: ['경제학부', '경영학부', '보험계리학과', '회계세무학과'] },
  { name: '디자인대학', departments: ['디자인계열', '주얼리·패션디자인학과', '산업디자인학과', '커뮤니케이션디자인학과', '융합디자인학부', '영상디자인학과'] },
  { name: '예체능대학', departments: ['스포츠과학부', '무용예술학과', '실용음악학과'] },
  { name: 'LIONS칼리지', departments: ['전계열', '자연계열', '인문계열'] },
];

// 목록에 없는 단과대학(학제 개편 전 소속 등)을 고르는 값. 저장값으로도 쓴다.
export const OTHER_COLLEGE = '기타';

export const departmentsOf = (college: string): string[] => COLLEGES.find((c) => c.name === college)?.departments ?? [];

export const GENDERS = ['남성', '여성'] as const;
export type Gender = (typeof GENDERS)[number];

export const GRADES = ['1학년', '2학년', '3학년', '4학년', '5학년 이상'] as const;
