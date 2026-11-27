// ==UserScript==
// @name   Discover less - x.com
// @match  https://x.com/*
// @grant  none
// @run-at document-start
// ==/UserScript==

"use strict";

const hooks = (window.__xhooks ??= { requests: [], bodies: [] });

const hasPromoted = (entry) => entry.entry_id.includes("-promoted-tweet-");
const tweetVerboten = /^tweetdetail(?:relatedtweets|morefromauthor)-/;
function cleanup(objs) {
  let found = false;
  for (const { entries } of objs) {
    for (let i = entries.length; i !== 0;) {
      const entry = entries[--i];
      const id = entry.entry_id;
      if (tweetVerboten.test(id) || id.startsWith("conversationthread-") && entry.content.items.some(hasPromoted)) {
        found = true;
        entries.splice(i, 1);
      }
    }
  }
  return found;
}

hooks.bodies.push([
  (endpoint) => endpoint === "TweetDetail",
  (key, value) => key === "__typename" && value === "TimelineAddEntries",
  cleanup,
]);
