import { test } from '../../../../tests/component-fixture'
import { checkCustomValidity } from '../../../../tests/custom-validity'

test('c2-switch custom validity blocks submission until cleared', checkCustomValidity('c2-switch'))
