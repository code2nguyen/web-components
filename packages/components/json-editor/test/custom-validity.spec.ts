import { test } from '../../../../tests/component-fixture'
import { checkBuiltInValidity, checkCustomValidity } from '../../../../tests/custom-validity'

test('c2-json-editor custom validity blocks submission until cleared', checkCustomValidity('c2-json-editor'))
test(
  'c2-json-editor clearing a custom error restores built-in validation',
  checkBuiltInValidity('c2-json-editor', `schema='{"type":"object","properties":{"name":{"type":"string"}},"required":["name"]}' value='{}'`),
)
