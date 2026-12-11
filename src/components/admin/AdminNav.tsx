"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { SEGMENTED, segmentLinkClass } from "@/components/admin/segmented";
import { tablistClass } from "@/components/ui/tabs/styles";
import { cx } from "@/utils/cx";

const LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/events", label: "Events" },
] as const;

export function AdminNav({ className }: { className?: string }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Admin sections"
      className={tablistClass(SEGMENTED, className)}
    >
      {LINKS.map((link) => {
        const selected = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={selected ? "page" : undefined}
            // Slimmer from `sm`, where it shares a row with Sign out.
            className={cx(segmentLinkClass(selected), "sm:min-h-9")}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
