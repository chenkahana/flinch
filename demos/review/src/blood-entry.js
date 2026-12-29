// The Blood page's HTML. `data-f` marks a field the page fills; `data-click` and the like name
// the act that an event means, by its place in review.blood's ACTS.
import { openBlood } from './host.js';
const side = (n, f) => `<div class="num"><button data-mousedown="0" data-f="${f}"></button></div><div class="code"><button class="plus" data-click="3">+</button><span class="mark" data-f="${f + 1}"></span><span class="text" data-f="${f + 2}"></span></div>`;
const page = {
  classes: ['', 'filehead folded', 'line', 'line del', 'line add', 'line del add', 'line picked', 'line del picked', 'line add picked', 'line del add picked'],
  templates: [
    '<div class="diff"><div class="bar"><b data-f="1"></b><span data-f="2"></span><span class="notes" data-f="3"></span></div><div class="files" data-f="4"></div></div>',
    '<section class="file"></section>',
    '<div class="filehead"><button data-click="6" data-f="1"></button><span class="size" data-f="2"></span></div>',
    '<div class="hunk"><span data-f="1"></span></div>',
    `<div class="line" data-mouseover="1" data-mouseup="2">${side('left', 1)}${side('right', 4)}</div>`,
    '<div class="thread"><p data-f="1"></p></div>',
    '<div class="editor"><textarea></textarea><button data-click="4">Cancel</button><button class="save" data-click="5" data-send="">Comment</button></div>',
    '<div class="space" data-f="0"><div class="window" data-f="1"></div></div>',
  ],
};
// Class 0 is "as in the template"; only file headings use it, after being folded.
page.classes[0] = 'filehead';
export const open = (container, data, options, module) => openBlood(module, container, page, data.bytes, options);
