import { test } from '../../../../tests/component-fixture'
import { toggleEvents } from '../../../../tests/toggle-events'

test('input and change expose the new checked state once, direct assignments stay silent', toggleEvents('c2-checkbox'))
