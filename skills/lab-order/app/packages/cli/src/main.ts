#!/usr/bin/env node
import { run } from "./index.js";
// output piped into something that stops reading early (e.g. `| head`): stop quietly instead of crashing
process.stdout.on("error", (e: NodeJS.ErrnoException) => { if (e.code === "EPIPE") process.exit(0); throw e; });
process.exitCode = await run(process.argv.slice(2));
