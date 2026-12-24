# Phase 5 API Coverage Matrix

External surface: `web-push` (`^3.6.7`, RFC 8291/8292 Web Push delivery to browser push services) and browser Push/ServiceWorker APIs.

| capability | decision | reason |
|---|---|---|
| `web-push.sendNotification` (VAPID + aes128gcm + TTL 86400) | INTEGRATE | Core multi-device push delivery pipeline in `api/_lib/push.js` (PUSH-02, PUSH-03, D-05, D-10). |
| `web-push.generateVAPIDKeys` (provisioning & test keypairs) | INTEGRATE | Used in `user_setup` docs and `tests/push-pipeline.test.cjs` for real VAPID keypair tests (D-11). |
| `web-push.setGCMAPIKey` (legacy Firebase GCM header) | OPT-OUT | Legacy GCM is deprecated and removed; Luminosity uses standards-based VAPID across all browsers (D-11). |
| `web-push.getVapidHeaders` / `encrypt` low-level helpers | OPT-OUT | Higher-level `sendNotification` handles RFC 8291 encryption and VAPID signing atomically (D-10). |
| `web-push` proxy, urgency & topic options | OPT-OUT | Vercel serverless functions connect directly to push services; topic/urgency tuning deferred past v0.1.1 foundation. |
| Browser Cache API (`caches.*`) and SW `fetch` interception | OPT-OUT | Locked decision D-16 keeps `/sw.js` strictly push-only with zero `fetch` interception or offline static asset caching. |
