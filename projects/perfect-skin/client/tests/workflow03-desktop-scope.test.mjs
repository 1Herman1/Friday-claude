import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
test('compact desktop source and both loading/results gap classes start at1024',()=>{
 const css=readFileSync(new URL('../src/components/catalog/product-grid.css',import.meta.url),'utf8')
 const grid=readFileSync(new URL('../src/components/catalog/ProductGrid.tsx',import.meta.url),'utf8')
 assert.match(css,/@media \(min-width: 1024px\)/)
 assert.doesNotMatch(css,/@media \(min-width: 768px\)/)
 assert.equal((grid.match(/gap-3 md:gap-6 lg:gap-2/g)||[]).length,2)
 assert.doesNotMatch(grid,/md:gap-2/)
})
