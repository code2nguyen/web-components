import { defineMessages } from '@c2n/core/localize.js'
import type { TaskIconCategory } from '@c2n/task-icons/task-icon-names.js'

/** The name at a 1-based position of a list of default names, or `''` past its end. */
const at = (names: readonly string[]) => (position: number) => names[position - 1] ?? ''

const enCategories: Record<TaskIconCategory, string> = {
  work: 'Work',
  communication: 'Communication',
  tech: 'Tech',
  learning: 'Learning',
  health: 'Health',
  sport: 'Sport',
  home: 'Home',
  family: 'Family & friends',
  food: 'Food & groceries',
  shopping: 'Shopping',
  finance: 'Money',
  travel: 'Travel',
  leisure: 'Leisure',
  nature: 'Nature',
  planning: 'Planning',
}

const en = {
  // Progress
  noTasksYet: 'No tasks yet',
  allDone: 'All done. Nice work.',
  done: (closed: number, total: number) => `${closed} of ${total} done`,
  urgent: (count: number) => `${count} urgent`,
  tasksDone: (closed: number, total: number) => `${closed} of ${total} tasks done`,
  // Undo message
  undo: 'Undo',
  archivedTask: (label: string) => `Archived “${label}”`,
  deletedTask: (label: string) => `Deleted “${label}”`,
  editedTask: (label: string) => `Edited “${label}”`,
  // Header
  listTitle: 'List title',
  untitledList: 'Untitled list',
  // Filters and empty states
  filters: 'Show',
  filterAll: 'All',
  filterActive: 'To do',
  filterDone: 'Done',
  emptyList: 'No tasks yet. Add your first one below.',
  nothingDone: 'Nothing crossed off yet. You’ve got this.',
  everythingDone: 'Everything’s done. Enjoy the calm.',
  // Tasks
  tasks: 'Tasks',
  tasksOf: (heading: string) => `${heading} tasks`,
  dragToReorder: 'Drag to reorder',
  wontDoTask: (label: string) => `${label}, won’t do`,
  changeIconFor: (label: string) => `Change icon for ${label}`,
  nameOf: (label: string) => `Name of ${label}`,
  noteFor: (label: string) => `Note for ${label}`,
  notePlaceholder: 'Add a note: a quantity, an address, a link…',
  actionsFor: (label: string) => `Actions for ${label}`,
  // Swipe actions
  swipeArchive: 'Archive',
  swipeDelete: 'Delete',
  swipeDone: 'Done',
  // Task menu
  editTask: 'Edit task',
  changeIcon: 'Change icon',
  addIcon: 'Add an icon',
  highlight: 'Highlight',
  textColour: 'Text colour',
  wontDo: 'Won’t do',
  undoWontDo: 'Undo won’t do',
  archive: 'Archive',
  delete: 'Delete',
  deleteKey: 'Del',
  noHighlight: 'No highlight',
  none: 'None',
  defaultTextColour: 'Default text colour',
  default: 'Default',
  penText: (name: string) => `${name} text`,
  // Icon picker
  iconFor: (label: string) => `Icon for ${label}`,
  noIcon: 'No icon',
  searchIcons: 'Search icons',
  searchIconsPlaceholder: (count: number) => `Search ${count} icons`,
  noIconMatches: (query: string) => `No icon matches “${query}”.`,
  iconCategory: (category: TaskIconCategory) => enCategories[category] ?? category,
  // Add field
  newTask: 'New task',
  addPlaceholder: 'Add a task — a note after a dash',
  add: 'Add',
  // Archive
  archivedCount: (count: number) => `Archived · ${count}`,
  restore: 'Restore',
  restoreTask: (label: string) => `Restore ${label}`,
  deleteTask: (label: string) => `Delete ${label}`,
  // Colours: the defaults by position, and the name of an unnamed one
  penN: (position: number) => `Pen ${position}`,
  highlighterN: (position: number) => `Highlighter ${position}`,
  defaultPen: at(['Blue ink', 'Red ink', 'Green ink', 'Violet ink', 'Graphite']),
  defaultHighlight: at(['Yellow highlighter', 'Green highlighter', 'Blue highlighter', 'Pink highlighter', 'Orange highlighter', 'Violet highlighter']),
}

/** The to-do list's interface text in English. An app adds its languages with `addTranslations`; each shows for the nearest `lang`. */
export const todoListMessages = defineMessages('todo-list', en)
