import { test } from '../../../../tests/component-fixture'
import { checkCustomValidity } from '../../../../tests/custom-validity'

test('c2-native-select custom validity blocks submission until cleared', checkCustomValidity('c2-native-select'))
