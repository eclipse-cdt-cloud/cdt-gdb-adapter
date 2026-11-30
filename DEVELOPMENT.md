# Developing the CDT GDB Debug Adapter and Extension

This repository contains both the CDT GDB Debug Adapter, published to npm as
[`cdt-gdb-adapter`](https://www.npmjs.com/package/cdt-gdb-adapter), and the
CDT GDB Debug Adapter Extension, published to the
[Open VSX Registry](https://open-vsx.org/extension/eclipse-cdt/cdt-gdb-vscode) and the
[VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=eclipse-cdt.cdt-gdb-vscode).
More information on contributions to this project can be found in the
[contribution guidelines](./CONTRIBUTING.md).

## Repository layout

| Path                | Contents                                                                                                                            |
| :------------------ | :---------------------------------------------------------------------------------------------------------------------------------- |
| `src/`              | Adapter sources, native sources, and integration tests. Built to `dist/`.                                                           |
| `extension/src/`    | VS Code extension sources. Built to `extension/dist/`.                                                                              |
| `package.json`      | The private root manifest. It is the VS Code extension manifest and contains the scripts and dependencies for the whole repository. |
| `package-lock.json` | The single npm lockfile for the repository.                                                                                         |
| `adapter/`          | The npm manifest, README, and legal files for the published `cdt-gdb-adapter` package.                                              |
| `scripts/`          | Release consistency checks and the script that stages the adapter npm package.                                                      |

The extension includes the adapter build directly; it does not depend on the published
npm package. The root and `adapter/package.json` versions must match, as must the adapter's
runtime dependency versions. `npm run check:packages` verifies this.

## Prerequisites

- **Node.js** 22.x (LTS) or later, with its bundled npm.
- To build the native module used by the `openGdbConsole` option on Linux, the
  [`node-gyp`](https://github.com/nodejs/node-gyp?tab=readme-ov-file#installation) prerequisites:
  Python 3.8 or later and a C++ toolchain for your host OS.
- GDB, gdbserver, and a C compiler with `make` to run the integration tests.
  See the [integration tests README](./src/integration-tests/README.md) for details, including Windows setup.

## Building

Install dependencies and build both the adapter and the extension:

```sh
npm ci
npm run build
```

Run the build in watch mode with:

```sh
npm run watch
```

Format and lint code with:

```sh
npm run format
npm run lint
```

## Testing

Build the test programs and run the adapter integration tests:

```sh
make -C src/integration-tests/test-programs
npm test
```

CI runs `npm run test-ci`. Run the release consistency checks with
`npm run check:packages` and `npm run test:packages`.

## Packaging

Create the two release artifacts with:

```sh
npm run pack:adapter
npm run vsce:package
```

`npm run pack:adapter` stages `adapter/package.json` and its documentation together with the
adapter build and native sources in a temporary directory, then creates `cdt-gdb-adapter-X.Y.Z.tgz`
in the repository root. `npm run vsce:package` builds and creates `cdt-gdb-vscode-X.Y.Z.vsix`.

## Debugging

Debugging the adapter works on the same principle as the VS Code Mock Debug example. For details see
[Development Setup for Mock Debug](https://code.visualstudio.com/api/extension-guides/debugger-extension#development-setup-for-mock-debug).

1. Start `npm run watch`.
2. Launch the extension with the `Extension` launch configuration.
3. Launch the adapter in server mode with either `Server` or `Server (Target adapter)`, depending on whether
   you want to use local debugging (`"type": "gdb"`) or target debugging (`"type": "gdbtarget"`).
4. Add a breakpoint somewhere useful, such as `launchRequest` in
   [`GDBTargetDebugSession.ts`](./src/desktop/GDBTargetDebugSession.ts).
5. Add `"debugServer": 4711` to the launch configuration in the extension development host. The `4711` is the
   port number that the adapter is listening on.
6. Debug the C/C++ program in the extension development host.

When developing tests, open a `*.spec.ts` file and use the `Mocha Current File & launch Server` compound
configuration to debug both the test and the adapter.

## Releasing

The adapter and extension share one version and are released together from one `vX.Y.Z` tag.

### Prepare a release with a Pull Request

- Check if security scans require dependency updates in [package.json](./package.json).
  See [here](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/security/code-scanning) (project members only).
- Update [CHANGELOG.md](./CHANGELOG.md). It is the single changelog for both the adapter and the extension.
    - Make sure it contains a section with the new version directly above the historical release sections.  
      If individual commits after the last release already added a new section,
      then rename this section accordingly.
    - Review the commit history since the last release and add any user facing changes which
      haven't been added yet.
        - Add references to issues/PRs where possible. Use the format of previous releases.  
          Putting the displayed issue number in backticks is important to avoid that a web
          frontend automatically adds links.
    - Look out for (internal) API changes that may impact downstream variants of the adapter, for example
      those deriving from classes like `GDBDebugSessionBase`. Expectation is though that such changes are
      identified and added already during individual PR reviews.
- Update the `version` entry in both [package.json](./package.json) and [adapter/package.json](./adapter/package.json)
  to the new version.  
  If the release only introduces defect fixes without significant feature changes,
  then bump the third ("patch") version digit.  
  Bump the second ("minor") version digit when new features have been added.  
  Update the first ("major") version digit if there are changes that remove features
  or significantly change existing behavior.
- Run `npm run check:packages`.

### Start the publishing

After the PR has been reviewed and merged, go to the GitHub [releases page](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/releases):

- Click `Draft a new release`.
- Click the `Select Tag` dropdown and enter the new version in the form `vX.Y.Z`.
- Click the `Generate release notes` button.
- Select whether the release is a pre-release and/or if it is the latest release to show
  on the GitHub repository page. Usually, no change of the defaults is required.
- Click the `Publish release` button. This creates the release and pushes the tag.
  The tag push triggers the `build-push` workflow, which validates that the tag matches both manifests,
  builds and tests on Linux and Windows, then:
    - publishes the tested adapter tarball to npm using trusted publishing with provenance,
    - attaches the tested VSIX to the GitHub release, and
    - publishes the same VSIX to the Open VSX Registry and the VS Code Marketplace.

The workflow requires the `OPEN_VSX_TOKEN` and `VS_MARKETPLACE_TOKEN` repository secrets, and an npm
trusted-publisher configuration for this repository and the `build-push.yml` workflow.

**Note**:

- If CI fails before publishing, you can rerun the failing jobs.
- If one registry push fails while the others succeed, rerun only the failing job.
  If more fixing is needed, you may need to bump the version number and repeat the entire process.

**Important**: Making a release requires you to be a [committer](https://www.eclipse.org/membership/become-a-member/committer/).
