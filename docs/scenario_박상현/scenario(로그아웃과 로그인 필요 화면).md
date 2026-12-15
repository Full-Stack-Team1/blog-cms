# scenario(로그아웃과 로그인 필요 화면)

- 담당: 박상현 / 번호: C4 (유저 시나리오 파트 분배 최종본)
- 화면 크기: PC 1280px · 휴대폰 375px
- 계정: 테스트C1, lolplay4953
- 배포 주소: https://blog-cms.choisw0404coconut.workers.dev

## 시작

로그인 상태 `/blog`.

## 순서

1. 오른쪽 위 [로그아웃] → 어디로 가는지.
2. 로그아웃 상태로 `/blog/me/stats` → 로그인 화면 주소.
3. 로그인 → 원래 주소로 돌아오는지(C2).
4. 없는 주소 `/nothing-here`, `/blog/없는주소`, `/blog/me/settings/zzz`를 연다.

## 확인

| 확인할 것 | 기대 | 실제 | 결과 |
| --- | --- | --- | --- |
| 로그아웃 | 로그인 화면 | [로그아웃] → `/login` | 통과 |
| 로그인 필요 화면 | `/login?next=` | `/blog/me/stats` → `/login?next=/blog/me/stats` | 통과 |
| 로그인 뒤 | 원래 주소 | `/blog/me/stats`로 돌아옴 | 통과 |
| 없는 주소(`/blog` 밖) | `/blog`로 | `/nothing-here` → `/blog` | 통과 |
| 없는 주소(`/blog` 안) | `/blog`로 | `/blog/없는주소`, `/blog/me/settings/zzz`는 주소창이 그대로인 채 홈 피드가 보임(아래 문제 1) | 다름 |

- 테스트: 2026-12-14, 배포 `main` `d931254`, PC·휴대폰 375px 틀(iframe)
- 로그인 유지 7일은 기다리지 않고 로그아웃으로 확인

## 발견한 문제 (트러블 슈팅)

### 문제 1. `/blog/` 아래 없는 주소가 `/blog`로 가지 않음

| 단계 | 내용 |
| --- | --- |
| 문제 발견 | `/blog/없는주소`, `/blog/me/settings/zzz`를 열면 주소창은 그대로인데 홈 피드가 보임. 새로고침·공유해도 이상한 주소가 남음 |
| 원인 확인 | `front/src/app.tsx` 98줄 `path="*"`의 `/blog` 돌려보내기는 `/blog` 밖 주소만 잡음. `/blog/…`는 `front/src/utils/blog-routes.ts` 71줄 `parseBlogPath`가 모르는 주소를 `{ screen: "feed" }`로 바꿔 피드만 그림 |
| 수정 방법 | 화면 쪽이라 팀장님 몫: 모르는 `/blog/…` 주소는 `/blog`로 `replace` 이동하기 |
| 고쳐졌다고 본 기준 | `/blog/없는주소`를 열면 주소창이 `/blog`로 바뀜 |
| PR | |
