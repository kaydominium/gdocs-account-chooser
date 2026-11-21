(function () {
  // Edit the labels and account indexes (0 = default, 1 = second account, etc.)
  const accounts = [
    { index: "0", label: "Account 1" },
    { index: "1", label: "Account 2" },
    { index: "2", label: "Account 3" }
  ];

  const targetEl = document.getElementById("target");
  const listEl = document.getElementById("accounts");

  const cancel = () => {
    if (history.length > 1) history.back();
    else window.close();
  };
  document.getElementById("cancel").onclick = cancel;

  // The original link comes after "#". Only ever forward to Docs/Drive.
  let target = null;
  try { target = new URL(location.hash.slice(1)); } catch (_) {}
  if (!target || target.protocol !== "https:" || !["docs.google.com", "drive.google.com"].includes(target.hostname)) {
    targetEl.textContent = "Not a valid Google Docs/Drive link.";
    return;
  }
  targetEl.textContent = target.hostname + target.pathname;

  // Docs/Drive file and folder IDs: long runs of letters, digits, - and _.
  const fileId = (target.href.match(/[\w-]{25,}/) || [])[0];

  async function open(index) {
    const url = new URL(target.href);
    // Replace /u/0/ with the chosen account index (e.g. /u/1/), or use authuser.
    if (/\/u\/\d+(\/|$)/.test(url.pathname)) {
      url.pathname = url.pathname.replace(/\/u\/\d+(\/|$)/, `/u/${index}$1`);
    } else {
      url.searchParams.set("authuser", index);
    }
    if (fileId) {
      try { await chrome.runtime.sendMessage({ action: "allowOnce", fileId }); } catch (_) {}
    }
    // replace() so the Back button skips this chooser page.
    location.replace(url.href);
  }

  accounts.forEach((acc, i) => {
    const btn = document.createElement("button");
    btn.textContent = `${acc.label}  (${i + 1})`;
    btn.onclick = () => open(acc.index);
    listEl.appendChild(btn);
  });
  listEl.querySelector("button").focus();

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return cancel();
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= accounts.length) open(accounts[n - 1].index);
  });
})();
