// The Blood page's HTML and class names. A `data-f` element is a field the page can fill.
export function bloodPage(document, container) {
  const rows = document.createElement('div');
  rows.className = 'rows';
  const page = {
    classes: ['chg', 'chg up', 'chg down'],
    templates: [
      { html: '<div class="head"><b class="total" data-f="1"></b><span class="ticks" data-f="2"></span></div>', into: container },
      { html: '<div class="row"><span class="id" data-f="1"></span><span class="name" data-f="2"></span><span class="price" data-f="3"></span><span class="chg" data-f="4"></span></div>', into: rows },
    ],
  };
  return { page, attach: () => container.appendChild(rows) };
}
