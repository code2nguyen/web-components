import type { Switch } from '@c2n/components/switch'
import { login } from '../catalog'
import { connectBlock } from '../workspace'
import { customize, integrationRequest } from './export'
import { defaultWays, type Ways } from './model'
import type { Login } from './targets/login'

async function setup() {
  const updateSource = await connectBlock({ id: login.id, defaults: defaultWays, customize, integrationRequest })
  const app = document.querySelector<InstanceType<typeof Login>>('app-login')!
  let ways: Ways = defaultWays
  for (const control of document.querySelectorAll<Switch>('[data-way]')) {
    control.addEventListener('change', () => {
      ways = { ...ways, [control.dataset.way!]: control.checked }
      app.ways = ways
      // The preview may not have loaded yet. It starts with these ways then.
      app.reset?.()
      updateSource(ways)
    })
  }
}

void setup()
