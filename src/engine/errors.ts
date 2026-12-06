/** 오류 코드: API 설계서 5장 오류 코드와 맞춘다. 4단계에서 HTTP 응답으로 변환한다. */
export type NoticeErrorCode =
  | "VALIDATION_ERROR"
  | "PHOTO_CONSENT_REQUIRED"
  | "CLASS_OR_NOTICE_NOT_FOUND"
  | "PHOTO_TOO_LARGE"
  | "UNSUPPORTED_PHOTO_TYPE"
  | "INVALID_GUARDIAN_TOKEN"
  | "CONFLICT";

/** 사용자에게 보여 줄 수 있는 업무 규칙 위반. message는 한국어 안내 문구. */
export class NoticeError extends Error {
  constructor(
    public readonly code: NoticeErrorCode,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "NoticeError";
  }
}
