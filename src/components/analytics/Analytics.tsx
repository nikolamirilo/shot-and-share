"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/Button";
import {
  GTM_ID,
  clearAnalyticsCookies,
  isTrackedPath,
  readConsent,
  saveConsent,
  subscribeConsent,
} from "@/lib/analytics";

/** Google Tag Manager, loaded only after the visitor accepts. */
export function Analytics() {
  const pathname = usePathname();
  // `undefined` on the server and during hydration, so nothing flashes.
  const consent = useSyncExternalStore(subscribeConsent, readConsent, () => undefined);

  if (!GTM_ID || !isTrackedPath(pathname)) return null;
  if (consent === "granted") return <TagManager id={GTM_ID} />;
  if (consent === null) return <ConsentBanner />;
  return null;
}

function TagManager({ id }: { id: string }) {
  return (
    <Script id="gtm" strategy="afterInteractive">
      {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('consent', 'default', {
  analytics_storage: 'granted',
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied'
});
gtag('js', new Date());
var s = document.createElement('script');
s.async = true;
s.src = 'https://www.googletagmanager.com/gtm.js?id=${id}';
document.head.appendChild(s);`}
    </Script>
  );
}

function ConsentBanner() {
  function decline() {
    saveConsent("denied");
    // Tag Manager cannot be unloaded, so a reload is the only way to stop it.
    if ("dataLayer" in window) {
      clearAnalyticsCookies();
      location.reload();
    }
  }

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <div className="toast-in pointer-events-auto flex w-full max-w-xl flex-col gap-3 rounded-card border border-edge bg-paper p-4 text-ink shadow-lg sm:flex-row sm:items-center sm:gap-5">
        <p className="text-small leading-snug">
          Can we use Google Analytics cookies to see which pages people visit?
          Nothing is tracked unless you accept.{" "}
          <Link href="/privacy" className="underline underline-offset-2">
            Privacy policy
          </Link>
        </p>
        <div className="flex shrink-0 gap-2">
          <Button variant="secondary" size="sm" className="flex-1" onClick={decline}>
            Decline
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="flex-1"
            onClick={() => saveConsent("granted")}
          >
            Accept
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Lets a visitor change their answer; the banner comes back. */
export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={() => saveConsent(null)}>
      Cookie settings
    </button>
  );
}
