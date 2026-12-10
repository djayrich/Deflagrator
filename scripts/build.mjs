import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const src = fileURLToPath(new URL('../site/', import.meta.url));
const dest = fileURLToPath(new URL('../dist/', import.meta.url));
await rm(dest, {recursive:true, force:true});
await mkdir(dest,{recursive:true});
await cp(src,dest,{recursive:true});
console.log('Static production site ready in dist/');
