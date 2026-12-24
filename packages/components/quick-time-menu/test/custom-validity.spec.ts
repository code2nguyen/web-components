import { test } from '../../../../tests/component-fixture'
import { checkBuiltInValidity, checkCustomValidity } from '../../../../tests/custom-validity'

test('c2-quick-time-menu custom validity blocks submission until cleared', checkCustomValidity('c2-quick-time-menu'))
test('c2-quick-time-menu clearing a custom error restores built-in validation', checkBuiltInValidity('c2-quick-time-menu'))
