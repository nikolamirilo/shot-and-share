import { AdminHeader } from "@/components/admin/AdminHeader";
import { AdminNav } from "@/components/admin/AdminNav";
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
      <div className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-5 sm:pt-8">
        <AdminNav />
      </div>
      <main className="flex-1">{children}</main>
    </div>
  );
}
