/**
 * MP4·MOV 동영상의 위치정보 다루기(브라우저·서버 공용, 외부 프로그램 없이).
 * moov 안의 udta·meta 상자(촬영 위치 ©xyz, 애플 location 키 등)를 같은 크기의 'free' 상자로 바꿔 지운다.
 * 크기가 그대로라 영상 재생에 필요한 위치표(stco 등)는 바뀌지 않는다.
 */
export type Box = { type: string; start: number; size: number; header: number };

const CONTAINERS = new Set(["moov", "trak", "mdia", "minf", "stbl", "edts", "udta", "meta"]);
const STRIP = new Set(["udta", "meta"]);
const LOC_MARKERS = ["©xyz", "loci", "com.apple.quicktime.location"];

const type4 = (b: Uint8Array, o: number) => String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);
const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];

/** 한 덩어리 안의 상자들을 읽는다 */
export function readBoxes(buf: Uint8Array, from = 0, to = buf.length): Box[] {
  const out: Box[] = [];
  let o = from;
  while (o + 8 <= to) {
    let size = u32(buf, o);
    let header = 8;
    if (size === 1 && o + 16 <= to) {
      size = u32(buf, o + 8) * 2 ** 32 + u32(buf, o + 12);
      header = 16;
    } else if (size === 0) size = to - o;
    if (size < header || o + size > to) break;
    out.push({ type: type4(buf, o), start: o, size, header });
    o += size;
  }
  return out;
}

/** moov 덩어리 안에서 udta·meta를 'free'로 바꾼다. 바꾼 개수를 돌려준다. */
export function stripMoov(moov: Uint8Array): number {
  let n = 0;
  const walk = (from: number, to: number) => {
    for (const b of readBoxes(moov, from, to)) {
      if (STRIP.has(b.type)) {
        moov.set([0x66, 0x72, 0x65, 0x65], b.start + 4); // "free"
        n++;
      } else if (CONTAINERS.has(b.type)) {
        walk(b.start + b.header, b.start + b.size);
      }
    }
  };
  const top = readBoxes(moov);
  const m = top.find((b) => b.type === "moov");
  if (m) walk(m.start + m.header, m.start + m.size);
  return n;
}

/** moov 덩어리에 위치정보 흔적이 남아 있는지 */
export function hasLocation(moov: Uint8Array): boolean {
  const top = readBoxes(moov);
  const m = top.find((b) => b.type === "moov");
  if (!m) return false;
  let found = false;
  const walk = (from: number, to: number) => {
    for (const b of readBoxes(moov, from, to)) {
      if (STRIP.has(b.type)) {
        const text = new TextDecoder("latin1").decode(moov.subarray(b.start, b.start + b.size));
        if (LOC_MARKERS.some((k) => text.includes(k))) found = true;
      } else if (CONTAINERS.has(b.type)) walk(b.start + b.header, b.start + b.size);
    }
  };
  walk(m.start + m.header, m.start + m.size);
  return found;
}

/** 파일 앞에서부터 상위 상자들의 위치를 찾는다(read: 지정 구간을 읽는 함수) */
export async function topLevelBoxes(total: number, read: (start: number, end: number) => Promise<Uint8Array>): Promise<Box[]> {
  const out: Box[] = [];
  let o = 0;
  for (let i = 0; o + 8 <= total && i < 64; i++) {
    const h = await read(o, Math.min(total, o + 16));
    let size = u32(h, 0);
    let header = 8;
    if (size === 1) {
      size = u32(h, 8) * 2 ** 32 + u32(h, 12);
      header = 16;
    } else if (size === 0) size = total - o;
    if (size < header) break;
    out.push({ type: type4(h, 0), start: o, size, header });
    o += size;
  }
  return out;
}
