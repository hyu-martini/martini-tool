# martini-tool

마티니 부원·운영진용 웹앱. 모바일 세로 화면을 기준으로 만든다.

## 현재 상태

- **로그인**: Firebase 이메일·비밀번호 로그인. 관리자가 승인한 계정만 앱을 쓸 수 있다.
- **부원 명부**: 학기별 조회, 검색, 추가·수정·삭제.
- **가입 신청**: 로그인 없이 여는 신청 링크(`/join/{학기}`) → 운영진이 입금 확인 → 수락하면 명부에 등록.
- **운영진 권한**: 관리자가 계정의 권한(없음·운영진·관리자)과 직책(회장·부회장)을 정한다.
- **행사**: 행사 만들기, 로그인 없이 여는 신청 링크(`/event/{학기}/{행사}`), 신청자의 입금·출석 확인. 그 학기 명부에 있는 부원만 신청할 수 있고, 신청 순서대로 정원까지가 참가 등록, 그 뒤는 대기다.
- **비품**: 화면 구성만 보여주는 더미다.

## 데이터와 권한

- 화면은 `src/data/`의 `members.ts`, `join.ts`, `staff.ts`, `events.ts`만 가져다 쓴다. 각각 Firestore 구현과 브라우저 저장소 구현이 있고, `.env.local`에 Firebase 값이 있으면 Firestore를 쓴다.
- 누가 무엇을 읽고 쓸 수 있는지는 `firestore.rules`가 강제한다. 입력 검증 조건을 바꾸면 `src/data/*Model.ts`와 규칙을 함께 고친다.
- Firebase 설정값은 `.env.local`에 넣는다(`.env.example` 참고).

## 배포

```sh
npm run build
npx firebase deploy --only firestore:rules,hosting
```

## 데모 모드

`npm run dev:demo`는 Firebase 없이 가상 데이터로 5174 포트에서 연다. 로그인 없이 화면을 확인할 때 쓴다.

## 실행

Node.js 22 이상.

```sh
npm install
npm run dev
```

http://localhost:5173 에서 연다. `npm run build`는 타입 검사 후 `dist/`에 빌드한다.

## 구조

| 경로 | 용도 |
| --- | --- |
| `src/App.tsx` | 경로와 하단 탭 |
| `src/pages/` | 화면 |
| `src/components/` | 시트, 상단 영역, 아이콘 |
| `src/data/` | 데이터 계층 |
| `src/styles.css` | 스타일 |

## 권한 규칙 검사

`firestore.rules`가 직책별로 되는 일과 안 되는 일을 제대로 가르는지 `tests/rules.test.mjs`가 검사한다. 규칙을 고치면 배포 전에 돌린다.

```
npm run test:rules
```

Firestore 에뮬레이터에서 돌기 때문에 Java(17 이상)가 PATH에 있어야 한다. 운영 자료는 건드리지 않는다.
