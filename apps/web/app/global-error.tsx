"use client";

import NextError from "next/error";
import { useEffect } from "react";
import { IS_DEVELOPMENT_BUILD } from "@/lib/env-client";

export default function GlobalError({ error }: Readonly<{ error: Error & { digest?: string } }>) {
  useEffect(() => {
    if (IS_DEVELOPMENT_BUILD) {
      console.error(error.message);
    } else {
      // Imported on demand so the SDK stays off the boot-critical path (see instrumentation-client.ts).
      void import("@sentry/nextjs").then((Sentry) => Sentry.captureException(error));
    }
  }, [error]);
  return (
    <html lang="en-US">
      <body>
        <NextError statusCode={0} />
      </body>
    </html>
  );
}
