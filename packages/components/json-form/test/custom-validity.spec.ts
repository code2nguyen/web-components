import { test } from '../../../../tests/component-fixture'
import { checkBuiltInValidity, checkCustomValidity } from '../../../../tests/custom-validity'

test('c2-json-form custom validity blocks submission until cleared', checkCustomValidity('c2-json-form'))
test(
  'c2-json-form clearing a custom error restores built-in validation',
  checkBuiltInValidity('c2-json-form', `schema='{"type":"object","properties":{"name":{"type":"string"}},"required":["name"]}' value='{}'`),
)
