import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { renderHead } from "../src/head.ts";
import { routes } from "../src/routes.ts";

// Run the actual inline script without the build process's module scope.
const home = routes[0];
const head = renderHead(home, true, "/", { zh_hk: "/assets/zh_hk.js", fr_fr: "/assets/fr_fr.js" });
const script = head.match(/<script>([\s\S]*?)<\/script>/)[1];

test.beforeEach((t) => t.mock.timers.enable({ apis: ["setTimeout"] }));

function openPage(languages, saved) {
  const links = [];
  const html = { dataset: {}, style: {} };
  const document = Object.assign(new EventTarget(), {
    documentElement: html,
    title: home.title,
    head: { append: (link) => links.push(link) },
    createElement: () => ({}),
  });
  const preferences = new Map([["pumpkin_lang", saved]]);
  const localStorage = saved === undefined ? undefined : {
    getItem: (key) => preferences.get(key),
    setItem: (key, value) => preferences.set(key, value),
  };
  const window = { setTimeout, clearTimeout };
  runInNewContext(script, { document, localStorage, navigator: { languages }, window });
  return { html, document, links, preferences };
}

test("a saved preference wins before paint and preloads only its own catalog", (t) => {
  const { html, document, links, preferences } = openPage(["en-US"], "zh-Hant-HK");
  assert.equal(preferences.get("pumpkin_lang"), "zh_hk");
  assert.equal(html.dataset.initialLang, "zh_hk");
  assert.equal(html.style.visibility, "hidden");
  assert.equal(document.title, "Pumpkin");
  assert.deepEqual(links, [{ rel: "modulepreload", href: "/assets/zh_hk.js" }]);
  delete html.dataset.initialLang;
  t.mock.timers.tick(10_000);
  document.dispatchEvent(new Event("DOMContentLoaded"));
  assert.equal(html.style.visibility, "hidden", "the page is still waiting for its translation");
});

test("a stalled page module restores the static page without DOMContentLoaded", (t) => {
  const { html, document, preferences } = openPage(["en-US"], "fr_fr");
  t.mock.timers.tick(9_999);
  assert.equal(html.style.visibility, "hidden");
  t.mock.timers.tick(1);
  assert.equal(html.style.visibility, "");
  assert.equal(document.title, home.title);
  assert.equal(html.dataset.initialLang, undefined, "a late entry must hydrate the visible English page");
  assert.equal(preferences.get("pumpkin_lang"), "fr_fr");
});

test("browser preferences work without storage and a failed entry restores the page", () => {
  const { html, document } = openPage(["xx", "fr-CA", "en"]);
  assert.equal(html.dataset.initialLang, "fr_fr");
  document.dispatchEvent(new Event("DOMContentLoaded"));
  assert.equal(html.style.visibility, "");
  assert.equal(document.title, home.title);
});

test("English and unmatched preferences leave the prerendered page visible", () => {
  for (const { html, document, links } of [openPage(["zh-CN"], "en"), openPage(["xx"], "unknown")]) {
    assert.equal(html.dataset.initialLang, undefined);
    assert.equal(html.style.visibility, undefined);
    assert.equal(document.title, home.title);
    assert.deepEqual(links, []);
  }
});
