// Drives the staged web client through the T3Projects story and freezes a beat at each step into
// <out>/beats, plus 2× element shots in <out>/shots for the cards the story lifts out of the app.
// Needs serve.mjs running. Usage: drive.mjs <out-dir>
import * as NodeFS from "node:fs";
import * as NodeModule from "node:module";
import * as NodePath from "node:path";

import { findChrome } from "../../scripts/chrome.mjs";
import { saveBeat } from "../../scripts/snapshot.mjs";
import { REPO } from "../../scripts/stage-env.mjs";

const out = NodePath.resolve(process.argv[2] ?? "");
const stage = JSON.parse(NodeFS.readFileSync(NodePath.join(out, "stage.json"), "utf8"));
NodeFS.rmSync(NodePath.join(out, "beats"), { recursive: true, force: true });
NodeFS.rmSync(NodePath.join(out, "shots"), { recursive: true, force: true });
NodeFS.mkdirSync(NodePath.join(out, "shots"), { recursive: true });

// openBrowser() from stage-env.mjs at device scale 2, so lifted cards stay sharp when zoomed.
const { chromium } = NodeModule.createRequire(NodePath.join(REPO, "scripts/package.json"))(
  "playwright-core",
);
const browser = await chromium.launch({
  executablePath: findChrome(chromium),
  args: ["--no-sandbox"],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 720 },
  deviceScaleFactor: 2,
  colorScheme: "dark",
});
await context.addInitScript(() => {
  if (!localStorage.getItem("t3code:client-settings:v1")) {
    localStorage.setItem(
      "t3code:client-settings:v1",
      JSON.stringify({ environmentIdentificationMode: "none" }),
    );
  }
});
const page = await context.newPage();

// The staging home sits under the developer's own home folder; show the paths a user would see.
const scrubs = [
  [stage.workspaces, "~/code"],
  [stage.env.home, "~/.t3projects"],
].flatMap(([from, to]) => [
  [from, to],
  [encodeURIComponent(from), encodeURIComponent(to)],
]);
const scrub = () =>
  page.evaluate((pairs) => {
    const fix = (s) => pairs.reduce((acc, [from, to]) => acc.split(from).join(to), s);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (pairs.some(([from]) => n.nodeValue.includes(from))) n.nodeValue = fix(n.nodeValue);
    }
    for (const el of document.querySelectorAll("[title],[aria-label],[data-path],[href]")) {
      for (const a of ["title", "aria-label", "data-path", "href"]) {
        const v = el.getAttribute(a);
        if (v && pairs.some(([from]) => v.includes(from))) el.setAttribute(a, fix(v));
      }
    }
  }, scrubs);

const started = Date.now();
const beat = async (name) => {
  await page.mouse.move(1439, 719);
  await page.waitForTimeout(250);
  await scrub();
  await saveBeat(page, out, name);
  await page.screenshot({ path: NodePath.join(out, "shots", `${name}.png`) });
  console.log(`beat ${name} at ${((Date.now() - started) / 1000).toFixed(1)}s`);
};
const shot = async (locator, name) => {
  await scrub();
  await locator.screenshot({ path: NodePath.join(out, "shots", `el-${name}.png`) });
};
const projectRow = (name) =>
  page.locator('nav[aria-label="Project list"] li').filter({ hasText: name }).first();
const panel = () => page.locator("[data-workspace-area=panel]").first();
const countText = (text) =>
  page.evaluate(
    (t) => document.querySelector("[data-workspace-area=panel]")?.innerText.split(t).length - 1,
    text,
  );

// Worker rows by title, since the panel orders them by last update.
const shotWorkers = async (state) => {
  for (const title of ["Coupon math", "Checkout form", "Saved cards", "Checkout e2e"]) {
    const row = panel().locator("li").filter({ hasText: title }).first();
    await shot(row, `worker-${state}-${title.toLowerCase().replace(/\W+/g, "-")}`);
  }
};

const startCoordinator = async (name, brief) => {
  await projectRow(name).locator("a").click();
  const box = page.getByRole("textbox").first();
  await box.waitFor({ timeout: 60_000 });
  await box.fill(brief);
  await page.getByRole("button", { name: "Start coordination" }).click();
  await page.waitForURL((url) => url.pathname.split("/").filter(Boolean).length >= 2, {
    timeout: 60_000,
  });
};

try {
  await page.goto(stage.env.pairingUrl);
  await page.waitForURL((url) => !url.pathname.startsWith("/pair"), { timeout: 120_000 });
  await projectRow("acme-api").waitFor({ timeout: 120_000 });

  // Two projects already have their coordinators at work when the story starts.
  await startCoordinator("acme-api", "Get p95 latency on /search under 200 ms.");
  await page.waitForTimeout(1500);
  await page.goto(new URL("/", page.url()).href);
  await projectRow("acme-docs").waitFor({ timeout: 60_000 });
  await startCoordinator("acme-docs", "Write a guide for every public endpoint that lacks one.");
  await page.waitForTimeout(1500);
  await page.goto(new URL("/", page.url()).href);
  await projectRow("mugshot").waitFor({ timeout: 60_000 });
  await page.getByText("In progress").nth(1).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1200);
  await beat("home");
  for (const name of ["acme-api", "acme-docs", "acme-ios", "design-system", "mugshot"]) {
    await shot(projectRow(name), `row-${name}`);
  }
  const sideRows = page.locator("li[data-thread-item]");
  for (let i = 0; i < (await sideRows.count()); i++) await shot(sideRows.nth(i), `side-${i}`);

  await projectRow("mugshot").locator("a").click();
  const brief = page.getByRole("textbox").first();
  await brief.waitFor({ timeout: 60_000 });
  await page.waitForTimeout(600);
  await beat("setup-empty");
  await brief.click();
  await brief.pressSequentially(
    "Ship the v2 checkout: coupons before tax, a one-step form, saved cards, and an e2e test.",
    { delay: 8 },
  );
  await beat("setup-typed");
  await shot(page.locator("form").first(), "setup-form");
  await page.getByRole("button", { name: "Start coordination" }).click();

  await panel().waitFor({ timeout: 60_000 });
  // Resolved starts collapsed; open it so finished workers stay in view.
  await panel()
    .getByRole("button", { name: /Resolved/ })
    .click();
  await page.waitForTimeout(400);
  await beat("coord-start");

  await page.waitForFunction(
    () => document.querySelector("[data-workspace-area=panel]")?.innerText.includes("In progress"),
    null,
    { timeout: 60_000 },
  );
  await page.waitForTimeout(300);
  await beat("coord-delegating");
  await page.getByText("Four workers are running", { exact: false }).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(800);
  await beat("coord-delegated");
  await shotWorkers("run");
  await shot(panel(), "panel-running");
  await shot(
    page
      .locator("[data-timeline-row-id]")
      .filter({ has: page.locator('[aria-label="4 subagents"]') }),
    "subagents",
  );

  for (const done of [1, 2, 3]) {
    await page.waitForFunction(
      (n) =>
        (document.querySelector("[data-workspace-area=panel]")?.innerText.split("Run completed")
          .length ?? 1) -
          1 >=
        n,
      done,
      { timeout: 90_000 },
    );
    await page.waitForTimeout(700);
    await beat(`done-${done}`);
  }
  await page.getByText("ready for your review", { exact: false }).waitFor({ timeout: 90_000 });
  await page.waitForTimeout(1200);
  await beat("done-all");
  await shotWorkers("done");
  await shot(panel(), "panel-done");
  await shot(
    page
      .locator("[data-assistant-citation-source]")
      .filter({ hasText: "All four workers are done" })
      .last(),
    "report",
  );
  console.log(`completed chips: ${await countText("Run completed")}`);

  await page.getByRole("link", { name: "Project settings" }).click();
  await page.waitForTimeout(2500);
  await page.getByText("Coordinator", { exact: true }).first().scrollIntoViewIfNeeded();
  await page
    .getByText("Coordinator", { exact: true })
    .first()
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(600);
  await beat("settings");
} catch (error) {
  await page.screenshot({ path: NodePath.join(out, "shots", "failure.png") });
  throw error;
} finally {
  await browser.close();
}
