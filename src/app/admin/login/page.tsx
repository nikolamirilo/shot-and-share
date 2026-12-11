import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import { Wordmark } from "@/components/layout/Logo";
import { Alert, Card, Eyebrow } from "@/components/ui";
import { adminConfigured } from "@/lib/admin/session";
import { isAdmin } from "@/lib/guards/admin";

export const metadata: Metadata = { title: "Admin sign in" };
export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  if (await isAdmin()) redirect("/admin");

  return (
    <main className="flex min-h-dvh items-center justify-center bg-linen px-4 py-11 sm:px-5">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Wordmark />
        </div>
        <Card pad="roomy">
          <Eyebrow>Admin</Eyebrow>
          <h1 className="mt-3 text-h3">Sign in</h1>
          <div className="mt-6">
            {adminConfigured() ? (
              <AdminLoginForm />
            ) : (
              <Alert tone="notice">
                Admin access is not set up on this deployment.
              </Alert>
            )}
          </div>
        </Card>
      </div>
    </main>
  );
}
