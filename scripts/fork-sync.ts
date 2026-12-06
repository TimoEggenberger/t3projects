#!/usr/bin/env node
// @effect-diagnostics nodeBuiltinImport:off globalConsole:off - A maintainer script; synchronous Node APIs keep it small.
// Merges T3 Code into this fork. Client copy says "T3Projects" where upstream says "T3 Code"; the
// server, agent instructions and tool text keep upstream's wording, so only client copy conflicts.
//
//   vp run fork:sync rebrand        rename "T3 Code" in client copy
//   vp run fork:sync merge <ref>    merge <ref>, resolve what rebranding alone conflicts on,
//                                   regenerate the GT catalogs, and commit when nothing is left
//   vp run fork:sync finish         the same, after resolving the remaining conflicts by hand
//   vp run fork:sync catalogs       regenerate the GT catalogs, keeping translations of renamed copy
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

const UPSTREAM_NAME = "T3 Code";
const FORK_NAME = "T3Projects";

const SCOPE = [
  "apps/web/src",
  "apps/web/index.html",
  "apps/web/public/manifest.webmanifest",
  "apps/web/vite.config.ts",
  "apps/mobile/src",
  "apps/mobile/modules",
  "apps/mobile/app.config.ts",
  "apps/desktop/src",
  "apps/desktop/gnome-extension",
  "apps/desktop/resources",
  "apps/desktop/scripts",
  "packages/client-runtime/src",
  "packages/contracts/src/browserImport.ts",
  "packages/source-control-github/src/shared/definition.ts",
];
// `*Copy.ts` modules in packages/shared hold copy only clients import.
const SHARED_CLIENT_COPY = /^packages\/shared\/src\/[^/]+Copy\.ts$/;
const CATALOG = /^apps\/(web|mobile|desktop)\/src\/i18n\/translations\/([^/]+)\.json$/;
const TEXT_FILE = /\.(?:[cm]?[jt]sx?|json|xml|css|html|nsh|svg|swift|kt|webmanifest)$/;
// Comments keep upstream's wording: they never ship, and unchanged lines merge cleanly. Lines
// about the fork itself, such as "an unofficial fork of T3 Code", keep the name on purpose.
const KEEP_LINE = /^\s*(?:\/\/|\/\*|\*|<!--|\{\/\*)|fork of|unofficial|\bupstream\b|T3 Tools/i;

const CONFLICT_MARKER = /^(?:<{7}|>{7}) /m;

// The fork writes these itself; upstream's changes to them do not apply.
const FORK_OWNED = new Set(["README.md"]);

// Same command as scripts/i18n-check.ts, without --check.
const GENERATE: Record<string, readonly [string, ...string[]]> = Object.fromEntries(
  ["apps/web", "apps/mobile", "apps/desktop"].map((app) => [
    app,
    [process.execPath, "node_modules/gt/bin/main.js", "generate"],
  ]),
);

const root = NodePath.resolve(import.meta.dirname, "..");
const git = (...args: string[]) =>
  NodeChildProcess.execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 1 << 30,
  });
const gitStatus = (...args: string[]) =>
  NodeChildProcess.spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 30 });
const lines = (text: string) => text.split("\n").filter((line) => line !== "");
const read = (file: string) => NodeFS.readFileSync(NodePath.join(root, file), "utf8");
const write = (file: string, text: string) => NodeFS.writeFileSync(NodePath.join(root, file), text);

const inScope = (file: string) =>
  TEXT_FILE.test(file) &&
  !CATALOG.test(file) &&
  (SHARED_CLIENT_COPY.test(file) ||
    SCOPE.some((entry) => file === entry || file.startsWith(`${entry}/`)));

// Links carry the name URL-encoded.
const UPSTREAM_SPELLINGS = [UPSTREAM_NAME, "T3%20Code", "T3+Code"];
const renameLines = (text: string, from: ReadonlyArray<string>, to: string) =>
  text
    .split("\n")
    .map((line) =>
      KEEP_LINE.test(line) ? line : from.reduce((out, name) => out.replaceAll(name, to), line),
    )
    .join("\n");
const rebrandText = (text: string) => renameLines(text, UPSTREAM_SPELLINGS, FORK_NAME);
const unbrandText = (text: string) => renameLines(text, [FORK_NAME], UPSTREAM_NAME);

// The longer name can push a line past the print width, which CI's format check rejects.
function vp(...args: string[]) {
  const local = NodePath.join(root, "node_modules/.bin/vp");
  const command = NodeFS.existsSync(local) ? local : "vp";
  return NodeChildProcess.spawnSync(command, args, { cwd: root, stdio: "inherit" });
}

function format(files: ReadonlyArray<string>) {
  const formattable = files.filter((file) => /\.(?:[cm]?[jt]sx?|json|css)$/.test(file));
  if (formattable.length > 0) vp("fmt", ...formattable);
}

function rebrand(): string[] {
  const changed: string[] = [];
  for (const file of lines(git("ls-files", "--deduplicate")).filter(inScope)) {
    if (!NodeFS.existsSync(NodePath.join(root, file))) continue;
    const text = read(file);
    // Rebranding a conflicted file would hide its conflict once staged.
    if (CONFLICT_MARKER.test(text)) continue;
    const branded = rebrandText(text);
    if (branded === text) continue;
    write(file, branded);
    changed.push(file);
  }
  format(changed);
  return changed;
}

type Catalog = Record<string, unknown>;
type Catalogs = Map<string, Catalog>;

function readCatalogs(ref: string): Catalogs {
  const catalogs: Catalogs = new Map();
  for (const file of lines(git("ls-tree", "-r", "--name-only", ref)).filter((f) => CATALOG.test(f)))
    catalogs.set(file, JSON.parse(git("show", `${ref}:${file}`)));
  return catalogs;
}

const sourceCatalogOf = (file: string) =>
  file.replace(CATALOG, "apps/$1/src/i18n/translations/en.json");

// gt splits JSX text where the formatter wraps it, so entries compare by their words.
const normalized = (value: unknown): string => {
  if (typeof value === "string") return value.replace(/\s+/g, " ");
  if (Array.isArray(value)) return value.map(normalized).join("").replace(/\s+/g, " ").trim();
  if (value === null || typeof value !== "object") return String(value);
  const fields = Object.entries(value).map(([key, field]) => [key, normalized(field)]);
  return `\u0000${JSON.stringify(Object.fromEntries(fields))}\u0000`;
};

const keysByEnglish = new Map<Catalog, Map<string, string>>();
function keyFor(source: Catalog, english: string) {
  let index = keysByEnglish.get(source);
  if (index === undefined) {
    index = new Map(Object.entries(source).map(([key, text]) => [normalized(text), key]));
    keysByEnglish.set(source, index);
  }
  return index.get(english);
}

// Finds the translation an older catalog keyed under the same English, before or after rebranding.
function findTranslation(english: unknown, file: string, sources: ReadonlyArray<Catalogs>) {
  const text = normalized(english);
  const rebranded = text.includes(FORK_NAME);
  const wanted = rebranded ? [text, text.replaceAll(FORK_NAME, UPSTREAM_NAME)] : [text];
  for (const catalogs of sources) {
    const source = catalogs.get(sourceCatalogOf(file));
    const target = catalogs.get(file);
    if (source === undefined || target === undefined) continue;
    for (const candidate of wanted) {
      const key = keyFor(source, candidate);
      if (key === undefined || !Object.hasOwn(target, key)) continue;
      const translation = JSON.stringify(target[key]);
      // An untranslated entry holds the English; a later source may have the translation.
      if (translation === JSON.stringify(source[key])) continue;
      return JSON.parse(rebranded ? translation.replaceAll(UPSTREAM_NAME, FORK_NAME) : translation);
    }
  }
  return undefined;
}

// `gt generate` gives every new key its English text. Keys still in English that the fork or
// upstream already translated, possibly under the other product name, get that translation back.
function regenerateCatalogs(previous: ReadonlyArray<Catalogs>) {
  const before = new Map(
    lines(git("ls-files", "--deduplicate"))
      .filter((file) => CATALOG.test(file))
      .map((file) => [file, JSON.parse(read(file)) as Catalog]),
  );
  for (const [app, [command, ...args]] of Object.entries(GENERATE)) {
    const result = NodeChildProcess.spawnSync(command, args, {
      cwd: NodePath.join(root, app),
      stdio: "inherit",
    });
    if (result.status !== 0) throw new Error(`Regenerating the ${app} catalogs failed.`);
  }
  for (const [file, catalog] of before) {
    const match = CATALOG.exec(file);
    if (match === null || match[2] === "en" || !NodeFS.existsSync(NodePath.join(root, file)))
      continue;
    const generated: Catalog = JSON.parse(read(file));
    const english: Catalog = JSON.parse(read(sourceCatalogOf(file)));
    let restored = 0;
    for (const key of Object.keys(generated)) {
      const translated =
        Object.hasOwn(catalog, key) &&
        JSON.stringify(catalog[key]) !== JSON.stringify(english[key]);
      if (translated) continue;
      const translation = findTranslation(english[key], file, previous);
      if (translation === undefined) continue;
      generated[key] = translation;
      restored += 1;
    }
    if (restored > 0) write(file, `${JSON.stringify(generated, null, 2)}\n`);
  }
  format([...before.keys()]);
}

const unmerged = () => lines(git("diff", "--name-only", "--diff-filter=U"));

function mergeRebranded(file: string): boolean {
  const stage = (n: number) => gitStatus("show", `:${n}:${file}`);
  const [base, ours, theirs] = [stage(1), stage(2), stage(3)];
  if (base.status !== 0 || ours.status !== 0 || theirs.status !== 0) return false;
  const dir = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "fork-sync-"));
  try {
    const paths = ["ours", "base", "theirs"].map((name) => NodePath.join(dir, name));
    const [oursPath = "", basePath = "", theirsPath = ""] = paths;
    NodeFS.writeFileSync(oursPath, unbrandText(ours.stdout));
    NodeFS.writeFileSync(basePath, base.stdout);
    NodeFS.writeFileSync(theirsPath, theirs.stdout);
    const merged = gitStatus("merge-file", "-p", oursPath, basePath, theirsPath);
    if (merged.status !== 0) return false;
    write(file, rebrandText(merged.stdout));
    git("add", "--", file);
    return true;
  } finally {
    NodeFS.rmSync(dir, { recursive: true, force: true });
  }
}

// The fork's own tools add a fixed number of bytes to upstream's measured agent context, so the
// merge keeps that difference on top of upstream's new values instead of taking either side.
const BUDGET = "apps/server/src/provider/agentContextBudget.json";

function mergeBudget(base: string, ref: string) {
  const at = (rev: string): Record<string, number> | undefined =>
    gitStatus("cat-file", "-e", `${rev}:${BUDGET}`).status === 0
      ? JSON.parse(git("show", `${rev}:${BUDGET}`))
      : undefined;
  const [atBase, ours, theirs] = [at(base), at("HEAD"), at(ref)];
  if (atBase === undefined || ours === undefined || theirs === undefined) return;
  const merged = Object.fromEntries(
    Object.entries(theirs).map(([key, value]) => {
      const forkDelta = (ours[key] ?? 0) - (atBase[key] ?? ours[key] ?? 0);
      return [key, value + forkDelta];
    }),
  );
  write(BUDGET, `${JSON.stringify(merged, null, 2)}\n`);
  git("add", "--", BUDGET);
}

function merge(ref: string) {
  if (gitStatus("merge-base", "--is-ancestor", ref, "HEAD").status === 0) {
    console.log(`Already up to date with ${ref}.`);
    return;
  }
  const base = git("merge-base", "HEAD", ref).trim();
  const ours = new Set(lines(git("ls-tree", "-r", "--name-only", "HEAD")));
  const atBase = new Set(lines(git("ls-tree", "-r", "--name-only", base)));
  const dirsOf = (files: Iterable<string>) => {
    const dirs = new Set<string>();
    for (const file of files)
      for (let dir = NodePath.posix.dirname(file); dir !== "."; dir = NodePath.posix.dirname(dir))
        dirs.add(dir);
    return dirs;
  };
  const ourDirs = dirsOf(ours);
  const removedDirs = [...dirsOf(atBase)].filter((dir) => !ourDirs.has(dir));
  gitStatus("merge", "--no-ff", "--no-commit", "--no-edit", ref);

  // The fork deleted these, runs only its own workflows, and dropped folders such as the website.
  for (const file of lines(git("ls-files", "--deduplicate"))) {
    if (ours.has(file)) continue;
    const dropped =
      atBase.has(file) ||
      file.startsWith(".github/workflows/") ||
      removedDirs.some((dir) => file.startsWith(`${dir}/`));
    if (dropped) git("rm", "-q", "-f", "--", file);
  }

  mergeBudget(base, ref);

  for (const file of unmerged()) {
    if (file === "pnpm-lock.yaml") {
      // Re-derived in finish(), without the workspaces the fork removed.
      git("checkout", "--theirs", "--", file);
      git("add", "--", file);
    } else if (FORK_OWNED.has(file)) {
      git("checkout", "--ours", "--", file);
      git("add", "--", file);
    } else if (CATALOG.test(file)) {
      git("checkout", "--theirs", "--", file);
      git("add", "--", file);
    } else if (inScope(file)) {
      mergeRebranded(file);
    }
  }

  finish(ref);
}

// Rebrands what the merge brought in, regenerates the catalogs and commits the merge.
function finish(ref = "MERGE_HEAD") {
  const rebranded = rebrand();
  if (rebranded.length > 0) git("add", "--", ...rebranded);
  const marked = lines(git("diff", "--cached", "--name-only")).filter(
    (file) =>
      NodeFS.statSync(NodePath.join(root, file), { throwIfNoEntry: false })?.isFile() === true &&
      CONFLICT_MARKER.test(read(file)),
  );
  const left = [...new Set([...unmerged(), ...marked])];
  if (left.length > 0) {
    console.log(`Resolve these by hand, then run \`vp run fork:sync finish\`:\n${left.join("\n")}`);
    process.exit(1);
  }
  if (vp("install", "--lockfile-only").status !== 0)
    throw new Error("Updating the lockfile failed.");
  git("add", "--", "pnpm-lock.yaml");
  regenerateCatalogs([readCatalogs("HEAD"), readCatalogs("MERGE_HEAD")]);
  git("add", "-A", "--", "apps/web/src/i18n", "apps/mobile/src/i18n", "apps/desktop/src/i18n");
  git("commit", "--no-edit");
  console.log(`Merged ${ref}.`);
}

const [command, ref] = process.argv.slice(2);
if (command === "rebrand") {
  const changed = rebrand();
  console.log(changed.length === 0 ? "Nothing to rebrand." : changed.join("\n"));
} else if (command === "merge" && ref !== undefined) {
  merge(ref);
} else if (command === "finish") {
  finish();
} else if (command === "catalogs") {
  regenerateCatalogs([readCatalogs("HEAD")]);
} else {
  console.error("Usage: vp run fork:sync rebrand | merge <ref> | finish | catalogs");
  process.exit(2);
}
