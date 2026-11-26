import { lstat, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";

import type { ExtensionAPI, ExtensionContext, ToolCallEvent } from "@earendil-works/pi-coding-agent";

import { loadPackagePolicy, type PackagePolicy } from "./package-policy.ts";
import { registerCommandGuards } from "./shell-commands.ts";

const STATE_TYPE = "path-intent";
const READ_TOOLS = new Set(["read", "grep", "find", "ls"]);
type StateChange = { yolo: boolean };
type FileDenial = { block: true; reason: string };

interface FileTarget {
  readonly path: string;
}

function absolutePath(path: string, cwd: string): string {
  return resolve(cwd, path.replace(/^~(?=$|\/)/, homedir()));
}

function within(path: string, directory: string): boolean {
  const rel = relative(directory, path);
  return rel === "" || (!isAbsolute(rel) && rel !== ".." && !rel.startsWith("../"));
}

/**
 * Resolves existing ancestors for paths that do not exist yet.
 * Returns undefined for dangling links or inaccessible ancestors.
 */
async function canonicalPath(path: string): Promise<string | undefined> {
  let ancestor = resolve(path);
  const suffix: string[] = [];
  while (true) {
    try {
      return join(await realpath(ancestor), ...suffix);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT" || dirname(ancestor) === ancestor)
        return;
      // ENOENT can mean a dangling symlink, not a genuinely absent suffix.
      try {
        if ((await lstat(ancestor)).isSymbolicLink()) return;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") return;
      }
      suffix.unshift(basename(ancestor));
      ancestor = dirname(ancestor);
    }
  }
}

async function checkFileTarget(
  requested: string,
  toolName: string,
  cwd: string,
  policy: PackagePolicy,
): Promise<FileTarget | FileDenial> {
  const originalDenial = await policy.fileDenial(requested, toolName, cwd);
  if (originalDenial) return { block: true, reason: originalDenial };
  const path = await canonicalPath(requested);
  if (!path)
    return {
      block: true,
      reason:
        "Cannot safely resolve this file target. For a dangling symlink, use its target path directly.",
    };
  const resolvedDenial =
    path === requested ? undefined : await policy.fileDenial(path, toolName, cwd);
  if (resolvedDenial) return { block: true, reason: resolvedDenial };
  return { path };
}

/** Check both the requested and resolved paths before upstream policy checks. */
async function prepareFileCall(
  event: ToolCallEvent,
  cwd: string,
  policy: PackagePolicy,
): Promise<FileTarget | FileDenial | undefined> {
  if (!READ_TOOLS.has(event.toolName) && event.toolName !== "write" && event.toolName !== "edit")
    return;
  const input = event.input as Record<string, unknown>;
  // Upstream's unused file_path alias must not shadow the native path.
  delete input.file_path;
  const raw = input.path ?? (["grep", "find", "ls"].includes(event.toolName) ? "." : undefined);
  if (typeof raw !== "string") return;
  const requested = absolutePath(raw.replace(/^@/, ""), cwd);
  const target = await checkFileTarget(requested, event.toolName, cwd, policy);
  if ("block" in target) return target;
  const { path } = target;
  const canonicalCwd = await canonicalPath(cwd);
  // Preserve the workspace spelling when cwd itself is a symlink.
  input.path =
    canonicalCwd && within(path, canonicalCwd) ? resolve(cwd, relative(canonicalCwd, path)) : path;
  return target;
}

/** Load before upstream hooks so native path normalization precedes policy checks. */
export default async function pathIntent(pi: ExtensionAPI): Promise<void> {
  const policy = await loadPackagePolicy(pi.exec);
  let yolo = false;

  pi.on("tool_call", async (event, ctx) => {
    const target = await prepareFileCall(event, ctx.cwd, policy);
    if (target && "block" in target) return target;
    if (event.toolName === "bash") {
      for (const requested of await policy.shellTargets(
        event.input as Record<string, unknown>,
        ctx.cwd,
      )) {
        const checked = await checkFileTarget(requested, "bash", ctx.cwd, policy);
        if ("block" in checked) return checked;
      }
    }
  });
  pi.on("tool_result", async (event, ctx) => {
    if (event.toolName !== "grep" || event.isError) return;
    const root = absolutePath(
      typeof event.input.path === "string" ? event.input.path : ".",
      ctx.cwd,
    );
    if (!(await stat(root).catch(() => undefined))?.isDirectory()) return;
    // Native grep emits file:line: matches and file-line- context rows.
    // Check every possible prefix so colons in filenames cannot hide a name.
    const withheld = (reason: string) => ({
      content: [
        {
          type: "text" as const,
          text: `Search output withheld: ${reason} Narrow the glob to non-protected source files.`,
        },
      ],
      details: {},
      isError: true,
    });
    for (const block of event.content) {
      if (block.type !== "text") continue;
      const lines = block.text.split("\n");
      for (const [index, line] of lines.entries()) {
        const prefixes = [...line.matchAll(/:\d+: |-\d+- /g)];
        if (
          !prefixes.length &&
          line &&
          line !== "No matches found" &&
          !(index === lines.length - 1 && line.startsWith("[") && line.endsWith("]"))
        ) {
          return withheld("Cannot safely identify a result filename.");
        }
        for (const match of prefixes) {
          const path = resolve(root, line.slice(0, match.index));
          const denial = await policy.fileDenial(path, "grep", ctx.cwd);
          if (denial) return withheld(denial);
        }
      }
    }
  });
  registerCommandGuards(pi, () => yolo, policy);
  // Keep delegated decisions in history without a transcript row for each access.
  pi.registerEntryRenderer("guardrails:decision", () => ({
    render: () => [],
    invalidate() {},
  }));

  function updateStatus(ctx: ExtensionContext): void {
    ctx.ui.setStatus("path-intent", yolo ? ctx.ui.theme.fg("error", "⚡ YOLO") : undefined);
  }

  function restore(ctx: ExtensionContext): void {
    yolo = false;
    for (const entry of ctx.sessionManager.getBranch()) {
      if (entry.type !== "custom" || entry.customType !== STATE_TYPE) continue;
      const change = entry.data as StateChange;
      if ("yolo" in change) yolo = change.yolo;
    }
    updateStatus(ctx);
  }

  function setYolo(enabled: boolean, ctx: ExtensionContext): void {
    yolo = enabled;
    pi.appendEntry<StateChange>(STATE_TYPE, { yolo });
    updateStatus(ctx);
  }

  pi.registerFlag("yolo", {
    type: "boolean",
    default: false,
    description:
      "Approve cloud operations; keep credential, Git, Terraform, and publishing safeguards",
  });
  pi.registerCommand("yolo", {
    description: "Toggle cloud-operation approval; /yolo on|off",
    handler: async (args, ctx) => {
      const value = args.trim().toLowerCase();
      if (value && value !== "on" && value !== "off") {
        ctx.ui.notify("Usage: /yolo [on|off]", "warning");
        return;
      }
      setYolo(value ? value === "on" : !yolo, ctx);
    },
  });
  pi.registerShortcut("alt+shift+y", {
    description:
      "Toggle cloud-operation approval; keep credential and other command safeguards",
    handler: async (ctx) => setYolo(!yolo, ctx),
  });

  pi.on("session_start", (event, ctx) => {
    restore(ctx);
    if (event.reason !== "reload" && pi.getFlag("yolo") === true) setYolo(true, ctx);
  });
  pi.on("session_tree", (_event, ctx) => restore(ctx));
}
