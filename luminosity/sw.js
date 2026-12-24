/**
 * Luminosity Push-Only Service Worker (/luminosity/ scope)
 *
 * Strictly handles Web Push lifecycle & notification events:
 * - install / activate (immediate activation via skipWaiting + clients.claim)
 * - push (privacy-safe notification display inside event.waitUntil)
 * - notificationclick (focus existing Tracker tab or open relative /luminosity/tracker URL)
 * - pushsubscriptionchange (local re-subscribe + postMessage to open windows)
 *
 * Intentionally registers zero fetch listeners, performs zero Cache API static
 * caching, and never stores or reads authentication credentials in IndexedDB.
 */
(function (sw) {
  'use strict';

  const DEFAULT_ICON = '/luminosity/images/icons/icon-192.png';
  const DEFAULT_BADGE = '/luminosity/images/icons/badge-72.png';
  const DEFAULT_URL = '/luminosity/tracker';
  const DEFAULT_TITLE = 'Luminosity';
  const DEFAULT_BODY = 'You have a studio update';
  const DEFAULT_TAG = 'luminosity-push';

  const SW_MESSAGE_SUBSCRIPTION_CHANGED = 'luminosity:push-subscription-changed';
  const SW_MESSAGE_NOTIFICATION_CLICK = 'luminosity:notification-click';

  /**
   * Allow only single-leading-slash relative paths so push payloads cannot
   * redirect users to external or protocol-relative origins.
   *
   * @param {unknown} rawUrl
   * @returns {string}
   */
  function sanitizeRelativeUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return DEFAULT_URL;
    const trimmed = rawUrl.trim();
    if (!trimmed || !trimmed.startsWith('/') || /^\/[\/\\]/.test(trimmed)) {
      return DEFAULT_URL;
    }
    if (/[\u0000-\u001f\u007f\\]/.test(trimmed)) {
      return DEFAULT_URL;
    }
    try {
      const sentinel = 'https://luminosity.local';
      const parsed = new URL(trimmed, sentinel);
      if (parsed.origin !== sentinel || !parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) {
        return DEFAULT_URL;
      }
      const normalized = (parsed.pathname + parsed.search + parsed.hash).slice(0, 512);
      if (normalized.startsWith('//') || new URL(normalized, sentinel).origin !== sentinel) {
        return DEFAULT_URL;
      }
      return normalized;
    } catch (_) {
      return DEFAULT_URL;
    }
  }

  /**
   * Restrict notification icon paths to dedicated local icon assets.
   *
   * @param {unknown} rawIcon
   * @returns {string}
   */
  function sanitizeIconUrl(rawIcon) {
    if (typeof rawIcon !== 'string') return DEFAULT_ICON;
    const trimmed = rawIcon.trim();
    if (/^\/luminosity\/images\/icons\/[A-Za-z0-9._-]+\.(png|svg|webp)$/i.test(trimmed)) {
      return trimmed;
    }
    return DEFAULT_ICON;
  }

  /**
   * Safely parse PushEvent payload data without throwing on malformed input.
   *
   * @param {PushEvent} event
   * @returns {Record<string, any>}
   */
  function parsePushEventData(event) {
    if (!event || !event.data) return {};

    if (typeof event.data.json === 'function') {
      try {
        const parsed = event.data.json();
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed;
        }
      } catch (_) {
        // Fall through to text parsing
      }
    }

    if (typeof event.data.text === 'function') {
      try {
        const text = String(event.data.text() || '').trim();
        if (text) {
          return { body: text };
        }
      } catch (_) {
        // Ignore unreadable push data
      }
    }

    return {};
  }

  /**
   * Check whether a WindowClient currently points at a same-origin Tracker view.
   *
   * @param {WindowClient} client
   * @returns {boolean}
   */
  function isTrackerWindowClient(client) {
    if (!client || typeof client.url !== 'string' || !client.url) return false;
    try {
      const origin = (sw.location && sw.location.origin) ? sw.location.origin : 'https://luminosity.local';
      const parsed = new URL(client.url, origin);
      if (sw.location && sw.location.origin && parsed.origin !== sw.location.origin) {
        return false;
      }
      return parsed.pathname === '/luminosity/tracker' || parsed.pathname === '/luminosity/tracker.html';
    } catch (_) {
      return false;
    }
  }

  /**
   * Determine whether the client URL's search query differs from targetUrl.
   *
   * @param {string} clientUrl
   * @param {string} targetUrl
   * @returns {boolean}
   */
  function hasDifferentQuery(clientUrl, targetUrl) {
    try {
      const origin = (sw.location && sw.location.origin) ? sw.location.origin : 'https://luminosity.local';
      const current = new URL(clientUrl, origin);
      const target = new URL(targetUrl, origin);
      return Boolean(target.search) && current.search !== target.search;
    } catch (_) {
      return false;
    }
  }

  sw.addEventListener('install', function (event) {
    if (typeof sw.skipWaiting === 'function') {
      const skipPromise = sw.skipWaiting();
      if (event && typeof event.waitUntil === 'function') {
        event.waitUntil(skipPromise);
      }
    }
  });

  sw.addEventListener('activate', function (event) {
    if (event && typeof event.waitUntil === 'function' && sw.clients && typeof sw.clients.claim === 'function') {
      event.waitUntil(sw.clients.claim());
    }
  });

  sw.addEventListener('push', function (event) {
    const raw = parsePushEventData(event);
    const title = (typeof raw.title === 'string' && raw.title.trim()) ? raw.title.trim() : DEFAULT_TITLE;
    const body = (typeof raw.body === 'string' && raw.body.trim()) ? raw.body.trim() : DEFAULT_BODY;
    const rawData = (raw.data && typeof raw.data === 'object') ? raw.data : {};
    const targetUrl = sanitizeRelativeUrl(rawData.url);

    const options = {
      body: body,
      icon: sanitizeIconUrl(raw.icon),
      badge: DEFAULT_BADGE,
      tag: (typeof raw.tag === 'string' && raw.tag.trim()) ? raw.tag.trim() : DEFAULT_TAG,
      renotify: Boolean(raw.renotify),
      data: {
        url: targetUrl,
        projectId: rawData.projectId ? String(rawData.projectId) : '',
        alertType: rawData.alertType ? String(rawData.alertType) : ''
      }
    };

    const showPromise = (sw.registration && typeof sw.registration.showNotification === 'function')
      ? sw.registration.showNotification(title, options)
      : Promise.resolve();

    if (event && typeof event.waitUntil === 'function') {
      event.waitUntil(showPromise);
    }
  });

  sw.addEventListener('notificationclick', function (event) {
    if (event && event.notification && typeof event.notification.close === 'function') {
      event.notification.close();
    }

    const rawData = (event && event.notification && event.notification.data && typeof event.notification.data === 'object')
      ? event.notification.data
      : {};
    const targetUrl = sanitizeRelativeUrl(rawData.url);
    const projectId = rawData.projectId ? String(rawData.projectId) : '';
    const alertType = rawData.alertType ? String(rawData.alertType) : '';

    const handleClick = async function () {
      if (!sw.clients || typeof sw.clients.matchAll !== 'function') {
        return;
      }

      const windowClients = await sw.clients.matchAll({
        type: 'window',
        includeUncontrolled: true
      });

      const trackerClient = Array.isArray(windowClients)
        ? windowClients.find(isTrackerWindowClient)
        : null;

      if (trackerClient) {
        let focused = false;
        let messaged = false;

        if (typeof trackerClient.focus === 'function') {
          try {
            await trackerClient.focus();
            focused = true;
          } catch (_) {
            // Fall through to postMessage / openWindow fallback
          }
        }
        if (typeof trackerClient.postMessage === 'function') {
          try {
            trackerClient.postMessage({
              type: SW_MESSAGE_NOTIFICATION_CLICK,
              url: targetUrl,
              projectId: projectId,
              alertType: alertType
            });
            messaged = true;
          } catch (_) {
            // Tab may have closed mid-click
          }
        }
        if (focused || messaged) {
          if (typeof trackerClient.navigate === 'function' && hasDifferentQuery(trackerClient.url, targetUrl)) {
            try {
              await trackerClient.navigate(targetUrl);
            } catch (_) {
              // Focus + postMessage already delivered; tolerate navigate restrictions
            }
          }
          return;
        }
      }

      if (typeof sw.clients.openWindow === 'function') {
        await sw.clients.openWindow(targetUrl);
      }
    };

    if (event && typeof event.waitUntil === 'function') {
      event.waitUntil(handleClick());
    }
  });

  sw.addEventListener('pushsubscriptionchange', function (event) {
    const handleSubscriptionChange = async function () {
      try {
        const oldSub = event && event.oldSubscription ? event.oldSubscription : null;
        const oldEndpoint = (oldSub && oldSub.endpoint) ? String(oldSub.endpoint) : '';
        let nextSubscription = (event && event.newSubscription) ? event.newSubscription : null;

        if (!nextSubscription) {
          const applicationServerKey = oldSub && oldSub.options && oldSub.options.applicationServerKey;
          if (
            applicationServerKey &&
            sw.registration &&
            sw.registration.pushManager &&
            typeof sw.registration.pushManager.subscribe === 'function'
          ) {
            nextSubscription = await sw.registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: applicationServerKey
            });
          }
        }

        if (!nextSubscription) {
          return;
        }

        const subJson = typeof nextSubscription.toJSON === 'function'
          ? nextSubscription.toJSON()
          : { endpoint: nextSubscription.endpoint ? String(nextSubscription.endpoint) : '' };

        if (!sw.clients || typeof sw.clients.matchAll !== 'function') {
          return;
        }

        const windowClients = await sw.clients.matchAll({
          type: 'window',
          includeUncontrolled: true
        });

        if (Array.isArray(windowClients)) {
          for (let i = 0; i < windowClients.length; i += 1) {
            const client = windowClients[i];
            if (client && typeof client.postMessage === 'function') {
              client.postMessage({
                type: SW_MESSAGE_SUBSCRIPTION_CHANGED,
                subscription: subJson,
                oldEndpoint: oldEndpoint
              });
            }
          }
        }
      } catch (err) {
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('ServiceWorker pushsubscriptionchange error:', err);
        }
      }
    };

    if (event && typeof event.waitUntil === 'function') {
      event.waitUntil(handleSubscriptionChange());
    }
  });
})(self);
