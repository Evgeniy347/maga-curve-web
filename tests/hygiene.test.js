import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SITE = fileURLToPath(new URL("../site/", import.meta.url));
const FORMS = ["montgomery", "weierstrass"];
const OPERATIONS = ["add", "mul", "reals-add", "reals-mul"];
const TOOL_PAGES = FORMS.flatMap((form) => OPERATIONS.map((op) => `${form}-${op}.html`));
const PAGES = ["index.html", ...TOOL_PAGES];
const FIELD_PAGES = FORMS.map((form) => `${form}-add.html`);
const read = (page) => readFileSync(join(SITE, page), "utf8");

function filesUnder(dir, extension) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return filesUnder(path, extension);
    return entry.name.endsWith(extension) ? [path] : [];
  });
}

function stripStrings(source) {
  return source.replace(/`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
}

function scriptsOf(html) {
  return [...html.matchAll(/<script([^>]*)src="([^"]+)"/g)].map(([, attributes, src]) => ({ src, module: /type="module"/.test(attributes) }));
}

test("site sources carry no comments: explanations live in tests and docs/", () => {
  const offenders = filesUnder(join(SITE, "js"), ".js").filter((file) => {
    const code = stripStrings(readFileSync(file, "utf8"));
    return /(^|[^:\\])\/\/|\/\*/.test(code);
  });
  assert.deepEqual(offenders, [], `comments found in ${offenders.join(", ")}; see docs/код-и-тесты.md`);
});

test("every page loads only modules that exist", () => {
  for (const page of PAGES) {
    for (const { src } of scriptsOf(read(page)).filter((script) => !script.src.startsWith("/core/"))) {
      assert.doesNotThrow(
        () => readFileSync(join(SITE, src)),
        `${page} references ${src}, which is missing from site/: the page would render without its controller`,
      );
    }
  }
});

test("every page in site/ is listed, so the checks below cover all of them", () => {
  assert.deepEqual(
    filesUnder(SITE, ".html").map((file) => file.slice(SITE.length).replaceAll("\\", "/")).sort(), [...PAGES].sort(),
    "a new page must be added to PAGES to get the navigation, language and GitHub checks",
  );
});

test("finite-field pages have the inputs and slots the addition controller reads", () => {
  for (const page of FIELD_PAGES) {
    const html = read(page);
    for (const name of ["a", "b", "p", "px", "py", "qx", "qy", "rx", "ry"]) {
      assert.match(html, new RegExp(`name="${name}"`), `${page} lacks input name="${name}" required by AdditionPage`);
    }
    for (const cls of ["curve-equation", "field-order", "curve-order", "curve-singular-warning", "composite-warning", "steps-list"]) {
      assert.match(html, new RegExp(`class="[^"]*\\b${cls}\\b`), `${page} lacks .${cls}, AdditionPage.render writes into it`);
    }
  }
});

test("real-field pages have the inputs their controllers read", () => {
  const required = Object.fromEntries(FORMS.flatMap((form) => [[`${form}-reals-add.html`, ["a", "b", "px", "py", "qx", "qy", "rx", "ry"]], [`${form}-reals-mul.html`, ["a", "b", "n", "px", "py", "qx", "qy"]], [`${form}-mul.html`, ["a", "b", "p", "n", "px", "py", "qx", "qy"]]]));
  for (const [page, names] of Object.entries(required)) {
    const html = read(page);
    for (const name of names) {
      assert.match(html, new RegExp(`name="${name}"`), `${page} lacks input name="${name}" required by its RealPage controller`);
    }
    assert.match(html, /class="[^"]*\bcurve-singular-warning\b/, `${page} lacks the singular-curve warning`);
  }
});

test("library modules load outside the browser; only page entry points touch the DOM at top level", async () => {
  const entries = new Set(PAGES.flatMap((page) => scriptsOf(read(page)).filter((s) => s.module).map((s) => s.src.replace(/^js\//, ""))));
  for (const file of filesUnder(join(SITE, "js"), ".js")) {
    const name = file.slice(join(SITE, "js").length + 1);
    if (entries.has(name)) continue;
    await assert.doesNotReject(import(pathToFileURL(file).href), `${file} fails to load: syntax error or top-level DOM access`);
  }
});

test("every page links to the project repository on GitHub", () => {
  for (const page of PAGES) {
    assert.match(read(page), /href="https:\/\/github\.com\/Evgeniy347\/maga-curve-web"/, `${page} must link to the source on GitHub`);
  }
});

test("the word «игрушечная» is gone from every page: the thesis curve is not called a toy", () => {
  for (const page of PAGES) {
    assert.doesNotMatch(read(page), /грушечн/i, `${page} still calls the thesis curve «игрушечная»`);
  }
});

test("every page follows the gateway contract: core CSS/JS in <head>, no own header, footer or theme switch", () => {
  for (const page of PAGES) {
    const html = read(page);
    const head = html.slice(0, html.indexOf("</head>"));
    assert.match(html, /<html lang="ru">/, `${page}: the site is Russian-only`);
    assert.match(html, /name="viewport"/, `${page}: without a viewport meta phones render the desktop layout at ~0.5 scale`);
    assert.match(head, /<link rel="stylesheet" href="\/core\/gateway\.css">/, `${page}: PUBLISHING.md §3 — a page without /core/gateway.css is not published`);
    assert.match(head, /<script src="\/core\/gateway\.js"><\/script>/, `${page}: /core/gateway.js without defer/async, or the theme flickers`);
    assert.ok(head.indexOf("/core/gateway.css") < head.indexOf("css/site.css"), `${page}: our styles load after the core so they can build on its tokens`);
    assert.match(html, /<body>\n<main id="main" class="gw-wrap"[ >]/, `${page}: content lives in main#main.gw-wrap right after <body>, where the server injects its header`);
    assert.doesNotMatch(html, /<header|<footer|data-theme-toggle|fonts\.googleapis/, `${page}: header, footer, theme switch and fonts come from the gateway core`);
    for (const [, href] of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
      assert.match(href, /^\/(core\/.*)?$/, `${page}: absolute link ${href} — only /core/… and / are allowed (PUBLISHING.md §3.4)`);
    }
  }
});

test("tab rows: forms (with Обзор) on every page, operations of the current form on tool pages", () => {
  const rowOf = (html, name) => html.match(new RegExp(`<nav class="gw-tabs ${name}"[\\s\\S]*?<\\/nav>`))?.[0];
  const formRow = (html) => rowOf(html, "form-tabs").replace(/ aria-current="(true|page)"/g, "").replace(/-(add|mul|reals-add|reals-mul)\.html/g, "-OP.html");
  const reference = formRow(read("index.html"));
  assert.match(reference, /<a class="gw-tab" href="index\.html">Обзор<\/a>/, "the first form tab is the overview");
  for (const form of FORMS) assert.match(reference, new RegExp(`href="${form}-OP\\.html"`), `the landing page offers the ${form} form`);
  assert.equal(rowOf(read("index.html"), "op-tabs"), undefined, "the overview has no operation row");
  for (const page of PAGES) {
    const html = read(page);
    assert.equal(formRow(html), reference, `${page}: form tabs differ from index.html`);
    assert.doesNotMatch(html, /corbellini\.name\/ecc\/interactive\/(reals|modk-mul)/, `${page}: the menu leads to our own pages, not Corbellini's`);
  }
  for (const form of FORMS) {
    for (const op of OPERATIONS) {
      const page = `${form}-${op}.html`;
      const html = read(page);
      assert.match(html, new RegExp(`<main id="main" class="gw-wrap" data-form="${form}" data-op="${op}">`), `${page}: app.js picks the controller from data-form/data-op`);
      assert.match(html, new RegExp(`class="gw-tab" href="${form}-${op}\\.html" aria-current="true"`), `${page}: its form tab is current`);
      for (const other of FORMS.filter((f) => f !== form)) {
        assert.match(html, new RegExp(`class="gw-tab" href="${other}-${op}\\.html">`), `${page}: switching the form keeps the operation`);
      }
      const opTabs = rowOf(html, "op-tabs");
      const expectedTabs = OPERATIONS.map(o => `${form}-${o}.html`);
      if (form === "montgomery") {
        expectedTabs.splice(2, 0, "montgomery-mul.html?method=x");
        expectedTabs.push("montgomery-reals-mul.html?method=x");
        for (const field of ["𝔽<sub>p</sub>", "ℝ"]) {
          for (const label of ["Сложение", "Бинарный метод", "Лестница"]) {
            assert.ok(opTabs.includes(label + " · " + field), page + ": " + label + " доступно над " + field);
          }
        }
        assert.doesNotMatch(html, /class="plot-toolbar methods"|>Метод<\/span>/, "оба метода доступны в строке операций");
      }
      assert.deepEqual([...opTabs.matchAll(/href="([^"]+)"/g)].map(([, href]) => href), expectedTabs, `${page}: operation tabs of the current form`);
      assert.match(opTabs, new RegExp(`href="${page}" aria-current="page"`), `${page}: its operation tab is current`);
    }
  }
});

test("the gateway guard passes every page of the site", async () => {
  const { checkSite } = await import("../scripts/guard.mjs");
  assert.deepEqual(checkSite(), [], "scripts/guard.mjs: breadcrumbs → section title → tabs → content (PUBLISHING.md §3)");
});

test("the guard rejects the layouts that went wrong before", async () => {
  const { checkPage } = await import("../scripts/guard.mjs");
  const good = read("montgomery-add.html");
  const crumbs = good.match(/    <nav class="gw-crumbs"[\s\S]*?<\/nav>\n/)[0];
  const tabs = good.match(/  <nav class="gw-tabs form-tabs"[\s\S]*?<\/nav>\n/)[0];
  const tabsAboveHead = good.replace(tabs, "").replace('  <section class="gw-page-head">', `${tabs}  <section class="gw-page-head">`);
  assert.match(checkPage("x", tabsAboveHead).join(), /first element of main must be section\.gw-page-head/, "tabs above the section head (our first two-level layout)");
  const crumbsBelowTitle = good.replace(crumbs, "").replace("    <h1>", `${crumbs}    <h1>`);
  assert.match(checkPage("x", crumbsBelowTitle).join(), /nothing above the crumbs/, "anything above the crumbs inside the head");
  const tabsAfterContent = good.replace(tabs, "").replace('  <div class="tool">', `${tabs}  <div class="tool">`);
  assert.match(checkPage("x", tabsAfterContent).join(), /tabs must come right after gw-page-head/, "tabs below the content heading");
  assert.match(checkPage("x", good.replace('<li><a href="/">Новости</a></li>', '<li><a href="/">Все страницы</a></li>')).join(), /first crumb/, "the first crumb is «Новости»");
  assert.match(checkPage("x", good.replaceAll("gw-chip", "chip")).join(), /gw-chip/, "examples use the core chip");
  assert.match(checkPage("x", good.replace('href="montgomery-add.html" aria-current="page">', 'href="montgomery-add.html">')).join(), /exactly one current tab/, "every tab row marks the open tab");
});

test("site/ is exactly what the page generator produces", async () => {
  const { buildPages } = await import("../scripts/build-pages.mjs");
  for (const [file, html] of Object.entries(buildPages())) {
    assert.equal(read(file), html, `${file} differs from scripts/build-pages.mjs: edit the generator and run npm run build`);
  }
});

test("no line repeats the active form tab: only the equation is shown above the tool heading", () => {
  for (const page of TOOL_PAGES) {
    assert.doesNotMatch(read(page), /<p class="gw-eyebrow">Форма|<p class="tool-form[^"]*">Форма/, `${page}: the active form tab already names the form`);
  }
});

test("the site title covers both fields: no «над 𝔽p» on level 1", () => {
  assert.match(read("index.html"), /<h1>Точки эллиптических кривых<\/h1>/, "the site also has pages over ℝ");
  for (const page of TOOL_PAGES) {
    assert.match(read(page), /<li><a href="index\.html">Точки эллиптических кривых<\/a><\/li>/, `${page}: crumbs name the site`);
  }
});

test("our stylesheet builds on the gateway tokens instead of redefining them", () => {
  const css = readFileSync(join(SITE, "css", "site.css"), "utf8");
  const ownTokens = [...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map(([, name]) => name);
  const coreTokens = ["--bg", "--surface", "--surface-2", "--text", "--muted", "--faint", "--border", "--border-strong", "--accent", "--accent-soft", "--blue", "--violet", "--red", "--warn", "--ok", "--shadow", "--radius", "--sans", "--serif", "--mono"];
  for (const token of coreTokens) {
    assert.ok(!ownTokens.includes(token), `site.css redefines core token ${token}: light/dark theme of the gateway would break`);
  }
  assert.doesNotMatch(css, /(^|\n|,)\s*\.gw-[a-z-]+[^{]*\{/, "own rules must not define gw- classes (PUBLISHING.md §3.5)");
  assert.doesNotMatch(css, /(^|\n)(body|html|\*,\*::before)[^{]*\{/, "global resets belong to the core stylesheet");
});

test("page.json is a valid gateway manifest with exactly the allowed fields", () => {
  const manifest = JSON.parse(readFileSync(join(SITE, "page.json"), "utf8"));
  const allowed = ["title", "description", "visibility", "created", "tags"];
  assert.deepEqual(Object.keys(manifest).filter((key) => !allowed.includes(key)), [], "an unknown field makes the page invisible (PUBLISHING.md §2)");
  assert.ok(manifest.title.length > 0 && manifest.title.length <= 200, "title: non-empty, ≤ 200 chars");
  assert.ok(manifest.description.length <= 1000, "description ≤ 1000 chars");
  assert.equal(manifest.visibility, "public", "the thesis tool is public, as it was on port 8083");
  assert.match(manifest.created, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/, "created: date, time and offset of the real first publication (PUBLISHING.md §2), never changed afterwards");
  assert.ok(manifest.tags.length <= 12 && manifest.tags.every((tag) => tag.length <= 40), "≤ 12 tags of ≤ 40 chars");
});

test("the landing page has no call-to-action buttons and no «без регистрации» line", () => {
  assert.match(read("index.html"), /class="card form-card"[\s\S]*class="card form-card"/, "two form cards, each listing its four tools");
  const html = read("index.html");
  assert.doesNotMatch(html, /class="actions"|btn-primary/, "hero buttons were removed: the tool cards below are the entry points");
  assert.doesNotMatch(html, /регистрац/i, "«без регистрации и установки» reads like an ad, not an academic page");
  assert.doesNotMatch(html, /О кривой диссертации/, "the «О кривой диссертации» block was removed");
});
