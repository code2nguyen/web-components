# @c2n/flow

`c2-flow` draws a pipeline or dependency graph on a pannable, zoomable canvas: steps with a status, smooth edges, a
built-in auto layout, draggable nodes saved to `localStorage`, a hover card and a context menu.

```html
<c2-flow
  storage-key="pipeline:ci"
  nodes='[{"id":"build","label":"Build","status":"success"},{"id":"test","label":"Test","status":"running"}]'
  edges='[{"source":"build","target":"test"}]'
></c2-flow>
```

- **Data:** `nodes` (`id`, `label`, `status`, `description`, `meta`, `details`, `position`, `rows`, `data`) and `edges`
  (`source`, `target`, `label`, `sourceSide`, `targetSide`, `sourcePort`, `targetPort`, `sourceMarker`,
  `targetMarker`, `rate`), as properties or JSON attributes. Statuses: `pending`, `current`, `running`, `success`, `warning`,
  `error`, `skipped`. Edges take their style from the statuses at both ends.
- **Sides:** an edge runs from the outgoing side of the `direction` to the incoming one, unless it names a `sourceSide`
  or `targetSide` (`top`, `right`, `bottom`, `left`): it then leaves and arrives perpendicular to those sides, in
  either `edge-type`. A side left out keeps its default; the auto layout ignores sides.
- **Rows and ports (schema diagrams):** a node's `rows` (`id`, `label`, `meta`, `icon`, `details`) are drawn under its
  label, and each is a port: an edge with `sourcePort`/`targetPort` meets that row on the side facing the other end.
  `sourceMarker`/`targetMarker` draw `arrow`, `none` or a crow's-foot `one`, `zero-one`, `many`, `one-many`,
  `zero-many`. Hovering a row highlights its edges. `row-limit` (or a node's `rowLimit`)
  folds the rows past it into a "+ N more" row (rows an edge meets stay); `toggleRows()` and `rows-toggle`.
- **Layout:** layered auto layout along `direction` (`LR` or `TB`); cycles are allowed and drawn as back edges.
  Dragging (or Alt+arrow) makes a custom layout, saved with the direction under `storage-key`. A saved layout is
  merged into a changed graph: kept nodes stay, new ones are placed next to their neighbours. `getLayout()`,
  `setLayout()`, `resetLayout()`; `locked` turns dragging off.
- **View:** fitting (first render, `fitView()`, a resize or new data before the user pans or zooms) scales the graph
  to the box, never above 100% nor below `fit-min-zoom` (default 0.25, held to 0.25–1). A flow too large at that
  zoom shows its start: the first rank at the left (`LR`) or top (`TB`) edge, centred across when it fits. Zooming by
  hand still goes from 25% to 200%.
- **Context menu:** right-click, long-press or Shift+F10 for zoom in / out, fit view, direction, auto layout and lock
  layout, plus **Show details** on a node. `renderContextMenu({ node, defaultItems })` replaces or extends the rows;
  added rows fire `flow-menu-select`. `no-context-menu` turns it off.
- **Hover card:** status, description and `details` of the hovered or focused node, after `open-delay`. `renderCard` or a
  `card:<id>` slot replaces it; `no-card` turns it off.
- **Custom nodes:** `renderNode(context)` returns a Lit template, a node or a string; or render into the `node:<id>` slot.
- **Architecture:** `groups` (`{ id, label, group, icon, color, background }`) draws nested frames round the nodes that name them as their
  `group`, and the layout keeps each in one piece. Node shapes include `database`, `queue` and `cloud`; an edge's `line` is
  `solid`, `dashed` or `dotted`.
- **Movement:** `send({ source, target, kind, label, duration, color, data })` makes a message travel along an edge as a
  beam of light (back along it for a reply) and resolves when it arrives; `renderMessage` draws its label. A `rate` on
  an edge draws steady traffic.
- **Playback:** `recording` (messages with `at` and `note`) is a run to replay: `play()`, `pause()`, `seek(time)`,
  `playback-rate`, `playback`, `playback-change`; `follow` keeps the message in view. `c2-flow-player` is the control bar.
- **Events:** `node-click`, `selection-change`, `layout-change`, `flow-menu-select`, `message-arrive`, `message-click`, `playback-change`
  (none bubble).
- **Keyboard:** arrows follow edges, Enter selects, Alt+arrow moves, Ctrl/⌘ + `+` / `-` zoom and Ctrl/⌘ + `0` fits while focus is in the flow. Ctrl/⌘ + wheel zooms.
- Theme it with the `--c2-flow--*` variables: canvas, dot grid, rank and node gaps, node box, edges, status colours and
  card.

## c2-flow-editor

`c2-flow-editor` (`@c2n/flow/flow-editor.js`) is a `c2-flow` the user draws. The app applies each change: the editor never
changes `nodes` or `edges` itself. Use `c2-flow` for a graph that is only read.

```html
<c2-flow-editor nodes='[{"id":"idea","label":"Idea"},{"id":"draft","label":"Draft"}]' edges='[{"source":"idea","target":"draft"}]'></c2-flow-editor>
```

- **Nodes:** double-click empty canvas (unless `no-double-click-add`), press `N` or call `addNode()` →
  `node-add { position, source? }`; give the new node that `position`. `dragNewNode(event)` drags one in from a toolbar
  button. Double-click a node, F2, or Enter on the selected node → inline field → `node-edit { id, label }`;
  `editLabel(id)` opens it from script and `commitEdit()` saves it. Delete or Backspace → `node-delete { id }`.
- **Edges:** drag one of the four handles on a node's sides onto another node → `edge-add { source, target, sourceSide,
  targetSide }` (the target side is the handle dropped on, else the side nearest the pointer; no self-loops, no
  duplicates), onto empty canvas → `node-add` with `source`, `sourceSide` and `targetSide`. `C`, then arrows or Tab and
  Enter, connects from the keyboard. A click or `E` selects an edge: Delete → `edge-delete`, Enter, F2 or a double-click →
  `edge-edit { source, target, label }`; `editEdgeLabel(source, target)` opens it from script.
- **Rows:** nodes with `rows` connect row to row (`sourcePort`, `targetPort`). A grip, `R` or the row's menu reorders them:
  `row-move { id, row, from, to }`.
- **Layout:** the other nodes never move when the graph changes; their positions are kept as a custom layout.
- **Text and look:** the `flow` and `flow-editor` message catalogs, and the `--c2-flow__*` variables of `c2-flow`.
