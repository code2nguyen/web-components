import { test } from '../../../../tests/component-fixture'
import { checkBuiltInValidity, checkCustomValidity } from '../../../../tests/custom-validity'

test('c2-address-field custom validity blocks submission until cleared', checkCustomValidity('c2-address-field'))
test('c2-address-field clearing a custom error restores built-in validation', checkBuiltInValidity('c2-address-field'))
