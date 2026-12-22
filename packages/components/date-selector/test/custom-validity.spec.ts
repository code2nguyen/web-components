import { test } from '../../../../tests/component-fixture'
import { checkBuiltInValidity, checkCustomValidity } from '../../../../tests/custom-validity'

test('c2-date-selector custom validity blocks submission until cleared', checkCustomValidity('c2-date-selector'))
test('c2-date-selector clearing a custom error restores built-in validation', checkBuiltInValidity('c2-date-selector'))
