import { test } from '../../../../tests/component-fixture'
import { checkCustomValidity } from '../../../../tests/custom-validity'

test('c2-password-field custom validity blocks submission until cleared', checkCustomValidity('c2-password-field'))

test('c2-new-password-field custom validity blocks submission until cleared', checkCustomValidity('c2-new-password-field'))
