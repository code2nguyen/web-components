# `@c2n/components/chat-message-list`

A scrolling conversation log for chat rooms and chatbots. It follows new messages while the reader is at the bottom (including a reply that grows while it streams), keeps the reader's place once they scroll up, offers a jump-to-latest button with an unread count, and requests older history at the top without moving the view when it is prepended.

```bash
npm install @c2n/components
```

```html
<script type="module">
  import '@c2n/components/chat-message-list'
  import '@c2n/components/chat-message'
  import '@c2n/components/chat-input'
</script>

<div style="display: flex; flex-direction: column; height: 480px">
  <c2-chat-message-list has-more style="flex: 1">
    <c2-chat-message><span slot="title">Nova</span>Hi! How can I help?</c2-chat-message>
  </c2-chat-message-list>
  <c2-chat-input aria-label="Message"></c2-chat-input>
</div>

<script type="module">
  const list = document.querySelector('c2-chat-message-list')
  document.querySelector('c2-chat-input').addEventListener('submit-message', (event) => {
    const message = document.createElement('c2-chat-message')
    message.setAttribute('align', 'right')
    message.textContent = event.detail
    list.append(message)
    list.scrollToBottom('smooth')
  })
  list.addEventListener('load-older', async () => {
    list.loading = true
    const older = await fetchOlderMessages() // your history request, returning elements
    list.prepend(...older)
    list.loading = false
    list.hasMore = older.length > 0
  })
</script>
```

## Virtual history

For a long conversation, supply an immutable `items` array of chronological messages with stable, unique ids. Replace the array to prepend, append or update a message. The list only mounts the visible rows and a buffer. Each row is measured again as its content changes.

```js
const list = document.querySelector('c2-chat-message-list')
list.items = Array.from({ length: 100_000 }, (_, id) => ({ id, text: `Message ${id + 1}` }))
list.scrollToIndex(49_999)
```

For custom layouts, set `list.estimateItemHeight = ({ item, index }) => …` to return a row height in CSS pixels, excluding the gap. The list estimates local items up front and paged items as they arrive. Missing or invalid estimates use 64px. Once a row mounts, its measured height takes priority.

For a paged archive, assign `dataSource` with a known `total` and an async `getItems({ start, count, signal })` returning that range of messages. It takes precedence over `items`, which takes precedence over the default slot. Use `renderItem({ item, index })` for rich content and keep persistent state outside the rendered nodes. The `range-change` event gives the buffered range with an exclusive end. The `loading` and `error` slots can replace page feedback. Call `retry()` after a failure.

Slotted conversations use a focusable, polite log. Virtual conversations announce new arrivals separately so scrolling through history does not announce recycled rows. See `custom-elements.json` for the full API.
