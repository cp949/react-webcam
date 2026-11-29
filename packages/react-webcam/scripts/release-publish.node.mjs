/**
 * 릴리스 배포 경로를 검증한다.
 *
 * - release-it은 버전 bump·changelog·커밋·태그·push만 하고 npm 배포는 하지 않는다.
 * - 로컬 직접 배포는 prepublishOnly 가드가 막는다.
 * - npm 배포는 태그 push로 실행되는 release.yml이 trusted publishing으로 한다.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { validatePublishLifecycle } from "./publish-guard.mjs";

const releaseConfig = JSON.parse(
  readFileSync(new URL("../.release-it.json", import.meta.url), "utf8"),
);
const packageJson = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const releaseWorkflow = readFileSync(
  new URL("../../../.github/workflows/release.yml", import.meta.url),
  "utf8",
);
const { default: NpmPlugin } = await import(
  new URL("./plugin/npm/npm.js", import.meta.resolve("release-it"))
);

/** 실제 npm 플러그인을 사용하되 외부 명령 실행을 기록만 한다. */
function createPublishProbe({ isCI = false, isDryRun = false } = {}) {
  const calls = [];
  const plugin = new NpmPlugin({
    namespace: "npm",
    options: releaseConfig,
    container: {
      config: { isCI, isDryRun, getContext: () => ({}), setContext() {} },
      prompt: { register() {}, show: ({ task }) => task() },
      spinner: { show: ({ task }) => task() },
      shell: {
        exec: async (command) => {
          calls.push(command);
          return "";
        },
      },
    },
  });
  plugin.setContext({ name: "@cp949/react-webcam", private: false, tag: "latest" });
  return { plugin, calls };
}

test("release-it은 npm 인증 확인과 배포를 하지 않는다", async () => {
  const { plugin, calls } = createPublishProbe();
  await plugin.init();
  await plugin.release();
  assert.deepEqual(calls, []);
  assert.equal(releaseConfig.npm.publish, false);
});

test("prepublishOnly가 배포 가드를 실행한다", () => {
  assert.equal(packageJson.scripts.prepublishOnly, "node ./scripts/publish-guard.mjs");
});

test("로컬 npm publish는 막는다", () => {
  assert.throws(() => validatePublishLifecycle({}), /REACT_WEBCAM_PUBLISH_DIRECT_DENIED/);
});

test("GitHub Actions라도 태그 실행이 아니면 막는다", () => {
  assert.throws(
    () => validatePublishLifecycle({ GITHUB_ACTIONS: "true", GITHUB_REF_TYPE: "branch" }),
    /REACT_WEBCAM_PUBLISH_DIRECT_DENIED/,
  );
});

test("GitHub Actions의 태그 실행과 dry-run은 허용한다", () => {
  validatePublishLifecycle({ GITHUB_ACTIONS: "true", GITHUB_REF_TYPE: "tag" });
  validatePublishLifecycle({ npm_config_dry_run: "true" });
});

test("release.yml은 OIDC 권한으로 provenance를 붙여 배포한다", () => {
  assert.match(releaseWorkflow, /id-token: write/);
  assert.match(releaseWorkflow, /npm publish --provenance --access public/);
  // registry-url을 지정하면 토큰 자리표시자 .npmrc가 OIDC 인증을 가린다.
  assert.doesNotMatch(releaseWorkflow, /registry-url:/);
});
