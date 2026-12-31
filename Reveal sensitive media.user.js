// ==UserScript==
// @name   Reveal sensitive media - x.com
// @match  https://x.com/*
// @grant  none
// @run-at document-start
// ==/UserScript==

"use strict";

const hooks = (window.__xhooks ??= { requests: [], bodies: [] });

const endpoints = new Set(["tweetMediaViewerQuery", "TweetDetail", "UserPhotoTimeline"]);
hooks.bodies.push([
  (endpoint) => endpoints.has(endpoint),
  (key) => key === "sensitive_media_warning",
  (entities) => {
    for (const x of entities) {
      delete x.sensitive_media_warning;
    }
    return true;
  },
]);

hooks.bodies.push([
  (endpoint) => endpoints.has(endpoint),
  (key, value) => key === "__typename" && value === "TweetWithVisibilityResults",
  (objs) => {
    let found = false;
    for (const o of objs) {
      if (!Object.hasOwn(o, "media_visibility_results")) continue;
      found = true;
      delete o.media_visibility_results;
      if (Object.hasOwn(o, "limited_action_results")) continue;
      const { tweet } = o;
      delete o.tweet;
      Object.assign(o, tweet).__typename = "Tweet";
      if (Object.hasOwn(o, "__isTweetResult")) o.__isTweetResult = "Tweet";
    }
    return found;
  },
]);
