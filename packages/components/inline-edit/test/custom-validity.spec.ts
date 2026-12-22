import { test } from '../../../../tests/component-fixture'
import { checkBuiltInValidity, checkCustomValidity } from '../../../../tests/custom-validity'

test('c2-inline-edit custom validity blocks submission until cleared', checkCustomValidity('c2-inline-edit'))
test('c2-inline-edit clearing a custom error restores built-in validation', checkBuiltInValidity('c2-inline-edit'))
