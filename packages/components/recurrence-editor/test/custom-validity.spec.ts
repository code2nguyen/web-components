import { test } from '../../../../tests/component-fixture'
import { checkBuiltInValidity, checkCustomValidity } from '../../../../tests/custom-validity'

test('c2-recurrence-editor custom validity blocks submission until cleared', checkCustomValidity('c2-recurrence-editor'))
test(
  'c2-recurrence-editor clearing a custom error restores built-in validation',
  checkBuiltInValidity('c2-recurrence-editor', 'required frequencies="none daily weekly"'),
)
test('c2-cron-editor custom validity blocks submission until cleared', checkCustomValidity('c2-cron-editor'))
test('c2-cron-editor clearing a custom error restores built-in validation', checkBuiltInValidity('c2-cron-editor', 'required frequencies="none daily weekly"'))
