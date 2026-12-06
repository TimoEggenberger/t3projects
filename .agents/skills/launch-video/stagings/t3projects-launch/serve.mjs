// One environment for the T3Projects launch video: five fictional projects, two coordinators that
// keep working in the background, and a scripted coordinator for mugshot that delegates four
// workers. Keeps running; writes what drive.mjs needs to <out>/stage.json.
// Usage: serve.mjs <out-dir>   (the home is <out>/home, outside this checkout)
import * as NodeChildProcess from "node:child_process";
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

import { cli, prepareHome, startEnvironment } from "../../scripts/stage-env.mjs";

const out = NodePath.resolve(process.argv[2] ?? "");
if (!process.argv[2]) throw new Error("usage: serve.mjs <out-dir>");
NodeFS.mkdirSync(out, { recursive: true });
const home = NodePath.join(out, "home", "macbook");
// Never a real T3 home: the server and every CLI call get this explicit fresh directory.
for (const forbidden of [".t3", ".t3projects"]) {
  if (home.includes(`${NodePath.sep}${forbidden}${NodePath.sep}userdata`)) throw new Error(home);
}

const PROJECTS = [
  {
    title: "mugshot",
    goal: "Ship the v2 checkout by Friday",
    instructions:
      "One worktree and one pull request per worker. Run the tests before you report back.",
  },
  { title: "acme-api", goal: "Keep p95 latency under 200 ms" },
  { title: "acme-docs", goal: "A guide for every public endpoint" },
  { title: "acme-ios", goal: "A TestFlight build every Monday" },
  { title: "design-system", goal: "One button component, everywhere" },
].map((project) => ({ ...project, projectId: NodeCrypto.randomUUID() }));

const title = (text, match) => ({
  match: `"title"[\\s\\S]*${match}`,
  json: { title: text, needsRefinement: false },
});
const branch = (name, match) => ({ match: `"branch"[\\s\\S]*${match}`, json: { branch: name } });

const WORKERS = [
  {
    title: "Coupon math",
    branch: "fix/coupon-before-tax",
    task: "Apply the coupon to the subtotal before tax in src/checkout/applyCoupon.ts, then run checkout.spec.ts and report the result.",
    match: "coupon to the subtotal",
    steps: [
      { think: "The discount is taken from the taxed total. It should come off the subtotal." },
      { text: "Moving the coupon before tax in `applyCoupon`." },
      {
        write: "src/checkout/applyCoupon.ts",
        content:
          "export function applyCoupon(subtotal: number, percent: number, taxRate: number) {\n  const discounted = subtotal * (1 - percent / 100);\n  return Math.round(discounted * (1 + taxRate) * 100) / 100;\n}\n",
      },
      {
        bash: "pnpm test checkout.spec.ts",
        output: "  ✓ applies a 10% coupon before tax\n  ✓ rounds to cents\n\n  2 passed (1.4s)",
        ms: 5000,
      },
      { text: "Done: the coupon comes off the subtotal, and `checkout.spec.ts` passes (2/2)." },
    ],
  },
  {
    title: "Checkout form",
    branch: "feat/checkout-form-v2",
    task: "Rebuild the checkout form as one step with inline validation in src/checkout/CheckoutForm.tsx. Keep the existing field names.",
    match: "checkout form as one step",
    steps: [
      { text: "Merging the address and payment steps into one form with inline errors." },
      {
        write: "src/checkout/CheckoutForm.tsx",
        content:
          'export function CheckoutForm() {\n  return <form aria-label="Checkout">{/* address, card, review */}</form>;\n}\n',
      },
      {
        bash: "pnpm test CheckoutForm",
        output:
          "  ✓ shows inline errors\n  ✓ submits once\n  ✓ keeps field names\n\n  3 passed (2.2s)",
        ms: 9000,
      },
      { text: "Done: one-step form with inline validation. 3 tests pass." },
    ],
  },
  {
    title: "Saved cards",
    branch: "feat/saved-cards",
    task: "Let signed-in customers pick a saved card at checkout. Read the cards from GET /api/cards.",
    match: "pick a saved card",
    steps: [
      { text: "Adding a saved-card picker backed by `GET /api/cards`." },
      {
        write: "src/checkout/SavedCards.tsx",
        content:
          "export function SavedCards({ cards }: { cards: { id: string; last4: string }[] }) {\n  return null;\n}\n",
      },
      {
        bash: "pnpm test SavedCards",
        output: "  ✓ lists saved cards\n  ✓ falls back to a new card\n\n  2 passed (1.8s)",
        ms: 13000,
      },
      { text: "Done: signed-in customers can pick a saved card. 2 tests pass." },
    ],
  },
  {
    title: "Checkout e2e",
    branch: "test/checkout-e2e",
    task: "Write an end-to-end spec that buys a mug with a coupon and a saved card, and run it.",
    match: "end-to-end spec that buys a mug",
    steps: [
      { text: "Writing an end-to-end spec for the whole purchase." },
      {
        write: "e2e/checkout.e2e.ts",
        content: "test('buys a mug with a coupon', async () => {});\n",
      },
      {
        bash: "pnpm test:e2e checkout.e2e.ts",
        output: "  ✓ buys a mug with a coupon and a saved card (4.1s)\n\n  1 passed (6.3s)",
        ms: 17000,
      },
      { text: "Done: the purchase spec passes end to end." },
    ],
  },
];

// A finished worker wakes the coordinator with "Delegated task … (<title>) in child thread …".
const wake = (worker, text) => ({ match: `\\(${worker}\\) in child thread`, steps: [{ text }] });

const claude = [
  // Wake-ups first: their prompt names only task ids. Workers before the coordinator, so a
  // worker prompt that quotes the project goal can never replay the delegation.
  wake("Coupon math", "**Coupon math** checks out: the coupon comes off the subtotal."),
  wake("Checkout form", "**Checkout form** checks out: one step, inline errors."),
  wake("Saved cards", "**Saved cards** checks out: the picker reads `GET /api/cards`."),
  wake(
    "Checkout e2e",
    "All four workers are done and verified:\n\n- **Coupon math** · `fix/coupon-before-tax` · 2 tests pass\n- **Checkout form** · `feat/checkout-form-v2` · 3 tests pass\n- **Saved cards** · `feat/saved-cards` · 2 tests pass\n- **Checkout e2e** · `test/checkout-e2e` · buys a mug end to end\n\nThe v2 checkout is ready for your review.",
  ),
  ...WORKERS.map((worker) => ({ match: worker.match, steps: worker.steps })),
  {
    // Only the typed request has "v2 checkout:"; the goal every thread gets does not.
    match: "v2 checkout:",
    steps: [
      {
        think:
          "Four independent pieces: coupon math, the form, saved cards, and an end-to-end spec. Each can run in its own worktree.",
      },
      { text: "I'll split this into four workers, each in its own worktree." },
      ...WORKERS.map((worker) => ({
        tool: "delegate_task",
        input: { title: worker.title, task: worker.task, isolation: "worktree" },
      })),
      {
        text: "Four workers are running. I'll check each result before I mark it ready.",
      },
    ],
  },
  {
    match: "p95",
    steps: [
      { text: "Profiling `/search` first." },
      { bash: "pnpm bench search", output: "p95 312 ms", ms: 1_800_000 },
    ],
  },
  {
    match: "guide for every",
    steps: [
      { text: "Listing public endpoints without a guide." },
      { bash: "pnpm docs:missing", output: "14 endpoints", ms: 1_800_000 },
    ],
  },
  ...WORKERS.map((worker) => title(worker.title, worker.match)),
  title("Ship v2 checkout", "v2 checkout:"),
  title("Cut p95 latency", "p95"),
  title("Endpoint guides", "guide for every"),
  ...WORKERS.map((worker) => branch(worker.branch, worker.match)),
  { match: '"branch"', json: { branch: "feat/checkout" } },
  { match: '"title"', json: { title: "Checkout", needsRefinement: false } },
];

prepareHome(home, {
  label: "MacBook Pro",
  machine: "laptop",
  claude,
});

const env = await startEnvironment(home, { web: true });
console.log(`MacBook Pro: ${env.environmentId} web ${env.webOrigin}`);

// createProject from stage-env.mjs, plus each project's goal (the home list shows it).
const bearer = cli(home, ["auth", "session", "issue", "--token-only", "--label", "staging"]).trim();
for (const project of PROJECTS) {
  const workspace = NodePath.join(home, "workspaces", project.title);
  NodeFS.mkdirSync(NodePath.join(workspace, "src/checkout"), { recursive: true });
  NodeFS.writeFileSync(NodePath.join(workspace, "README.md"), `# ${project.title}\n`);
  NodeFS.writeFileSync(
    NodePath.join(workspace, "src/checkout/applyCoupon.ts"),
    "export function applyCoupon(total: number, percent: number) {\n  return total * (1 - percent / 100);\n}\n",
  );
  const git = (...args) => NodeChildProcess.execFileSync("git", args, { cwd: workspace });
  git("init", "--quiet", "--initial-branch=main");
  git("config", "user.name", "Dana Reyes");
  git("config", "user.email", "dana@example.com");
  git("add", "--all");
  git("commit", "--quiet", "-m", "Initial commit");
  const response = await fetch(`${env.origin}/api/projects/mutate`, {
    method: "POST",
    headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
    body: JSON.stringify({
      type: "project.create",
      commandId: NodeCrypto.randomUUID(),
      projectId: project.projectId,
      title: project.title,
      workspaceRoot: workspace,
    }),
  });
  if (!response.ok) throw new Error(`project.create: ${response.status} ${await response.text()}`);
  const update = await fetch(`${env.origin}/api/projects/mutate`, {
    method: "POST",
    headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
    body: JSON.stringify({
      type: "project.update",
      commandId: NodeCrypto.randomUUID(),
      projectId: project.projectId,
      goal: project.goal,
      ...(project.instructions ? { instructions: project.instructions } : {}),
    }),
  });
  if (!update.ok) throw new Error(`project.update: ${update.status} ${await update.text()}`);
}

NodeFS.writeFileSync(
  NodePath.join(out, "stage.json"),
  JSON.stringify(
    { env, projects: PROJECTS, workspaces: NodePath.join(home, "workspaces") },
    null,
    2,
  ),
);
console.log(`ready: ${NodePath.join(out, "stage.json")}`);
await new Promise(() => {});
