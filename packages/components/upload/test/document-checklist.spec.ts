import type { Locator } from '@playwright/test'
import { accessible, expect, test, interceptFileChoosers } from '../../../../tests/component-fixture'
import type { DocumentChecklist, DocumentRequirement } from '../src/document-checklist'

const pdf = (name: string, contents = 'pdf') => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(contents) })

const requirements: DocumentRequirement[] = [
  { id: 'identity', label: 'Proof of identity', description: 'Passport or national ID card', status: 'approved', expires: '2031-03-03' },
  { id: 'address', label: 'Proof of address', status: 'in-review' },
  { id: 'statements', label: 'Bank statements', due: '2026-11-01', accept: '.pdf' },
  { id: 'payslip', label: 'Payslip', status: 'rejected', reason: 'the scan is blurry', due: '2026-11-30' },
  { id: 'insurance', label: 'Certificate of insurance', status: 'approved', expires: '2026-10-02' },
  { id: 'gift', label: 'Gift letter', optional: true },
]

const markup = (extra = '') =>
  `<c2-document-checklist today="2026-11-15" aria-label="Mortgage documents" ${extra} requirements='${JSON.stringify(requirements)}'></c2-document-checklist>`

const row = (checklist: Locator, id: string) => checklist.locator(`.row[data-id="${id}"]`)

test('shows each document with its status, dates and reason, and counts the required ones provided', async ({ page, renderScenario }) => {
  await renderScenario(markup())
  const checklist = page.locator('c2-document-checklist')
  await expect(checklist.getByText('2 of 5 required documents provided')).toBeVisible()
  await expect(row(checklist, 'identity').locator('[part="status"]')).toHaveText('Approved')
  await expect(row(checklist, 'identity')).toContainText('Expires Mar 3, 2031')
  await expect(row(checklist, 'address').locator('[part="status"]')).toHaveText('In review')
  await expect(row(checklist, 'statements').locator('[part="status"]')).toHaveText('Needed')
  await expect(row(checklist, 'statements')).toContainText('Overdue · due Nov 1, 2026')
  await expect(row(checklist, 'payslip')).toContainText('Rejected: the scan is blurry')
  await expect(row(checklist, 'insurance').locator('[part="status"]')).toHaveText('Expired')
  await expect(row(checklist, 'insurance')).toContainText('Expired Oct 2, 2026')
  await expect(row(checklist, 'gift')).toContainText('(optional)')
  // Approved and in-review rows are settled: no upload button.
  await expect(checklist.getByRole('button', { name: 'Upload Proof of identity' })).toHaveCount(0)
  await expect(checklist.getByRole('button', { name: 'Replace Payslip' })).toBeVisible()
})

test('uploads a file to the row whose button was pressed from the keyboard', async ({ page, renderScenario, tab }) => {
  interceptFileChoosers(page)
  await renderScenario(`<button>Before</button>${markup()}`)
  const checklist = page.locator('c2-document-checklist')
  await checklist.evaluate((element: DocumentChecklist) => {
    element.uploadHandler = (_file, { target, onProgress }) => {
      element.dataset.target = target
      onProgress(50)
      return { ok: true }
    }
  })
  await page.getByRole('button', { name: 'Before' }).focus()
  await tab()
  await expect(checklist.getByRole('button', { name: 'Upload Bank statements' })).toBeFocused()
  const chooser = page.waitForEvent('filechooser')
  await page.keyboard.press('Enter')
  const fileChooser = await chooser
  expect(fileChooser.isMultiple()).toBe(false)
  await fileChooser.setFiles(pdf('statements.pdf'))

  await expect(row(checklist, 'statements').locator('[part="status"]')).toHaveText('Uploaded')
  await expect(row(checklist, 'statements').getByText('statements.pdf')).toBeVisible()
  await expect(checklist).toHaveAttribute('data-target', 'statements')
  await expect(checklist.getByText('3 of 5 required documents provided')).toBeVisible()
  await expect(checklist.getByRole('button', { name: 'Replace Bank statements' })).toBeVisible()
})

test('a new file replaces the file of a single-file row; a wrong type is rejected', async ({ page, renderScenario }) => {
  await renderScenario(markup('auto-upload="false"'))
  const checklist = page.locator('c2-document-checklist')
  await checklist.evaluate((element: DocumentChecklist) => element.addFiles([new File(['a'], 'first.pdf', { type: 'application/pdf' })], 'statements'))
  await checklist.evaluate((element: DocumentChecklist) => element.addFiles([new File(['b'], 'second.pdf', { type: 'application/pdf' })], 'statements'))
  await expect
    .poll(() => checklist.evaluate((element: DocumentChecklist) => element.itemsFor('statements').map((item) => item.file.name)))
    .toEqual(['second.pdf'])

  await checklist.evaluate((element: DocumentChecklist) => element.addFiles([new File(['c'], 'photo.png', { type: 'image/png' })], 'statements'))
  await expect(checklist.getByText('photo.png is not an accepted file type.')).toBeVisible()
})

test('routes files without a row to the first documents still needed', async ({ page, renderScenario }) => {
  await renderScenario(markup('auto-upload="false"'))
  const checklist = page.locator('c2-document-checklist')
  await checklist.locator('input[type="file"]').setInputFiles([pdf('one.pdf'), pdf('two.pdf'), pdf('three.pdf')])
  const targets = await checklist.evaluate((element: DocumentChecklist) => element.items.map((item) => `${item.file.name}:${item.target}`))
  expect(targets).toEqual(['one.pdf:statements', 'two.pdf:payslip', 'three.pdf:insurance'])
  await expect(checklist.getByText('5 of 5 required documents provided')).toBeVisible()
})

test('accepts files dropped on a row', async ({ page, renderScenario }) => {
  await renderScenario(markup('auto-upload="false"'))
  const checklist = page.locator('c2-document-checklist')
  await row(checklist, 'payslip').evaluate((target) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File(['payslip'], 'payslip-oct.pdf', { type: 'application/pdf' }))
    target.dispatchEvent(new DragEvent('dragover', { dataTransfer: transfer, bubbles: true, composed: true, cancelable: true }))
    target.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, composed: true, cancelable: true }))
  })
  await expect(row(checklist, 'payslip').getByText('payslip-oct.pdf')).toBeVisible()
  await expect(row(checklist, 'payslip').locator('[part="status"]')).toHaveText('Uploaded')
})

test('a reviewed row takes no file, by drop or from code', async ({ page, renderScenario }) => {
  await renderScenario(markup('auto-upload="false"'))
  const checklist = page.locator('c2-document-checklist')
  const accepted = await checklist.evaluate(
    (element: DocumentChecklist) => element.addFiles([new File(['a'], 'new-id.pdf', { type: 'application/pdf' })], 'identity').length,
  )
  expect(accepted).toBe(0)
  await expect(checklist.getByText('new-id.pdf was not added: Proof of identity is already reviewed.')).toBeVisible()
  await row(checklist, 'address').evaluate((target) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File(['x'], 'bill.pdf', { type: 'application/pdf' }))
    target.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, composed: true, cancelable: true }))
  })
  await expect.poll(() => checklist.evaluate((element: DocumentChecklist) => element.items.length)).toBe(0)
})

test('submits each file under its row and drops the files of a row taken out', async ({ page, renderScenario }) => {
  await renderScenario(`<form>${markup('name="docs" auto-upload="false"')}</form>`)
  const checklist = page.locator('c2-document-checklist')
  await checklist.locator('input[type="file"]').setInputFiles([pdf('one.pdf'), pdf('two.pdf')])
  const entries = () =>
    page.locator('form').evaluate((form) => [...new FormData(form as HTMLFormElement).entries()].map(([key, value]) => `${key}=${(value as File).name}`))
  await expect.poll(entries).toEqual(['docs[statements]=one.pdf', 'docs[payslip]=two.pdf'])

  await checklist.evaluate((element: DocumentChecklist) => (element.requirements = element.requirements.filter((requirement) => requirement.id !== 'payslip')))
  await expect.poll(entries).toEqual(['docs[statements]=one.pdf'])
})

test('required asks for every non-optional document', async ({ page, renderScenario }) => {
  await renderScenario(`<form>${markup('name="documents" required auto-upload="false"')}</form>`)
  const checklist = page.locator('c2-document-checklist')
  await expect.poll(() => checklist.evaluate((element: DocumentChecklist) => element.validationMessage)).toBe('Please provide every required document.')
  await checklist.locator('input[type="file"]').setInputFiles([pdf('one.pdf'), pdf('two.pdf'), pdf('three.pdf')])
  await expect.poll(() => checklist.evaluate((element: DocumentChecklist) => element.validity.valid)).toBe(true)
})

test('renders application actions per row and the actions zone', async ({ page, renderScenario }) => {
  await renderScenario(markup().replace('></c2-document-checklist>', '><button slot="actions">Submit for review</button></c2-document-checklist>'))
  const checklist = page.locator('c2-document-checklist')
  await checklist.evaluate((element: DocumentChecklist) => {
    element.renderActions = ({ requirement, status }) => (status === 'approved' ? `View ${requirement.label}` : undefined)
  })
  await expect(row(checklist, 'identity').locator('.side')).toContainText('View Proof of identity')
  await expect(page.getByRole('button', { name: 'Submit for review' })).toBeVisible()
  await expect(checklist.locator('.actions')).toBeVisible()
})

test('reads in the language of the page', async ({ page, renderScenario }) => {
  await renderScenario(`<div lang="fr">${markup()}</div>`)
  const checklist = page.locator('c2-document-checklist')
  await expect(checklist.getByText('2 documents obligatoires fournis sur 5')).toBeVisible()
  await expect(row(checklist, 'statements')).toContainText('En retard · attendu le 1 nov. 2026')
  await expect(checklist.getByRole('button', { name: 'Envoyer : Bank statements' })).toBeVisible()
})

test('has no detectable accessibility violations', async ({ page, renderScenario }) => {
  await renderScenario(markup('auto-upload="false"'))
  await page
    .locator('c2-document-checklist')
    .evaluate((element: DocumentChecklist) => element.addFiles([new File(['a'], 'a.pdf', { type: 'application/pdf' })], 'statements'))
  await accessible(page)
})

test('the row status icon is hidden through ::part(status-icon) and reserves no space', async ({ page, renderScenario }) => {
  await renderScenario(`<div style="width: 640px">${markup()}</div>`)
  const checklist = page.locator('c2-document-checklist')
  const icon = row(checklist, 'payslip').locator('[part="status-icon"]')
  const content = row(checklist, 'payslip').locator('.content')
  const side = row(checklist, 'payslip').locator('[part="row-actions"]')
  await expect(icon).toBeVisible()
  const iconStart = (await icon.boundingBox())!.x
  const sideBox = (await side.boundingBox())!
  expect((await content.boundingBox())!.x).toBeGreaterThan(iconStart)

  await page.addStyleTag({ content: 'c2-document-checklist::part(status-icon) { display: none }' })
  await expect(icon).toBeHidden()
  // The text starts where the icon did; the badge and the button keep their place at the end of the row.
  await expect.poll(async () => (await content.boundingBox())!.x).toBeCloseTo(iconStart, 1)
  const moved = (await side.boundingBox())!
  expect(moved.x + moved.width).toBeCloseTo(sideBox.x + sideBox.width, 1)
  expect(Math.abs(moved.y - sideBox.y)).toBeLessThan(1)
})

test('uploaded evidence fits an intrinsic grid track with long document names at phone width', async ({ page, renderScenario }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  const docs = [
    { id: 'proof', label: 'Proof'.repeat(20), status: 'uploaded' },
    { id: 'log', label: 'Press log', status: 'uploaded' },
  ]
  await renderScenario(
    `<div style="display:grid;width:300px;grid-template-columns:1fr"><c2-document-checklist disabled requirements='${JSON.stringify(docs)}'></c2-document-checklist></div>`,
  )
  const checklist = page.locator('c2-document-checklist')
  await expect(checklist).toHaveCSS('width', '300px')
  expect(await checklist.locator('.checklist').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await checklist.evaluate((el) => el.style.setProperty('--c2-document-checklist--width', '260px'))
  await expect(checklist).toHaveCSS('width', '260px')
})

test('read-only evidence keeps statuses legible without file controls', async ({ page, renderScenario }) => {
  await renderScenario(markup('readonly'))
  const checklist = page.locator('c2-document-checklist')
  await expect(checklist.locator('.checklist')).toHaveCSS('opacity', '1')
  await expect(checklist.getByText('2 of 5 required documents provided')).toBeVisible()
  await expect(checklist.getByRole('button')).toHaveCount(0)
  await expect(checklist.locator('input')).toBeDisabled()
  expect(await checklist.evaluate((el: DocumentChecklist) => el.addFiles([new File(['x'], 'x.pdf')], 'statements').length)).toBe(0)
  await checklist.evaluate((el) => el.removeAttribute('readonly'))
  await expect(checklist.getByRole('button', { name: 'Upload Bank statements' })).toBeEnabled()

  await checklist.evaluate((el: DocumentChecklist) => {
    el.addFiles([new File(['x'], 'statement.pdf', { type: 'application/pdf' })], 'statements')
    el.readOnly = true
  })
  await expect(checklist.getByText('statement.pdf')).toBeVisible()
  await expect(checklist.getByRole('button')).toHaveCount(0)
  await accessible(page)
})

test('keeps its preferred width in a fit-content parent', async ({ page, renderScenario }) => {
  await page.setViewportSize({ width: 1024, height: 740 })
  const docs = [{ id: 'log', label: 'Log', status: 'uploaded' }]
  await renderScenario(
    `<div style="width:fit-content"><c2-document-checklist id="fit" requirements='${JSON.stringify(docs)}'></c2-document-checklist></div>
     <div style="display:inline-block"><c2-document-checklist id="inline" requirements='${JSON.stringify(docs)}'></c2-document-checklist></div>`,
  )
  await expect(page.locator('#fit')).toHaveCSS('width', '640px')
  await expect(page.locator('#inline')).toHaveCSS('width', '640px')
})

test('a read-only required checklist does not block its form', async ({ page, renderScenario }) => {
  await renderScenario(`<form>${markup('readonly required name="docs"')}</form>`)
  const checklist = page.locator('c2-document-checklist')
  expect(await page.locator('form').evaluate((form: HTMLFormElement) => form.checkValidity())).toBe(true)
  await checklist.evaluate((el) => el.removeAttribute('readonly'))
  await expect.poll(() => page.locator('form').evaluate((form: HTMLFormElement) => form.checkValidity())).toBe(false)
})

test('a file on its way is not counted before it has arrived', async ({ page, renderScenario }) => {
  await renderScenario(markup('required'))
  const checklist = page.locator('c2-document-checklist')
  await checklist.evaluate((element: DocumentChecklist) => {
    element.uploadHandler = (_file, { onProgress }) => {
      onProgress(18)
      return new Promise((arrive) => element.addEventListener('arrive', () => arrive({}), { once: true }))
    }
  })
  await row(checklist, 'statements').locator('button').first().click({ trial: true })
  interceptFileChoosers(page)
  const chooser = page.waitForEvent('filechooser')
  await row(checklist, 'statements').getByRole('button').first().click()
  await (await chooser).setFiles(pdf('march.pdf'))
  await expect(row(checklist, 'statements')).toContainText('march.pdf')
  await expect(row(checklist, 'statements').locator('[part="status"]')).toHaveText('Needed')
  await expect(checklist.getByText('2 of 5 required documents provided')).toBeVisible()
  // A second file without a row goes to the next document: it does not take the place of the one on its way.
  await checklist.evaluate((element: DocumentChecklist) => void element.addFiles([new File(['pdf'], 'april.pdf', { type: 'application/pdf' })]))
  await expect(row(checklist, 'payslip')).toContainText('april.pdf')
  await expect(row(checklist, 'statements')).toContainText('march.pdf')
  await checklist.evaluate((element) => element.dispatchEvent(new Event('arrive')))
  await expect(row(checklist, 'statements').locator('[part="status"]')).toHaveText('Uploaded')
  await expect(checklist.getByText('4 of 5 required documents provided')).toBeVisible()
})
