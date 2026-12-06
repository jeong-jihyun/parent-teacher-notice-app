/**
 * DB 구조 (docs/roles.md 기준)
 * - Auth.js 표: users / accounts / sessions / verification_tokens
 * - 기관(orgs) → 관리자(org_admins), 선생님(org_teachers), 반(classes) → 담임(class_teachers), 원아(children)
 * - 원아 1명에 보호자 계정 1명(children.guardian_user_id), 보호자는 여러 아이 가능
 * - 학생은 계정 없음(명부만)
 */
import { sql } from "drizzle-orm";
import { bigint, boolean, index, integer, jsonb, pgTable, primaryKey, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

const now = () => timestamp({ withTimezone: true, mode: "string" }).notNull().defaultNow();

// ===== Auth.js =====
export const users = pgTable("users", {
  id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text(),
  email: text().unique(),
  emailVerified: timestamp({ mode: "date" }),
  image: text(),
  isOperator: boolean("is_operator").notNull().default(false),
  /** 프로필 사진(비공개 저장소 열쇠, 위치정보 제거·정사각 400px) */
  photoKey: text("photo_key"),
  /** 메일+비밀번호 로그인(scrypt 해시). SNS로만 쓰는 계정은 비어 있다 */
  passwordHash: text("password_hash"),
  failedLogins: integer("failed_logins").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true, mode: "string" }),
  createdAt: now(),
});

export const accounts = pgTable(
  "accounts",
  {
    userId: text().notNull().references(() => users.id, { onDelete: "cascade" }),
    type: text().notNull(),
    provider: text().notNull(),
    providerAccountId: text().notNull(),
    refresh_token: text(),
    access_token: text(),
    expires_at: integer(),
    token_type: text(),
    scope: text(),
    id_token: text(),
    session_state: text(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] })],
);

export const sessions = pgTable("sessions", {
  sessionToken: text().primaryKey(),
  userId: text().notNull().references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp({ mode: "date" }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text().notNull(),
    token: text().notNull(),
    expires: timestamp({ mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

// ===== 기관 =====
export type OrgKind = "daycare" | "kindergarten" | "school" | "academy";
export type OrgStatus = "pending" | "active" | "suspended" | "rejected";
export type OrgFeatures = { medication: boolean; pickup: boolean; attendance: boolean };

export const orgs = pgTable("orgs", {
  id: serial().primaryKey(),
  name: text().notNull(),
  kind: text().$type<OrgKind>().notNull(),
  status: text().$type<OrgStatus>().notNull().default("pending"),
  features: jsonb().$type<OrgFeatures>().notNull(),
  requestedBy: text("requested_by").notNull().references(() => users.id),
  slug: text().unique(), // 전용 입구 주소: /haessal
  createdAt: now(),
  decidedAt: timestamp("decided_at", { withTimezone: true, mode: "string" }),
});

export const orgAdmins = pgTable(
  "org_admins",
  {
    orgId: integer("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    isOwner: boolean("is_owner").notNull().default(false),
    title: text(), // 원장, 원감, 행정 등
    createdAt: now(),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.userId] })],
);

export const orgTeachers = pgTable(
  "org_teachers",
  {
    orgId: integer("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    displayName: text("display_name").notNull(),
    /** 재직 상태: 퇴사하면 읽기·쓰기 모두 막히고, 쓴 알림장은 남는다 */
    status: text().$type<"active" | "left">().notNull().default("active"),
    joinedOn: text("joined_on"), // 입사일 YYYY-MM-DD
    leftOn: text("left_on"), // 퇴사일 YYYY-MM-DD
    createdAt: now(),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.userId] })],
);

export const classes = pgTable(
  "classes",
  {
    id: serial().primaryKey(),
    orgId: integer("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    name: text().notNull(),
    createdAt: now(),
  },
  (t) => [uniqueIndex("classes_org_name").on(t.orgId, t.name)],
);

export const classTeachers = pgTable(
  "class_teachers",
  {
    classId: integer("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.classId, t.userId] })],
);

/** 초대 코드: 선생님(기관 단위) / 보호자(아이 단위) */
export const invites = pgTable(
  "invites",
  {
    code: text().primaryKey(),
    kind: text().$type<"teacher" | "guardian" | "owner">().notNull(),
    orgId: integer("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    childId: integer("child_id"),
    createdBy: text("created_by").notNull().references(() => users.id),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }).notNull(),
    usedBy: text("used_by").references(() => users.id),
    usedAt: timestamp("used_at", { withTimezone: true, mode: "string" }),
    /** 직접 등록: 이 이메일로 로그인하면 자동으로 연결된다(소문자) */
    email: text(),
    /** 직접 등록한 선생님의 표시 이름 */
    displayName: text("display_name"),
    joinedOn: text("joined_on"),
    createdAt: now(),
  },
  (t) => [index("invites_org").on(t.orgId), index("invites_email").on(t.email)],
);

// ===== 원아·보호자 =====
export const children = pgTable(
  "children",
  {
    id: serial().primaryKey(),
    orgId: integer("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    classId: integer("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    name: text().notNull(),
    guardianTitle: text("guardian_title").notNull().default("보호자"), // 어머님·아버님 등
    guardianUserId: text("guardian_user_id").references(() => users.id, { onDelete: "set null" }),
    photoOk: boolean("photo_ok").notNull().default(false),
    active: boolean().notNull().default(true),
    createdAt: now(),
  },
  (t) => [index("children_class").on(t.classId), index("children_guardian").on(t.guardianUserId)],
);

/** 사진 공개 동의 변경 기록 */
export const consentLogs = pgTable("consent_logs", {
  id: serial().primaryKey(),
  childId: integer("child_id").notNull().references(() => children.id, { onDelete: "cascade" }),
  photoOk: boolean("photo_ok").notNull(),
  changedBy: text("changed_by").notNull().references(() => users.id),
  source: text().$type<"guardian" | "admin">().notNull(),
  note: text(),
  createdAt: now(),
});

// ===== 알림장 =====
export type NoticeFile = { key: string; name: string; size: number; type: string };
export const notices = pgTable(
  "notices",
  {
    id: serial().primaryKey(),
    orgId: integer("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    classId: integer("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    kind: text().$type<"notice" | "announcement">().notNull().default("notice"),
    title: text().notNull(),
    body: text().notNull(),
    bodyHtml: text("body_html"),
    items: text(),
    important: boolean().notNull().default(false),
    /** 공지: 비회원(기관 전용 입구)에게도 보이기 */
    isPublic: boolean("is_public").notNull().default(false),
    author: text(),
    authorUserId: text("author_user_id").references(() => users.id, { onDelete: "set null" }),
    photos: jsonb().$type<{ key: string; format: "jpeg" | "png"; width: number; height: number; bytes: number }[]>().notNull().default(sql`'[]'::jsonb`),
    /** 첨부파일(문서). 사진·동영상은 동의 확인을 거치는 사진 칸으로만 받는다 */
    files: jsonb().$type<NoticeFile[]>().notNull().default(sql`'[]'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" }),
  },
  (t) => [index("notices_class").on(t.classId, t.createdAt)],
);

/** 전달·읽음: 알림장 × 아이(=그 아이의 보호자) */
export const deliveries = pgTable(
  "deliveries",
  {
    id: serial().primaryKey(),
    noticeId: integer("notice_id").notNull().references(() => notices.id, { onDelete: "cascade" }),
    childId: integer("child_id").notNull().references(() => children.id, { onDelete: "cascade" }),
    token: text().notNull().unique(),
    status: text().$type<"queued" | "sent" | "failed" | "read">().notNull().default("queued"),
    readAt: timestamp("read_at", { withTimezone: true, mode: "string" }),
  },
  (t) => [index("deliveries_notice").on(t.noticeId), index("deliveries_child").on(t.childId)],
);

/** 최고관리자 본인 확인 코드(문자·이메일). 코드는 해시만 저장한다. */
export const operatorCodes = pgTable(
  "operator_codes",
  {
    id: serial().primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    channel: text().$type<"email" | "sms">().notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer().notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true, mode: "string" }),
    createdAt: now(),
  },
  (t) => [index("operator_codes_user").on(t.userId, t.createdAt)],
);

/** 메일 확인 코드(가입·비밀번호 재설정). 코드는 해시만 저장한다. */
export const emailCodes = pgTable(
  "email_codes",
  {
    id: serial().primaryKey(),
    email: text().notNull(),
    purpose: text().$type<"signup" | "reset">().notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer().notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true, mode: "string" }),
    createdAt: now(),
  },
  (t) => [index("email_codes_email").on(t.email, t.purpose, t.createdAt)],
);

// ===== 5단계: 일정·식단 =====
/** 일정: classId가 없으면 기관 전체 일정 */
export const events = pgTable(
  "events",
  {
    id: serial().primaryKey(),
    orgId: integer("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    classId: integer("class_id").references(() => classes.id, { onDelete: "cascade" }),
    title: text().notNull(),
    startsOn: text("starts_on").notNull(), // YYYY-MM-DD
    endsOn: text("ends_on").notNull(), // YYYY-MM-DD (하루짜리는 시작과 같음)
    time: text(), // "10:00" 같은 시각(선택)
    note: text(),
    kind: text().$type<"event" | "holiday" | "major">().notNull().default("event"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: now(),
  },
  (t) => [index("events_org_date").on(t.orgId, t.startsOn)],
);

/** 식단: 기관·날짜당 한 줄 */
export const meals = pgTable(
  "meals",
  {
    id: serial().primaryKey(),
    orgId: integer("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    day: text().notNull(), // YYYY-MM-DD
    lunch: text(),
    snack: text(),
    allergy: text(), // 알레르기 유발 식품(예: 1.난류 5.대두)
    photoKey: text("photo_key"),
    updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: now(),
  },
  (t) => [uniqueIndex("meals_org_day").on(t.orgId, t.day)],
);

// ===== 5단계: 가정통신문 =====
export type LetterQuestion = { id: string; type: "choice" | "multi" | "text" | "agree"; label: string; options?: string[]; required: boolean };
export type LetterAnswer = string | string[] | boolean;

export const letters = pgTable(
  "letters",
  {
    id: serial().primaryKey(),
    orgId: integer("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    classIds: jsonb("class_ids").$type<number[]>().notNull(), // 받는 반
    title: text().notNull(),
    body: text().notNull(),
    bodyHtml: text("body_html"),
    questions: jsonb().$type<LetterQuestion[]>().notNull().default(sql`'[]'::jsonb`),
    needSignature: boolean("need_signature").notNull().default(true),
    deadline: text().notNull(), // YYYY-MM-DD(그날 끝까지)
    author: text(),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: now(),
  },
  (t) => [index("letters_org").on(t.orgId, t.deadline)],
);

/** 회신: 아이마다 하나(보호자가 마감 전까지 고칠 수 있음) */
export const letterReplies = pgTable(
  "letter_replies",
  {
    id: serial().primaryKey(),
    letterId: integer("letter_id").notNull().references(() => letters.id, { onDelete: "cascade" }),
    childId: integer("child_id").notNull().references(() => children.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id),
    answers: jsonb().$type<Record<string, LetterAnswer>>().notNull(),
    signatureKey: text("signature_key"),
    signedName: text("signed_name"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }).notNull(),
  },
  (t) => [uniqueIndex("letter_replies_one").on(t.letterId, t.childId)],
);

// ===== 5단계: 1:1 개별 알림장·문의 =====
/** 아이 한 명당 대화 하나: 보호자 ↔ 담임 선생님(들), 기관 관리자도 볼 수 있음 */
export const dmMessages = pgTable(
  "dm_messages",
  {
    id: serial().primaryKey(),
    orgId: integer("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    childId: integer("child_id").notNull().references(() => children.id, { onDelete: "cascade" }),
    senderId: text("sender_id").references(() => users.id, { onDelete: "set null" }),
    senderRole: text("sender_role").$type<"guardian" | "teacher" | "admin">().notNull(),
    senderName: text("sender_name").notNull(),
    body: text().notNull(),
    createdAt: now(),
  },
  (t) => [index("dm_child").on(t.childId, t.createdAt)],
);

/** 마지막으로 읽은 시각(안 읽은 수 표시용) */
export const dmReads = pgTable(
  "dm_reads",
  {
    childId: integer("child_id").notNull().references(() => children.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    lastReadAt: timestamp("last_read_at", { withTimezone: true, mode: "string" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.childId, t.userId] })],
);

// ===== 5단계: 앨범·동영상 =====
/** 최고관리자가 기관에 지급한 동영상 저장 용량(최대 2곳). 매달 올린 양으로 센다. */
export const mediaGrants = pgTable("media_grants", {
  orgId: integer("org_id").primaryKey().references(() => orgs.id, { onDelete: "cascade" }),
  monthlyBytes: bigint("monthly_bytes", { mode: "number" }).notNull(),
  grantedBy: text("granted_by").references(() => users.id, { onDelete: "set null" }),
  grantedAt: now(),
});

/** 매달 올린 양(지워도 줄지 않음) */
export const mediaUsage = pgTable(
  "media_usage",
  {
    orgId: integer("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    month: text().notNull(), // YYYY-MM(한국 시간)
    bytes: bigint({ mode: "number" }).notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.month] })],
);

/** 앨범 항목: 사진(Vercel Blob)·동영상(R2)·유튜브 링크 */
export const media = pgTable(
  "media",
  {
    id: serial().primaryKey(),
    orgId: integer("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    classId: integer("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    kind: text().$type<"photo" | "video" | "youtube">().notNull(),
    key: text(), // 사진·동영상 저장 열쇠 / 유튜브 영상 번호
    bytes: bigint({ mode: "number" }).notNull().default(0),
    seconds: integer(),
    caption: text(),
    kids: jsonb().$type<string[]>().notNull().default(sql`'[]'::jsonb`), // 나온 아이(동의 확인함)
    status: text().$type<"uploading" | "ready">().notNull().default("ready"),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: now(),
  },
  (t) => [index("media_class").on(t.classId, t.createdAt)],
);

// ===== 6단계: 투약의뢰서·귀가동의서·출석부 =====
export type MedicationData = { medicine: string; symptom: string; dose: string; times: string; storage: "실온" | "냉장"; note: string };
export type PickupData = { method: "보호자" | "차량" | "기타"; pickupName: string; relation: string; phone: string; time: string; note: string };

/** 보호자가 쓰고(서명) 선생님이 확인하는 하루짜리 서류 */
export const careForms = pgTable(
  "care_forms",
  {
    id: serial().primaryKey(),
    orgId: integer("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    classId: integer("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    childId: integer("child_id").notNull().references(() => children.id, { onDelete: "cascade" }),
    kind: text().$type<"medication" | "pickup">().notNull(),
    day: text().notNull(), // YYYY-MM-DD
    data: jsonb().$type<MedicationData | PickupData>().notNull(),
    signatureKey: text("signature_key"),
    signedName: text("signed_name"),
    submittedBy: text("submitted_by").notNull().references(() => users.id),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }).notNull(),
    doneBy: text("done_by").references(() => users.id, { onDelete: "set null" }),
    doneName: text("done_name"),
    doneAt: timestamp("done_at", { withTimezone: true, mode: "string" }),
    doneNote: text("done_note"),
  },
  (t) => [index("care_forms_day").on(t.orgId, t.kind, t.day), index("care_forms_child").on(t.childId, t.kind)],
);

export type AttendStatus = "present" | "absent" | "late" | "early";
export const attendance = pgTable(
  "attendance",
  {
    id: serial().primaryKey(),
    orgId: integer("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    classId: integer("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    childId: integer("child_id").notNull().references(() => children.id, { onDelete: "cascade" }),
    day: text().notNull(),
    status: text().$type<AttendStatus>().notNull(),
    note: text(),
    checkedBy: text("checked_by").references(() => users.id, { onDelete: "set null" }),
    checkedAt: timestamp("checked_at", { withTimezone: true, mode: "string" }).notNull(),
  },
  (t) => [uniqueIndex("attendance_one").on(t.childId, t.day), index("attendance_class_day").on(t.classId, t.day)],
);

/** 보호자가 미리 보내는 결석·지각·조퇴 알림 */
export const absenceNotices = pgTable(
  "absence_notices",
  {
    id: serial().primaryKey(),
    orgId: integer("org_id").notNull().references(() => orgs.id, { onDelete: "cascade" }),
    classId: integer("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    childId: integer("child_id").notNull().references(() => children.id, { onDelete: "cascade" }),
    day: text().notNull(),
    kind: text().$type<"absent" | "late" | "early">().notNull(),
    reason: text().notNull(),
    submittedBy: text("submitted_by").notNull().references(() => users.id),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "string" }).notNull(),
  },
  (t) => [uniqueIndex("absence_one").on(t.childId, t.day)],
);
