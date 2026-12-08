"use client";

import { useEffect, useState } from "react";
import { MdOutlineFileDownload } from "react-icons/md";

import { Alert, Button, Panel } from "@/components/ui";
import { formatBytes, formatDateTime } from "@/utils/format";
import { MAX_ARCHIVE_BUILDS } from "@/lib/tiers";
import { formatCount } from "@/utils/format";

interface ArchiveState {
  ready: boolean;
  builds: number;
  builtAt?: string | null;
  sizeBytes?: number | null;
  url?: string;
  stale?: boolean;
}

export function ArchivePanel({
  eventId,
  photoCount,
}: {
  eventId: string;
  photoCount: number;
}) {
  const [state, setState] = useState<ArchiveState | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/events/${eventId}/archive`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && !data.error) setState(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  // The server reuses the stored ZIP, or rebuilds it first when photos arrived since.
  async function download() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch(`/api/events/${eventId}/archive`, {
        method: "POST",
      });
      const data = await res.json();
      if (data.error) {
        setError(data.error.message);
      } else {
        setState({ ready: true, ...data });
        if (data.url) window.location.href = data.url;
      }
    } catch {
      setError("The ZIP could not be prepared. Try again in a minute.");
    } finally {
      setPending(false);
    }
  }

  const buildsLeft = MAX_ARCHIVE_BUILDS - (state?.builds ?? 0);

  return (
    <Panel title="Download everything">

      {photoCount === 0 ? (
        <p className="mt-3 max-w-prose text-[0.9375rem] text-ash">
          Once photos start arriving you can take the lot as a single ZIP.
        </p>
      ) : (
        <>
          <p className="mt-3 max-w-prose text-[0.9375rem] leading-relaxed text-ash">
            One ZIP with all {formatCount(photoCount)} files, named by
            the time they were taken. It is kept, so downloading it again is
            instant. Photos that arrive later are added the next time you
            download.
          </p>

          {state?.ready && state.builtAt && (
            <p className="mt-4 note px-3 py-2 font-mono text-[0.8125rem] sm:w-fit">
              Last built {formatDateTime(state.builtAt)}
              {state.sizeBytes ? ` · ${formatBytes(state.sizeBytes)}` : ""}
            </p>
          )}

          <div className="mt-5">
            <Button
              onClick={download}
              disabled={pending}
              className="w-full sm:w-auto"
            >
              <MdOutlineFileDownload aria-hidden className="shrink-0 text-[1.25em]" />
              {pending ? "Preparing…" : "Download everything"}
            </Button>
          </div>

          {pending && (
            <p className="mt-3 max-w-prose text-[0.8125rem] text-ash">
              Adding new photos to the ZIP can take a few minutes. Keep this
              page open.
            </p>
          )}

          {state?.stale && state.builtAt && (
            <Alert tone="notice" className="mt-4">
              This is the ZIP from {formatDateTime(state.builtAt)}. Photos added
              since are not in it, because all {MAX_ARCHIVE_BUILDS} rebuilds
              have been used.
            </Alert>
          )}

          <p className="mt-3 max-w-prose text-[0.8125rem] text-mist">
            {buildsLeft > 0
              ? `${buildsLeft} of ${MAX_ARCHIVE_BUILDS} rebuilds left. A rebuild only happens when new photos have arrived.`
              : "You have used all the rebuilds for this event. Downloads give you the last ZIP."}
          </p>
        </>
      )}

      {error && <Alert className="mt-4">{error}</Alert>}
    </Panel>
  );
}
