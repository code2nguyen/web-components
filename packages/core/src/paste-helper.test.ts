import assert from 'node:assert/strict'
import { test } from 'node:test'

import { looksLikeMarkdown, readDelimited, withoutPasteContext } from './paste-helper.ts'

test('reads CSV with quoted cells, line breaks and semicolons', () => {
  assert.deepEqual(readDelimited('Item,Qty\r\n"Pens, blue",4\r\n"say ""hi""\nnow",\r\n'), [
    ['Item', 'Qty'],
    ['Pens, blue', '4'],
    ['say "hi"\nnow', ''],
  ])
  assert.deepEqual(readDelimited('Nom;Prix\nStylo;1,50'), [
    ['Nom', 'Prix'],
    ['Stylo', '1,50'],
  ])
  assert.equal(readDelimited('Return date,City,Fee\n2024,Paris,3\n2025,Rome,4')?.length, 3)
  assert.equal(readDelimited('Return date,City,Country\nMonday,Paris,France\nFriday,Rome,Italy')?.length, 3)
  assert.equal(readDelimited('SELECT a,b,c\nFROM t,u,v\nWHERE x,y,z'), null)
  assert.deepEqual(readDelimited('Brot;2,50;1,10\nMilch;1,20;3,40')?.[0], ['Brot', '2,50', '1,10'])
  assert.equal(readDelimited('Name,email\nAnn,ann@example.com\nBob,bob@example.com')?.length, 3)
  assert.equal(readDelimited('Name,City\nAnn,Paris\nBob,Rome')?.length, 3)
  for (const csv of [
    'Name,Role\nAnn,admin\nBob,editor',
    'Task,Status\nDesign,done\nBuild,open',
    'Product name,Price\nProduct A,10\nProduct B,20',
    'Team name,Wins,Losses\nTeam A,3,4\nTeam B,5,6',
    'Name,Comment,Score\nAnn,Great :),3\nBob,ok,4',
  ])
    assert.equal(readDelimited(csv)?.length, 3, csv)
  assert.equal(readDelimited('From,To\nParis,Rome\nOslo,Bern')?.length, 3)
  assert.deepEqual(readDelimited('Team,2025,2026\nA,1,2')?.[0], ['Team', '2025', '2026'])
})

test('reads tab-separated cells, quoted ones too, and keeps a lone quote', () => {
  assert.deepEqual(readDelimited('a\tb\n"c\nd"\te'), [
    ['a', 'b'],
    ['c\nd', 'e'],
  ])
  assert.deepEqual(readDelimited('a\tb\n"c\td'), [
    ['a', 'b'],
    ['"c', 'd'],
  ])
  assert.equal(readDelimited('\tone\n\ttwo'), null)
  assert.deepEqual(readDelimited('1.\tLeeds\t82\n2.\tHull\t79')?.[1], ['2.', 'Hull', '79'])
  assert.deepEqual(readDelimited('1. Leeds\t82\n2. Hull\t79')?.[0], ['1. Leeds', '82'])
})

test('leaves prose, amounts, lists and code alone', () => {
  for (const text of [
    'one,two',
    'Hello, world\nGoodbye, moon',
    'Dear John,\nThank you,',
    '1,000\n2,500',
    '$1,200\n$2,500',
    'SELECT a,b\nFROM t,u',
    'a = b,c\nd = e,f\ng = h,i',
    'x;y\nz;w',
    'SELECT a,b\nFROM t,u\nWHERE c,d',
    'margin:0;padding:0\ncolor:red;top:1px\nleft:0;right:0',
    'echo a;echo b\nls;pwd\ncd x;ls',
    'Hello John,how are you\nI am fine,thanks\nBye,Sam',
    'Yes,no\nMaybe,later\nNever,ever',
    'roses are red,violets are blue\nsugar is sweet,and so are you\nend,done',
    'Hi team,I will be late\nSorry,traffic is bad\nBye,see you',
    'add r1,r2,r3\nsub r1,r2,r4\nmul r1,r2,r3',
    'Hello Bob,thanks for this,bye\nI agree,really,yes',
    'mov eax,ebx\nadd eax,ecx\nsub eax,edx',
    'import a,b\nimport c,d\nimport e,f',
    '- a\tb\n- c\td',
    '3,50 €\n4,20 €',
    '1.\tone\n2.\ttwo',
    '•\tone\n•\ttwo',
    '- a,b\n- c,d',
    'add(a,b)\nsub(c,d)',
    'let a=1;\nlet b=2;',
    'Item,Qty\nPens',
    '"open,quote\na,b',
  ])
    assert.equal(readDelimited(text), null, text)
})

test('tells Markdown from prose and code', () => {
  for (const text of [
    '## Steps',
    '- [ ] buy milk',
    '| a | b |\n| --- | --- |',
    'a **bold** word',
    '[guide](https://example.com)',
    '# Title\n\n- item',
    '```ts\nx\n```',
  ])
    assert.equal(looksLikeMarkdown(text), true, text)
  for (const text of ['Just words.', '# a comment\nx = 1', '- said one\n- said two', '2 ** 3 ** 4', 'a[0](b)'])
    assert.equal(looksLikeMarkdown(text), false, text)
})

test('withoutPasteContext keeps the slice an editor of flat blocks copies, and drops any context', () => {
  const own = '<p data-pm-slice="1 1 []">a</p>'
  assert.equal(withoutPasteContext(own), own)
  assert.equal(withoutPasteContext(own.replace('>a', '>data-pm-slice')), own.replace('>a', '>data-pm&#45;slice'))
  for (const slice of [`'0 0 ["heading",{}]'`, '"0 0 [&quot;heading&quot;,{}]"', '0&#32;0&#32;["heading",{}]'])
    for (const name of ['data-pm-slice', 'DATA-PM-SLICE']) {
      assert.doesNotMatch(withoutPasteContext(`<p ${name}=${slice}>a</p>`), /data-pm-slice/i)
      assert.equal(withoutPasteContext(`<p ${name}=${slice}>a</p>${own}`).match(/data-pm-slice/gi)?.length, 1)
    }
})
