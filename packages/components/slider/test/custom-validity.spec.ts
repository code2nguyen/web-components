import { test } from '../../../../tests/component-fixture'
import { checkCustomValidity } from '../../../../tests/custom-validity'

test('c2-slider custom validity blocks submission until cleared', checkCustomValidity('c2-slider'))
test('c2-range-slider custom validity blocks submission until cleared', checkCustomValidity('c2-range-slider'))
