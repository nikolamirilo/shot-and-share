"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { SEGMENTED, segmentLinkClass } from "@/components/admin/segmented";
import { tablistClass } from "@/components/ui/tabs/styles";

const LINKS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/events", label: "Events" },
] as const;

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Admin sections" className={tablistClass(SEGMENTED, "max-w-xs")}>
      {LINKS.map((link) => {
        const selected = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={selected ? "page" : undefined}
            className={segmentLinkClass(selected)}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
