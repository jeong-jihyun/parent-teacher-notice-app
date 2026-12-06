/** 컨셉 일러스트(public/illust) */
const img = (src: string, size: number, alt = "") => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={src} width={size} height={size} alt={alt} style={{ display: "block", flexShrink: 0 }} />
);

export const Sun = ({ size = 84 }: { size?: number }) => img("/illust/sun.png", size);
export const KidFace = ({ size = 44 }: { size?: number }) => img("/illust/kid.png", size);
export const TeacherFace = ({ size = 44 }: { size?: number }) => img("/illust/teacher.png", size);
