import { test } from '../../../../tests/component-fixture'
import { checkCustomValidity } from '../../../../tests/custom-validity'

test('c2-code-editor custom validity blocks submission until cleared', checkCustomValidity('c2-code-editor'))
