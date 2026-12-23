/**
 * LUMINOSITY STUDIO SUITE — PUSH TRAY STATE MAPPER
 *
 * Pure state derivation mapping LuminosityPush.getState() into the seven
 * UI states rendered in the Reminders tray "Device notifications" section.
 */

(function (root) {
  'use strict';

  const STATE_COPY = {
    unsupported: {
      message: 'Notifications are not supported in this browser.',
      actionHint: 'Use a modern desktop or mobile browser with Web Push support.'
    },
    'ios-install': {
      message: 'Install Luminosity on your Home Screen to enable alerts.',
      actionHint: 'In Safari, tap Share > Add to Home Screen, then reopen.'
    },
    denied: {
      message: 'Notifications are blocked for this site.',
      actionHint: 'Unblock notifications in your browser site settings and reload.'
    },
    error: {
      message: 'Could not sync notification settings with the server.',
      actionHint: 'Check your connection and tap Retry.'
    },
    enabled: {
      message: 'This device is receiving studio notifications.',
      actionHint: 'Toggle off to stop alerts on this device only.'
    },
    'granted-not-enabled': {
      message: 'Browser permission is allowed, but alerts are off on this device.',
      actionHint: 'Turn on the toggle to enable alerts here.'
    },
    default: {
      message: 'Device notifications are off.',
      actionHint: 'Turn on the toggle to get shoot, delivery, and payment alerts.'
    }
  };

  function deriveTrayState(pushState) {
    const s = pushState && typeof pushState === 'object' ? pushState : {};
    const status = typeof s.status === 'string' ? s.status : '';
    const supported = s.supported !== false && status !== 'unsupported';
    const iosNeedsInstall = Boolean(s.iosNeedsInstall) || status === 'ios-needs-install';
    const permission = typeof s.permission === 'string' ? s.permission : 'default';
    const subscribed = Boolean(s.subscribed);
    const serverSynced = Boolean(s.serverSynced);
    const errorMsg = typeof s.error === 'string' ? s.error.trim() : '';

    let id = 'default';
    if (!supported) {
      id = 'unsupported';
    } else if (iosNeedsInstall) {
      id = 'ios-install';
    } else if (permission === 'denied' || status === 'denied') {
      id = 'denied';
    } else if (status === 'reconnect-error' || errorMsg.length > 0) {
      id = 'error';
    } else if (permission === 'granted' && subscribed && serverSynced) {
      id = 'enabled';
    } else if (permission === 'granted') {
      id = 'granted-not-enabled';
    } else {
      id = 'default';
    }

    const copy = STATE_COPY[id];
    const toggleOn = id === 'enabled';
    const toggleDisabled = id === 'unsupported' || id === 'ios-install' || id === 'denied';

    return {
      id: id,
      toggleOn: toggleOn,
      toggleDisabled: toggleDisabled,
      message: copy.message,
      actionHint: copy.actionHint
    };
  }

  const api = {
    deriveTrayState: deriveTrayState,
    STATE_COPY: STATE_COPY
  };

  if (root) {
    root.LuminosityPushTrayState = api;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : null);
