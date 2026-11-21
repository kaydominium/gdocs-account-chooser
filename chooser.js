(async function () {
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
    listEl.textContent = "";
    return;
  }
  targetEl.textContent = target.hostname + target.pathname;

  // Google's "add account" sign-in. When it finishes, Google opens the original link,
  // which comes back to this chooser with the new account in the list.
  const addBtn = document.getElementById("add");
  addBtn.hidden = false;
  addBtn.onclick = () => {
    const url = new URL("https://accounts.google.com/AddSession");
    url.searchParams.set("continue", target.href);
    // assign() (not replace) so Back returns to this chooser.
    location.assign(url.href);
  };

  // authuser accepts either an account index ("0") or the account's email.
  async function open(authuser) {
    const url = new URL(target.href);
    // Drop any /u/N/ segment so it can't conflict with the chosen account.
    url.pathname = url.pathname.replace(/\/u\/\d+(\/|$)/, "$1");
    url.searchParams.set("authuser", authuser);
    try {
      const resp = await chrome.runtime.sendMessage({ action: "allowOnce" });
      if (!resp || !resp.ok) console.error("Could not allow the link through:", resp && resp.error);
    } catch (err) {
      console.error("Could not allow the link through:", err);
    }
    // replace() so the Back button skips this chooser page.
    location.replace(url.href);
  }

  // The accounts signed in to this browser, from the same list Google's account switcher uses.
  // Google has several forms of this endpoint; try each until one answers.
  const LIST_ACCOUNTS_REQUESTS = [
    { url: "https://accounts.google.com/ListAccounts?json=standard&source=ogb&md=1&cc=1&mn=1&mo=1", method: "GET" },
    { url: "https://accounts.google.com/ListAccounts?gpsia=1&source=ChromiumBrowser&json=standard", method: "POST" }
  ];

  async function getAccounts() {
    let lastError;
    for (const req of LIST_ACCOUNTS_REQUESTS) {
      try {
        const res = await fetch(req.url, { method: req.method, credentials: "include" });
        const text = await res.text();
        if (!res.ok) throw new Error(`${req.method} ${req.url} → HTTP ${res.status}: ${text.slice(0, 300)}`);
        const data = JSON.parse(text.replace(/^\)\]\}'\s*/, ""));
        return (data[1] || [])
          .map((a) => ({ name: a[2] || "", email: a[3] || "", avatar: a[4] || "" }))
          .filter((a) => a.email);
      } catch (err) {
        console.warn(err);
        lastError = err;
      }
    }
    throw lastError;
  }

  let accounts = [];
  try { accounts = await getAccounts(); } catch (err) { console.error("Could not load Google accounts:", err); }

  listEl.textContent = "";
  if (accounts.length === 0) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = "Couldn't read your signed-in Google accounts.";
    listEl.appendChild(p);
    // Fall back to the browser's default account.
    accounts = [{ name: "Default account", email: "", avatar: "", authuser: "0" }];
  }

  accounts.forEach((acc, i) => {
    const btn = document.createElement("button");
    btn.className = "acc";

    let pic;
    if (acc.avatar) {
      pic = document.createElement("img");
      pic.src = acc.avatar;
      pic.alt = "";
      pic.referrerPolicy = "no-referrer";
    } else {
      pic = document.createElement("span");
      pic.className = "ph";
    }

    const text = document.createElement("span");
    text.className = "text";
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = acc.name || acc.email;
    text.appendChild(name);
    if (acc.email && acc.name) {
      const email = document.createElement("span");
      email.className = "email";
      email.textContent = acc.email;
      text.appendChild(email);
    }

    const key = document.createElement("kbd");
    key.textContent = i < 9 ? String(i + 1) : "";

    btn.append(pic, text, key);
    btn.onclick = () => open(acc.authuser || acc.email);
    listEl.appendChild(btn);
  });
  listEl.querySelector("button").focus();

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return cancel();
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= Math.min(accounts.length, 9)) listEl.querySelectorAll("button.acc")[n - 1].click();
  });
})();
