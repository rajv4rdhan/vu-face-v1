// Assembles release/vrm-app-pi/: the built app plus the Raspberry Pi installer.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const out = new URL('release/vrm-app-pi/', root);

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(new URL('dist/', root), new URL('app/', out), { recursive: true });

// Bash on the Pi fails on Windows line endings
const installer = await readFile(new URL('pi/install.sh', root), 'utf8');
await writeFile(new URL('install.sh', out), installer.replace(/\r\n/g, '\n'));

console.log(`Raspberry Pi package ready: ${fileURLToPath(out)}`);
