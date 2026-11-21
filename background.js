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

// After an account is picked, let this file through in that tab only for 10 seconds,
// so Google's internal redirects (which sometimes drop authuser) don't loop back to the chooser.
let nextSessionRuleId = 1000;

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.action !== "allowOnce" || !/^[\w-]{10,}$/.test(msg.fileId || "")) return;
  const id = nextSessionRuleId++;
  const tabId = sender.tab && sender.tab.id;
  chrome.declarativeNetRequest
    .updateSessionRules({
      addRules: [{
        id, priority: 3, action: { type: "allow" },
        condition: Object.assign({ urlFilter: msg.fileId, requestDomains: DOMAINS, resourceTypes: MAIN_FRAME },
          Number.isInteger(tabId) ? { tabIds: [tabId] } : {})
      }]
    })
    .then(() => {
      setTimeout(() => chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [id] }), 10000);
      sendResponse({ ok: true });
    })
    .catch((err) => sendResponse({ ok: false, error: String(err) }));
  return true;
});
