import { test } from '../../../../tests/component-fixture'
import { checkBuiltInValidity, checkCustomValidity } from '../../../../tests/custom-validity'

test('c2-phone-input custom validity blocks submission until cleared', checkCustomValidity('c2-phone-input'))
test('c2-phone-input clearing a custom error restores built-in validation', checkBuiltInValidity('c2-phone-input'))
