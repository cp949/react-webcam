/**
 * 브라우저 MediaDevices API 어댑터 모듈이다.
 *
 * 이 모듈은 브라우저 API 의존을 한 곳에 모으는 경계 역할을 한다.
 * 외부 코드는 `navigator.mediaDevices`를 직접 호출하는 대신 이 모듈을 통해 접근한다.
 *
 * 책임:
 * - 브라우저 지원 여부 검사 (`requestUserMedia` 내부)
 * - 보안 컨텍스트(HTTPS) 검사 (`requestUserMedia` 내부)
 * - 스트림 중지 (`stopStream`)
 * - 디바이스 목록 조회 (`listDevices`, `listVideoDevices`, `listAudioDevices`)
 *
 * 에러 계약:
 * - 지원/보안 문제는 `WebcamRequestError`로 throw한다.
 * - getUserMedia 실패는 DOMException을 그대로 전파하며, 호출측에서 `mapDomExceptionToErrorCode`로 변환한다.
 */
import type { WebcamErrorCode, WebcamPermissionSource } from "../webcam-types.js";

/**
 * `requestUserMedia`가 던지는 typed 에러다.
 * 브라우저 예외를 그대로 노출하는 대신 라이브러리 내부 에러 코드를 함께 담는다.
 */
export class WebcamRequestError extends Error {
  constructor(
    public readonly errorCode: WebcamErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "WebcamRequestError";
  }
}

/**
 * DOMException(또는 임의의 unknown 값)을 `WebcamErrorCode`로 변환한다.
 * `WebcamRequestError`는 이미 errorCode를 가지고 있으므로 그대로 반환한다.
 */
export function mapDomExceptionToErrorCode(err: unknown): WebcamErrorCode {
  if (err instanceof WebcamRequestError) {
    return err.errorCode;
  }

  const name = err instanceof Error ? err.name : "";

  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return "permission-denied";
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "device-not-found";
    case "NotReadableError":
    case "TrackStartError":
      return "device-in-use";
    case "OverconstrainedError":
    case "ConstraintNotSatisfiedError":
      return "constraints-unsatisfied";
    case "SecurityError":
      return "security-error";
    case "AbortError":
      return "aborted";
    default:
      return "unknown";
  }
}

/** 권한 조회가 끝나지 않을 때 오류 보고를 막지 않도록 기다리는 최대 시간이다. */
const PERMISSION_QUERY_TIMEOUT_MS = 500;

/**
 * 카메라·마이크 권한 상태를 조회한다.
 * - 미지원, 예외, 시간 초과는 undefined다.
 * - Firefox 일부 버전은 `camera` 이름을 지원하지 않아 예외를 던진다.
 */
async function queryPermissionState(
  name: "camera" | "microphone",
): Promise<PermissionState | undefined> {
  if (typeof navigator === "undefined" || !navigator.permissions?.query) return undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<undefined>((resolve) => {
      timer = setTimeout(() => resolve(undefined), PERMISSION_QUERY_TIMEOUT_MS);
    });
    const query = navigator.permissions
      .query({ name: name as PermissionName })
      .then((status) => status.state);
    return await Promise.race([query, timeout]);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * `permission-denied`가 브라우저 거부인지 OS 차단인지 추정한다.
 *
 * 판정 순서:
 * 1. 원본 메시지에 "by system"이 있으면 system이다.
 *    - Chrome은 OS 차단에 "Permission denied by system"을 준다고 알려져 있다.
 *    - 실기기 확인 전이다. 이 문자열에만 기대지 않도록 2–4단계를 둔다.
 * 2. 요청한 종류 중 하나라도 권한 조회가 `denied`이면 browser다.
 * 3. 요청한 종류가 모두 `granted`이면 system이다.
 *    - 사이트는 허용인데 거부됐으므로 OS 차단으로 본다.
 *    - 마이크를 함께 요청하면 마이크도 조회한다. 카메라만 보면 마이크 거부를 system으로 오판한다.
 * 4. `prompt`, 미지원, 예외, 시간 초과는 unknown이다.
 *    - `prompt`는 사용자가 프롬프트를 닫은 경우와 OS 차단을 구분할 수 없다.
 */
export async function detectPermissionSource(
  err: unknown,
  constraints: MediaStreamConstraints,
): Promise<WebcamPermissionSource> {
  const message = err instanceof Error ? err.message : "";
  if (/by system/i.test(message)) return "system";

  const names: Array<"camera" | "microphone"> = [];
  if (constraints.video) names.push("camera");
  if (constraints.audio) names.push("microphone");
  if (names.length === 0) return "unknown";

  const states = await Promise.all(names.map(queryPermissionState));
  if (states.includes("denied")) return "browser";
  if (states.every((state) => state === "granted")) return "system";
  return "unknown";
}

function getBrowserMediaDevices(): MediaDevices {
  if (typeof navigator === "undefined" || !navigator.mediaDevices) {
    throw new WebcamRequestError(
      "unsupported-browser",
      "navigator.mediaDevices is not supported in this browser",
    );
  }
  return navigator.mediaDevices;
}

function assertSecureContext() {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    throw new WebcamRequestError(
      "insecure-context",
      "getUserMedia requires a secure context (HTTPS or localhost)",
    );
  }
}

/** 정책 검사 API가 예외를 던지면 차단으로 단정하지 않고 허용으로 본다. */
function isFeatureAllowed(
  policy: { allowsFeature: (feature: string) => boolean },
  feature: string,
) {
  try {
    return policy.allowsFeature(feature);
  } catch {
    return true;
  }
}

/** 브라우저가 정책 검사 API를 제공할 때만 요청한 입력의 차단 여부를 확인한다. */
function assertMediaPolicy(constraints: MediaStreamConstraints) {
  if (typeof document === "undefined") return;
  type MediaPolicy = { allowsFeature: (feature: string) => boolean };
  const policyDocument = document as Document & {
    permissionsPolicy?: MediaPolicy;
    featurePolicy?: MediaPolicy;
  };
  const policy = policyDocument.permissionsPolicy ?? policyDocument.featurePolicy;
  if (!policy?.allowsFeature) return;
  for (const feature of ["camera", "microphone"] as const) {
    const requested = feature === "camera" ? constraints.video : constraints.audio;
    if (requested && !isFeatureAllowed(policy, feature)) {
      throw new WebcamRequestError("policy-blocked", `Permissions Policy blocks ${feature}`);
    }
  }
}

/**
 * 지정한 제약 조건으로 사용자 미디어 스트림을 요청한다.
 *
 * 브라우저 지원 여부와 보안 컨텍스트를 먼저 확인하고,
 * 조건을 충족하지 못하면 `WebcamRequestError`를 던진다.
 * getUserMedia 자체가 실패하면 DOMException을 그대로 전파한다
 * (호출측에서 `mapDomExceptionToErrorCode`로 변환한다).
 */
export async function requestUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream> {
  assertSecureContext();
  const mediaDevices = getBrowserMediaDevices();
  if (!mediaDevices.getUserMedia) {
    throw new WebcamRequestError(
      "unsupported-browser",
      "navigator.mediaDevices.getUserMedia is not supported in this browser",
    );
  }
  assertMediaPolicy(constraints);
  return await mediaDevices.getUserMedia(constraints);
}

/** 전달된 스트림의 모든 트랙을 중지한다. */
export function stopStream(stream: MediaStream | undefined | null) {
  if (!stream) return;
  if (stream.getTracks) {
    stream.getTracks().forEach((track) => {
      track.stop();
    });
  }
}

/** 전체 디바이스 또는 지정한 종류의 입력 디바이스 목록을 조회한다. */
export async function listDevices(kind?: "videoinput" | "audioinput"): Promise<MediaDeviceInfo[]> {
  assertSecureContext();
  const mediaDevices = getBrowserMediaDevices();
  if (!mediaDevices.enumerateDevices) {
    throw new WebcamRequestError(
      "unsupported-browser",
      "navigator.mediaDevices.enumerateDevices is not supported in this browser",
    );
  }
  const devices = await mediaDevices.enumerateDevices();
  if (!kind) {
    return devices;
  }
  return devices.filter((it) => it.kind === kind);
}

/** 사용 가능한 비디오 입력 디바이스 목록을 조회한다. */
export async function listVideoDevices(): Promise<MediaDeviceInfo[]> {
  return listDevices("videoinput");
}

/** 사용 가능한 오디오 입력 디바이스 목록을 조회한다. */
export async function listAudioDevices(): Promise<MediaDeviceInfo[]> {
  return listDevices("audioinput");
}

/** 디바이스 ID로 비디오 입력 디바이스를 찾는다. */
export async function findVideoInputById(deviceId: string): Promise<MediaDeviceInfo | undefined> {
  const devices = await listDevices("videoinput");
  return devices.find((it) => it.kind === "videoinput" && it.deviceId === deviceId);
}
