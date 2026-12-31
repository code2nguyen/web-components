import type { Page } from '@playwright/test'
import { test, expect, accessible, hostAria, isApple } from '../../../../tests/component-fixture'
import type { MindMapEditor } from '../src/mind-map-editor'
import type { MindMapNode } from '../src/mind-map-types'
import {
  box,
  childLabels,
  copy,
  dataOf,
  drag,
  events,
  focusTopic,
  focusedId,
  host,
  mindMapEditor,
  paste,
  plan,
  record,
  render,
  settle,
  small,
  status,
  topic,
} from './helpers'

// The scenario page sizes every map to 900 × 520 with no motion (see scenarios.html), so a layout lands at once.

test.describe('accessibility', () => {
  test('is the tree of c2-mind-map, with one tab stop, and writes no attribute on the host', async ({ page, renderScenario }) => {
    await renderScenario('<div id="spot"></div>')
    const attributes = await page.evaluate(async (data) => {
      const map = document.createElement('c2-mind-map-editor') as MindMapEditor
      map.data = data
      document.querySelector('#spot')!.append(map)
      await map.updateComplete
      map.addChild('a')
      await map.updateComplete
      return map.getAttributeNames()
    }, small)
    expect(attributes).toEqual([])
    await settle(page)
    await expect(host(page)).toHaveHostAria('role', 'tree')
    await expect(page.getByRole('treeitem')).toHaveCount(8)
    await expect(host(page).locator('[role="treeitem"][tabindex="0"]')).toHaveCount(1)
  })

  test('the description names the keys, and the way out of the map', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(small))
    const description = await hostAria(host(page), 'aria-description')
    // ariaDescription on ElementInternals is not in every browser yet; where it is, it reads the keys.
    if (test.info().project.name === 'chromium') expect(description).not.toBeNull()
    if (description !== null) expect(description).toContain('Escape, then Tab, leaves the map')
  })
})

test.describe('editing', () => {
  test('Tab adds a subtopic in the editor; typing and Enter name it', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(small))
    await record(page)
    await focusTopic(page, 'Alpha')
    await page.keyboard.press('Tab')
    const editor = host(page).getByRole('textbox', { name: 'Edit topic' })
    await expect(editor).toBeFocused()
    await expect(editor).toHaveValue('New topic')
    await expect(status(page)).toHaveText('Added a subtopic of Alpha')
    await page.keyboard.type('Four')
    await page.keyboard.press('Enter')
    await expect(editor).toHaveCount(0)
    await expect(topic(page, 'Four').first()).toBeVisible()
    expect(await childLabels(page, 'a')).toEqual(['One', 'Two', 'Three', 'Four'])
    const newId = await focusedId(page)
    expect(await host(page).evaluate((map: MindMapEditor, id) => map.getNode(id!)?.label, newId)).toBe('Four')
    await expect(topic(page, 'Four').first()).toHaveAttribute('aria-level', '3')
    const changes = (await events(page)).filter((event) => event.type === 'change')
    expect(changes.map((event) => event.detail.action!.type)).toEqual(['add', 'edit'])
    expect(changes[0].detail.action!.parent!.id).toBe('a')
    expect(changes[0].detail.action!.index).toBe(3)
    expect(changes[1].detail.data!.children![0].children![3].label).toBe('Four')
    expect(changes.every((event) => event.bubbles)).toBe(true)
    // The new subtopic is drawn right of its parent, below the old last subtopic.
    const three = await box(topic(page, 'Three'))
    const four = await box(topic(page, 'Four').first())
    expect(four.y).toBeGreaterThan(three.y)
    expect(Math.abs(four.x - three.x)).toBeLessThan(1)
  })

  test('Insert adds a subtopic, Enter a sibling after, Shift+Enter one before, and Enter on the centre a subtopic', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(small))
    await focusTopic(page, 'Two')
    await page.keyboard.press('Insert')
    await page.keyboard.press('Escape')
    expect((await host(page).evaluate((map: MindMapEditor) => map.getNode('a2')?.children ?? [])).map((child) => child.label)).toEqual(['New topic'])
    await focusTopic(page, 'Two')
    await page.keyboard.press('Enter')
    await page.keyboard.type('After')
    await page.keyboard.press('Enter')
    await focusTopic(page, 'Two')
    await page.keyboard.press('Shift+Enter')
    await page.keyboard.type('Before')
    await page.keyboard.press('Enter')
    expect(await childLabels(page, 'a')).toEqual(['One', 'Before', 'Two', 'After', 'Three'])
    await focusTopic(page, 'Trip')
    await page.keyboard.press('Enter')
    await page.keyboard.type('Charlie')
    await page.keyboard.press('Enter')
    expect(await childLabels(page, 'root')).toEqual(['Alpha', 'Bravo', 'Charlie'])
    await expect(topic(page, 'Charlie')).toHaveAttribute('aria-level', '2')
  })

  test('F2 edits, Escape cancels, typing a character starts editing with it, and leaving the field commits', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(small))
    await record(page)
    const editor = host(page).getByRole('textbox', { name: 'Edit topic' })
    await focusTopic(page, 'One')
    await page.keyboard.press('F2')
    await expect(editor).toHaveValue('One')
    await page.keyboard.type(' more')
    await page.keyboard.press('Escape')
    await expect(editor).toHaveCount(0)
    expect(await focusedId(page)).toBe('a1')
    await expect(topic(page, 'One')).toBeVisible()

    await page.keyboard.press('X')
    await expect(editor).toHaveValue('X')
    await page.keyboard.type('ray')
    // Shift+Enter is a line break; Enter commits.
    await page.keyboard.press('Shift+Enter')
    await page.keyboard.type('two')
    await page.keyboard.press('Enter')
    expect(await host(page).evaluate((map: MindMapEditor) => map.getNode('a1')?.label)).toBe('Xray\ntwo')
    await expect(status(page)).toHaveText('Renamed to Xray two')

    await page.keyboard.press('F2')
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type('Blurred')
    await page.locator('#after').focus()
    expect(await host(page).evaluate((map: MindMapEditor) => map.getNode('a1')?.label)).toBe('Blurred')

    // A blank label is not saved.
    await focusTopic(page, 'Blurred')
    await page.keyboard.press('F2')
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.press('Backspace')
    await page.keyboard.press('Enter')
    expect(await host(page).evaluate((map: MindMapEditor) => map.getNode('a1')?.label)).toBe('Blurred')
    const edits = (await events(page)).filter((event) => event.type === 'change').map((event) => event.detail.action!.type)
    expect(edits).toEqual(['edit', 'edit'])
  })

  test('Tab in the editor commits and adds a subtopic; a double-click and the + button edit and add', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(small))
    await topic(page, 'Bravo').dblclick()
    const editor = host(page).getByRole('textbox', { name: 'Edit topic' })
    await expect(editor).toBeFocused()
    await page.keyboard.type('Beta')
    await page.keyboard.press('Tab')
    await expect(editor).toHaveValue('New topic')
    await page.keyboard.press('Enter')
    expect(await host(page).evaluate((map: MindMapEditor) => map.getNode('b')?.label)).toBe('Beta')
    expect(await childLabels(page, 'b')).toEqual(['Four', 'New topic'])

    await topic(page, 'Two').click()
    const add = topic(page, 'Two').locator('.add')
    await expect(add).toBeVisible()
    await add.click()
    await expect(editor).toBeFocused()
    await page.keyboard.press('Enter')
    expect((await host(page).evaluate((map: MindMapEditor) => map.getNode('a2')?.children ?? [])).length).toBe(1)
  })

  test('Delete removes a topic and its subtopics and focuses the previous sibling, else the parent; the centre stays', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(plan))
    await record(page)
    await focusTopic(page, 'Launch event')
    await page.keyboard.press('Delete')
    await expect(topic(page, 'Launch event')).toHaveCount(0)
    await expect(topic(page, 'Venue')).toHaveCount(0)
    expect(await focusedId(page)).toBe('seo')
    const undo = (await isApple(page)) ? '⌘+Z' : 'Ctrl+Z'
    await expect(status(page)).toHaveText(`Deleted Launch event and 2 subtopics. ${undo} to undo`)
    const change = (await events(page)).find((event) => event.type === 'change')!
    expect(change.detail.action).toMatchObject({ type: 'delete', index: 2 })
    expect(change.detail.action!.node.id).toBe('event')
    expect(change.detail.action!.parent!.id).toBe('mkt')

    await focusTopic(page, 'Search')
    await page.keyboard.press('Backspace')
    expect(await focusedId(page)).toBe('ads')
    await expect(status(page)).toHaveText(`Deleted Search. ${undo} to undo`)
    await page.keyboard.press('Backspace')
    expect(await focusedId(page)).toBe('mkt')

    await focusTopic(page, 'Q3 launch')
    await page.keyboard.press('Delete')
    await expect(topic(page, 'Q3 launch')).toHaveCount(1)
  })

  test('Alt + the arrows move a topic: reorder, promote and nest', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(small))
    await focusTopic(page, 'One')
    await page.keyboard.press('Alt+ArrowDown')
    expect(await childLabels(page, 'a')).toEqual(['Two', 'One', 'Three'])
    await expect(status(page)).toHaveText('Moved One to position 2 of 3')
    expect(await focusedId(page)).toBe('a1')
    await page.keyboard.press('Alt+ArrowUp')
    await page.keyboard.press('Alt+ArrowUp')
    expect(await childLabels(page, 'a')).toEqual(['One', 'Two', 'Three'])
    // Away from the centre: into the previous sibling. On the right side, that is →.
    await focusTopic(page, 'Two')
    await page.keyboard.press('Alt+ArrowRight')
    expect(await childLabels(page, 'a1')).toEqual(['Two'])
    await expect(status(page)).toHaveText('Moved Two into One')
    await expect(topic(page, 'Two')).toHaveAttribute('aria-level', '4')
    // Toward the centre: next to the parent.
    await page.keyboard.press('Alt+ArrowLeft')
    expect(await childLabels(page, 'a')).toEqual(['One', 'Two', 'Three'])
    await page.keyboard.press('Alt+ArrowLeft')
    expect(await childLabels(page, 'root')).toEqual(['Alpha', 'Two', 'Bravo'])
    await expect(topic(page, 'Two')).toHaveAttribute('aria-level', '2')
    // The left side is mirrored: ← nests, → promotes.
    await focusTopic(page, 'Four')
    await page.keyboard.press('Alt+ArrowRight')
    expect(await childLabels(page, 'root')).toEqual(['Alpha', 'Two', 'Bravo', 'Four'])
    const root = await box(topic(page, 'Trip'))
    expect((await box(topic(page, 'Four'))).cx).toBeLessThan(root.cx)
  })

  test('Ctrl+Z undoes and Ctrl+Shift+Z redoes; the methods do the same', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(small))
    await record(page)
    await focusTopic(page, 'Two')
    await page.keyboard.press('Delete')
    await focusTopic(page, 'Bravo')
    await page.keyboard.press(' ')
    await page.keyboard.press('ControlOrMeta+z')
    await expect(topic(page, 'Four')).toBeVisible()
    await expect(status(page)).toHaveText('Undone')
    await page.keyboard.press('ControlOrMeta+z')
    await expect(topic(page, 'Two')).toBeVisible()
    expect(await childLabels(page, 'a')).toEqual(['One', 'Two', 'Three'])
    // The selection comes back with the step.
    expect(await focusedId(page)).toBe('a2')
    await page.keyboard.press('ControlOrMeta+z')
    await expect(status(page)).toHaveText('Nothing to undo')
    await page.keyboard.press('ControlOrMeta+Shift+z')
    expect(await childLabels(page, 'a')).toEqual(['One', 'Three'])
    await expect(status(page)).toHaveText('Redone')
    expect(await host(page).evaluate((map: MindMapEditor) => map.redo())).toBe(true)
    await expect(topic(page, 'Four')).toHaveCount(0)
    expect(await host(page).evaluate((map: MindMapEditor) => map.redo())).toBe(false)
    expect(await host(page).evaluate((map: MindMapEditor) => map.undo())).toBe(true)
    await expect(topic(page, 'Four')).toBeVisible()
    const types = (await events(page)).filter((event) => event.type === 'change').map((event) => event.detail.action!.type)
    expect(types).toEqual(['delete', 'collapse', 'undo', 'undo', 'redo', 'redo', 'undo'])
  })

  test('pasting an indented list adds it as subtopics', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(small))
    await focusTopic(page, 'Four')
    await paste(page, '- Ideas\n  - Sun\n  - Sea\n- Budget')
    expect(await childLabels(page, 'b1')).toEqual(['Ideas', 'Budget'])
    await expect(topic(page, 'Sea')).toHaveAttribute('aria-level', '5')
    await expect(status(page)).toHaveText('Pasted 4 topics into Four')
    expect(await copy(page)).toContain('- Ideas')
  })
})

test.describe('drag to reparent', () => {
  test('dropping a topic onto another makes it its last subtopic', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(plan))
    await record(page)
    const help = await box(topic(page, 'Help center'))
    const onboarding = await box(topic(page, 'Onboarding flow'))
    await drag(page, { x: help.cx, y: help.cy }, { x: onboarding.cx, y: onboarding.cy })
    await expect(topic(page, 'Onboarding flow')).toHaveClass(/drop-into/)
    await expect(topic(page, 'Help center')).toHaveClass(/drag-source/)
    await expect(host(page).locator('.ghost')).toHaveText('Help center')
    await page.mouse.up()
    expect(await childLabels(page, 'onb')).toEqual(['Help center'])
    expect(await childLabels(page, 'sup')).toEqual(['Agent training'])
    await expect(status(page)).toHaveText('Moved Help center into Onboarding flow')
    const change = (await events(page)).find((event) => event.type === 'change')!
    expect(change.detail.action).toMatchObject({ type: 'move', index: 0 })
    expect(change.detail.action!.parent!.id).toBe('onb')
    // The drop is not a click.
    expect((await events(page)).some((event) => event.type === 'node-click')).toBe(false)
  })

  test('dropping onto the lower edge of a sibling puts it after that sibling', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(plan))
    const onboarding = await box(topic(page, 'Onboarding flow'))
    const notes = await box(topic(page, 'Release notes'))
    await drag(page, { x: onboarding.cx, y: onboarding.cy }, { x: notes.cx, y: notes.y + notes.height - 2 })
    await expect(host(page).locator('path.drop-line')).toHaveCount(1)
    await page.mouse.up()
    expect(await childLabels(page, 'prod')).toEqual(['Pricing page', 'Release notes', 'Onboarding flow'])
  })

  test('Escape cancels a drag, and a topic cannot be dropped into its own subtopics', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(plan))
    const marketing = await box(topic(page, 'Marketing'))
    const product = await box(topic(page, 'Product'))
    await drag(page, { x: marketing.cx, y: marketing.cy }, { x: product.cx, y: product.cy })
    await expect(topic(page, 'Product')).toHaveClass(/drop-into/)
    await page.keyboard.press('Escape')
    await expect(host(page).locator('.ghost')).toHaveCount(0)
    await page.mouse.up()
    expect(await childLabels(page, 'prod')).toEqual(['Onboarding flow', 'Pricing page', 'Release notes'])
    await expect(status(page)).toHaveText('Move cancelled')

    const ads = await box(topic(page, 'Paid ads'))
    await drag(page, { x: marketing.cx, y: marketing.cy }, { x: ads.cx, y: ads.cy })
    await expect(topic(page, 'Paid ads')).not.toHaveClass(/drop-into/)
    await page.mouse.up()
    expect(await childLabels(page, 'root')).toEqual(['Marketing', 'Engineering', 'Product', 'Support'])
  })

  test('a drag on the empty canvas pans, and with no-drag a drag on a topic pans too', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(plan))
    const view = () => host(page).evaluate((map: MindMapEditor) => map.panZoom!.view)
    const canvas = await box(host(page).locator('c2-pan-zoom'))
    const before = await view()
    await page.mouse.move(canvas.x + 20, canvas.y + 20)
    await page.mouse.down()
    await page.mouse.move(canvas.x + 120, canvas.y + 80, { steps: 8 })
    await page.mouse.up()
    const after = await view()
    expect(after.x).toBeLessThan(before.x)
    expect(after.y).toBeLessThan(before.y)

    await host(page).evaluate(async (map: MindMapEditor) => {
      map.noDrag = true
      await map.updateComplete
    })
    const help = await box(topic(page, 'Help center'))
    await page.mouse.move(help.cx, help.cy)
    await page.mouse.down()
    await page.mouse.move(help.cx + 60, help.cy + 60, { steps: 8 })
    await page.mouse.up()
    expect((await view()).x).toBeLessThan(after.x)
    expect(await childLabels(page, 'sup')).toEqual(['Help center', 'Agent training'])
  })
})

test.describe('events', () => {
  test('a map moved in the page keeps its history and pastes once', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(small))
    await focusTopic(page, 'Two')
    await page.keyboard.press('Delete')
    await host(page).evaluate((map) => {
      const parent = map.parentElement!
      map.remove()
      parent.append(map)
    })
    await settle(page)
    await focusTopic(page, 'Four')
    await paste(page, '- Sun')
    expect(await childLabels(page, 'b1')).toEqual(['Sun'])
    await topic(page, 'One').dblclick()
    await expect(host(page).getByRole('textbox')).toBeFocused()
    await page.keyboard.press('Escape')
    await page.keyboard.press('ControlOrMeta+z')
    await page.keyboard.press('ControlOrMeta+z')
    expect(await childLabels(page, 'b1')).toEqual([])
    expect(await childLabels(page, 'a')).toEqual(['One', 'Two', 'Three'])
  })

  test('before-change is cancelable and a vetoed edit changes nothing', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(small))
    await record(page)
    await host(page).evaluate((map) =>
      map.addEventListener('before-change', (event) => {
        if ((event as CustomEvent<{ action: { type: string } }>).detail.action.type === 'delete') event.preventDefault()
      }),
    )
    await focusTopic(page, 'Two')
    await page.keyboard.press('Delete')
    await expect(topic(page, 'Two')).toBeVisible()
    expect(await childLabels(page, 'a')).toEqual(['One', 'Two', 'Three'])
    const logged = await events(page)
    expect(logged.filter((event) => event.type === 'before-change').map((event) => event.detail.action!.type)).toEqual(['delete'])
    expect(logged.some((event) => event.type === 'change')).toBe(false)
    // The rest still goes through, and `data` is the new map.
    await page.keyboard.press(' ')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press(' ')
    expect((await dataOf(page))!.children![0].collapsed).toBe(true)
  })

  test('setting data replaces the map and clears the undo history', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(small))
    await focusTopic(page, 'Two')
    await page.keyboard.press('Delete')
    await host(page).evaluate(async (map: MindMapEditor) => {
      map.data = { id: 'n', label: 'New map', children: [{ id: 'x', label: 'Only' }] }
      await map.updateComplete
    })
    await settle(page)
    await expect(page.getByRole('treeitem')).toHaveCount(2)
    expect(await host(page).evaluate((map: MindMapEditor) => map.undo())).toBe(false)
    await expect(topic(page, 'New map')).toHaveAttribute('tabindex', '0')
  })
})

test.describe('tab and focus', () => {
  test('Tab adds a subtopic, so Escape then Tab leaves; Tab from outside comes back to the selection', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(small))
    await focusTopic(page, 'Bravo')
    await page.keyboard.press('Escape')
    const board = host(page).locator('.board')
    await expect(board).toBeFocused()
    await expect(board).toHaveAttribute('role', 'group')
    await expect(board).toHaveAttribute('aria-label', 'Mind map canvas')
    await page.keyboard.press('Tab')
    await expect(page.locator('#after')).toBeFocused()
    expect(await childLabels(page, 'b')).toEqual(['Four'])
    await page.keyboard.press('Shift+Tab')
    expect(await focusedId(page)).toBe('b')
    // From the canvas, an arrow goes back to the selected topic.
    await page.keyboard.press('Escape')
    await expect(board).toBeFocused()
    await page.keyboard.press('ArrowDown')
    expect(await focusedId(page)).toBe('b')
  })

  test('a clicked topic lets go of the focus, with Shift+Tab, and with Escape then Tab', async ({ page, renderScenario, tab }) => {
    await render(page, renderScenario, mindMapEditor(small))
    await page.locator('main').evaluate((main) => main.insertAdjacentHTML('afterbegin', '<button id="before">Before</button>'))
    await topic(page, 'Bravo').click()
    await tab(true)
    await expect(page.locator('#before')).toBeFocused()
    await topic(page, 'Bravo').click()
    await page.keyboard.press('Escape')
    await expect(host(page).locator('.board')).toBeFocused()
    await tab()
    await expect(page.locator('#after')).toBeFocused()
    expect(await childLabels(page, 'b')).toEqual(['Four'])
  })
})

test.describe('localization', () => {
  test('speaks the language of the page', async ({ page, renderScenario }) => {
    await render(page, renderScenario, `<div lang="fr">${mindMapEditor(small).replace('label="Launch plan" ', '')}</div>`)
    await expect(host(page)).toHaveHostAria('aria-label', 'Carte mentale')
    await expect(host(page)).toHaveHostAria('aria-roledescription', 'carte mentale')
    await expect(topic(page, 'Alpha')).toHaveAttribute('aria-roledescription', 'sujet')
    await focusTopic(page, 'Alpha')
    await page.keyboard.press('Tab')
    await expect(host(page).getByRole('textbox', { name: 'Modifier le sujet' })).toHaveValue('Nouveau sujet')
    await expect(status(page)).toHaveText('Sous-sujet ajouté à Alpha')
  })
})

test.describe('motion and extras', () => {
  /** Adds a sibling of One, which pushes Three down, and leaves its editor open. */
  async function moves(page: Page) {
    await page.locator('c2-mind-map-editor').evaluate((map: HTMLElement) => map.style.setProperty('--c2-mind-map--transition-duration', '1500ms'))
    await focusTopic(page, 'One')
    const before = await box(topic(page, 'Three'))
    await host(page).evaluate((map: MindMapEditor) => map.addSibling('a1'))
    await settle(page)
    const during = await box(topic(page, 'Three'))
    return { before, during }
  }

  test('after an edit, topics glide to their new place', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(small))
    await page.locator('c2-mind-map-editor').evaluate((map: HTMLElement) => map.style.setProperty('--c2-mind-map--transition-duration', '1500ms'))
    await focusTopic(page, 'One')
    // Three's place on every frame of the 1.5 s glide, recorded in the page: round trips from the test runner take
    // most of the glide on a slow CI machine, so a position read from the test can already be the last one.
    const ys = await host(page).evaluate(async (map: MindMapEditor) => {
      const three = () => map.shadowRoot!.querySelector('[aria-label="Three"]')!.getBoundingClientRect().y
      const ys = [three()]
      map.addSibling('a1')
      const end = performance.now() + 1700
      while (performance.now() < end) {
        await new Promise((resolve) => requestAnimationFrame(resolve))
        ys.push(three())
      }
      return ys
    })
    // The editor stays open: closing it changes the new topic's height (by 10px in WebKit) and moves Three again.
    const before = ys[0]
    const final = ys.at(-1)!
    expect(final).toBeGreaterThan(before + 2)
    // On its way, Three passes places between where it was and where it ends up: it glides rather than jumps.
    expect(ys.some((y) => y > before + 1 && y < final - 1)).toBe(true)
  })

  test('under reduced motion, topics jump', async ({ page, renderScenario }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await render(page, renderScenario, mindMapEditor(small))
    // The editor stays open: closing it changes the new topic's height (by 10px in WebKit) and moves Three again.
    const { before, during } = await moves(page)
    expect(during.y).toBeGreaterThan(before.y)
    await page.waitForTimeout(300)
    expect((await box(topic(page, 'Three'))).y).toBeCloseTo(during.y, 1)
  })

  test('the editor and the canvas pass the audit', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(plan, 'controls'))
    await focusTopic(page, 'Pricing page')
    await page.keyboard.press('F2')
    await accessible(page)
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await expect(host(page).locator('.board')).toBeFocused()
    await accessible(page)
  })
})

test.describe('review fixes', () => {
  test('with a one-sided layout a reorder announces the real position and writes no side', async ({ page, renderScenario }) => {
    await render(
      page,
      renderScenario,
      mindMapEditor(
        {
          id: 'r',
          label: 'R',
          children: [
            { id: 'a', label: 'A' },
            { id: 'b', label: 'B' },
            { id: 'c', label: 'C' },
          ],
        },
        'layout="right"',
      ),
    )
    await focusTopic(page, 'A')
    await page.keyboard.press('Alt+ArrowDown')
    expect(await childLabels(page, 'r')).toEqual(['B', 'A', 'C'])
    await expect(status(page)).toHaveText('Moved A to position 2 of 3')
    expect((await dataOf(page))!.children!.some((child) => 'side' in child)).toBe(false)
    await page.keyboard.press('Enter')
    await page.keyboard.press('Escape')
    expect((await dataOf(page))!.children!.some((child) => 'side' in child)).toBe(false)
  })

  test('select() and edit() under a folded topic unfold it in one step and select the topic itself', async ({ page, renderScenario }) => {
    const folded = {
      id: 'r',
      label: 'R',
      children: [
        { id: 'a', label: 'A', side: 'right', collapsed: true, children: [{ id: 'a1', label: 'A1', collapsed: true, children: [{ id: 'x', label: 'Deep' }] }] },
      ],
    }
    await render(page, renderScenario, mindMapEditor(folded as MindMapNode))
    await record(page)
    await host(page).evaluate((map: MindMapEditor) => map.edit('x'))
    await expect(host(page).getByRole('textbox', { name: 'Edit topic' })).toBeFocused()
    await expect(topic(page, 'Deep')).toHaveAttribute('aria-selected', 'true')
    await expect(topic(page, 'A')).toHaveAttribute('aria-selected', 'false')
    await page.keyboard.press('Escape')
    const changes = (await events(page)).filter((event) => event.type === 'change')
    expect(changes.map((event) => event.detail.action!.type)).toEqual(['expand'])
    expect(changes[0].detail.action!.node.id).toBe('a')
    expect(changes[0].detail.data!.children![0].collapsed).toBe(false)
    expect(changes[0].detail.data!.children![0].children![0].collapsed).toBe(false)
    // One undo step folds both back.
    expect(await host(page).evaluate((map: MindMapEditor) => map.undo())).toBe(true)
    await expect(topic(page, 'A1')).toHaveCount(0)
    expect(await host(page).evaluate((map: MindMapEditor) => map.undo())).toBe(false)
  })
})

test('an edit keeps the zoom: adding a subtopic does not re-fit the map', async ({ page, renderScenario }) => {
  await render(page, renderScenario, mindMapEditor(plan))
  const zoom = () => host(page).evaluate((map: MindMapEditor) => map.panZoom!.zoom)
  const before = await zoom()
  await focusTopic(page, 'Search')
  await page.keyboard.press('Tab')
  await page.keyboard.type('A topic with a rather longer label')
  await page.keyboard.press('Enter')
  await settle(page)
  expect(await zoom()).toBeCloseTo(before, 6)
})

test.describe('second review fixes', () => {
  test('setColor() on a deeper topic colours its branch, and the central topic has none', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(small))
    expect(await host(page).evaluate((map: MindMapEditor) => map.setColor('a2', '#7c3aed'))).toBe(true)
    await expect.poll(() => topic(page, 'Alpha').evaluate((element) => getComputedStyle(element).borderTopColor)).toBe('rgb(124, 58, 237)')
    const data = (await dataOf(page))!
    expect(data.children![0].color).toBe('#7c3aed')
    expect(data.children![0].children![1].color).toBeUndefined()
    expect(await host(page).evaluate((map: MindMapEditor) => map.setColor('root', '#7c3aed'))).toBe(false)
  })

  test('dropping a topic where it already is changes nothing and adds no undo step', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(plan))
    await record(page)
    const price = await box(topic(page, 'Pricing page'))
    const onboarding = await box(topic(page, 'Onboarding flow'))
    await page.mouse.move(price.cx, price.cy)
    await page.mouse.down()
    await page.mouse.move(onboarding.cx, onboarding.y + onboarding.height - 2, { steps: 10 })
    // A real drop target: after Onboarding flow, which is where Pricing page already is.
    await expect(host(page).locator('path.drop-line')).toHaveCount(1)
    await page.mouse.up()
    expect(await childLabels(page, 'prod')).toEqual(['Onboarding flow', 'Pricing page', 'Release notes'])
    expect((await events(page)).some((event) => event.type === 'change' || event.type === 'before-change')).toBe(false)
    expect(await host(page).evaluate((map: MindMapEditor) => map.undo())).toBe(false)
  })
})

test.describe('on a page', () => {
  test('a finger drags a topic, except with no-drag, where it scrolls the page', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(plan))
    const touch = () => topic(page, 'Marketing').evaluate((element) => getComputedStyle(element).touchAction)
    expect(await touch()).toBe('none')
    await host(page).evaluate((map: MindMapEditor) => (map.noDrag = true))
    await settle(page)
    expect(await touch()).toBe('auto')
  })

  test('a pinch with one finger on a topic zooms the map and leaves the topic where it is', async ({ page, renderScenario }) => {
    await render(page, renderScenario, mindMapEditor(plan))
    const zoom = () => host(page).evaluate((map: MindMapEditor) => map.panZoom!.zoom)
    const [before, data] = [await zoom(), await dataOf(page)]
    await topic(page, 'Marketing').evaluate((element) => {
      const viewport = (element.getRootNode() as ShadowRoot).querySelector('c2-pan-zoom')!.shadowRoot!.querySelector('[part="viewport"]')!
      // No real finger is down, and Firefox reports the capture of one that is not.
      element.setPointerCapture = () => {}
      const { left, top } = element.getBoundingClientRect()
      const fire = (target: Element, type: string, pointerId: number, x: number, y: number) =>
        target.dispatchEvent(
          new PointerEvent(type, {
            pointerId,
            pointerType: 'touch',
            isPrimary: pointerId === 1,
            button: type === 'pointermove' ? -1 : 0,
            clientX: left + x,
            clientY: top + y,
            bubbles: true,
            composed: true,
          }),
        )
      fire(element, 'pointerdown', 1, 10, 10)
      fire(element, 'pointermove', 1, 10, 30)
      fire(viewport, 'pointerdown', 2, 10, -70)
      fire(viewport, 'pointermove', 2, 10, -170)
      fire(element, 'pointerup', 1, 10, 30)
      fire(viewport, 'pointerup', 2, 10, -170)
    })
    await settle(page)
    expect(await zoom()).toBeCloseTo(before * 2, 3)
    await expect(host(page).locator('.dragging, [part~="ghost"]')).toHaveCount(0)
    expect(await dataOf(page)).toEqual(data)
  })

  test('an app that writes each edit back sees the map where it would be without', async ({ page, renderScenario }) => {
    const folded = { ...plan, children: plan.children!.map((node) => ({ ...node, collapsed: true })) }
    /** Where the central topic is once a branch on its left opened, which grows the board on that side. */
    const edited = async (echo: boolean) => {
      await render(page, renderScenario, mindMapEditor(folded, 'style="width: 340px"'))
      await host(page).evaluate((map: MindMapEditor, back) => {
        if (back) map.addEventListener('change', () => (map.data = structuredClone(map.data)))
        // An edit that opens no text field: a field takes the focus, and each browser shows it in its own way.
        map.fold('eng', false)
      }, echo)
      await settle(page)
      await expect(topic(page, 'Performance')).toBeVisible()
      return box(topic(page, 'Q3 launch'))
    }
    const [alone, echoed] = [await edited(false), await edited(true)]
    expect(Math.abs(alone.x - echoed.x)).toBeLessThan(1)
    expect(Math.abs(alone.y - echoed.y)).toBeLessThan(1)
  })
})
