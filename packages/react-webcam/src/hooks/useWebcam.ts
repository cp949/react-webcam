import { useMemo } from "react";
import type { WebcamDetail, WebcamOptions } from "../webcam-types.js";
import { useWebcamController } from "./useWebcamController.js";

/** 호출자가 소유한 video와 카메라 요청 조건. */
export type UseWebcamOptions = {
  /** 요소가 없으면 요청하지 않는다. muted와 playsInline은 호출자가 설정한다. */
  videoElement: HTMLVideoElement | null | undefined;
  webcamOptions?: WebcamOptions;
  disabled?: boolean;
  /** true이면 `track-ended` 오류 뒤 탭이 다시 보일 때 스트림을 한 번 다시 요청한다. 기본값은 false다. */
  autoRecover?: boolean;
};

/** 표시 UI에 의존하지 않는 카메라 상태와 제어 함수. */
export type UseWebcamResult = {
  readonly detail: WebcamDetail;
  /**
   * live 상태에서 현재 스트림의 readyState가 2 이상이고 영상 크기가 양수일 때 true다.
   * 비디오 트랙이 `muted`인 동안은 false다.
   */
  readonly isFrameReady: boolean;
  /**
   * 현재 스트림의 비디오 트랙이 `muted`이면 true다. 스트림이 없으면 false다.
   * - 다른 앱이 카메라를 가져가거나 페이지가 백그라운드로 가면 `ended` 없이 true가 된다.
   * - `isFrameReady`가 false인 이유가 준비 중인지 mute인지 구분할 때 쓴다.
   */
  readonly videoTrackMuted: boolean;
  /** 현재 스트림을 정리하고 같은 옵션으로 다시 요청한다. disabled 중에는 요청하지 않는다. */
  retry: () => void;
  /** 영상 재생만 멈춘다. 카메라 트랙은 유지한다. */
  pausePlayback: () => void;
  /** 사용자 조작 후 호출한다. 재생 실패는 detail의 playback-error로 전달한다. */
  resumePlayback: () => void;
};

/** 외부 video에 스트림을 연결하고 요청·재생 에러와 프레임 준비 상태를 관리한다. */
export function useWebcam(options: UseWebcamOptions): UseWebcamResult {
  const { webcamDetail, isFrameReady, videoTrackMuted, retry, pausePlayback, resumePlayback } =
    useWebcamController({
      ...options,
      manageVideoStyle: false,
    });
  return useMemo(
    () => ({
      detail: webcamDetail,
      isFrameReady,
      videoTrackMuted,
      retry,
      pausePlayback,
      resumePlayback,
    }),
    [webcamDetail, isFrameReady, videoTrackMuted, retry, pausePlayback, resumePlayback],
  );
}
