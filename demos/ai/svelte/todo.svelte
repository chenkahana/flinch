<script lang="ts">
  type Todo = { id: number; title: string; done: boolean };

  let todos: Todo[] = $state([
    { id: 1, title: 'Buy milk', done: true },
    { id: 2, title: 'Walk the dog', done: false },
    { id: 3, title: 'Read a book', done: false },
  ]);
  let nextId = 4;
  let draft = $state('');
  let show: 'all' | 'active' | 'completed' = $state('all');
  let editing: number | null = $state(null);
  let text = $state('');

  const left = $derived(todos.filter((t) => !t.done).length);
  const shown = $derived(todos.filter((t) => show === 'all' || t.done === (show === 'completed')));

  function add(event: Event) {
    event.preventDefault();
    const title = draft.trim();
    if (!title) return;
    todos.push({ id: nextId++, title, done: false });
    draft = '';
  }
  function key(event: KeyboardEvent, todo: Todo) {
    if (event.key === 'Enter' && text.trim()) todo.title = text.trim();
    if (event.key === 'Enter' || event.key === 'Escape') editing = null;
  }
  const focus = (el: HTMLInputElement) => el.focus();
</script>

<main>
  <form onsubmit={add}>
    <input id="new" bind:value={draft} />
    <button id="add">Add</button>
  </form>
  <ul id="list">
    {#each shown as todo (todo.id)}
      <li class={['todo', todo.done && 'is-done']}>
        <input class="toggle" type="checkbox" bind:checked={todo.done} />
        {#if editing === todo.id}
          <input class="edit-box" use:focus bind:value={text} onkeydown={(e) => key(e, todo)} />
        {:else}
          <span class="title">{todo.title}</span>
        {/if}
        <button class="edit" onclick={() => { editing = todo.id; text = todo.title; }}>Edit</button>
        <button class="remove" onclick={() => (todos = todos.filter((t) => t.id !== todo.id))}>Remove</button>
      </li>
    {/each}
  </ul>
  <button id="all" class={{ on: show === 'all' }} onclick={() => (show = 'all')}>All</button>
  <button id="active" class={{ on: show === 'active' }} onclick={() => (show = 'active')}>Active</button>
  <button id="completed" class={{ on: show === 'completed' }} onclick={() => (show = 'completed')}>Completed</button>
  <span id="left">{left} {left === 1 ? 'item' : 'items'} left</span>
  {#if left < todos.length}
    <button id="clear" onclick={() => (todos = todos.filter((t) => !t.done))}>Clear completed</button>
  {/if}
</main>
