// ==UserScript==
// @name   Quit media viewer easier - x.com
// @match  https://x.com/*
// @grant  none
// @run-at document-start
// ==/UserScript==

"use strict";

function shouldClose({ currentTarget, target }) {
  for (;; target = target.parentNode) {
    if (target === currentTarget) return true;
    if (target.tagName === "BUTTON") return false;
  }
}

function shouldCarouselClose(e) {
  const root = e.currentTarget;
  let count = 0;
  for (let { target } = e; target !== root; target = target.parentNode) {
    ++count;
  }
  return count === 2 && e.target.firstElementChild?.classList.contains("invisible");
}

const close = (node) => node.querySelector("div:has(> button[aria-label=Close])").click();

const set = new WeakSet();
function process(node) {
  const root = node.firstElementChild?.firstElementChild?.firstElementChild?.firstElementChild?.nextElementSibling;
  if (root?.classList.contains("w-full") === true && !set.has(root)) {
    set.add(root);
    root.addEventListener("click", (e) => shouldClose(e) && close(node));
  }
  const carousel = node.querySelector("div[aria-roledescription=carousel]");
  if (carousel && !set.has(carousel)) {
    set.add(carousel);
    carousel.addEventListener("click", (e) => shouldCarouselClose(e) && close(node));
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
