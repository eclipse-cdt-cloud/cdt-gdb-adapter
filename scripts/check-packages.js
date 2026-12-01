function checkPackages(root, adapter, tag) {
    if (root.private !== true || adapter.private === true) {
        throw new Error(
            'The extension must be private and the adapter must be publishable'
        );
    }

    if (root.version !== adapter.version) {
        throw new Error(
            `Extension version ${root.version} does not match adapter version ${adapter.version}`
        );
    }

    for (const [name, version] of Object.entries(adapter.dependencies)) {
        if (root.dependencies[name] !== version) {
            throw new Error(
                `Root dependency ${name} must match adapter version ${version}`
            );
        }
    }

    if (tag && tag !== `v${root.version}`) {
        throw new Error(`Release tag ${tag} does not match v${root.version}`);
    }
}

// VS Code requires debugger settings inline in the extension manifest; the
// root README's configuration reference must document each of them.
function checkConfigurationReference(root, reference) {
    const missing = new Set();
    const visit = (properties) => {
        for (const [name, value] of Object.entries(properties ?? {})) {
            if (!reference.includes(`| \`${name}\``)) missing.add(name);
            visit(value.properties);
        }
    };
    for (const contribution of root.contributes?.debuggers ?? []) {
        for (const request of Object.values(
            contribution.configurationAttributes ?? {}
        )) {
            visit(request.properties);
        }
    }
    if (missing.size > 0) {
        throw new Error(
            `README.md does not document: ${[...missing].join(', ')}`
        );
    }
}

if (require.main === module) {
    const root = require('../package.json');
    checkPackages(root, require('../adapter/package.json'), process.argv[2]);
    checkConfigurationReference(
        root,
        require('node:fs').readFileSync(
            require('node:path').join(__dirname, '..', 'README.md'),
            'utf8'
        )
    );
}

module.exports = checkPackages;
module.exports.checkConfigurationReference = checkConfigurationReference;
