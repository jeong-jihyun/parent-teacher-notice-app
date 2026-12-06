import { AppShell } from "@/components/AppShell";
import { StageBoard } from "@/components/StageBoard";

export default function Home() {
  return (
    <AppShell active="home">
      <StageBoard />
    </AppShell>
  );
}
