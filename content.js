(function () {
  // Sesuaikan label dan indeks akun (0 = default, 1 = akun kedua, dst.)
  const accounts = [
    { index: "0", label: "Akun 1" },
    { index: "1", label: "Akun 2" },
    { index: "2", label: "Akun 3" }
  ];

  const url = new URL(window.location.href);

  // Cek apakah URL sudah dipilih lewat pop-up ekstensi ini atau sudah punya parameter authuser/u/1+
  const isChosen = url.searchParams.has("chosen");
  const hasAuthUser = url.searchParams.has("authuser");
  const isOtherUser = /\/u\/[1-9]\d*(\/|$)/.test(url.pathname);

  // Jika sudah dipilih lewat ekstensi atau link memang spesifik ke /u/1/, /u/2/, dst., biarkan terbuka
  if (isChosen || hasAuthUser || isOtherUser) return;

  const renderModal = () => {
    if (document.getElementById("custom-acc-chooser-overlay")) return;

    const overlay = document.createElement("div");
    overlay.id = "custom-acc-chooser-overlay";
    overlay.style.cssText = `
      position: fixed; inset: 0; background: rgba(0, 0, 0, 0.85);
      display: flex; align-items: center; justify-content: center;
      z-index: 2147483647; font-family: system-ui, -apple-system, sans-serif;
    `;

    const box = document.createElement("div");
    box.style.cssText = `
      background: #ffffff; padding: 24px; border-radius: 12px;
      width: 340px; box-shadow: 0 10px 25px rgba(0,0,0,0.4);
      text-align: center;
    `;

    const title = document.createElement("h3");
    title.textContent = "Pilih akun untuk membuka link:";
    title.style.cssText = "margin: 0 0 16px 0; font-size: 16px; color: #1f1f1f;";
    box.appendChild(title);

    accounts.forEach((acc) => {
      const btn = document.createElement("button");
      btn.textContent = acc.label;
      btn.style.cssText = `
        display: block; width: 100%; padding: 10px 14px; margin-bottom: 10px;
        border: 1px solid #dadce0; border-radius: 8px; background: #f8f9fa;
        color: #1a73e8; font-weight: 600; font-size: 14px; cursor: pointer;
      `;
      btn.onmouseover = () => (btn.style.background = "#e8f0fe");
      btn.onmouseout = () => (btn.style.background = "#f8f9fa");

      btn.onclick = () => {
        const targetUrl = new URL(window.location.href);
        
        // Ganti /u/0/ dengan indeks akun yang dipilih (misal /u/1/)
        if (/\/u\/\d+(\/|$)/.test(targetUrl.pathname)) {
          targetUrl.pathname = targetUrl.pathname.replace(/\/u\/\d+(\/|$)/, `/u/${acc.index}$1`);
        } else {
          targetUrl.searchParams.set("authuser", acc.index);
        }

        // Tambahkan penanda agar pop-up tidak muncul lagi setelah halaman dimuat ulang
        targetUrl.searchParams.set("chosen", "1");
        window.location.replace(targetUrl.toString());
      };

      box.appendChild(btn);
    });

    overlay.appendChild(box);
    document.body.appendChild(overlay);
  };

  renderModal();
})();