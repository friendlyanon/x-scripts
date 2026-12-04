// ==UserScript==
// @name  Remove elements - x.com
// @match https://x.com/*
// @grant none
// ==/UserScript==

"use strict";

document.head.appendChild(document.createElement("style")).textContent = `
nav[aria-label=Primary] > a[href="/explore"],
nav[aria-label=Primary] > a[href="/i/connect_people"],
nav[aria-label=Primary] > a[href="/i/calls"],
nav[aria-label=Primary] > a[href="/i/jf/creators/studio"],
nav[aria-label=Primary] > a[href="/i/premium_sign_up"],
div[role=menu] div > a[role=menuitem][href$="/communities"],
div[role=menu] div > a[role=menuitem][href^="/i/premium-business"],
div[role=menu] div > a[role=menuitem][href^="https://ads.x.com/"],
div[role=menu] div > a[role=menuitem][href="/i/spaces/start"],
span:has(> button[aria-label] > span.x-button-slot > svg[data-icon=icon-logo-grok]),
div.flex-1:has(> a[href$="/analytics"]),
div.flex-1:has(> div > div > a[href$="/analytics"]),
button[data-engagement-action=share],
body > div.contents:has(> div[data-base-ui-portal] > div.x-commerce),
div[aria-label="Get Grok Bot with X Premium"],
body > div[data-slot=xds-dock] > div:has(> button > span > svg[data-icon=icon-logo-grok]),
div.top-0.z-30 > button:has(> span > svg[data-icon=icon-logo-grok]),
[data-x-hidden],
[data-x-hidden-a] > div > div > button.max-w-full {
  display: none !important;
}
`;

const namespaces = new Map([
  ["svg", "http://www.w3.org/2000/svg"],
]);

const nsResolver = (prefix) => namespaces.get(prefix) ?? null;

const xpathCache = new Map();

function mapEmplace(path) {
  const expr = xpathCache.get(path);
  if (expr != null) {
    return expr;
  }

  const value = document.createExpression(path, nsResolver);
  xpathCache.set(path, value);
  return value;
}

const x = (path, type, root = document) => mapEmplace(path).evaluate(root, type);

const q = (path, root) => x(path, XPathResult.BOOLEAN_TYPE, root).booleanValue;

const $ = (path, root) => x(path, XPathResult.FIRST_ORDERED_NODE_TYPE, root).singleNodeValue;

function* $$(path, root) {
  const snap = x(path, XPathResult.UNORDERED_NODE_SNAPSHOT_TYPE, root);
  const limit = snap.snapshotLength;
  for (let i = 0; i !== limit; ++i) {
    yield snap.snapshotItem(i);
  }
}

const hide = (node, suffix = "") => void node.setAttribute(`data-x-hidden${suffix}`, "");

const hideAll = (nodes) => {
  for (const node of nodes) {
    hide(node);
  }
}

const bubbles = new WeakSet();
const bubblesObserverOptions = { childList: true };
const bubblesObserver = new MutationObserver((mutations) => {
  for (const mutation of mutations) {
    for (const node of mutation.addedNodes) {
      if (node.tagName !== "DIV" || !node.hasAttribute("data-base-ui-portal")) continue;
      const count = node.childElementCount;
      if (count === 1 || bubbles.has(node)) {
        const child = node.firstElementChild;
        if (child.tagName !== "DIV" || child.childElementCount !== 1) continue;
        const grandChild = child.firstElementChild;
        if (grandChild.tagName !== "DIV") continue;
        const childCount = grandChild.childElementCount;
        if (childCount === 0) {
          if (grandChild.classList.contains("bg-(--x-tooltip-bg)")) hide(node);
        } else if (childCount === 1) {
          hide(grandChild, "-a");
        }
      } else if (count === 2) {
        const child = node.lastElementChild;
        if (child.tagName !== "DIV" || child.dataset.slot !== "xds-modal-viewport") continue;
        bubbles.add(node);
        bubblesObserver.observe(node, bubblesObserverOptions);
      }
    }
  }
});

bubblesObserver.observe(document.body, bubblesObserverOptions);
document.addEventListener("fullscreenchange", () => {
  const node = document.fullscreenElement;
  if (node === null || node.firstElementChild?.tagName !== "VIDEO") return;
  bubbles.add(node);
  bubblesObserver.observe(node, bubblesObserverOptions);
});

let timer = null;
const run = () => {
  timer = null;

  document.body.querySelector("ul > li[data-index] > button[data-navigation-stop]")?.click();
  hideAll($$("//section[div/h2/text()[. = 'Relevant people' or . = 'What’s happening' or . = 'Who to follow' or . = 'Subscribe to Premium' or . = 'Today’s News' or . = 'You might like']]"));
};

new MutationObserver(() => {
  if (timer === null) timer = setTimeout(run, 250);
}).observe(document.body, { childList: true, subtree: true });
