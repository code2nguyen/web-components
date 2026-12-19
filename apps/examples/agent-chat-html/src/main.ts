import '@c2n/components/theme.css'
import './style.css'
import './workspace.ts'
import type { AgentWorkspace } from './workspace.ts'
import { createSession } from './session.ts'
import { initialState } from './model.ts'

const workspace = document.querySelector<AgentWorkspace>('#workspace')!
const failNext = document.querySelector('#fail-next')!
const newSession = () => createSession((state) => (workspace.state = state))
let session = newSession()
const clearFailureControl = () => (failNext.textContent = 'Simulate next error')
workspace.onAction = (action) => {
  switch (action.type) {
    case 'send':
      clearFailureControl()
      void session.send(action.text)
      break
    case 'approve':
      clearFailureControl()
      void session.approve(action.id, action.approved)
      break
    case 'stop':
      void session.stop()
      break
    case 'retry':
      clearFailureControl()
      void session.retry()
      break
    case 'reset':
      void session.dispose()
      workspace.state = initialState()
      clearFailureControl()
      session = newSession()
      break
  }
}
failNext.addEventListener('click', () => {
  session.failOnce()
  failNext.textContent = 'Next response will fail'
})
const themeButton = document.querySelector('#theme-toggle')!
const theme = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
const label = () => {
  themeButton.textContent = theme() === 'dark' ? 'Light mode' : 'Dark mode'
}
label()
themeButton.addEventListener('click', () => {
  document.documentElement.dataset.theme = theme() === 'dark' ? 'light' : 'dark'
  label()
})
window.addEventListener('pagehide', (event) => {
  if (event.persisted) void session.stop()
  else void session.dispose()
})
