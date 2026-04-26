(function() {
  var deferredPrompt = null;
  var installBtn = null;

  // Check if app is already in standalone mode (installed)
  function isAppInstalled() {
    // Check display-mode: standalone means launched as PWA
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) {
      return true;
    }
    // iOS Safari standalone check
    if (window.navigator.standalone === true) {
      return true;
    }
    return false;
  }

  function hideInstallButton() {
    if (installBtn) {
      installBtn.style.display = 'none';
    }
  }

  function showInstallButton() {
    if (installBtn) {
      installBtn.style.display = 'inline-flex';
    }
  }

  function initPWA() {
    installBtn = document.getElementById('pwa-install-btn');
    if (!installBtn) return;

    // If already installed, hide button immediately
    if (isAppInstalled()) {
      hideInstallButton();
      return;
    }

    // Listen for display-mode changes (app gets installed)
    if (window.matchMedia) {
      window.matchMedia('(display-mode: standalone)').addEventListener('change', function(e) {
        if (e.matches) {
          hideInstallButton();
        }
      });
    }

    // Catch the beforeinstallprompt event
    window.addEventListener('beforeinstallprompt', function(e) {
      e.preventDefault();
      deferredPrompt = e;
      showInstallButton();
    });

    // Handle install button click
    installBtn.addEventListener('click', function() {
      if (!deferredPrompt) {
        return;
      }
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function(choiceResult) {
        if (choiceResult.outcome === 'accepted') {
          hideInstallButton();
        }
        deferredPrompt = null;
      });
    });

    // When app is actually installed (catches all cases)
    window.addEventListener('appinstalled', function() {
      hideInstallButton();
      deferredPrompt = null;
    });
  }

  // Register service worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function() {
      navigator.serviceWorker.register('./sw.js').then(function(reg) {
        // Check for updates periodically
        reg.addEventListener('updatefound', function() {
          var newWorker = reg.installing;
          newWorker.addEventListener('statechange', function() {
            if (newWorker.state === 'activated') {
              // New version activated - could show update notification
            }
          });
        });
      }).catch(function(err) {
        console.warn('SW registration failed:', err);
      });
    });
  }

  // Initialize when DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPWA);
  } else {
    initPWA();
  }
})();
