import { ListLayout } from "@/features/ListLayout";

export default function AnnouncementsLayout({ children }: LayoutProps<"/announcements">) {
  return (
    <ListLayout kind="announcement" base="/announcements" title="공지">
      {children}
    </ListLayout>
  );
}
