#!/usr/bin/env node
/**
 * Reads the Firestore indexes that are deployed (`firebase firestore:indexes`) and adds the ones the local firestore.indexes.json does not have, for
 * example an index that was made in the Firebase console from the link in an error message. It only reads Firebase, and it only ADDS to the local file:
 * nothing is removed or replaced. Do it BEFORE a deploy of the indexes, then look at the change (git diff) and commit it.
 *
 *   npm run indexes:merge               add what is missing
 *   npm run indexes:merge -- --check    change nothing, exit 1 if something is missing
 *   --project <id>                      another project (default: the one of the web app, environment.ts)
 *
 * Needs the Firebase CLI and a login (`firebase login`).
 *
 * A field setting (fieldOverrides) that the file has is the one that counts when it says "no index" (`"indexes": []`): what Firebase has for that
 * field is only reported. Otherwise the index entries that are missing in the file are added to it.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** How one field of an index is indexed: its direction, or what it is for arrays and vectors. */
const mode = (f) => f.order ?? (f.arrayConfig ? `array ${f.arrayConfig}` : `vector ${JSON.stringify(f.vectorConfig)}`);

/**
 * The same index gets the same key. Firebase may list the `__name__` field that every index ends with (in the direction of the field before it): it is
 * left out, so such an index is the same as the one written without it.
 */
function indexKey(index) {
  const fields = [...index.fields];
  const last = fields.at(-1);
  if (last?.fieldPath === "__name__") {
    const before = fields.slice(0, -1).findLast((f) => f.order);
    if (last.order === (before?.order ?? "ASCENDING")) fields.pop();
  }
  return [index.collectionGroup, index.queryScope ?? "COLLECTION", ...fields.map((f) => `${f.fieldPath} ${mode(f)}`)].join(" | ");
}

const entryKey = (entry) => `${mode(entry)} ${entry.queryScope ?? "COLLECTION"}`;
const fieldKey = (override) => `${override.collectionGroup}.${override.fieldPath}`;

/** `local` with what only `remote` has added to it (neither is changed). `added`, `kept` and `localOnly` say in words what was found. */
export function mergeIndexes(local, remote) {
  const indexes = [...(local.indexes ?? [])];
  const fieldOverrides = (local.fieldOverrides ?? []).map((o) => ({ ...o, indexes: [...(o.indexes ?? [])] }));
  const added = [];
  const kept = [];
  const localOnly = [];

  const known = new Set(indexes.map(indexKey));
  for (const index of remote.indexes ?? []) {
    const key = indexKey(index);
    if (known.has(key)) continue;
    known.add(key);
    indexes.push(index);
    added.push(`index ${key}`);
  }
  const deployed = new Set((remote.indexes ?? []).map(indexKey));
  for (const index of local.indexes ?? []) if (!deployed.has(indexKey(index))) localOnly.push(`index ${indexKey(index)}`);

  for (const theirs of remote.fieldOverrides ?? []) {
    const name = fieldKey(theirs);
    const mine = fieldOverrides.find((o) => fieldKey(o) === name);
    if (!mine) {
      fieldOverrides.push(theirs);
      added.push(`field setting ${name}`);
      continue;
    }
    if (theirs.ttl && !mine.ttl) {
      mine.ttl = true;
      added.push(`field setting ${name}: delete after time (ttl)`);
    }
    const have = new Set(mine.indexes.map(entryKey));
    const missing = (theirs.indexes ?? []).filter((e) => !have.has(entryKey(e)));
    if (!missing.length) continue;
    const words = missing.map(entryKey).join(", ");
    if (!(local.fieldOverrides ?? []).find((o) => fieldKey(o) === name).indexes?.length) {
      kept.push(`${name}: the file says no index, Firebase has ${words}`);
      continue;
    }
    mine.indexes.push(...missing);
    added.push(`field setting ${name}: ${words}`);
  }
  const deployedFields = new Set((remote.fieldOverrides ?? []).map(fieldKey));
  for (const override of local.fieldOverrides ?? []) if (!deployedFields.has(fieldKey(override))) localOnly.push(`field setting ${fieldKey(override)}`);

  return { merged: { ...local, indexes, fieldOverrides }, added, kept, localOnly };
}

function fail(message) {
  console.error(`merge-indexes: ${message}`);
  process.exit(1);
}

/** The project the web app uses (the one place of the project that names the live one). */
function appProject() {
  const text = fs.readFileSync(path.join(root, "frontend", "src", "environments", "environment.ts"), "utf8");
  return /projectId:\s*["']([^"']+)["']/.exec(text)?.[1];
}

/** What is deployed, as the Firebase CLI prints it: the same shape as firestore.indexes.json. */
function deployedIndexes(project) {
  // one command line through the shell (firebase is a .cmd file on Windows); the project id is checked, so nothing else gets into it
  const run = spawnSync(`firebase firestore:indexes --project ${project}`, { cwd: root, encoding: "utf8", shell: true });
  const out = run.stdout ?? "";
  if (run.status !== 0) fail(`could not read the indexes of ${project}:\n${(run.stderr || out || String(run.error ?? "")).trim()}`);
  try {
    return JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
  } catch {
    fail(`the Firebase CLI did not answer with JSON:\n${out.trim()}`);
  }
}

function main() {
  const args = process.argv.slice(2);
  const checkOnly = args.includes("--check");
  const project = args.includes("--project") ? args[args.indexOf("--project") + 1] : appProject();
  if (!project || !/^[a-z0-9-]+$/.test(project)) fail("no valid project id: give one with --project <id>");

  const file = path.join(root, "firestore.indexes.json");
  const text = fs.readFileSync(file, "utf8");
  const { merged, added, kept, localOnly } = mergeIndexes(JSON.parse(text), deployedIndexes(project));

  const list = (title, lines) => lines.length && console.log(`${title}\n${lines.map((l) => `  ${l}`).join("\n")}`);
  list(checkOnly ? `In ${project} but not in firestore.indexes.json:` : "Added to firestore.indexes.json:", added);
  list("Left as the file says:", kept);
  list(`In the file but not in ${project} (a deploy makes them):`, localOnly);

  if (!added.length) {
    console.log(`merge-indexes: firestore.indexes.json has everything ${project} has.`);
    return;
  }
  if (checkOnly) process.exit(1);
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  fs.writeFileSync(file, `${JSON.stringify(merged, null, 2)}\n`.replace(/\n/g, eol));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
