#!/usr/bin/env node

// Thin wrapper over the shared packet builder in hyperframes — this file only
// pins the paths that are specific to this workflow skill. The logic (frame
// splitting, rule citation, packet bounds, `_role.md` assembly) has one owner:
// ./lib/frame-packets-core.mjs

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as core from "./lib/frame-packets-core.mjs";

// Modified for multi-style-explainer-video: paths point inside this vendored copy.
// No blueprint or motion-rule library is shipped; storyboards use `blueprint: compose`.
const VENDOR_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG = {
  animationDir: resolve(VENDOR_DIR, "animation"),
  corePath: resolve(VENDOR_DIR, "frame-worker-core.md"),
  deltaPath: resolve(VENDOR_DIR, "..", "..", "references", "frame-worker-delta.md"),
};

export function buildRolePayload({ outDir }) {
  return core.buildRolePayload({ ...CONFIG, outDir });
}

export function buildFramePackets(options) {
  return core.buildFramePackets({ ...CONFIG, ...options });
}

if (core.isMainModule(import.meta.url)) core.runCli({ buildFramePackets, buildRolePayload });
