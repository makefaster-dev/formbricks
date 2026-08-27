import type * as SentryNextjs from "@sentry/nextjs";
import {
  SENTRY_CLIENT_RUNTIME_CONFIG_KEY,
  type TSentryClientRuntimeConfig,
} from "@/lib/sentry/client-runtime-config";

let hasInitialized = false;
let sentryModule: typeof SentryNextjs | undefined;

const initSentry = (config: TSentryClientRuntimeConfig) => {
  if (hasInitialized || !config.dsn) {
    return;
  }

  hasInitialized = true;

  // The SDK is imported on demand so its bundle only downloads (off the boot-critical path) on the
  // instances that actually configure a DSN. Errors thrown before the import resolves are the same
  // trade-off the previous post-hydration `SentryProvider` init had (ENG-1686).
  void import("@sentry/nextjs").then((Sentry) => {
    sentryModule = Sentry;

    Sentry.init({
      dsn: config.dsn,
      release: config.release,
      environment: config.environment,

      // No tracing while Sentry doesn't update to telemetry 2.0.0 - https://github.com/getsentry/sentry-javascript/issues/15737
      tracesSampleRate: 0,

      // Setting this option to true will print useful information to the console while you're setting up Sentry.
      debug: false,

      // Disable telemetry and additional data collection
      sendDefaultPii: false,
      sendClientReports: false,

      replaysOnErrorSampleRate: 1.0,

      // This sets the sample rate to be 10%. You may want this to be 100% while
      // in development and sample at a lower rate in production
      replaysSessionSampleRate: 0.1,

      // You can remove this option if you're not planning to use the Sentry Session Replay feature:
      integrations: [
        Sentry.replayIntegration({
          // Additional Replay configuration goes in here, for example:
          maskAllText: true,
          blockAllMedia: true,
        }),
      ],

      beforeSend(event, hint) {
        const error = hint.originalException as Error;

        // @ts-expect-error -- `digest` is attached by Next.js, not part of the Error type
        if (error?.digest === "NEXT_NOT_FOUND") {
          return null;
        }

        return event;
      },
    });
  });
};

/**
 * Forwards Next.js router transitions to Sentry once the SDK has loaded. Transitions that happen
 * before the on-demand import resolves (or when Sentry is disabled) are dropped, matching the
 * pre-init gap the runtime-config hand-off already had.
 */
export const captureRouterTransitionStart = (href: string, navigationType: string) => {
  sentryModule?.captureRouterTransitionStart(href, navigationType);
};

/**
 * Initialises the browser Sentry client from the config the root layout serialises into the HTML.
 *
 * The instrumentation bundle and the layout's inline config script race: the bundle is loaded with
 * `async`, so a warm cache can execute it before the document body is parsed. Both orders are
 * handled -- if the config is already there we init straight away, otherwise a one-shot accessor
 * inits the moment the inline script assigns it. Either way this runs before hydration and before
 * app code, so module-evaluation and hydration errors are captured.
 *
 * When Sentry is disabled (no DSN, or non-production) the layout renders no script at all, so the
 * accessor is simply never triggered and no DSN reaches the browser.
 */
export const initClientSentryFromRuntimeConfig = () => {
  if (typeof window === "undefined") {
    return;
  }

  const injectedConfig = window[SENTRY_CLIENT_RUNTIME_CONFIG_KEY];

  if (injectedConfig) {
    initSentry(injectedConfig);
    return;
  }

  let config: TSentryClientRuntimeConfig | undefined;

  Object.defineProperty(window, SENTRY_CLIENT_RUNTIME_CONFIG_KEY, {
    configurable: true,
    enumerable: true,
    get: () => config,
    set: (value: TSentryClientRuntimeConfig | undefined) => {
      config = value;

      if (value) {
        initSentry(value);
      }
    },
  });
};
