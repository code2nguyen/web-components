import type { Select } from '@c2n/components/select'
import { validatedSignup } from '../catalog'
import { connectBlock } from '../workspace'
import { defaultTiming } from './model'
import { customize, integrationRequest } from './export'
import type { ValidatedSignup } from './targets/validated-signup'

async function setup() {
  const updateSource = await connectBlock({ id: validatedSignup.id, defaults: defaultTiming, customize, integrationRequest })
  const select = document.querySelector<Select>('[data-timing]')!
  const signup = document.querySelector<InstanceType<typeof ValidatedSignup>>('app-validated-signup')!
  select.addEventListener('selection-change', () => {
    const timing = select.selectedValue
    if (timing !== 'input' && timing !== 'blur' && timing !== 'submit') return
    signup.initial = timing
    updateSource(timing)
  })
}

void setup()
