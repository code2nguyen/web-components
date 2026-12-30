export const frameworks = {
  html: 'HTML',
  react: 'React',
  vue: 'Vue',
  angular: 'Angular',
  svelte: 'Svelte',
  lit: 'Lit',
  astro: 'Astro',
} as const
export type Framework = keyof typeof frameworks
export const targets = Object.keys(frameworks) as Framework[]

export const notificationSettings = {
  id: 'notification-settings' as const,
  title: 'Notification settings',
  description: 'Turn email updates on or off. Each change is saved at once, and a failed save offers a retry on its row.',
  category: 'Account',
  components: ['switch', 'link-button'],
  keywords: 'email preferences notifications settings switches toggles autosave save automatically retry a failed save',
}
export const chat = {
  id: 'chat' as const,
  title: 'Chat',
  description: 'Send a message, see when it is sent and read, and try again if delivery fails.',
  category: 'Messaging',
  components: ['chat-message-list', 'chat-message', 'chat-input', 'avatar', 'link-button'],
  keywords: 'chat conversation messages history messaging direct message send reply composer retry sent read receipt delivery status',
}
export const brokerChatroom = {
  id: 'broker-chatroom' as const,
  title: 'Broker Chatroom',
  description: 'Send Markdown text or JSON data. Share tables, line charts, single values, requests and trades.',
  category: 'Messaging',
  components: [
    'chat-message-list',
    'chat-message',
    'chat-input',
    'avatar',
    'button',
    'table',
    'markdown',
    'copy-button',
    'inline-edit',
    'link-button',
    'button-group',
    'line-chart',
    'stat',
    'json-editor',
    'badge',
  ],
  keywords:
    'chat conversation messages history messaging direct message send reply composer retry table markdown json rates chart copy edit link trade trading trader LF looking forward request',
}
export const validatedSignup = {
  id: 'validated-signup' as const,
  title: 'Validated signup',
  description: 'Create a work account with inline guidance for each field. Try a failed signup and retry without retyping your details.',
  category: 'Account',
  components: ['form', 'form-field', 'text-field', 'new-password-field', 'button', 'link-button', 'status-panel'],
  keywords: 'sign up signup register account user registration onboarding login log in company work email password validation submit server error retry',
}
export const login = {
  id: 'login' as const,
  title: 'Log in',
  description: 'Log in with a password, an emailed code or a passkey, and reset a forgotten password. Your app connects its own auth service.',
  category: 'Account',
  components: ['form', 'form-field', 'text-field', 'password-field', 'new-password-field', 'otp-input', 'button', 'link-button', 'status-panel'],
  keywords:
    'log in login sign in signin authentication auth password passkey webauthn one-time code otp 2fa verification email code magic link forgot reset new password',
}
export const accountSecurity = {
  id: 'account-security' as const,
  title: 'Account security',
  description: 'Add or delete passkeys, see where you are logged in, and log out one device or all the others.',
  category: 'Account',
  components: ['button', 'badge', 'confirm-dialog'],
  keywords: 'account security sessions devices active sessions log out sign out everywhere revoke passkeys webauthn profile settings',
}
export const agentWorkspace = {
  id: 'agent-workspace' as const,
  title: 'Agent workspace',
  description: 'Ask an assistant, see what it did, read its cited result beside the chat and approve it before anything happens.',
  category: 'Messaging',
  components: [
    'chat-input',
    'chat-message',
    'chat-message-list',
    'markdown',
    'streaming-markdown',
    'citation-list',
    'copy-button',
    'details',
    'spinner',
    'button',
    'link-button',
  ],
  keywords: 'ai agent assistant chat streaming tools approval approve human in the loop artifact progress markdown citations retry',
}
export const chartFromTable = {
  id: 'chart-from-table' as const,
  title: 'Chart from table',
  description: 'Filter or select table records and chart their aggregated values by category.',
  category: 'Analytics',
  components: ['table', 'bar-chart', 'select', 'button'],
  keywords: 'table data grid chart analytics selection filters aggregation revenue bar chart selected records rows',
}
export const codeWalkthrough = {
  id: 'code-walkthrough' as const,
  title: 'Code walkthrough',
  description: 'Explain a change step by step. The code stays in view, switches files and highlights the lines each step describes.',
  category: 'Developer tools',
  components: ['table-of-contents', 'sticky', 'code-viewer'],
  keywords:
    'code walkthrough tutorial guide steps step by step scroll scrollytelling highlight lines explain change diff documentation developer docs sticky files',
}
export const blocks = [notificationSettings, validatedSignup, login, accountSecurity, codeWalkthrough, chat, brokerChatroom, agentWorkspace, chartFromTable]

export interface BlockFile {
  filename: string
  label: string
  language: string
  source: string
  revision: string
}

export interface BlockSource {
  id: string
  framework: Framework
  files: BlockFile[]
  setup: string
  usage: string
  usageLanguage: string
  version: string
  fixture: string
}
