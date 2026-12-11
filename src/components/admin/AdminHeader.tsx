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
      {/* Phones: the switch drops to a second row inside the bar. */}
      <div className="grid w-full grid-cols-[1fr_auto] items-center gap-x-2 gap-y-2.5 xs:gap-x-3 sm:grid-cols-[1fr_auto_1fr] sm:gap-x-4">
        <Link
          href="/admin"
          className="flex items-center gap-2.5 justify-self-start max-sm:min-w-0 sm:gap-3 sm:whitespace-nowrap"
        >
          <Wordmark />
          <Badge tone="brand">Admin</Badge>
        </Link>

        <AdminNav className="col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:w-44 lg:w-56" />

        <form
          action={adminSignOut}
          className="col-start-2 row-start-1 justify-self-end sm:col-start-3"
        >
          <Button type="submit" variant="secondary" size="sm" aria-label="Sign out">
            <MdOutlineLogout aria-hidden className="shrink-0 text-[1.2em]" />
            <span className="hidden xs:inline">Sign out</span>
          </Button>
        </form>
      </div>
    </HeaderShell>
  );
}
