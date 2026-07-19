import { cp, mkdir, rm } from "node:fs/promises";
import { resolve } from "node:path";

const runtimeRoot = process.cwd();
const sourceRoot = resolve(runtimeRoot, "..");
const publicRoot = resolve(runtimeRoot, "public");
const rootFiles = [
  ".nojekyll",
  "academic-record.css",
  "academic-record.html",
  "course-search.html",
  "course.html",
  "global-search.html",
  "index.html",
  "og.png",
  "styles.css",
];
const directories = ["archive", "data", "js", "project-guide"];

await rm(publicRoot, { recursive: true, force: true });
await mkdir(publicRoot, { recursive: true });

for (const file of rootFiles) {
  await cp(resolve(sourceRoot, file), resolve(publicRoot, file));
}

for (const directory of directories) {
  await cp(resolve(sourceRoot, directory), resolve(publicRoot, directory), {
    recursive: true,
  });
}

console.log("Staged the static archive shell for Sites.");
