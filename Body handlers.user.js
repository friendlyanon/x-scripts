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

function replaceWith(object, key, supplier) {
  const orig = object[key];
  Object.defineProperty(object, key, {
    value: supplier(orig),
    writable: true,
    configurable: true,
  });
}

function utf8Length(body) {
  const { length } = body;
  let bytes = 0;
  for (let i = 0; i !== length;) {
    const cp = body.codePointAt(i);
    bytes += 1 + (cp > 0x7f) + (cp > 0x7ff) + (cp > 0xffff);
    i += 1 + (cp > 0xffff);
  }
  return bytes;
}

function withBody(res, body) {
  const { url, type, redirected } = res;
  const headers = new Headers(res.headers);
  headers.set("content-length", utf8Length(body));
  const response = new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
  return Object.defineProperties(response, {
    url: { value: url },
    type: { value: type },
    redirected: { value: redirected },
    clone: { value: () => withBody(response, body) },
  });
}

function filterFn({ 0: m }) {
  return m(this);
}

const err = console.error.bind(console);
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
      err(e);
    }
  }
  return changed ? data : null;
}

function getEndpoint(pathname) {
  const index = pathname.lastIndexOf("/");
  return index === -1 ? pathname : pathname.slice(index + 1);
}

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
      err(e);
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
const endpointKey = (o) => Object.hasOwn(o, "key") ? o.requestId + "\0" + o.key : o.requestId;
async function handle(o) {
  if (!Object.hasOwn(o, "requestId")) return false;
  const key = endpointKey(o);
  if (o.kind === 0) {
    if (hooks.bodies.some(filterFn, o.name)) endpoints.set(key, o.name);
    return false;
  }
  const endpoint = endpoints.get(key);
  if (!endpoint) return false;
  endpoints.delete(key);
  if (o.result?.kind !== 0) return false;
  const value = o.result.value;
  if (typeof value !== "string" && (typeof value !== "object" || value === null)) return false;
  const jsonSupplier = async () => typeof value === "string" ? value : JSON.stringify(value);
  const data = await process(endpoint, jsonSupplier);
  if (data === null) return false;
  o.result.value = typeof value === "string" ? JSON.stringify(data) : data;
  return true;
}

async function processStream(text) {
  if (!text) return text;
  let entries;
  try {
    entries = JSON.parse(text);
  } catch {
    return text;
  }
  if (!Array.isArray(entries)) return text;
  let changed = false;
  for (const o of entries) if (o && typeof o === "object" && await handle(o)) changed = true;
  return changed ? JSON.stringify(entries) : text;
}

function noop() {}
let streamChain = Promise.resolve();
function queueStream(text) {
  const run = streamChain.then(() => processStream(text));
  streamChain = run.catch(noop);
  return run;
}

const drained = new WeakSet();
const drainMap = new WeakMap();
replaceWith(EventTarget.prototype, "dispatchEvent", (orig) => function (e) {
  if (!e) return orig.call(this, e);
  if (e.type === "x-web:graphql-request-stream-drain" && typeof e.detail === "function") {
    const array = drainMap.get(this) ?? [];
    const consumer = e.detail;
    async function intercept(text) {
      let transformed = text;
      try {
        transformed = await queueStream(text);
      } catch {}
      consumer(transformed);
    }
    drained.add(this);
    drainMap.delete(this);
    for (const text of array) intercept(text);
    Object.defineProperty(e, "detail", { value(text) { intercept(text); } });
  } else if (e.type === "x-web:graphql-request-stream") {
    if (drained.has(this)) {
      queueStream(e.detail).then((transformed) => {
        const init = { detail: transformed, cancelable: true };
        orig.call(this, new CustomEvent("x-web:graphql-request-stream", init));
      }).catch(noop);
      return false;
    }
    const array = drainMap.get(this);
    if (array) {
      array.push(e.detail);
    } else {
      drainMap.set(this, [e.detail]);
    }
    return false;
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
      const oRet = o.return, oNext = o.next;
      let chain = Promise.resolve();
      function enqueue(fn, value) {
        chain = chain.catch(noop).then(() => handle(value)).finally(() => fn(value)).catch(err);
      }
      o.next = (value) => enqueue(oNext, value);
      o.return = (value) => {
        chain = chain.catch(noop).then(() => oRet(value)).catch(err);
      };
    } else {
      await handle(o);
    }
  }
}

window.hydrating = () => loaded().catch(err);
