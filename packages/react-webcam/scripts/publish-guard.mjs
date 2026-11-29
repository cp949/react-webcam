/**
 * `prepublishOnly`에서 실행하는 배포 가드다.
 *
 * - npm 배포는 `v*` 태그 push로 실행되는 GitHub Actions(`release.yml`)에서만 허용한다.
 * - 인증은 trusted publishing(OIDC)이다. 로컬에는 배포 권한이 없어야 한다.
 * - dry-run은 허용한다.
 */
import { pathToFileURL } from "node:url";

/** 현재 환경에서 npm 배포를 허용하는지 검사한다. 허용하지 않으면 throw한다. */
export function validatePublishLifecycle(environment) {
  if (environment.npm_config_dry_run === "true") return;
  if (environment.GITHUB_ACTIONS === "true" && environment.GITHUB_REF_TYPE === "tag") return;
  throw new Error(
    "[REACT_WEBCAM_PUBLISH_DIRECT_DENIED] 로컬 npm publish는 허용하지 않습니다. pnpm release로 버전 태그를 push하면 GitHub Actions가 배포합니다.",
  );
}

const invokedPath = process.argv[1] ? pathToFileURL(process.argv[1]).href : "";
if (import.meta.url === invokedPath) {
  try {
    validatePublishLifecycle(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
