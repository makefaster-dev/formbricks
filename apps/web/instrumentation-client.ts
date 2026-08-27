// Next.js client instrumentation hook: runs in the browser before any app code and before
// hydration, so module-evaluation, hydration and early-navigation errors are captured. Replaces the
// former `SentryProvider` `useEffect`, which only started Sentry after hydration (ENG-1686).
//
// `@sentry/nextjs` is deliberately not imported statically here: this module is part of the boot
// bundle of every page, and a static import would put the whole SDK on the critical path even for
// instances that never configure a DSN. `init-client-sentry` imports it on demand instead.
import {
  captureRouterTransitionStart,
  initClientSentryFromRuntimeConfig,
} from "@/lib/sentry/init-client-sentry";

initClientSentryFromRuntimeConfig();

export const onRouterTransitionStart = captureRouterTransitionStart;
