// Turns app/src/app.jsx into app/app.js, the code browsers run.
//
//   node build.mjs           build it
//   node build.mjs --check   only say whether app.js is up to date
//
// Run it after every change to app.jsx, and commit both files. Needs Node 18 or newer
// and nothing else: Babel is downloaded once, checked, and kept in .build/.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BABEL = '8.1.9';
const BABEL_SHA384 = '5zTwgcsw1Dxbsbh3fMxXlVdHDNnuN1M0tr+UPPKrNbjRvcPfmphW6lq1H1De71uk';
// The oldest browsers the app is translated for
const TARGETS = { safari: '13', ios: '13', chrome: '80', edge: '80', firefox: '78' };

const root = dirname(fileURLToPath(import.meta.url));
const at = (...parts) => join(root, ...parts);

async function loadBabel() {
    const file = at('.build', `babel-${BABEL}.min.cjs`);
    if (!existsSync(file)) {
        const answer = await fetch(`https://unpkg.com/@babel/standalone@${BABEL}/babel.min.js`);
        if (!answer.ok) throw new Error(`couldn't download Babel (HTTP ${answer.status})`);
        mkdirSync(at('.build'), { recursive: true });
        writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
    }
    if (createHash('sha384').update(readFileSync(file)).digest('base64') !== BABEL_SHA384) {
        throw new Error(`${file} isn't the Babel this expects. Delete it and try again.`);
    }
    return createRequire(import.meta.url)(file);
}

const Babel = await loadBabel();
const { code } = Babel.transform(readFileSync(at('app/src/app.jsx'), 'utf8'), {
    filename: 'app.jsx',
    sourceType: 'script',
    presets: [['env', { targets: TARGETS, modules: false }], ['react', { runtime: 'classic' }]],
    minified: true,
    comments: false,
});
const js = `// Made from src/app.jsx by build.mjs. Change that file, not this one.\n(function(){"use strict";${code}})();\n`;

// Browsers keep app.js for a week, so its address changes whenever its contents do
const version = createHash('sha256').update(js).digest('hex').slice(0, 10);
const page = readFileSync(at('app/index.html'), 'utf8');
const newPage = page.replace(/app\.js\?v=\w+/, `app.js?v=${version}`);
if (!newPage.includes(`app.js?v=${version}`)) throw new Error('app/index.html has no app.js?v= to update');

const current = existsSync(at('app/app.js')) && readFileSync(at('app/app.js'), 'utf8') === js && page === newPage;
if (process.argv.includes('--check')) {
    if (!current) {
        console.error('app/app.js is out of date. Run: node build.mjs');
        process.exit(1);
    }
} else if (!current) {
    writeFileSync(at('app/app.js'), js);
    writeFileSync(at('app/index.html'), newPage);
    console.log(`Built app/app.js (${Math.round(js.length / 1024)} KB)`);
} else {
    console.log('app/app.js is already up to date');
}
