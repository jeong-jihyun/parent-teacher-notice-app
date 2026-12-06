/**
 * 데모 데이터(가짜 이름·번호). DB 연결 전까지 서버 메모리에 둔다 — 서버가 다시 뜨면 초기화된다.
 * 다음 단계에서 Neon(DB)·Vercel Blob(사진)으로 바꾼다.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import { addClass, addGuardian, MemoryPhotoStore, MemoryRepo, openByToken, publish } from "@/engine";

export const DEMO_CLASS = "햇살반";
export const DEMO_TEACHER = "박서연";
export const DEMO_CHILD = "김지우"; // 보호자 화면에서 '나'로 보는 아이

// 아이, 보호자 호칭, 사진 동의
const ROSTER: [string, string, boolean][] = [
  ["김지우", "어머님", true], ["김지민", "어머님", true], ["이서연", "어머님", true], ["박지우", "어머님", true],
  ["최유진", "어머님", true], ["정하늘", "어머님", false], ["강민준", "어머님", true], ["조은우", "아버님", true],
  ["윤서아", "어머님", true], ["장도윤", "어머님", true], ["임하윤", "아버님", true], ["한시우", "어머님", true],
  ["오지안", "어머님", false], ["서예준", "어머님", true], ["신아린", "아버님", true], ["권도현", "어머님", true],
  ["황수아", "어머님", true], ["안이준", "어머님", true], ["송하은", "아버님", true], ["전서준", "어머님", true],
  ["홍채원", "어머님", true], ["유건우", "어머님", true], ["고나은", "어머님", true], ["문태오", "아버님", true],
];

type Demo = { repo: MemoryRepo; photos: MemoryPhotoStore; ready: Promise<void> };
const g = globalThis as unknown as { __demo?: Demo };

async function seedPhoto(name: "photo-forest.jpg" | "photo-flowers.jpg"): Promise<Uint8Array> {
  return new Uint8Array(await readFile(path.join(process.cwd(), "src/lib/seed", name)));
}

async function seed(repo: MemoryRepo, photos: MemoryPhotoStore) {
  await addClass(repo, DEMO_CLASS);
  for (const [i, [child, title, ok]] of ROSTER.entries()) {
    await addGuardian(repo, DEMO_CLASS, child, title, `010-0000-${String(1000 + i).padStart(4, "0")}`, ok);
  }
  const now = Date.now();
  const at = (minutesAgo: number) => new Date(now - minutesAgo * 60_000);
  const author = `${DEMO_CLASS} 담임 ${DEMO_TEACHER} 선생님`;

  const ann1 = await publish(repo, photos, {
    className: DEMO_CLASS, kind: "announcement", author, now: at(60 * 24 * 3),
    title: "12월 휴원 안내",
    important: true,
    body: "12월 25일(목)은 성탄절로 휴원합니다.\n가정에서 따뜻한 연휴 보내세요.",
  });
  const ann2 = await publish(repo, photos, {
    className: DEMO_CLASS, kind: "announcement", author, now: at(60 * 24 * 6),
    title: "겨울철 감기 예방 안내",
    body: "등원 전 체온을 확인해 주시고, 여벌 옷을 가방에 넣어 주세요.",
  });
  const prep = await publish(repo, photos, {
    className: DEMO_CLASS, author, now: at(60 * 15 + 50),
    title: "준비물 안내",
    body: "내일은 미술 활동이 있어요.\n앞치마와 팔토시를 챙겨 주세요.",
    items: "앞치마 · 팔토시",
  });
  const lunch = await publish(repo, photos, {
    className: DEMO_CLASS, author, now: at(80),
    title: "오늘의 식단",
    body: "현미밥, 소고기 미역국, 달걀말이, 시금치나물, 깍두기\n간식: 고구마, 우유",
  });
  const forest = await publish(repo, photos, {
    className: DEMO_CLASS, author, now: at(50),
    title: "숲 체험 활동 안내",
    important: true,
    body: "안녕하세요, 학부모님!\n오늘은 아이들과 함께 숲 체험 활동을 진행합니다.\n자연을 경험하며 즐거운 시간을 보낼 수 있도록 많은 응원 부탁드립니다. 😊",
    items: "물통 · 모자 · 편한 운동화",
    photos: [
      { name: "forest.jpg", data: await seedPhoto("photo-forest.jpg") },
      { name: "flowers.jpg", data: await seedPhoto("photo-flowers.jpg") },
    ],
    kidsInPhotos: ["김지민", "이서연", "박지우", "최유진"], // 모두 사진 동의(Y)
  });

  // 읽음 기록: 숲 체험은 24명 중 19명 확인(나=김지우 제외), 나머지는 일부만
  const readSome = async (noticeId: number, count: number, startMinAgo: number) => {
    const ds = await repo.deliveriesForNotice(noticeId);
    let n = 0;
    for (const d of ds) {
      const gd = await repo.guardianById(d.guardianId);
      if (gd?.child === DEMO_CHILD) continue;
      if (n >= count) break;
      await openByToken(repo, d.token, at(startMinAgo - n * 2));
      n++;
    }
  };
  await readSome(forest.noticeId, 19, 45);
  await readSome(lunch.noticeId, 12, 70);
  await readSome(prep.noticeId, 21, 60 * 15);
  await readSome(ann1.noticeId, 24, 60 * 24 * 3 - 10);
  await readSome(ann2.noticeId, 24, 60 * 24 * 6 - 10);
  // 보호자(김지우)는 공지 2건만 이미 읽음 → 읽지 않은 소식 3건
  for (const id of [ann1.noticeId, ann2.noticeId]) {
    for (const x of await repo.deliveriesForNotice(id)) {
      const gd = await repo.guardianById(x.guardianId);
      if (gd?.child === DEMO_CHILD) await openByToken(repo, x.token, at(60 * 24 * 2));
    }
  }
}

/** 요청마다 호출(동적 렌더링). 처음 한 번 데모 데이터를 만든다. */
export async function demo() {
  await connection();
  if (!g.__demo) {
    const repo = new MemoryRepo();
    const photos = new MemoryPhotoStore();
    g.__demo = { repo, photos, ready: seed(repo, photos) };
  }
  await g.__demo.ready;
  const { repo, photos } = g.__demo;
  const cls = (await repo.findClassByName(DEMO_CLASS))!;
  return { repo, photos, cls };
}

/** 보호자 화면의 '나'(김지우 보호자) */
export async function me() {
  const { repo, cls } = await demo();
  const guardian = (await repo.activeGuardians(cls.id)).find((x) => x.child === DEMO_CHILD)!;
  return guardian;
}
