import { Suspense } from "react";
import { setRole } from "@/app/actions";
import { KidFace, TeacherFace } from "@/features/Illust";
import { DEMO_CHILD, DEMO_CLASS, DEMO_TEACHER, me } from "@/lib/demo";
import { getRole } from "@/lib/role";
import { Icon, Pill } from "@/ui";
import s from "../screens.module.css";

async function My() {
  const role = await getRole();
  const mine = await me();
  return (
    <div className={s.myGrid}>
      <div className={s.myCol}>
        <section className={s.profileCard}>
          <div className={s.profile}>
            {role === "teacher" ? <TeacherFace size={64} /> : <KidFace size={64} />}
            <div>
              <p style={{ fontSize: 20, fontWeight: 800, color: "var(--navy)" }}>{role === "teacher" ? `${DEMO_TEACHER} 선생님` : `${DEMO_CHILD} ${mine.name}`}</p>
              <p className={s.muted}>{role === "teacher" ? `${DEMO_CLASS} 담임` : `${DEMO_CLASS} · 사진 공개 ${mine.photoOk ? "동의" : "미동의"}`}</p>
            </div>
          </div>
        </section>

        <p className={s.sectionTitle}>화면 보기 (로그인 연결 전 체험용)</p>
        <form action={setRole} className={s.segment}>
          <button type="submit" name="role" value="parent" aria-pressed={role === "parent"}>
            보호자로 보기
          </button>
          <button type="submit" name="role" value="teacher" aria-pressed={role === "teacher"}>
            선생님으로 보기
          </button>
        </form>
      </div>

      <div className={s.myCol}>
        <p className={s.sectionTitle}>설정</p>
        <ul className={s.menu}>
          <li>
            <Icon name="bell" />
            알림 설정
            <Pill tone="pending">준비 중</Pill>
          </li>
          <li>
            <Icon name="lock" />
            개인정보 안내
            <Pill tone="pending">준비 중</Pill>
          </li>
          <li>
            <Icon name="help" />
            도움말
            <Pill tone="pending">준비 중</Pill>
          </li>
        </ul>
        <p className={s.note}>지금은 체험용 데이터(가짜 이름)로 보여 드려요. 서버가 다시 시작되면 처음 상태로 돌아가고, 실제 문자·알림은 보내지 않아요.</p>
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
