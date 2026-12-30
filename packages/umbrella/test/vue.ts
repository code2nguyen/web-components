// One import registers every c2-* tag with Volar, and carries the packages' Vue composables.
import { useRenderedRows } from '@c2n/components/vue'
import type { Table, TableRenderedRow } from '@c2n/components/table'
import type { GlobalComponents, MaybeRefOrGetter, Ref } from 'vue'

// The composable takes the table class the table entry exports: one declaration, not a copy per entry.
export const composable: (element: MaybeRefOrGetter<Table | null | undefined>) => Ref<TableRenderedRow[]> = useRenderedRows

type Tag = keyof GlobalComponents
export const tags: Tag[] = ['c2-button', 'c2-table', 'c2-line-chart', 'c2-chat-message']
// @ts-expect-error: a tag no package defines is not declared
export const unknown: Tag = 'c2-not-a-component'

type Props<T extends Tag> = InstanceType<GlobalComponents[T]>['$props']
// Vue assigns a static attribute to the property as a string: a property that parses one takes it.
export const code: Props<'c2-otp-input'> = { length: '6' }
export const password: Props<'c2-new-password-field'> = { requirements: 'length' }
export const column: Props<'c2-table-column'> = { minWidth: '120' }
export const table: Props<'c2-table'> = { rows: '[{"id":1}]', columns: [{ field: 'id' }] }
// @ts-expect-error: not a number
export const word: Props<'c2-otp-input'> = { length: 'six' }
// @ts-expect-error: this property stores a string as it is, so the types do not offer the JSON form
export const source: Props<'c2-table'> = { dataSource: '{}' }
// @ts-expect-error: `v-model` binds this property, and a string bound to it would come back as an array
export const model: Props<'c2-select'> = { value: 'fr' }
// @ts-expect-error: a named string union stays closed
export const align: Props<'c2-table-column'> = { align: 'middle' }
