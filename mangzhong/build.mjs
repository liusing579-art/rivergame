import {build} from 'vite'
import {readFile,writeFile,copyFile} from 'node:fs/promises'

// Keep the regular static site in dist and create a second fully inlined
// edition that also works from file:// on a disconnected exhibit PC.
const outDir='dist-autumn'
await build({build:{outDir}})
await copyFile('assets/OFL.txt',outDir+'/OFL.txt')
await copyFile('assets/lxgwwenkaitc.txt',outDir+'/lxgwwenkaitc.txt')
await copyFile('node_modules/three/LICENSE',outDir+'/THREE-LICENSE.txt')
const {output}=await build({build:{write:false,assetsInlineLimit:32*1024*1024,minify:true},logLevel:'warn'})
const script=output.find(x=>x.isEntry).code.replaceAll('</script','<\\/script')
const css=output.find(x=>x.fileName.endsWith('.css')).source
const html=output.find(x=>x.fileName==='index.html').source
const licenses=await Promise.all(['assets/OFL.txt','assets/lxgwwenkaitc.txt','node_modules/three/LICENSE'].map(p=>readFile(p,'utf8')))
const inline=html.replace(/<link rel="stylesheet"[^>]*>/,()=>'<style>'+css+'</style>')
  .replace(/<script type="module"[^>]*><\/script>/,()=>'<script type="module">'+script+'</script>')
  .replace('</body>',()=>'<!--\n'+licenses.join('\n')+'\n-->\n</body>')
if(output.some(x=>x.fileName.match(/\.(webp|png|glb|ttf|json)$/)))throw Error('Not all resources were inlined')
await writeFile('芒种之前-秋水之争.html',inline)
console.log('Offline HTML ready')
