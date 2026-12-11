"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MdOutlineCalendarMonth, MdOutlineInsights } from "react-icons/md";

import { cx } from "@/utils/cx";

const LINKS = [
  { href: "/admin", label: "Overview", icon: MdOutlineInsights },
  { href: "/admin/events", label: "Events", icon: MdOutlineCalendarMonth },
] as const;

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Admin sections" className="flex items-center gap-0.5 sm:gap-1">
      {LINKS.map(({ href, label, icon: Icon }) => {
        const selected =
          href === "/admin" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={selected ? "page" : undefined}
            className={cx(
              "inline-flex min-h-10 touch-manipulation items-center gap-1.5 rounded-control px-2.5 text-small leading-tight font-semibold whitespace-nowrap transition-colors duration-150 sm:px-3",
              selected
                ? "bg-blush text-ink"
                : "text-ash hover:bg-linen hover:text-ink",
            )}
          >
            {/* No room for the icons on the narrowest phones. */}
            <Icon
              aria-hidden
              className={cx(
                "hidden shrink-0 text-[1.2em] min-[22.5rem]:block",
                selected && "text-claret",
              )}
            />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
