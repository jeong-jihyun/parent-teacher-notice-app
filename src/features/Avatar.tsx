import { TeacherFace } from "./Illust";

/** 선생님 얼굴: 프로필 사진이 있으면 사진, 없으면 일러스트. v는 사진이 바뀔 때 새로 받게 하는 값(열쇠) */
export function StaffAvatar({ userId, photoKey, size = 44, token }: { userId?: string | null; photoKey?: string | null; size?: number; token?: string }) {
  if (!userId || !photoKey) return <TeacherFace size={size} />;
  const q = new URLSearchParams({ v: photoKey.slice(-12), ...(token ? { t: token } : {}) });
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/api/avatar/${userId}?${q}`} width={size} height={size} alt="" style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", flexShrink: 0, background: "var(--mint)" }} />
  );
}
