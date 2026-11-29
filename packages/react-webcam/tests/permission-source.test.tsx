/**
 * 권한 거부 출처(permissionSource) 추정 규칙과 오류 detail 반영을 검증한다.
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useWebcam } from "../src/index.js";
import { detectPermissionSource } from "../src/utils/media-devices.js";
import { advanceToStreamLoad } from "./webcam-test-helpers.js";

const originalPermissions = Object.getOwnPropertyDescriptor(navigator, "permissions");

/** 권한 이름별 상태를 돌려주는 가짜 `navigator.permissions`를 심는다. */
function stubPermissions(query: (descriptor: { name: string }) => Promise<{ state: string }>) {
  Object.defineProperty(navigator, "permissions", {
    value: { query: vi.fn(query) },
    configurable: true,
    writable: true,
  });
}

/** 권한 이름별 고정 상태로 조회 결과를 정한다. */
function stubPermissionStates(states: Record<string, PermissionState>) {
  stubPermissions(async ({ name }) => ({ state: states[name] ?? "prompt" }));
}

/** 지정한 이름과 메시지를 가진 DOMException을 만든다. */
function denied(message = "Permission denied") {
  return new DOMException(message, "NotAllowedError");
}

const VIDEO_ONLY: MediaStreamConstraints = { video: true, audio: false };
const VIDEO_AUDIO: MediaStreamConstraints = { video: true, audio: true };

afterEach(() => {
  if (originalPermissions) {
    Object.defineProperty(navigator, "permissions", originalPermissions);
  } else {
    Reflect.deleteProperty(navigator, "permissions");
  }
});

describe("detectPermissionSource", () => {
  it("메시지에 by system이 있으면 권한 조회 없이 system이다", async () => {
    stubPermissionStates({ camera: "denied" });
    await expect(
      detectPermissionSource(denied("Permission denied by system"), VIDEO_ONLY),
    ).resolves.toBe("system");
    expect(navigator.permissions.query).not.toHaveBeenCalled();
  });

  it("카메라 권한이 denied이면 browser다", async () => {
    stubPermissionStates({ camera: "denied" });
    await expect(detectPermissionSource(denied(), VIDEO_ONLY)).resolves.toBe("browser");
  });

  it("카메라 권한이 granted인데 거부되면 system이다", async () => {
    stubPermissionStates({ camera: "granted" });
    await expect(detectPermissionSource(denied(), VIDEO_ONLY)).resolves.toBe("system");
  });

  it("카메라 권한이 prompt이면 unknown이다", async () => {
    stubPermissionStates({ camera: "prompt" });
    await expect(detectPermissionSource(denied(), VIDEO_ONLY)).resolves.toBe("unknown");
  });

  it("마이크를 함께 요청하고 마이크만 denied이면 browser다", async () => {
    stubPermissionStates({ camera: "granted", microphone: "denied" });
    await expect(detectPermissionSource(denied(), VIDEO_AUDIO)).resolves.toBe("browser");
  });

  it("마이크를 함께 요청하면 둘 다 granted일 때만 system이다", async () => {
    stubPermissionStates({ camera: "granted", microphone: "prompt" });
    await expect(detectPermissionSource(denied(), VIDEO_AUDIO)).resolves.toBe("unknown");
    stubPermissionStates({ camera: "granted", microphone: "granted" });
    await expect(detectPermissionSource(denied(), VIDEO_AUDIO)).resolves.toBe("system");
  });

  it("권한 조회가 예외를 던지면 unknown이다", async () => {
    stubPermissions(async () => {
      throw new TypeError("'camera' is not a valid value for enumeration PermissionName.");
    });
    await expect(detectPermissionSource(denied(), VIDEO_ONLY)).resolves.toBe("unknown");
  });

  it("권한 조회 API가 없으면 unknown이다", async () => {
    Object.defineProperty(navigator, "permissions", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    await expect(detectPermissionSource(denied(), VIDEO_ONLY)).resolves.toBe("unknown");
  });

  it("권한 조회가 500ms 안에 끝나지 않으면 unknown이다", async () => {
    vi.useFakeTimers();
    stubPermissions(() => new Promise(() => {}));
    const result = detectPermissionSource(denied(), VIDEO_ONLY);
    await vi.advanceTimersByTimeAsync(500);
    await expect(result).resolves.toBe("unknown");
  });
});

describe("오류 detail의 permissionSource", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  /** getUserMedia가 지정한 오류로 실패하게 한다. */
  function rejectGetUserMedia(error: Error) {
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockRejectedValue(error) },
      configurable: true,
      writable: true,
    });
  }

  it("permission-denied이면 추정한 출처를 detail에 싣는다", async () => {
    stubPermissionStates({ camera: "granted" });
    rejectGetUserMedia(denied());
    const video = document.createElement("video");
    const { result } = renderHook(() => useWebcam({ videoElement: video }));
    await advanceToStreamLoad();
    expect(result.current.detail).toMatchObject({
      phase: "denied",
      errorCode: "permission-denied",
      permissionSource: "system",
    });
  });

  it("permission-denied가 아니면 permissionSource를 싣지 않는다", async () => {
    stubPermissionStates({ camera: "granted" });
    rejectGetUserMedia(new DOMException("in use", "NotReadableError"));
    const video = document.createElement("video");
    const { result } = renderHook(() => useWebcam({ videoElement: video }));
    await advanceToStreamLoad();
    expect(result.current.detail).toMatchObject({ errorCode: "device-in-use" });
    expect(result.current.detail).not.toHaveProperty("permissionSource");
  });

  it("권한 조회 중 요청이 취소되면 늦은 판정으로 상태를 덮어쓰지 않는다", async () => {
    let resolveQuery!: (value: { state: string }) => void;
    stubPermissions(
      () =>
        new Promise((resolve) => {
          resolveQuery = resolve;
        }),
    );
    rejectGetUserMedia(denied());
    const video = document.createElement("video");
    const { result, rerender } = renderHook(
      ({ disabled }) => useWebcam({ videoElement: video, disabled }),
      { initialProps: { disabled: false } },
    );
    // 요청과 거부까지만 진행한다. 권한 조회는 아직 끝나지 않는다.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });
    expect(result.current.detail.phase).toBe("requesting");

    rerender({ disabled: true });
    await act(async () => {
      resolveQuery({ state: "denied" });
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(result.current.detail.phase).toBe("idle");
  });
});
