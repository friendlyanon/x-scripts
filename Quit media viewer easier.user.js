// ==UserScript==
// @name   Quit media viewer easier - x.com
// @match  https://x.com/*
// @grant  GM_addStyle
// @run-at document-start
// ==/UserScript==

"use strict";

GM_addStyle(`
div[aria-label="Media Viewer"] div[aria-roledescription=carousel] > div.pointer-events-none > div:has(> div.invisible) {
  pointer-events: none;
}
`);

function shouldClose({ currentTarget, target }) {
  for (;; target = target.parentNode) {
    if (target === currentTarget) return true;
    if (target.tagName === "BUTTON") return false;
  }
}

const close = (node) => node.querySelector("div:has(> button[aria-label=Close])").click();

const set = new WeakSet();
function process(node) {
  const root = node.firstElementChild?.firstElementChild?.firstElementChild?.firstElementChild?.nextElementSibling;
  if (root?.classList.contains("w-full") === true && !set.has(root)) {
    set.add(root);
    root.addEventListener("click", (e) => shouldClose(e) && close(node));
  }
}

new MutationObserver((() => {
  let timer = null;
  const run = () => {
    timer = null;
    const node = document.querySelector("div[aria-label=\"Media Viewer\"]");
    if (node) process(node);
  };
  return () => {
    if (timer === null) timer = setTimeout(run, 100);
  };
})()).observe(document.documentElement, { childList: true, subtree: true });
