(function() {
  "use strict";

  // ---- 1. AMBIENT BACKGROUND PARTICLES CANVAS ----
  const bgCanvas = document.getElementById('bgCanvas');
  const ctx = bgCanvas && typeof bgCanvas.getContext === 'function' ? bgCanvas.getContext('2d') : null;
  let width, height;
  let particles = [];
  let particleSpeedMultiplier = 1;

  if (bgCanvas && ctx) {
    function resizeCanvas() {
      width = bgCanvas.width = window.innerWidth;
      height = bgCanvas.height = window.innerHeight;
    }
    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();

    class DustParticle {
      constructor() { this.reset(); }
      reset() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.size = Math.random() * 2 + 0.5;
        this.vx = (Math.random() - 0.5) * 0.4;
        this.vy = (Math.random() - 0.5) * 0.4;
        this.alpha = Math.random() * 0.6 + 0.2;
        this.alphaChange = (Math.random() * 0.01 + 0.005) * (Math.random() > 0.5 ? 1 : -1);
      }
      update() {
        this.x += this.vx * particleSpeedMultiplier;
        this.y += this.vy * particleSpeedMultiplier;
        this.alpha += this.alphaChange;
        if (this.alpha <= 0.1 || this.alpha >= 0.8) this.alphaChange *= -1;
        if (this.x < 0 || this.x > width || this.y < 0 || this.y > height) this.reset();
      }
      draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(217, 164, 99, ${this.alpha})`;
        ctx.shadowBlur = 8;
        ctx.shadowColor = 'rgba(217, 164, 99, 0.4)';
        ctx.fill();
      }
    }

    for (let i = 0; i < 65; i++) particles.push(new DustParticle());

    function animateAmbient() {
      ctx.clearRect(0, 0, width, height);
      for (let p of particles) {
        p.update();
        p.draw();
      }
      requestAnimationFrame(animateAmbient);
    }
    animateAmbient();
  }

  // ---- 2. CINEMATIC LUXURY SHUTTER REVEAL ENGINE ----
  let isNavigating = false;
  let isVerifying = false;
  const userIdInput = document.getElementById('studioUserId');
  const passInput = document.getElementById('passKey');
  const loginForm = document.getElementById('loginForm');
  const loginError = document.getElementById('loginError');
  const togglePassBtn = document.getElementById('togglePassBtn');
  const togglePassEye = document.getElementById('togglePassEye');
  const loginBtn = document.getElementById('loginBtn');
  const loginBtnText = document.getElementById('loginBtnText');
  const loginBtnArrow = document.getElementById('loginBtnArrow');

  if (window.LuminosityAudio && typeof window.LuminosityAudio.bindToggleButton === 'function') {
    window.LuminosityAudio.bindToggleButton('#soundToggleBtn');
  }

  if (loginForm) {
    loginForm.addEventListener('submit', function(e) {
      e.preventDefault();
      window.triggerCinematicLogin();
    });
  }

  function setVerifyingState(active) {
    isVerifying = active;
    loginBtn.disabled = active;
    loginBtn.classList.toggle('is-loading', active);
    if (active) {
      loginBtn.setAttribute('aria-busy', 'true');
      if (loginForm) loginForm.setAttribute('aria-busy', 'true');
      loginBtn.style.opacity = '0.85';
      loginBtn.style.pointerEvents = 'none';
      loginBtnText.textContent = 'VERIFYING...';
    } else {
      loginBtn.removeAttribute('aria-busy');
      if (loginForm) loginForm.removeAttribute('aria-busy');
      loginBtn.style.opacity = '';
      loginBtn.style.pointerEvents = '';
      loginBtnText.textContent = 'ENTER STUDIO PORTAL';
    }
  }

  function clearLoginError() {
    userIdInput.classList.remove('is-error');
    passInput.classList.remove('is-error');
    userIdInput.removeAttribute('aria-invalid');
    passInput.removeAttribute('aria-invalid');
    loginError.classList.remove('visible');
    loginError.textContent = '';
  }

  function showLoginError(message, targets) {
    const inputs = Array.isArray(targets) && targets.length ? targets : [userIdInput, passInput];
    inputs.forEach(function(el) {
      el.classList.remove('is-error');
      void el.offsetWidth; // Force reflow so repeated invalid submits replay shake
      el.classList.add('is-error');
      el.setAttribute('aria-invalid', 'true');
    });
    loginError.textContent = message;
    loginError.classList.add('visible');
    const focusEl = inputs[0];
    focusEl.focus();
    if (focusEl === passInput && passInput.value.length > 0) passInput.select();
  }

  userIdInput.addEventListener('input', clearLoginError);
  passInput.addEventListener('input', clearLoginError);

  togglePassBtn.setAttribute('aria-pressed', 'false');
  togglePassBtn.addEventListener('click', function() {
    const showing = passInput.type === 'text';
    passInput.type = showing ? 'password' : 'text';
    togglePassBtn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    togglePassBtn.setAttribute('aria-pressed', showing ? 'false' : 'true');
    togglePassBtn.title = showing ? 'Show password' : 'Hide password';
    togglePassEye.innerHTML = showing
      ? '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>'
      : '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/>';
  });

  window.addEventListener('pageshow', function() {
    if (window.LuminosityAuth) {
      window.LuminosityAuth.clearSession();
      if (typeof window.LuminosityAuth.capturePendingProjectFromUrl === 'function') {
        window.LuminosityAuth.capturePendingProjectFromUrl();
      }
    }
    isNavigating = false;
    setVerifyingState(false);
    loginBtn.classList.remove('authenticating');
  });

  window.triggerCinematicLogin = async function() {
    if (isNavigating || isVerifying) return;

    const studioUserId = userIdInput.value.trim().toLowerCase();
    const enteredPassword = passInput.value;

    if (!studioUserId) {
      showLoginError('Enter your Studio User ID and password.', [userIdInput]);
      return;
    }
    if (!enteredPassword) {
      showLoginError('Enter your password to continue.', [passInput]);
      return;
    }
    if (!window.LuminosityAuth || typeof window.LuminosityAuth.login !== 'function') {
      showLoginError('Unable to reach studio authentication service. Refresh the page or check server configuration.', [userIdInput, passInput]);
      return;
    }

    clearLoginError();
    setVerifyingState(true);

    const authResult = await window.LuminosityAuth.login(studioUserId, enteredPassword);
    if (!authResult || !authResult.ok) {
      setVerifyingState(false);
      showLoginError(
        (authResult && authResult.error) || 'Invalid Studio User ID or password. Verify your credentials with a studio administrator and try again.',
        [passInput, userIdInput]
      );
      return;
    }

    setVerifyingState(false);
    isNavigating = true;

    const loginCard = document.getElementById('loginCard');
    const shutterStage = document.getElementById('shutterStage');
    const shutterTop = document.getElementById('shutterTop');
    const shutterBottom = document.getElementById('shutterBottom');
    const horizonLaser = document.getElementById('horizonLaser');
    const hudOverlay = document.getElementById('hudOverlay');
    const apertureReticle = document.getElementById('apertureReticle');
    const bloomFlash = document.getElementById('bloomFlash');

    // 1. Tactile Button Confirmation (0ms)
    loginBtn.classList.add('authenticating');
    loginBtnText.textContent = 'ACCESS GRANTED';
    loginBtnArrow.innerHTML = '<polyline points="20 6 9 17 4 12"/>';
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('login');
    }

    // 2. Card Graceful Recess + HUD Lock-On (140ms)
    setTimeout(() => {
      loginCard.style.transform = 'scale(0.92) translateY(16px)';
      loginCard.style.filter = 'blur(14px)';
      loginCard.style.opacity = '0';
      particleSpeedMultiplier = 4;

      shutterStage.classList.add('active');
      hudOverlay.style.opacity = '1';
      apertureReticle.classList.add('visible');
    }, 140);

    // 3. Film Gate Shutter Snaps Shut to Horizon (380ms)
    setTimeout(() => {
      shutterTop.classList.add('snap-shut');
      shutterBottom.classList.add('snap-shut');
    }, 380);

    // 4. Anamorphic Golden Laser Ignites at Center Line (780ms)
    setTimeout(() => {
      horizonLaser.classList.add('flare');
      bloomFlash.style.opacity = '0.35';
    }, 780);

    // 5. The Shutter Snaps Wide Open Revealing the Next Page (920ms)
    setTimeout(() => {
      horizonLaser.classList.remove('flare');
      shutterTop.classList.remove('snap-shut');
      shutterBottom.classList.remove('snap-shut');
      shutterTop.classList.add('snap-open');
      shutterBottom.classList.add('snap-open');
      bloomFlash.style.opacity = '1';
      hudOverlay.style.opacity = '0';
    }, 920);

    // 6. Seamless Delivery into Project Tracker (1280ms)
    setTimeout(() => {
      const pendingProjectId = (window.LuminosityAuth && typeof window.LuminosityAuth.getPendingProjectId === 'function')
        ? window.LuminosityAuth.getPendingProjectId()
        : '';
      window.location.href = pendingProjectId
        ? ('/luminosity/tracker?project=' + encodeURIComponent(pendingProjectId))
        : '/luminosity/tracker';
    }, 1280);
  };

})();
