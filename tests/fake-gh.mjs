// A stand-in for the GitHub CLI. The tests set GH_PATH to Node and load this file first (NODE_OPTIONS=--import), so that
// "gh repo view ana/cofre" becomes "node repo view ana/cofre" and ends here. The "repository" is a bare one on this disk.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [, first, ...rest] = process.argv;
const area = path.basename(first ?? "");
if (process.env.FAKE_GH && ["repo", "api"].includes(area) && !fs.existsSync(first)) {
  const file = process.env.FAKE_GH;
  const state = JSON.parse(fs.readFileSync(file, "utf8"));
  const bare = (repo) => path.join(path.dirname(file), `${repo.replace("/", "-")}.git`);
  const end = (code, out = "", err = "") => {
    fs.appendFileSync(`${file}.log`, `${area} ${rest.join(" ")}\n`);
    process.stdout.write(out);
    process.stderr.write(err);
    process.exit(code);
  };
  if (state.signedOut) end(4, "", "To get started with GitHub CLI, please run:  gh auth login\n");
  if (state.offline) end(1, "", "error connecting to api.github.com\ncheck your internet connection\n");
  if (area === "api") end(0, "123 ana\n");
  const [verb, repo] = rest;
  if (verb === "create") {
    if (!rest.includes("--private")) end(1, "", "the fake only makes private repositories\n");
    execFileSync("git", ["init", "-q", "--bare", bare(repo)]);
    state.repos[repo] = "PRIVATE";
    fs.writeFileSync(file, JSON.stringify(state));
    end(0, `https://github.com/${repo}\n`);
  }
  if (!state.repos[repo]) end(1, "", `GraphQL: Could not resolve to a Repository with the name '${repo}'. (repository)\n`);
  let isEmpty = true;
  try {
    isEmpty = !execFileSync("git", ["-C", bare(repo), "for-each-ref"], { encoding: "utf8" }).trim();
  } catch {
    // The repository only exists in the answers.
  }
  end(0, JSON.stringify({ url: pathToFileURL(bare(repo)).href.replace(/\.git$/, ""), visibility: state.repos[repo], isEmpty }));
}
