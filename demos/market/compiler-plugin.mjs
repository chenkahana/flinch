// Runs the React compiler over react-compiler.jsx.
import { transformAsync } from '@babel/core';
import { readFile, writeFile } from 'node:fs/promises';
export const compiler = { name: 'react-compiler', setup(b) {
  b.onLoad({ filter: /react-compiler\.jsx$/ }, async ({ path }) => {
    const r = await transformAsync(await readFile(path, 'utf8'), { filename: path, configFile: false, babelrc: false,
      parserOpts: { plugins: ['jsx'] }, plugins: [['babel-plugin-react-compiler', { panicThreshold: 'all_errors' }]] });
    await writeFile('build/react-compiler.seen.jsx', r.code);
    return { contents: r.code, loader: 'jsx' };
  });
} };
