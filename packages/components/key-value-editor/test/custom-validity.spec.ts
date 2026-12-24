import { test } from '../../../../tests/component-fixture'
import { checkBuiltInValidity, checkCustomValidity } from '../../../../tests/custom-validity'

test('c2-key-value-editor custom validity blocks submission until cleared', checkCustomValidity('c2-key-value-editor'))
test('c2-tier-editor custom validity blocks submission until cleared', checkCustomValidity('c2-tier-editor'))
test('c2-key-value-editor clearing a custom error restores built-in validation', checkBuiltInValidity('c2-key-value-editor'))
test('c2-tier-editor clearing a custom error restores built-in validation', checkBuiltInValidity('c2-tier-editor'))
