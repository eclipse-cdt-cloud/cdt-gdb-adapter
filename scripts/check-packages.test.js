const test = require('node:test');
const assert = require('node:assert/strict');
const checkPackages = require('./check-packages');

const root = {
    private: true,
    version: '4.0.0',
    dependencies: { dependency: '1.0.0' },
};
const adapter = {
    version: '4.0.0',
    dependencies: { dependency: '1.0.0' },
};

test('accepts a coordinated release', () => {
    assert.doesNotThrow(() => checkPackages(root, adapter, 'v4.0.0'));
});

test('rejects mismatched package versions and tags', () => {
    assert.throws(() => checkPackages(root, { ...adapter, version: '3.0.0' }));
    assert.throws(() => checkPackages(root, adapter, 'v3.0.0'));
});

test('rejects incompatible runtime dependencies', () => {
    assert.throws(() =>
        checkPackages(root, {
            ...adapter,
            dependencies: { dependency: '2.0.0' },
        })
    );
});

test('requires debugger settings to be documented', () => {
    const manifest = {
        contributes: {
            debuggers: [
                {
                    configurationAttributes: {
                        launch: {
                            properties: {
                                target: { properties: { port: {} } },
                            },
                        },
                    },
                },
            ],
        },
    };
    const { checkConfigurationReference } = checkPackages;
    assert.doesNotThrow(() =>
        checkConfigurationReference(manifest, '| `target` |\n| `port` |')
    );
    assert.throws(
        () => checkConfigurationReference(manifest, '| `target` |'),
        /port/
    );
});

test('requires a private extension and publishable adapter', () => {
    assert.throws(() => checkPackages({ ...root, private: false }, adapter));
    assert.throws(() => checkPackages(root, { ...adapter, private: true }));
});
