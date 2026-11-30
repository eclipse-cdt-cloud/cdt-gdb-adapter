const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

require('./check-packages')(
    require('../package.json'),
    require('../adapter/package.json')
);

const root = path.resolve(__dirname, '..');
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'cdt-gdb-adapter-'));

try {
    for (const name of [
        'package.json',
        'README.md',
        'CONTRIBUTING.md',
        'LICENSE',
        'NOTICE',
    ]) {
        fs.copyFileSync(
            path.join(root, 'adapter', name),
            path.join(stage, name)
        );
    }
    for (const name of ['dist', 'src', 'install.js', 'binding.gyp']) {
        fs.cpSync(path.join(root, name), path.join(stage, name), {
            recursive: true,
            filter: (source) =>
                source !== path.join(root, 'dist', 'integration-tests') &&
                source !== path.join(root, 'src', 'integration-tests'),
        });
    }
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const result = spawnSync(npm, ['pack', '--pack-destination', root], {
        cwd: stage,
        stdio: 'inherit',
        shell: process.platform === 'win32',
    });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exitCode = result.status ?? 1;
} finally {
    fs.rmSync(stage, { recursive: true, force: true });
}
