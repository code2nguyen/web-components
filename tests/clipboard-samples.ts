/**
 * What applications put on the clipboard, for the text editors' paste tests: written after the shape each one's HTML has
 * (classes, wrappers, conditional comments), shortened to what matters. They are not recordings.
 */

/** A list item as Word writes it: a paragraph with its level in the style and its marker as text. */
const wordItem = (level: number, marker: string, text: string) =>
  `<p class=MsoListParagraphCxSpMiddle style='margin-left:${level * 36}.0pt;text-indent:-18.0pt;mso-list:l0 level${level} lfo1'><![if !supportLists]><span style='font-family:Symbol;mso-fareast-font-family:Symbol'><span style='mso-list:Ignore'>${marker}<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; </span></span></span><![endif]><span lang=EN-US>${text}<o:p></o:p></span></p>`

export const CLIPBOARDS = {
  word: {
    'text/plain': 'Plan\nIntro bold text.\n·\tFirst\no\tNested\n1.\tOne\n2.\tTwo',
    'text/html': `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta name=Generator content="Microsoft Word 15"><style><!-- p.MsoNormal {margin:0} p.MsoListParagraph, p.MsoListParagraphCxSpFirst, p.MsoListParagraphCxSpMiddle {margin-left:36.0pt;} span {font-size:11.0pt;} @list l0 {mso-list-id:1} --></style></head><body lang=EN-US><!--StartFragment--><h1>Plan<o:p></o:p></h1><p class=MsoNormal>Intro <b>bold</b>\r\ntext.<o:p></o:p></p><p class=MsoNormal><o:p>&nbsp;</o:p></p>${wordItem(1, '·', 'First')}${wordItem(2, 'o', 'Nested')}${wordItem(1, '1.', 'One').replace('l0', 'l1')}${wordItem(1, '2.', 'Two').replace('l0', 'l1')}<p class=MsoNormal>End<o:p></o:p></p><!--EndFragment--></body></html>`,
  },
  wordOnline: {
    'text/plain': 'First\nNested',
    'text/html': `<div class="ListContainerWrapper SCXW1"><ul class="BulletListStyle1" role="list"><li data-aria-level="1" class="OutlineElement"><p class="Paragraph"><span class="TextRun"><span class="NormalTextRun">First</span></span><span class="EOP">&nbsp;</span></p></li></ul></div><div class="ListContainerWrapper"><ul role="list"><li data-aria-level="2" class="OutlineElement"><p class="Paragraph"><span>Nested</span></p></li></ul></div>`,
  },
  excel: {
    'text/plain': 'Item\tPrice\r\nPens, blue\t$1,200.50\r\n\t3\r\n',
    'text/html': `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta name=Generator content="Microsoft Excel 15"><style><!--table {mso-displayed-decimal-separator:"\\.";} td {color:black} --></style></head><body link="#0563C1"><table border=0 cellpadding=0 width=128 style='border-collapse:collapse'><!--StartFragment--><col width=64 span=2><tr height=19><td height=19 class=xl65>Item</td><td class=xl65>Price</td></tr><tr><td>Pens, blue</td><td align=right><span style='mso-spacerun:yes'> </span>$1,200.50 </td></tr><tr><td></td><td>3</td></tr><!--EndFragment--></table></body></html>`,
  },
  excelOneCell: { 'text/plain': '42\r\n', 'text/html': `<html><body><table><!--StartFragment--><tr><td>42</td></tr><!--EndFragment--></table></body></html>` },
  linkedin: {
    'text/plain': 'Big news!\n\nWe shipped it.\n• fast\n• small\n#launch',
    'text/html': `<meta charset='utf-8'><span dir="ltr" style="color:rgba(0,0,0,.9)">Big news!<span><br></span><span><br></span>We shipped it.<span><br></span>• fast<span><br></span>• small<span><br></span><a href="https://www.linkedin.com/feed/hashtag/launch"><span class="visually-hidden">hashtag</span><span aria-hidden="true"><span>#</span>launch</span></a></span>`,
  },
  web: {
    'text/plain': 'T',
    'text/html': `<meta charset='utf-8'><article><h2 style="box-sizing:border-box">Title<a href="#t" class="anchor"><svg><path/></svg></a></h2><p>Some <a href="https://x.com/a">link</a> and <code>code</code>.</p><blockquote><p>Quote</p></blockquote><ul>\n<li>one</li>\n<li>two\n<ol>\n<li>deep</li>\n</ol>\n</li>\n</ul><pre><code class="language-js">a\n  b</code></pre><dl><dt>Term</dt><dd>Def</dd></dl></article>`,
  },
  aiChatHtml: {
    'text/plain': 'x',
    'text/html': `<meta charset='utf-8'><h2 data-start="0">Plan</h2><p data-start="1">Do <strong>this</strong>:</p><ol data-start="2"><li data-start="3"><p>First</p><ul><li><p>sub</p></li></ul></li><li><p>Second</p><pre class="overflow-visible!"><div class="contain-inline-size"><div class="flex">ts</div><div class="sticky"><button>Copy code</button></div><div class="overflow-y-auto"><code class="whitespace-pre! language-ts"><span><span>const</span></span><span> a = 1\nlet b\n</span></code></div></div></pre></li></ol><div class="table"><table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td><strong>x</strong></td><td>y</td></tr></tbody></table></div>`,
  },
  aiChatCopyButton: {
    'text/plain': '## Plan\n\nDo **this**:\n\n1. First\n   - sub\n2. Second\n\n   ```ts\n   const a = 1\n   ```\n\n| A | B |\n|---|---|\n| x | y |',
  },
  slack: {
    'text/plain': 'hi\none\ntwo',
    'text/html': `<meta charset='utf-8'><div class="p-rich_text_section">hi <b data-stringify-type="bold">bold</b></div><ul data-stringify-type="unordered-list" class="p-rich_text_list" data-indent="0"><li data-stringify-indent="0">one</li></ul><ul data-indent="1"><li data-stringify-indent="1">two</li></ul>`,
  },
  outlookGmail: {
    'text/plain': 'x',
    'text/html': `<div dir="ltr">Hi,<div><br></div><div>See below.</div><div><br></div><table width="100%"><tr><td><p>Layout <b>one</b></p><p>two</p></td></tr></table><div>Bye</div></div>`,
  },
  notion: { 'text/plain': '- [ ] a\n- [x] b', 'text/html': `<meta charset='utf-8'><ul>\n<li>[ ] a</li>\n<li>[x] b</li>\n</ul>\n<!-- notionvc: 1 -->` },
  wordListOnly: {
    'text/plain': '·\tFirst\n·\tSecond',
    'text/html': `<html xmlns:w="urn:schemas-microsoft-com:office:word"><body>${wordItem(1, '·', 'First')}${wordItem(1, '·', 'Second')}</body></html>`,
  },
  bulletText: { 'text/plain': 'Notes\n• one\n• two' },
} satisfies Record<string, Record<string, string>>
