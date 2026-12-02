// Room and cover builder. Run prepare-assets.mjs to also compress the generated PNG sprites.
import { readFileSync, writeFileSync } from 'node:fs'
const write = (name, content) => writeFileSync(new URL(name, import.meta.url), content + '\n')
const names = ['ginger', 'cream', 'slate', 'rose', 'sage', 'lilac']
const cats = names.map(name => {
  const webp = readFileSync(new URL(`${name}.webp`, import.meta.url)).toString('base64')
  return `<image id="cat-${name}" href="data:image/webp;base64,${webp}" width="48" height="48"/>`
})
const shelf = `<path fill="#73617c" d="M0 0h192v6H0zm8 6h8v7H8zm168 0h8v13h-8z"/><path fill="#c1a2a0" d="M2 1h188v3H2z"/><path fill="#eed0b7" d="M4 1h184v1H4z"/><path fill="#9b7f8c" d="M10 6h4v5h-4zm160 0h12v3h-12z"/>`
write('shelf.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 13" shape-rendering="crispEdges">${shelf}</svg>`)
const plant = `<path fill="#667f7e" d="M12 16V4h4v12h8v4h-8v10h-4V18H4v-4h8z"/><path fill="#9bb6a2" d="M8 0h8v8H8zM0 8h8v8H0zm20 2h8v10h-8z"/><path fill="#a98891" d="M4 26h20v4h-2v12H6V30H4z"/><path fill="#dbb2ad" d="M6 28h16v3H6zm3 5h4v7H9z"/>`
const room = `<path fill="#eeedf8" d="M0 0h640v480H0z"/>
<path fill="#e5e2f0" d="M0 0h640v12H0zm0 397h640v83H0z"/>
<path fill="#d1c6d9" d="M0 397h640v6H0z"/>
<path fill="#dfd8e7" d="M0 432h640v3H0zm0 36h640v3H0zM60 403h3v28h-3zm245 0h3v28h-3zm240 0h3v28h-3zM170 435h3v32h-3zm250 0h3v32h-3z"/>
<path fill="#c8bfd8" d="M249 21h142v100H249z"/><path fill="#faf4e9" d="M253 25h134v92H253z"/><path fill="#c9d6e5" d="M258 30h124v82H258z"/>
<path fill="#f3e9c8" d="M340 39h18v5h5v18h-5v5h-18v-5h-5V44h5z"/>
<path fill="#edf0f5" d="M269 70h18v-5h19v5h12v8h-49zM342 94h36v8h-36z"/>
<path fill="#faf4e9" d="M316 28h7v86h-7zM257 82h126v5H257z"/>
<path fill="#b6a6bf" d="M242 118h156v7H242z"/>
<path fill="#d6cbe1" d="M237 23h10v88h-10zM393 23h10v88h-10z"/>
<g transform="translate(51 354)">${plant}</g><g transform="translate(557 354)">${plant}</g>
<path fill="#ddd6e9" d="M64 63h30v3H64zm14-13h3v29h-3zM550 134h18v3h-18zm7-8h3v19h-3z"/>`
write('room.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480" shape-rendering="crispEdges">${room}</svg>`)
write('window.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="242 21 156 105" shape-rendering="crispEdges">${room}</svg>`)
write('plant.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 42" shape-rendering="crispEdges">${plant}</svg>`)
const row = (ids,x,y,scale) => `<g transform="translate(${x} ${y}) scale(${scale})">${ids.map((id,i)=>`<use href="#cat-${names[id]}" x="${i*47}"/>`).join('')}<g transform="translate(0 45)">${shelf}</g></g>`
write('cover.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480" shape-rendering="crispEdges"><defs>${cats.join('')}</defs>${room}${row([0,1,2,3],128,137,2)}${row([3,4,5,0],128,272,2)}</svg>`)
console.log('Rebuilt room art and cover with the detailed cat sprites.')
