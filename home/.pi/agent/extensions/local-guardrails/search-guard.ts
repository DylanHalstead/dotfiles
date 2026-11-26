import { stat } from "node:fs/promises";
import { isAbsolute } from "node:path";

// Unknown options are rejected: an option such as --json can change filename-only output.
const FLAGS = new Set([
  "--hidden", "--no-hidden", "--no-ignore", "--no-ignore-vcs", "--no-ignore-parent",
  "--no-ignore-global", "--no-ignore-dot", "--no-config", "--no-messages", "--follow",
  "--no-follow", "--line-number", "--no-line-number", "--ignore-case", "--case-sensitive",
  "--smart-case", "--fixed-strings", "--word-regexp", "--invert-match", "--files",
  "--files-with-matches", "--files-without-match",
]);
const VALUE_FLAGS = new Set([
  "--glob", "--iglob", "--type", "--type-not", "--regexp", "--max-depth", "--max-count",
  "--context", "--before-context", "--after-context", "--color", "-g", "-t", "-T", "-e",
  "-A", "-B", "-C", "-m",
]);

/** Allow filename-only searches and content searches of explicit absolute files. */
export async function unsafeRgSearch(args: readonly (string | undefined)[]): Promise<boolean> {
  if (args.length === 1 && ["--help", "-h", "--version", "-V", "--type-list"].includes(args[0] ?? ""))
    return false;
  let filenameOnly = false;
  let hasPattern = false;
  let positionalOnly = false;
  const operands: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === undefined) return true;
    if (!positionalOnly && arg === "--") {
      positionalOnly = true;
      continue;
    }
    if (!positionalOnly && arg.startsWith("-")) {
      const [option, value] = arg.split(/=(.*)/s, 2);
      if (VALUE_FLAGS.has(option)) {
        if (value === undefined && args[++i] === undefined) return true;
        if (option === "-e" || option === "--regexp") hasPattern = true;
      } else if (value === undefined && FLAGS.has(option)) {
        if (["--files", "--files-with-matches", "--files-without-match"].includes(option))
          filenameOnly = true;
      } else if (value === undefined && /^-[niwsvFSluL]+$/.test(arg)) {
        if (arg.includes("l")) filenameOnly = true;
      } else return true;
      continue;
    }
    operands.push(arg);
  }
  if (filenameOnly) return false;
  if (!hasPattern) operands.shift();
  if (!operands.length) return true;
  for (const path of operands) {
    if (!isAbsolute(path) || !(await stat(path).catch(() => undefined))?.isFile()) return true;
  }
  return false;
}
