/**
 * The components whose Docs page is split into topics, each a page of its own at `/components/<id>/<topic>/`. The text
 * stays in the component's one MDX file (which `@c2n/mcp` and `/llms.txt` read whole): a topic names the sections it
 * shows, by their title. `plugin/docs-topics.mjs` fails the build for a section no topic names, or a name that is no section.
 *
 * `examples` are cards of the component's gallery, by their label, shown live after the first paragraph of the section.
 *
 * @typedef {{ title: string, examples?: string[] }} TopicSection
 * @typedef {{ id: string, title: string, description: string, sections: TopicSection[] }} ComponentTopic
 * @type {Record<string, ComponentTopic[]>}
 */
export const COMPONENT_TOPICS = {
  table: [
    {
      id: 'columns',
      title: 'Columns',
      description: 'Pin, resize, reorder, hide and compute them.',
      sections: [
        { title: 'Columns as data', examples: ['Formats'] },
        { title: 'Interactive columns and groups', examples: ['Column chooser and grouped headers', 'Pinned columns'] },
        { title: 'Computed columns' },
        { title: 'Naming the table' },
      ],
    },
    {
      id: 'cells',
      title: 'Cells',
      description: 'Status, links, badges, or any markup you render.',
      sections: [
        { title: 'Rendering a cell', examples: ['Status pills', 'Status matrix'] },
        { title: 'Wrapping long text', examples: ['Variable-height tickets'] },
        { title: 'Rendering cells with a framework, while virtualizing' },
        { title: 'Parts for a cell\u2019s state', examples: ['Gradebook'] },
        { title: 'Range flags', examples: ['Lab report'] },
      ],
    },
    {
      id: 'sort-and-select',
      title: 'Sort and select',
      description: 'By one column or several, one row or every row.',
      sections: [
        { title: 'Sort cycles', examples: ['Multi-column sort'] },
        { title: 'Selecting rows: row keys', examples: ['Checkbox selection'] },
        { title: 'Selecting a page or every row', examples: ['Bulk selection'] },
        { title: 'Conditional row selection', examples: ['Sort cycles and eligible rows'] },
        { title: 'Opening a row: row-activate' },
      ],
    },
    {
      id: 'filter-and-search',
      title: 'Filter and search',
      description: 'Built-in filters by type, or an interface of your own.',
      sections: [
        { title: 'Column filters', examples: ['Column filters'] },
        { title: 'Typed and inline filters', examples: ['Typed and inline filters', 'Advanced filters and search'] },
        { title: 'Searching the whole table', examples: ['Toolbar: search'] },
        { title: 'Your own filter interface', examples: ['Custom filter interfaces', 'Server-side filters and asynchronous values'] },
      ],
    },
    {
      id: 'totals-groups-and-details',
      title: 'Totals, groups and details',
      description: 'Sum a column, gather rows, open more under one.',
      sections: [
        { title: 'Totals: the summary row', examples: ['Invoice totals', 'Account statement'] },
        { title: 'Groups and trees' },
        { title: 'Row detail', examples: ['Order lines'] },
        { title: 'Baseline comparisons', examples: ['Payroll review'] },
      ],
    },
    {
      id: 'edit',
      title: 'Edit',
      description: 'Type, paste from a spreadsheet, check values.',
      sections: [
        { title: 'Editing', examples: ['Editable grid'] },
        { title: 'Checking values', examples: ['Checked values', 'Journal entry'] },
        { title: 'Saving changes' },
      ],
    },
    {
      id: 'large-and-live-data',
      title: 'Large and live data',
      description: 'Load on scroll, page by page, or as it changes.',
      sections: [
        { title: 'Loading rows lazily' },
        { title: 'Paging with c2-pagination', examples: ['Footer: pager'] },
        { title: 'Animating realtime row updates', examples: ['Animated market watchlist'] },
        { title: 'Applying realtime row transactions', examples: ['Sales feed'] },
      ],
    },
    {
      id: 'loading-empty-and-error',
      title: 'Loading, empty and error',
      description: 'What people see when there are no rows to show.',
      sections: [
        { title: 'While rows load', examples: ['Loading: skeleton rows'] },
        { title: 'No rows', examples: ['Empty'] },
        { title: 'A failed request', examples: ['Error'] },
      ],
    },
    {
      id: 'views-and-export',
      title: 'Views and export',
      description: 'Save a layout, download it, or chart it.',
      sections: [
        { title: 'Saved views', examples: ['Saved views and export'] },
        { title: 'Export' },
        { title: 'Chart from table' },
        { title: 'Pivot analysis' },
      ],
    },
  ],
}
