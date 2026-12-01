/**
 * LUMINOSITY STUDIO SUITE — PORTAL PASSCODE & SESSION GUARD
 *
 * Centralizes hardcoded portal passcode verification and sessionStorage
 * gating across index.html, tracker.html, and invoices.html.
 */

(function (window) {
  'use strict';

  const STUDIO_PASSCODE = '1234';
  const SESSION_AUTH_KEY = 'luminosity:authenticated';

  /**
   * Verify whether the supplied passcode matches the studio passcode.
   * @param {string} passcode
   * @returns {boolean}
   */
  function verifyPasscode(passcode) {
    return typeof passcode === 'string' && passcode === STUDIO_PASSCODE;
  }

  /**
   * Mark the current browser tab session as authenticated.
   */
  function grantSession() {
    try {
      window.sessionStorage.setItem(SESSION_AUTH_KEY, 'true');
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
  }

  /**
   * Clear the current browser tab authentication state.
   */
  function clearSession() {
    try {
      window.sessionStorage.removeItem(SESSION_AUTH_KEY);
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
  }

  /**
   * Check whether the current browser tab session is authenticated.
   * @returns {boolean}
   */
  function isAuthenticated() {
    try {
      return window.sessionStorage.getItem(SESSION_AUTH_KEY) === 'true';
    } catch (_) {
      return false;
    }
  }

  /**
   * Redirect back to the login portal if the tab is not authenticated,
   * including when restored from browser back-forward cache.
   */
  function requireSession() {
    if (!isAuthenticated()) {
      window.location.replace('index.html');
      return false;
    }

    window.addEventListener('pageshow', function (event) {
      if (event.persisted && !isAuthenticated()) {
        window.location.replace('index.html');
      }
    });

    return true;
  }

  window.LuminosityAuth = {
    verifyPasscode: verifyPasscode,
    grantSession: grantSession,
    clearSession: clearSession,
    isAuthenticated: isAuthenticated,
    requireSession: requireSession
  };
})(window);
