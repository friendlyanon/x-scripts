// ==UserScript==
// @name   Reveal sensitive media - x.com
// @match  https://x.com/*
// @grant  none
// @run-at document-start
// ==/UserScript==

"use strict";

const hooks = (window.__xhooks ??= { requests: [], bodies: [] });

const sensitiveEndpoints = new Set(["TweetDetail", "UserPhotoTimeline"]);
hooks.bodies.push([
  (endpoint) => sensitiveEndpoints.has(endpoint),
  (key) => key === "sensitive_media_warning",
  (entities) => {
    for (const x of entities) {
      delete x.sensitive_media_warning;
    }
    return true;
  },
]);

const timelineEndpoints = new Set(["tweetMediaViewerQuery", "TweetDetail", "UserPhotoTimeline"]);
hooks.bodies.push([
  (endpoint) => timelineEndpoints.has(endpoint),
  (key, value) => key === "__typename" && value === "TweetWithVisibilityResults",
  (objs) => {
    for (const o of objs) {
      delete o.media_visibility_results;
      const { tweet } = o;
      delete o.tweet;
      Object.assign(o, tweet).__typename = "Tweet";
      if (Object.hasOwn(o, "__isTweetResult")) o.__isTweetResult = "Tweet";
    }
    return true;
  },
]);
