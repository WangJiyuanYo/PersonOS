import {build} from 'esbuild';
import {createPackage,listPackage} from '@electron/asar';
import {mkdir,cp,copyFile,writeFile,rename,rm,mkdtemp,readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {dirname,resolve,join,basename} from 'node:path';
import {createRequire} from 'node:module';
import {deflateSync,crc32} from 'node:zlib';
const runtime=dirname(createRequire(import.meta.url)('electron'));
const icon=()=>{
 const u32=v=>{const b=Buffer.alloc(4);b.writeUInt32BE(v);return b};
 const chunk=(n,d)=>{const x=Buffer.concat([Buffer.from(n),d]);return Buffer.concat([u32(d.length),x,u32(crc32(x))])};
 const sizes=[16,24,32,48,64,128,256];
 const header=Buffer.alloc(6+16*sizes.length);header[2]=1;header[4]=sizes.length;let offset=header.length;
 const icons=sizes.map((n,i)=>{const rows=Buffer.alloc(n*(4*n+1));
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const u=(x+.5)/n,v=(y+.5)/n,a=Math.abs(u-.5),b=Math.abs(v-.5);
  if(Math.hypot(Math.max(a-.245,0),Math.max(b-.245,0))>.221)continue;
  const page=a>.025&&a<.30&&v>.36-.29*a&&v<.77-.29*a;
  const sun=(u-.5)**2+(v-.215)**2<.073**2;
  rows.set(page?[255,247,237,255]:sun?[255,196,124,255]:[82,74,165,255],y*(4*n+1)+4*x+1)
 }
 const png=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([u32(n),u32(n),Buffer.from([8,6,0,0,0])])),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]);
 const j=6+i*16;header[j]=header[j+1]=n%256;header[j+4]=1;header[j+6]=32;header.writeUInt32LE(png.length,j+8);header.writeUInt32LE(offset,j+12);offset+=png.length;return png});return Buffer.concat([header,...icons]);
};
if(process.platform!=='win32')throw Error('请在 Windows 构建桌面包');
const dir=resolve('dist',process.env.MOS_PREVIEW==='1'?'.ui-preview':'Myself OS'),resources=join(dir,'resources');await mkdir(resources,{recursive:true});
const stage=await mkdtemp(resolve('dist','.bundle-'));
try{
 for(const name of ['main','preload','renderer']){
  const renderer=name==='renderer';
  const result=await build({entryPoints:[`desktop/${name}.${renderer?'tsx':'ts'}`],outfile:join(stage,name+(renderer?'.js':'.cjs')),bundle:true,platform:renderer?'browser':'node',format:renderer?'iife':'cjs',target:'es2022',minify:true,metafile:true,external:renderer?[]:['electron'],define:{'process.env.NODE_ENV':'"production"'}});
  if(Object.keys(result.metafile.inputs).some(p=>p.includes('/obsidian/')||p==='src/main.tsx'||p==='src/demo.tsx'))throw Error('桌面端不应引用插件或演示入口');
 }
 const {version}=JSON.parse(await readFile('package.json','utf8'));
 await writeFile(join(stage,'package.json'),JSON.stringify({name:'myself-os',productName:'Myself OS',version,main:'main.cjs'}));
 await writeFile(join(stage,'icon.ico'),icon());
 for(const p of ['desktop/index.html','desktop/shell.css','desktop/review.css','desktop/explore.css','desktop/note.css','styles.css'])await copyFile(p,join(stage,basename(p)));
 if(!existsSync(join(dir,'Myself OS.exe'))||String(await readFile(join(dir,'version')))!==String(await readFile(join(runtime,'version')))){
  await cp(runtime,dir,{recursive:true,filter:f=>!['default_app.asar','electron.exe'].includes(basename(f))});
  await copyFile(join(runtime,'electron.exe'),join(dir,'Myself OS.exe'));
 }
 await copyFile(join(stage,'icon.ico'),join(dir,'Myself OS.ico'));
 const next=join(resources,'myself.new.asar');await createPackage(stage,next);const names=listPackage(next);
 if(!names.some(p=>p.endsWith('main.cjs'))||!names.some(p=>p.endsWith('renderer.js')))throw Error('缺少桌面入口');
 await rename(next,join(resources,'app.asar'));
 await build({entryPoints:['src/cli.ts'],bundle:true,platform:'node',format:'esm',target:'node24',outfile:'dist/cli.mjs',packages:'external'});
 console.log('Windows 独立应用已构建',join(dir,'Myself OS.exe'),names);
}finally{await rm(stage,{recursive:true,force:true})}
