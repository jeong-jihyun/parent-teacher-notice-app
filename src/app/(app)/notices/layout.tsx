import { ListLayout } from "@/features/ListLayout";

export default function NoticesLayout({ children }: LayoutProps<"/notices">) {
  return (
    <ListLayout kind="notice" base="/notices" title="알림장">
      {children}
    </ListLayout>
  );
}
