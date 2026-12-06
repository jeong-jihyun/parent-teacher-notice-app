import { asTeacher } from "@/lib/format";
import Link from "next/link";
import { Suspense } from "react";
import { changeMyConsent, logout, switchContext } from "@/app/actions";
import { KidFace } from "@/features/Illust";
import { StaffAvatar } from "@/features/Avatar";
import { ProfilePhoto } from "@/features/ProfilePhoto";
import { requireViewer } from "@/server/viewer";
import { Icon, Pill } from "@/ui";
import s from "../screens.module.css";

async function My() {
  const v = await requireViewer();
  const guardian = v.ctx.kind === "guardian";
  const title = guardian ? `${v.child!.name} ${v.child!.guardianTitle}` : v.ctx.kind === "admin" ? `${v.orgName} 관리자` : `${asTeacher(v.teacherName)}`;
  const sub = guardian ? `${v.orgName} · ${v.classes[0].name}` : `${v.orgName} · ${v.userName}`;
  return (
    <div className={s.myGrid}>
      <div className={s.myCol}>
        <section className={s.profileCard}>
          <div className={s.profile}>
            {guardian ? <KidFace size={64} /> : <StaffAvatar userId={v.userId} photoKey={v.photoKey} size={64} />}
            <div>
              <p style={{ fontSize: 20, fontWeight: 800, color: "var(--navy)" }}>{title}</p>
              <p className={s.muted}>{sub}</p>
            </div>
          </div>
          {!guardian && <ProfilePhoto has={!!v.photoKey} />}
        </section>

        {v.contexts.length > 1 && (
          <>
            <p className={s.sectionTitle}>역할 바꾸기</p>
            <form action={switchContext} className={s.stack}>
              {v.contexts.map((c) => {
                const key = `${c.kind}:${c.id}`;
                const on = key === `${v.ctx.kind}:${v.ctx.id}`;
                return (
                  <button key={key} type="submit" name="ctx" value={key} aria-pressed={on} className={s.ctxBtn}>
                    {c.label}
                    {on && <Pill tone="done">지금 보는 중</Pill>}
                  </button>
                );
              })}
            </form>
          </>
        )}

        {guardian && (
          <>
            <p className={s.sectionTitle}>사진 공개 동의</p>
            <form action={changeMyConsent} className={s.segment}>
              <button type="submit" name="ok" value="1" aria-pressed={v.child!.photoOk}>
                동의
              </button>
              <button type="submit" name="ok" value="0" aria-pressed={!v.child!.photoOk}>
                동의 안 함
              </button>
            </form>
            <p className={s.note}>동의하지 않으면 우리 아이가 나온 사진은 알림장에 올라가지 않아요. 바꾼 기록은 기관에 남습니다.</p>
          </>
        )}
      </div>

      <div className={s.myCol}>
        <p className={s.sectionTitle}>관리</p>
        <ul className={s.menu}>
          {v.ctx.kind === "admin" && (
            <li>
              <Link href="/admin" className={s.menuLink}>
                <Icon name="users" />
                기관 관리(반·선생님·명단·초대 코드)
                <Icon name="chevron" size={18} />
              </Link>
            </li>
          )}
          {v.isOperator && (
            <li>
              <Link href="/operator" className={s.menuLink}>
                <Icon name="lock" />
                운영자: 기관 승인
                <Icon name="chevron" size={18} />
              </Link>
            </li>
          )}
          <li>
            <Link href="/start" className={s.menuLink}>
              <Icon name="plus" />
              초대 코드 넣기 · 기관 등록 신청
              <Icon name="chevron" size={18} />
            </Link>
          </li>
        </ul>
        <form action={logout}>
          <button type="submit" className={s.logout}>로그아웃</button>
        </form>
      </div>
    </div>
  );
}

export default function MyPage() {
  return (
    <div className={s.myPage}>
      <div className={s.myGrid} style={{ marginBottom: 8 }}>
        <h1 className={s.listTitle}>마이</h1>
      </div>
      <Suspense>
        <My />
      </Suspense>
    </div>
  );
}
