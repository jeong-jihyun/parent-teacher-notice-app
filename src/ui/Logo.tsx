/** 다정한 알림장 로고(집 + 보호자·아이 + 하트) */
export function LogoMark({ size = 32 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/illust/logo.png" width={size} height={size} alt="" style={{ display: "block", borderRadius: size * 0.2, flexShrink: 0 }} />;
}

export function Logo() {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 800, fontSize: 18, color: "var(--navy)" }}>
      <LogoMark size={34} />
      다정한 알림장
    </span>
  );
}
