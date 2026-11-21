// Redirect Docs/Drive links to chooser.html BEFORE the request is sent to Google,
// so the page is only ever loaded with the chosen account.

const CHOOSER_URL = chrome.runtime.getURL("chooser.html");
const DOMAINS = ["docs.google.com", "drive.google.com"];
const MAIN_FRAME = ["main_frame"];

function buildRules() {
  return [
    // --- Let through (higher priority): the account is already set, or no account is needed.
    {
      id: 1, priority: 2, action: { type: "allow" },
      condition: { regexFilter: "[?&]authuser=", requestDomains: DOMAINS, resourceTypes: MAIN_FRAME }
    },
    {
      // Links that are already tied to /u/1/, /u/2/, etc.
      id: 2, priority: 2, action: { type: "allow" },
      condition: { regexFilter: "/u/[1-9][0-9]*(/|$)", requestDomains: DOMAINS, resourceTypes: MAIN_FRAME }
    },
    {
      // Public pages (published, embedded, public forms) don't need an account.
      id: 3, priority: 2, action: { type: "allow" },
      condition: { regexFilter: "/(pub|pubhtml|embed|htmlview|viewform|formResponse)([/?]|$)|/forms/d/e/", requestDomains: DOMAINS, resourceTypes: MAIN_FRAME }
    },

    // --- Every other Docs/Drive page: redirect to the account chooser.
    // The original link is carried after "#".
    {
      id: 10, priority: 1,
      action: { type: "redirect", redirect: { regexSubstitution: CHOOSER_URL + "#\\0" } },
      condition: {
        regexFilter: "^https://(docs|drive)\\.google\\.com/.*$",
        resourceTypes: MAIN_FRAME
      }
    },

    // --- The chooser's own request for the signed-in account list.
    // Google answers 400 to the extension's chrome-extension:// origin, so present it as
    // coming from Docs, where Google's account switcher normally asks from.
    // Only requests made by this extension are changed.
    {
      id: 20, priority: 1,
      action: {
        type: "modifyHeaders",
        requestHeaders: [
          { header: "Origin", operation: "set", value: "https://docs.google.com" },
          { header: "Referer", operation: "set", value: "https://docs.google.com/" }
        ]
      },
      condition: {
        urlFilter: "|https://accounts.google.com/ListAccounts",
        initiatorDomains: [chrome.runtime.id],
        resourceTypes: ["xmlhttprequest"]
      }
    }
  ];
}

async function installRules() {
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existing.map((r) => r.id),
    addRules: buildRules()
  });
}

chrome.runtime.onInstalled.addListener(installRules);
chrome.runtime.onStartup.addListener(installRules);

// After an account is picked, let every Docs/Drive page in that tab through for 10 seconds,
// so Google's own redirects (which often drop authuser or switch to /u/0/) don't loop back
// to the chooser.
const ALLOW_MS = 10000;

async function allowTab(tabId) {
  // Session rules outlive the service worker, so pick an id that isn't taken.
  const existing = await chrome.declarativeNetRequest.getSessionRules();
  const id = existing.reduce((max, r) => Math.max(max, r.id), 999) + 1;
  await chrome.declarativeNetRequest.updateSessionRules({
    addRules: [{
      id, priority: 3, action: { type: "allow" },
      condition: { tabIds: [tabId], requestDomains: DOMAINS, resourceTypes: MAIN_FRAME }
    }]
  });
  setTimeout(() => chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [id] }), ALLOW_MS);
}

// Clear any exceptions left behind if the service worker stopped before removing them.
chrome.runtime.onStartup.addListener(async () => {
  const stale = await chrome.declarativeNetRequest.getSessionRules();
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: stale.map((r) => r.id) });
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.action !== "allowOnce") return;
  if (!sender.tab || !Number.isInteger(sender.tab.id)) {
    sendResponse({ ok: false, error: "No tab to allow." });
    return;
  }
  allowTab(sender.tab.id)
    .then(() => sendResponse({ ok: true }))
    .catch((err) => sendResponse({ ok: false, error: String(err) }));
  return true;
});
