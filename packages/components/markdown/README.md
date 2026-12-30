# Markdown

`c2-markdown` ships in the single `@c2n/components` package.

```bash
npm install @c2n/components marked
```

Add `shiki` for highlighted code, `temml` for math and `mermaid` for diagrams. Bundlers that resolve dynamic imports at build time may require all three.

```js
import '@c2n/components/markdown'
```

A safe markdown renderer: CommonMark and GitHub-flavoured markdown, TeX math (`c2-math`), Mermaid diagrams (`c2-mermaid`) and highlighted code (`c2-code-viewer`), for chat answers and documents.

```html
<c2-markdown>
  <script type="text/markdown">
    # Release notes

    - **Table**: column pinning
    - Area: $A = \pi r^2$
  </script>
</c2-markdown>
```

- Safe by construction: rendered from tokens with Lit, never `innerHTML`; raw HTML is shown as code; links and images keep only `http(s)`/relative URLs (links also `mailto:`/`tel:`), after an optional `urlTransform`.
- `image-policy="click"` makes images (rendered as `c2-image`) wait for a click, except `image-origins`.
- `math` (`dollar` | `bracket` | `off`), `breaks`, `heading-offset`, `heading-anchors`, `code` (`viewer` | `plain`) and `renderers` (custom templates per token type).
- `link-click` is cancelable for client-side routing or confirmation.

## Text that arrives in pieces

`c2-streaming-markdown` has its own import and everything `c2-markdown` has, the same safe rendering included.

```html
<c2-streaming-markdown streaming image-policy="click"></c2-streaming-markdown>
```

```js
import '@c2n/components/markdown/streaming-markdown'

const answer = document.querySelector('c2-streaming-markdown')
for await (const chunk of stream) answer.appendText(chunk)
answer.streaming = false
```

The text is revealed at the steady pace of `c2-streaming-text` (`reveal`, `--c2-markdown__reveal--*`), only the growing block re-renders, the unfinished end is healed, and `reveal-end` fires when the display has caught up. The caret is `--c2-markdown__caret--content`.
