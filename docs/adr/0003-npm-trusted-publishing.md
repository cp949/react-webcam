# npm 배포를 태그 push의 trusted publishing으로 일원화한다

## 상태

Accepted (2026-11-29)

## 배경

- 3.1.0까지는 개발자 PC에서 `pnpm release`가 release-it 내장 npm 플러그인으로 직접 배포했다.
- 인증은 로컬 npm 로그인과 OTP에 의존했다. 배포본에 provenance가 없었다.
- `@cp949/web-image-util`은 같은 문제를 태그 push 기반 trusted publishing으로 해결했다(해당 저장소 ADR-0010).
- 두 패키지의 배포 방식을 맞춘다.

## 결정

1. npm 배포는 `v*` 태그 push로 실행되는 `.github/workflows/release.yml`의 `publish` job에서만 한다.
   - 인증은 OIDC trusted publishing이다. npm 토큰 secret을 쓰지 않는다.
   - `npm publish --provenance --access public`으로 배포한다.
2. 배포 전에 다음을 모두 확인한다. 하나라도 실패하면 배포하지 않는다.
   - 태그 커밋이 `origin/main` 또는 `origin/dev`에 포함된다.
   - 태그 이름이 `v<package.json 버전>`과 같다.
   - `pnpm test`, `pnpm check-types`, `pnpm lint`가 통과한다.
3. release-it은 버전 bump, changelog, 커밋, 태그, push만 한다(`npm.publish: false`).
4. 로컬 직접 배포는 `prepublishOnly` 가드(`packages/react-webcam/scripts/publish-guard.mjs`)가 막는다.
   - GitHub Actions의 태그 실행과 dry-run만 허용한다.
5. `github-release`와 `verify-registry-install` job은 `publish` 성공 뒤에만 실행한다.
6. npmjs.com trusted publisher 등록값:
   - Organization or user: `cp949`
   - Repository: `react-webcam`
   - Workflow filename: `release.yml`
   - Environment: 비움
7. 첫 CI 배포 성공 뒤 npm 패키지 설정에서 토큰 배포를 막는다.

## web-image-util과 다른 점

- 브랜치 검사는 `main` 또는 `dev`다. 이 저장소는 두 브랜치 모두 정식 릴리스를 허용한다(`requireBranch`).
- 브라우저 smoke test는 실행하지 않는다. 이 저장소의 실브라우저 검증은 Chrome 83 컨테이너(podman)가 필요하다.

## 영향

- 태그 push는 되돌릴 수 없는 공개 배포를 일으킨다. 태그는 사용자가 `pnpm release`로 직접 push한다.
- `publish` job이 실패해도 로컬에서 배포하지 않는다.
  - 일시적 실패는 job을 다시 실행한다.
  - 코드 문제는 수정 뒤 다음 버전으로 릴리스한다.
- `release.yml` 파일명을 바꾸면 npm trusted publisher 등록도 바꾼다.
