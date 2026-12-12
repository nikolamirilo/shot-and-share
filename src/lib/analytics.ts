export const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID || undefined;

export type Consent = "granted" | "denied";

const KEY = "analytics-consent";
const CHANGE = "analytics-consent-change";

/** Guest galleries carry the share token in the URL, and the admin panel is ours. */
export function isTrackedPath(pathname: string): boolean {
  return !/^\/(e|admin)(\/|$)/.test(pathname);
}

export function readConsent(): Consent | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return null;
  }
}

/** `null` forgets the answer, which brings the banner back. */
export function saveConsent(value: Consent | null): void {
  try {
    if (value) localStorage.setItem(KEY, value);
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: nothing is remembered and nothing loads.
  }
  window.dispatchEvent(new Event(CHANGE));
}

export function subscribeConsent(onChange: () => void): () => void {
  window.addEventListener(CHANGE, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** GA sets its cookies on the widest domain it can, so try every parent domain. */
export function clearAnalyticsCookies(): void {
  const parts = location.hostname.split(".");
  const domains = parts.map((_, i) => parts.slice(i).join("."));
  for (const pair of document.cookie.split(";")) {
    const name = pair.split("=")[0].trim();
    if (name !== "_ga" && !name.startsWith("_ga_") && name !== "_gid") continue;
    document.cookie = `${name}=; Max-Age=0; path=/`;
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; path=/; domain=${domain}`;
    }
  }
}
