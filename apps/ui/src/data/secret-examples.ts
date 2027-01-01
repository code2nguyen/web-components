/**
 * The application behind the examples of passwords, keys, codes and values edited where they stand: it checks a password
 * or a code, makes and replaces keys, and says what was done. An element says what it is with `data-secret-example`.
 * Every password, key and code in it is made up.
 *
 * Listeners are on the document, so they serve an element however late it hydrates and after a client navigation.
 */
import type { Button } from '@c2n/components/button'
import type { ValidSubmitEventDetail } from '@c2n/components/form'
import type { NewPasswordField } from '@c2n/components/password-field/new-password-field'
import type { PasswordField } from '@c2n/components/password-field'

/** The example a target stands in, when it is the one named. */
const exampleOf = <T extends HTMLElement>(event: Event, name: string) => (event.target as Element).closest?.<T>(`[data-secret-example="${name}"]`) ?? null

/** The line under an example (or in it) that tells what happened. */
const say = (inside: Element, text: string) => {
  const output = inside.closest('.example')?.querySelector('output')
  if (output) output.textContent = text
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

/** What was asked gives way to what came of it. */
function answer(place: HTMLElement, text: string) {
  const line = document.createElement('p')
  line.setAttribute('role', 'status')
  line.style.cssText = 'margin: 0; color: var(--c2-theme--color-on-surface, #18181b); font-size: 14px; line-height: 20px'
  line.textContent = text
  place.replaceChildren(line)
}

// --- Passwords: asked for, and chosen

const PASSWORD = 'boats-and-bread'

/** The server's part: it takes its time, and refuses any other password on the field it is about. */
async function check({ values }: ValidSubmitEventDetail) {
  await wait(800)
  if (values.password !== PASSWORD) throw { password: 'This password is not right. Try again, or ask for a new one.' }
}

const SENT: Record<string, (form: HTMLElement, detail: ValidSubmitEventDetail) => void> = {
  'sign-in'(form, detail) {
    const checked = check(detail)
    detail.waitUntil(checked)
    checked.then(
      () => answer(form, `You are signed in as ${detail.values.email ?? 'Mira Olsen'}.`),
      () => {},
    )
  },
  delete(form, detail) {
    const checked = check(detail)
    detail.waitUntil(checked)
    checked.then(
      () => answer(form, 'The 24 photos are deleted.'),
      () => {},
    )
  },
  change(form, detail) {
    const saved = wait(600)
    detail.waitUntil(saved)
    void saved.then(() => answer(form, 'Your password is changed.'))
  },
}

document.addEventListener(
  'valid-submit',
  (event) => {
    const form = event.target as HTMLElement
    SENT[form.dataset.secretExample ?? '']?.(form, (event as CustomEvent<ValidSubmitEventDetail>).detail)
  },
  true,
)

document.addEventListener('input', (event) => {
  const form = exampleOf(event, 'delete')
  if (form) form.querySelector<Button>('c2-button[type="submit"]')!.disabled = !(event.target as PasswordField).value
})

document.addEventListener('click', (event) => {
  const form = exampleOf(event, 'delete')
  if (form && (event.target as Element).closest('c2-button')?.getAttribute('type') === 'button') answer(form, 'Your 24 photos stay where they are.')
})
