import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const dir=fileURLToPath(new URL('../public/',import.meta.url)),read=p=>fs.readFileSync(resolve(dir,p),'utf8');
let page=read('index.html').replace('<link rel=stylesheet href=cards.css>',()=>'<style>'+read('cards.css')+'</style>');
for(const f of ['tree','movie','motion','cards'])page=page.replace('<script src='+f+'.js></script>',()=>'<script>\n'+read(f+'.js')+'\n</script>');
page=page.replace('src="jingle-bells.m4a"',()=>'src="data:audio/mp4;base64,'+fs.readFileSync(resolve(dir,'jingle-bells.m4a')).toString('base64')+'"');
fs.writeFileSync(process.argv[2]||'Starlit-Noel.html',page);
