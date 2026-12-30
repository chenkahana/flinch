// The page's HTML, as the public benchmark asks for it. `data-f` marks a field that table.blood fills,
// `data-click` the act that a click means, by its place in table.blood's ACTS.
const button = (id, act, words) => `<div class="col-sm-6 smallpad"><button type="button" class="btn btn-primary btn-block" id="${id}" data-click="${act}">${words}</button></div>`;
export const page = {
  classes: ['', 'danger'],
  templates: [
    `<div class="container"><div class="jumbotron"><div class="row"><div class="col-md-6"><h1>Flinch</h1></div><div class="col-md-6"><div class="row">${
      button('run', 0, 'Create 1,000 rows')}${button('runlots', 1, 'Create 10,000 rows')}${button('add', 2, 'Append 1,000 rows')}${
      button('update', 3, 'Update every 10th row')}${button('clear', 4, 'Clear')}${button('swaprows', 5, 'Swap Rows')
    }</div></div></div></div><table class="table table-hover table-striped test-data"><tbody id="tbody" data-f="1"></tbody></table><span class="preloadicon glyphicon glyphicon-remove" aria-hidden="true"></span></div>`,
    '<tr data-f="0"><td class="col-md-1" data-f="1"> </td><td class="col-md-4"><a data-click="6" data-f="2"> </a></td><td class="col-md-1"><a data-click="7"><span class="glyphicon glyphicon-remove" aria-hidden="true"></span></a></td><td class="col-md-6"></td></tr>',
  ],
};
