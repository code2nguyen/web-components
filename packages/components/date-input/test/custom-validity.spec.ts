import { test } from '../../../../tests/component-fixture'
import { checkCustomValidity } from '../../../../tests/custom-validity'

test('c2-date-fields custom validity blocks submission until cleared', checkCustomValidity('c2-date-fields'))
