// ==UserScript==
// @name   Quit media viewer easier - x.com
// @match  https://x.com/*
// @grant  none
// @run-at document-start
// ==/UserScript==

"use strict";

function shouldClose({ target }, root) {
  for (;; target = target.parentNode) {
    if (target === root) return true;
    if (target.tagName === "BUTTON") return false;
  }
}

const set = new WeakSet();
function process(node) {
  const root = node.firstElementChild?.firstElementChild?.firstElementChild?.firstElementChild?.nextElementSibling;
  if (root?.classList.contains("w-full") !== true || set.has(root)) return;
  set.add(root);
  root.addEventListener("click", (e) => shouldClose(e, root) && node.querySelector("div:has(> button[aria-label=Close])").click());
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
