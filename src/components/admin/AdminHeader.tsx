import Link from "next/link";
import { MdOutlineLogout } from "react-icons/md";

import { AdminNav } from "@/components/admin/AdminNav";
import { Wordmark } from "@/components/layout/Logo";
import { HeaderShell } from "@/components/layout/SiteHeader";
import { Badge, Button } from "@/components/ui";
import { adminSignOut } from "@/lib/actions/admin";

export function AdminHeader() {
  return (
    <HeaderShell>
      <div className="flex min-w-0 items-center gap-2 xs:gap-3 sm:gap-5 md:gap-7">
        {/* Phones keep the mark alone, so the links fit on the same row. */}
        <Link
          href="/admin"
          aria-label="Shot & Share admin"
          className="flex shrink-0 items-center gap-3"
        >
          <Wordmark labelClassName="hidden sm:inline" />
          <span className="hidden md:inline-flex">
            <Badge tone="brand">Admin</Badge>
          </span>
        </Link>

        <AdminNav />
      </div>

      <form action={adminSignOut} className="shrink-0">
        <Button type="submit" variant="secondary" size="sm" aria-label="Sign out">
          <MdOutlineLogout aria-hidden className="shrink-0 text-[1.2em]" />
          <span className="hidden xs:inline">Sign out</span>
        </Button>
      </form>
    </HeaderShell>
  );
}
