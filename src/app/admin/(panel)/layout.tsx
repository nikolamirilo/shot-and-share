import { AdminHeader } from "@/components/admin/AdminHeader";
import { requireAdmin } from "@/lib/guards/admin";

export default async function AdminPanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdmin();

  return (
    <div className="flex min-h-dvh flex-col bg-linen">
      <AdminHeader />
      <main className="flex-1">{children}</main>
    </div>
  );
}
