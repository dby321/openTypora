import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addTodo,
  clearCompletedTodo,
  dueLabel,
  filterAndSortTodos,
  importMarkdownTasks,
  parseMarkdownTasks,
  parseTodoStorage,
  removeTodo,
  serializeTodoStorage,
  todoCounts,
  toMarkdownChecklist,
  toggleTodo,
  updateTodo,
  type TodoTask,
} from '../src/plugins/todo.ts'

const TODAY = '2026-12-31'

function sampleTask(overrides: Partial<TodoTask> & { id: string; text: string }): TodoTask {
  const now = overrides.createdAt ?? 1_700_000_000_000
  return {
    id: overrides.id,
    text: overrides.text,
    done: overrides.done ?? false,
    createdAt: now,
    updatedAt: overrides.updatedAt ?? now,
    completedAt: overrides.completedAt ?? null,
    priority: overrides.priority ?? 'normal',
    dueDate: overrides.dueDate ?? null,
    note: overrides.note ?? '',
  }
}

test('parseTodoStorage migrates legacy array payload and rejects invalid entries', () => {
  const legacy = JSON.stringify([
    { id: 'a', text: '写周报', done: false, createdAt: 100 },
    { id: 'b', text: '   ' },
    { text: '旧数据补 ID', done: true },
  ])
  const tasks = parseTodoStorage(legacy, 999)
  assert.equal(tasks.length, 2)
  assert.equal(tasks[0].text, '写周报')
  assert.equal(tasks[0].priority, 'normal')
  assert.equal(tasks[0].dueDate, null)
  assert.equal(tasks[1].done, true)
  assert.ok(tasks[1].id.length > 0)
  assert.equal(tasks[1].completedAt, 999)
})

test('parseTodoStorage reads v2 envelope and drops duplicate ids', () => {
  const source = serializeTodoStorage([
    sampleTask({ id: 'dup', text: 'A', priority: 'high', dueDate: '2027-01-02', note: '备注' }),
    sampleTask({ id: 'dup', text: 'B' }),
  ])
  const parsed = parseTodoStorage(source)
  assert.equal(parsed.length, 2)
  assert.notEqual(parsed[0].id, parsed[1].id)
  assert.equal(parsed[0].priority, 'high')
  assert.equal(parsed[0].dueDate, '2027-01-02')
  assert.deepEqual(parseTodoStorage('not json'), [])
})

test('add / update / toggle / remove / clear keep inputs immutable', () => {
  const base: TodoTask[] = []
  const added = addTodo(base, { text: '  第一行\n第二行 ', priority: 'high', dueDate: '2027-01-01' }, 10)
  assert.equal(base.length, 0)
  assert.equal(added.length, 1)
  assert.equal(added[0].text, '第一行 第二行')
  const edited = updateTodo(added, added[0].id, { text: '改好了', dueDate: 'bad-date', note: '  细节 ' }, 20)
  assert.equal(edited[0].text, '改好了')
  assert.equal(edited[0].dueDate, null)
  assert.equal(edited[0].note, '细节')
  assert.equal(added[0].text, '第一行 第二行')
  const toggled = toggleTodo(edited, edited[0].id, 30)
  assert.equal(toggled[0].done, true)
  assert.equal(toggled[0].completedAt, 30)
  const cleared = clearCompletedTodo(toggled)
  assert.equal(cleared.length, 0)
  assert.equal(removeTodo(edited, edited[0].id).length, 0)
  assert.equal(addTodo(edited, { text: '   ' }).length, 1)
})

test('smart sorting orders due tasks, priority, then completed last', () => {
  const tasks = [
    sampleTask({ id: 'done', text: '已完成', done: true, completedAt: 500, createdAt: 100 }),
    sampleTask({ id: 'nodue-low', text: '无日期', priority: 'low', createdAt: 400 }),
    sampleTask({ id: 'today', text: '今天', dueDate: TODAY, priority: 'normal', createdAt: 200 }),
    sampleTask({ id: 'overdue', text: '逾期', dueDate: '2026-12-30', priority: 'low', createdAt: 150 }),
    sampleTask({ id: 'high', text: '高优', priority: 'high', createdAt: 300 }),
  ]
  const sorted = filterAndSortTodos(tasks, { filter: 'all', sort: 'smart', today: TODAY })
  assert.deepEqual(sorted.map((t) => t.id), ['overdue', 'today', 'high', 'nodue-low', 'done'])
  const active = filterAndSortTodos(tasks, { filter: 'active', sort: 'smart', today: TODAY })
  assert.equal(active.some((t) => t.done), false)
})

test('filter searches text, notes and due date; counts overdue items', () => {
  const tasks = [
    sampleTask({ id: '1', text: '准备演示', note: '带上投影仪', dueDate: '2026-12-29' }),
    sampleTask({ id: '2', text: '买牛奶', done: true, completedAt: 100 }),
    sampleTask({ id: '3', text: '明天', dueDate: '2027-01-01' }),
  ]
  assert.deepEqual(
    filterAndSortTodos(tasks, { filter: 'all', query: '投影', sort: 'created', today: TODAY }).map((t) => t.id),
    ['1'],
  )
  assert.deepEqual(
    filterAndSortTodos(tasks, { filter: 'done', sort: 'created', today: TODAY }).map((t) => t.id),
    ['2'],
  )
  assert.deepEqual(todoCounts(tasks, TODAY), { all: 3, active: 2, done: 1, overdue: 1 })
})

test('dueLabel renders relative and absolute Chinese labels', () => {
  assert.equal(dueLabel(TODAY, TODAY), '今天')
  assert.equal(dueLabel('2027-01-01', TODAY), '明天')
  assert.equal(dueLabel('2027-01-02', TODAY), '后天')
  assert.equal(dueLabel('2026-12-30', TODAY), '昨天')
  assert.equal(dueLabel('2026-12-28', TODAY), '逾期 3 天')
  assert.equal(dueLabel('2026-06-20', '2026-06-01'), '6月20日')
  assert.equal(dueLabel('2027-03-05', TODAY), '2027-03-05')
})

test('markdown checklist export and import round-trip without code fences', () => {
  const tasks = [
    sampleTask({ id: '1', text: '待办 A' }),
    sampleTask({ id: '2', text: '完成 B', done: true }),
  ]
  const markdown = toMarkdownChecklist(tasks)
  assert.equal(markdown, '- [ ] 待办 A\n- [x] 完成 B')
  const doc = [
    '# 计划',
    '- [ ] 文档新任务',
    '  * [x] 已完成任务',
    '```md',
    '- [ ] 代码块里的不算',
    '```',
    '普通段落',
  ].join('\n')
  const parsed = parseMarkdownTasks(doc)
  assert.deepEqual(parsed, [
    { text: '文档新任务', done: false },
    { text: '已完成任务', done: true },
  ])
  const imported = importMarkdownTasks(tasks, [...parsed, { text: '待办 A', done: false }], 123)
  assert.equal(imported.added, 2)
  assert.equal(imported.skipped, 1)
  assert.equal(imported.tasks.length, 4)
  assert.equal(imported.tasks[2].completedAt, null)
  assert.equal(imported.tasks[3].completedAt, 123)
})
