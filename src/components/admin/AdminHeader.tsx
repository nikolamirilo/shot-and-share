import Link from "next/link";
import { MdOutlineLogout } from "react-icons/md";

import { Wordmark } from "@/components/layout/Logo";
import { HeaderShell } from "@/components/layout/SiteHeader";
import { Badge, Button } from "@/components/ui";
import { adminSignOut } from "@/lib/actions/admin";

export function AdminHeader() {
  return (
    <HeaderShell>
      <Link href="/admin" className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <Wordmark />
        <Badge tone="brand">Admin</Badge>
      </Link>

      <form action={adminSignOut}>
        <Button type="submit" variant="secondary" size="sm" aria-label="Sign out">
          <MdOutlineLogout aria-hidden className="shrink-0 text-[1.2em]" />
          <span className="hidden xs:inline">Sign out</span>
        </Button>
      </form>
    </HeaderShell>
  );
}
