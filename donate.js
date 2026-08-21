(function() {
  function createDonateModal() {
    if (document.getElementById('donate-modal')) return;

    var modalHtml = `
      <div id="donate-modal" class="donate-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="donate-modal-title" style="display: none;">
        <div class="donate-modal-card">
          <div class="donate-modal-header">
            <div class="donate-modal-title" id="donate-modal-title">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" class="donate-header-icon">
                <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
              <span>Support Developer</span>
            </div>
            <button class="donate-close-btn" id="donate-close-btn" aria-label="Tutup popup">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>
          <div class="donate-modal-body">
            <p class="donate-modal-desc">
              Dukung pengembangan SPK Calculator agar tetap aktif dan terus berkembang. Terima kasih!
            </p>
            <div class="donate-card-item">
              <div class="donate-item-badge">
                <img src="https://scontent.fcgk27-2.fna.fbcdn.net/v/t1.6435-9/69653466_549444479178123_4695558371711909888_n.png?stp=dst-jpg_tt6&amp;cstp=mx1080x1080&amp;ctp=s1080x1080&amp;_nc_cat=104&amp;ccb=1-7&amp;_nc_sid=a5f93a&amp;_nc_eui2=AeHL9EN0IWsTKWKKYsdHISZZH6hXRMOoPZEfqFdEw6g9kVlZ-aTSpOpDGSf27PVp1BiAkEVy-88A7CFYo6RpaQFK&amp;_nc_ohc=qd3XeeZtY64Q7kNvwHeQsRE&amp;_nc_oc=AdqpaCuXHInMGi1-wpvRDPJn-GDv-YczQJdQvkMYyOSvqNm7AxXRzb4ba4wxD7Uvo70&amp;_nc_zt=23&amp;_nc_ht=scontent.fcgk27-2.fna&amp;_nc_gid=suf88g0KeOhGZIgQIYvVVw&amp;_nc_ss=7b2a8&amp;oh=00_AQHse_ROom1ZINMaVgf8p3iNKgttSP8XsO8nCPM2qZN66A&amp;oe=6AAF7D65" alt="DANA Logo" class="donate-badge-img" />
              </div>
              <h3 class="donate-item-title">DANA</h3>
              <p class="donate-item-sub">Scan QRIS menggunakan aplikasi DANA atau E-Wallet / Mobile Banking lainnya</p>
              <div class="donate-qr-wrapper" id="donate-qr-container">
                <canvas id="donate-qris-canvas" class="donate-qr-canvas" width="200" height="200"></canvas>
              </div>
              <a href="#" id="donate-dana-link" target="_blank" rel="noopener noreferrer" class="donate-open-btn" style="display: none;">
                Buka Link
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                  <polyline points="15 3 21 3 21 9"></polyline>
                  <line x1="10" y1="14" x2="21" y2="3"></line>
                </svg>
              </a>
            </div>
          </div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);

    var modal = document.getElementById('donate-modal');
    var closeBtn = document.getElementById('donate-close-btn');

    function closeModal() {
      modal.classList.remove('active');
      setTimeout(function() {
        modal.style.display = 'none';
        document.body.style.overflow = '';
      }, 200);
    }

    closeBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', function(e) {
      if (e.target === modal) closeModal();
    });

    // Disable right click and dragging on modal & QR container
    var qrContainer = document.getElementById('donate-qr-container');
    if (qrContainer) {
      qrContainer.addEventListener('contextmenu', function(e) {
        e.preventDefault();
        return false;
      });
    }

    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape' && modal.classList.contains('active')) {
        closeModal();
      }
    });
  }

  var _0x4a = ['aHR0cHM6Ly9tYXNyb3JpLm15LmlkL2Z0b190bWkvcXJpcy1kYW5hLnBuZw=='];
  function _getQrUrl() {
    try {
      return atob(_0x4a[0]);
    } catch(e) {
      return '';
    }
  }

  function drawCrisp(canvas, img) {
    // Set internal canvas resolution to match actual image resolution (HD)
    canvas.width = img.naturalWidth || 600;
    canvas.height = img.naturalHeight || 600;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  }

  function renderQrToCanvas(canvas) {
    var img = new Image();
    img.onload = function() {
      drawCrisp(canvas, img);
    };
    img.onerror = function() {
      // Fallback to local asset if external fails
      var localImg = new Image();
      var path = window.location.pathname.includes('/methods/') ? '../img/qris-dana.png' : 'img/qris-dana.png';
      localImg.onload = function() {
        drawCrisp(canvas, localImg);
      };
      localImg.src = path;
    };
    img.src = _getQrUrl();
  }

  window.openDonateModal = function(imgSrc, linkUrl) {
    createDonateModal();
    var modal = document.getElementById('donate-modal');
    var canvasEl = document.getElementById('donate-qris-canvas');
    var linkEl = document.getElementById('donate-dana-link');

    if (canvasEl) {
      renderQrToCanvas(canvasEl);
    }

    var targetLink = linkUrl || window.DONATE_QRIS_LINK || '';
    if (targetLink) {
      linkEl.href = targetLink;
      linkEl.style.display = 'inline-flex';
    } else {
      linkEl.style.display = 'none';
    }

    modal.style.display = 'flex';
    requestAnimationFrame(function() {
      modal.classList.add('active');
    });
    document.body.style.overflow = 'hidden';
  };

  document.addEventListener('DOMContentLoaded', function() {
    document.querySelectorAll('.btn-donate').forEach(function(btn) {
      btn.addEventListener('click', function(e) {
        e.preventDefault();
        window.openDonateModal();
      });
    });
  });
})();
