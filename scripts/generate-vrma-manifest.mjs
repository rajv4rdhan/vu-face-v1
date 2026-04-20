import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const rootDir = process.cwd();
const publicDir = path.join(rootDir, 'public');
const outputPath = path.join(publicDir, 'vrma-list.json');

const allFiles = await readdir(publicDir, { withFileTypes: true });
const vrmaFiles = allFiles
  .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.vrma'))
  .map((entry) => entry.name)
  .sort((a, b) => a.localeCompare(b));

await writeFile(outputPath, `${JSON.stringify(vrmaFiles, null, 2)}\n`, 'utf8');
console.log(`Generated ${vrmaFiles.length} VRMA entries at public/vrma-list.json`);
