import { chartFromTable, frameworks } from '../catalog'
import { connectBlock } from '../workspace'

void connectBlock({
  id: chartFromTable.id,
  defaults: {},
  customize: (files) => files,
  integrationRequest: (
    framework,
    _settings,
    url,
  ) => `Help me integrate a chart driven by table data into my ${frameworks[framework]} application. Use the c2n-components skill if available.

First, ask me together about the host page, the records, row keys, category and numeric measure fields, the chart type, and whether the chart follows filtered or selected records. Offer examples of revenue grouped by region and orders grouped by status. Ask whether the table uses local data or a remote dataSource with exportRows. Skip any answers I already provided, and wait before changing files.

Use the source for my framework at ${url}. Adapt the columns, aggregation and chart to my data and keep the chart synchronized with the table's applied view. Connect permissions and full remote queries to the application, preserve keyboard access and verify empty, error and retry states. If the reference is unavailable, ask for the files from Source.`,
})
