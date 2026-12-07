// Copies the built app into pi/app. That folder is committed, so a Raspberry Pi
// can install straight from a git clone without Node.js.
import { cp, rm } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const out = new URL('pi/app/', root);

await rm(out, { recursive: true, force: true });
await cp(new URL('dist/', root), out, { recursive: true });

console.log('pi/app updated. Commit and push it to send this build to the Pi.');
