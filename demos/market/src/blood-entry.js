import { openBlood } from './host.js';
import { bloodPage } from './page.js';
export function open(container, options, module) {
  const document = container.ownerDocument;
  const { page, attach } = bloodPage(document, container);
  const app = openBlood(module, document, page, options);
  attach();
  return app;
}
