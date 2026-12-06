export type DeliveryStatus = "queued" | "sent" | "failed" | "read";

/** 화면 표시용 한국어 라벨(기존 엔진의 대기/전달/실패/읽음). */
export const DELIVERY_LABEL: Record<DeliveryStatus, string> = {
  queued: "대기",
  sent: "전달",
  failed: "실패",
  read: "읽음",
};

export type ClassRow = { id: number; name: string };

export type GuardianRow = {
  id: number;
  classId: number;
  child: string;
  name: string;
  phone: string; // 숫자만
  photoOk: boolean;
  active: boolean;
};

export type StoredPhoto = { key: string; format: "jpeg" | "png"; width: number; height: number; bytes: number };

export type NoticeKind = "notice" | "announcement";

export type NoticeRow = {
  id: number;
  classId: number;
  kind: NoticeKind; // 알림장 | 공지
  title: string;
  body: string; // 본문(글자만) — 길이 규칙·미리보기·문자용
  bodyHtml?: string | null; // 서식 있는 본문(정제된 HTML, 선택)
  items: string | null; // 준비물 안내(선택)
  important: boolean; // 필독
  author: string | null; // 작성 교사 표시 이름
  photos: StoredPhoto[];
  created: string; // ISO-8601
  updated?: string | null; // 마지막 수정 시각(ISO-8601)
};

export type DeliveryRow = {
  id: number;
  noticeId: number;
  guardianId: number;
  token: string;
  status: DeliveryStatus;
  readAt: string | null;
};

/** 문자·알림톡·푸시 발송 함수. 기본은 없음(=보내지 않음). 실패하면 예외를 던진다. */
export type Sender = (phone: string, message: string) => void | Promise<void>;

/** 업로드된 사진 원본. */
export type PhotoInput = { name: string; data: Uint8Array };
