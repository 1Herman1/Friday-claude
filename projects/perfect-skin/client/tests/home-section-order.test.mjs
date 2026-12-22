import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import ts from 'typescript'

const source = readFileSync(new URL('../src/components/pages/HomePage.tsx', import.meta.url), 'utf8')
// Logical component slots; FaqSection is intentionally empty under the owner removal instruction.
const expected = ['HeroSection', 'CtaTiles', 'BrandsSection', 'CategoryAccordion', 'BestsellerScene', 'VideoReviewsSection', 'ProSection', 'PopularSection', 'AboutHome', 'FaqSection', 'BlogSection']
function homeSections(source) {
  const file = ts.createSourceFile('HomePage.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  assert.equal(file.parseDiagnostics.length, 0, 'HomePage must parse')
  const home = file.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'HomePage')
  assert.ok(home?.body, 'HomePage function body required')
  const returns = home.body.statements.filter(ts.isReturnStatement)
  assert.equal(returns.length, 1, 'Expected one home composition return')
  const names = []
  function visit(node) {
    if (ts.isParenthesizedExpression(node)) return visit(node.expression)
    if (ts.isJsxText(node)) return
    if (ts.isJsxExpression(node) && !node.expression) return // JSX comment
    if (ts.isJsxFragment(node)) return node.children.forEach(visit)
    assert.ok(ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node), 'Expected explicit mounted JSX')
    const tag = ts.isJsxElement(node) ? node.openingElement.tagName : node.tagName
    const name = tag.getText(file)
    if (name !== 'HomeBlogSlot') names.push(name)
    if (ts.isJsxElement(node)) node.children.forEach(visit)
  }
  assert.ok(returns[0].expression)
  visit(returns[0].expression)
  return names
}
function assertOrder(source) {
  assert.deepEqual(homeSections(source), expected)
}

test('home preserves every logical slot exactly once with nested articles last and empty FAQ', () => {
  assertOrder(source)
})
test('nested HomeBlogSlot counts its mounted BlogSection', () => {
  assert.equal(homeSections(source).filter(name => name === 'BlogSection').length, 1)
})
test('an imported but unmounted blog, including JSX in an unused function, does not count', () => {
  const unmounted = source.replace('<HomeBlogSlot><BlogSection /></HomeBlogSlot>', '<HomeBlogSlot />')
  const withUnusedLeaf = `${unmounted}\nfunction Unmounted() { return <BlogSection /> }`
  assert.equal(homeSections(withUnusedLeaf).filter(name => name === 'BlogSection').length, 0)
  assert.throws(() => assertOrder(withUnusedLeaf))
})
for (const name of ['CtaTiles', 'ProSection', 'PopularSection', 'BlogSection']) {
  test(`rejects missing ${name} (in-memory FAKE mutation)`, () => {
    assert.throws(() => assertOrder(source.replace(`<${name} />`, '')))
  })
  test(`rejects duplicate ${name} (in-memory FAKE mutation)`, () => {
    assert.throws(() => assertOrder(source.replace(`<${name} />`, `<${name} /><${name} />`)))
  })
}
for (const [first, second] of [['HeroSection', 'CtaTiles'], ['ProSection', 'PopularSection'], ['AboutHome', 'BlogSection']]) {
  test(`rejects order violation ${first}/${second} (in-memory FAKE mutation)`, () => {
    const swapped = source.replace(`<${first} />`, '<FAKE_SWAP />').replace(`<${second} />`, `<${first} />`).replace('<FAKE_SWAP />', `<${second} />`)
    assert.throws(() => assertOrder(swapped))
  })
}
test('rejects duplicate FAQ slot and an unexpected home section', () => {
  for (const extra of ['<FaqSection />', '<UnexpectedSection />']) {
    assert.throws(() => assertOrder(source.replace('<FaqSection />', `<FaqSection />${extra}`)))
  }
})
