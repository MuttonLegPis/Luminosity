(function (window) {
  'use strict';

  if (window.LuminosityAuth) {
    window.LuminosityAuth.requireSession();
  }
})(window);
