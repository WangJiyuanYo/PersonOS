import {build} from 'esbuild';
import {mkdir,copyFile} from 'node:fs/promises';
await mkdir('dist/myself-os',{recursive:true});
await build({entryPoints:['src/main.tsx'],bundle:true,format:'cjs',platform:'browser',external:['obsidian','node:*'],target:'es2022',minify:true,define:{'process.env.NODE_ENV':'"production"'},outfile:'dist/myself-os/main.js'});
for(const f of ['manifest.json','styles.css']) await copyFile(f,'dist/myself-os/'+f);
await build({entryPoints:['src/cli.ts'],bundle:true,platform:'node',format:'esm',target:'node24',outfile:'dist/cli.mjs',packages:'external'});
