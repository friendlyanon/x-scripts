// ==UserScript==
// @name   Body handlers - x.com
// @match  https://x.com/*
// @grant  none
// @run-at document-start
// ==/UserScript==

// Required uBO filter:
// ||abs.twimg.com/x-web/x-web/assets/*.js$domain=x.com,replace=/(\.initialized=)!0;/$1((await window.hydrating?.()),!0);/

"use strict";

const hooks = (window.__xhooks ??= { requests: [], bodies: [] });

const replaceWith = (object, key, supplier) => {
  const orig = object[key];
  Object.defineProperty(object, key, {
    value: supplier(orig),
    writable: true,
    configurable: true,
  });
};

const pick = ((fn) => (o, keys) => Object.fromEntries(keys.map(fn, o)))(function(k) {
  return [k, this[k]];
});

const overrideKeys = ["url", "type", "redirected"];
const resKeys = ["status", "statusText"];
const encoder = new TextEncoder();
const { clone } = Response.prototype;
function withBody(res, body) {
  const overrides = Object.assign(Object.create(null), pick(res, overrideKeys));
  const headers = new Headers(res.headers);
  headers.set("content-length", encoder.encode(body).length);
  const response = new Response(body, { ...pick(res, resKeys), headers });
  return Object.defineProperties(response, {
    url: { value: overrides.url },
    type: { value: overrides.type },
    redirected: { value: overrides.redirected },
    clone: { value: () => withBody(res, clone.call(response).body) },
  });
}

function filterFn({ 0: m }) {
  return m(this);
}

async function process(endpoint, jsonSupplier) {
  const matched = hooks.bodies.filter(filterFn, endpoint);
  const { length } = matched;
  if (!length) return null;

  const nodes = matched.map(() => []);
  let data;
  try {
    data = JSON.parse(await jsonSupplier(), function (key, value) {
      for (let i = 0; i !== length; ++i) {
        if (matched[i][1](key, value)) nodes[i].push(this);
      }
      return value;
    });
  } catch {
    return null;
  }

  let changed = false;
  for (let i = 0; i !== length; ++i) {
    const array = nodes[i];
    if (!array.length) continue;
    try {
      if (await matched[i][2](array)) changed = true;
    } catch (e) {
      console.error(e);
    }
  }
  return changed ? data : null;
}

const getEndpoint = (pathname) => {
  const index = pathname.lastIndexOf("/");
  return index === -1 ? pathname : pathname.slice(index + 1);
};

replaceWith(window, "fetch", (orig) => async function fetch(url, init) {
  const u = new URL(typeof url === "string" ? url : url.url, location.href);
  if (u.host !== "api.x.com") return orig(url, init);

  const endpoint = getEndpoint(u.pathname);
  for (const [m, h] of hooks.requests) {
    if (!m(endpoint)) continue;
    try {
      const r = h(u, init);
      if (r) return r;
    } catch (e) {
      console.error(e);
    }
  }

  const res = await orig(url, init);
  if (res.ok) {
    const data = await process(endpoint, () => res.clone().text());
    if (data !== null) return withBody(res, JSON.stringify(data));
  }
  return res;
});

const endpoints = new Map();
const handle = async (o) => {
  if (!Object.hasOwn(o, "requestId")) return false;
  if (o.kind === 0) {
    if (hooks.bodies.some(filterFn, o.name)) endpoints.set(o.requestId, o.name);
    return false;
  }
  const endpoint = endpoints.get(o.requestId);
  if (!endpoint) return false;
  endpoints.delete(o.requestId);
  if (o.result?.kind !== 0) return false;
  const value = o.result.value;
  if (typeof value !== "string" && (typeof value !== "object" || value === null)) return false;
  const data = await process(endpoint, () => Promise.resolve(typeof value === "string" ? value : JSON.stringify(value)));
  if (data === null) return false;
  o.result.value = typeof value === "string" ? JSON.stringify(data) : data;
  return true;
};

const processStream = async (text) => {
  if (typeof text !== "string") return text;
  let entries;
  try {
    entries = JSON.parse(text);
  } catch {
    return text;
  }
  if (!Array.isArray(entries)) return text;
  let changed = false;
  for (const o of entries) if (await handle(o)) changed = true;
  return changed ? JSON.stringify(entries) : text;
};

let streamChain = Promise.resolve();
const queueStream = (text) => {
  const run = streamChain.then(() => processStream(text));
  streamChain = run.catch(() => undefined);
  return run;
};

replaceWith(document, "dispatchEvent", (orig) => function (e) {
  if (e.type === "x-web:graphql-request-stream-drain" && typeof e.detail === "function") {
    const consumer = e.detail;
    Object.defineProperty(e, "detail", {
      value: async (text) => {
        let transformed;
        try {
          transformed = await queueStream(text);
        } catch {
          transformed = text;
        }
        consumer(transformed);
      },
    });
  }
  return orig.call(this, e);
});

let done = false;
async function loaded() {
  if (done) return;
  const tsr = window.$R?.tsr;
  if (!tsr) return;
  done = true;

  for (const o of tsr) {
    if (Object.hasOwn(o, "__SEROVAL_STREAM__")) {
      const pending = new Set();
      const track = (p) => {
        if (!p) return;
        pending.add(p);
        p.finally(() => pending.delete(p)).catch(console.error);
      };
      const oRet = o.return, oNext = o.next;
      const noop = () => {};
      let chain = Promise.resolve();
      o.next = (value) => {
        const p = handle(value);
        track(chain = chain.catch(noop).then(() => p).finally(() => oNext(value)));
      };
      o.return = () => void (async () => {
        await Promise.all(pending);
        oRet();
      })();
    } else {
      await handle(o);
    }
  }
}

window.hydrating = () => loaded().catch((e) => console.error(e));
