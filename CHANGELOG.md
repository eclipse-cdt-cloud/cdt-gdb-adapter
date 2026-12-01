# Change Log

## 2.1.0

- Implements [`#590`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/590): Update the `setInstructionBreakpointsRequest()` method to:
    - Allow customizing `getBreakpointOptions()` when sending instruction breakpoint insertion requests.
    - Keep the breakpoint responses aligned with the order of the requested breakpoints.

## 2.0.0

- Implements [`#571`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/571): Remove custom request `cdt-gdb-adapter/Memory` this was only used by the [now removed](https://github.com/eclipse-cdt-cloud/cdt-gdb-vscode/pull/255) memory browser. The [Memory inspector](https://github.com/eclipse-cdt-cloud/vscode-memory-inspector) uses the standard memory operations.
- Fixes [`#582`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/582): Add missing --frame --thread MI args
- Fixes [`#574`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/574): Refresh variable cache when lexical scope changes
- Fixes [`#575`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/575): Exit GDB even when detach fails
- Fixes [`#572`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/572): Report instruction breakpoint stop reasons
- Fixes [`#565`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/565): Invalidate variables after writing memory

## 1.10.0

- Implements [`#528`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/528): Add `run` setting to configure if stopped threads are set running or kept stopped on attach.
- Implements [`#539`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/539): Extend `evaluate` response by `memoryReference` field where possible and if supported by client. A client can use this to determine if an expression maps to a memory address.
- Implements [`#550`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/550): Allow override of capabilities reported by `GDBDebugSessionBase` class.
- Implements [`#560`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/560): Support `completions` request for GDB CLI commands (with `>` prefix). This enables auto-completion features in the IDE, for example in a debug console.
- Fixes [cdt-gdb-vscode `#230`](https://github.com/eclipse-cdt-cloud/cdt-gdb-vscode/issues/230): Fixes variables display of anonymous unions/structs.
- Fixes [`#545`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/545): Skip error pop-up when `evaluate` request context is repl (e.g. Debug Console).
- Fixes [`#549`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/549): Handle exceptions from `pause` request.
- Fixes [`#558`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/558): Fixes exception when setting a watchpoint while multi-location breakpoints are set.
- chore [`#561`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/561): Updated various production and development dependencies. Pin first-level dependencies to exact package versions to avoid unwanted version updates.
- Adds support for `evaluate` requests without frame ID for GDB CLI commands (with `>` prefix) for `gdb` type. Previously was only enabled for `gdbtarget` type.
- Notable code changes:
    - Add an overridable `getCapabilities` method on `GDBDebugSessionBase` for configuring capabilities in the `initialize` response.
    - The `alwaysAllowCliCommand` argument of the overridable `doEvaluateRequest` method on `GDBDebugSessionBase` is now redundant but is retained for backward compatibility.
    - The overridable `sendCommandToGdb` method on `GDBDebugSessionBase` now returns a `Promise<any>` containing the command result instead of a `Promise<void>`.

## 1.9.0

- Implements [`#526`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/526): Handle memory-changed notifications
- Implements [`#527`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/527): Support setting expression values
- Implements [`#538`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/538): Add support for breakpointLocations request
- Fixes [`#219`](https://github.com/eclipse-cdt-cloud/cdt-gdb-vscode/issues/219): Synchronize global radix change between debug console and context menus
- Fixes [`#218`](https://github.com/eclipse-cdt-cloud/cdt-gdb-vscode/issues/218): Race condition when using breakpoint modes to set HW/SW breaks

## 1.8.1

- Fixes [`#530`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/530): Bump publish job to Node 24 to work around an npm self-upgrade crash that prevented 1.8.0 from being published to npm.

## 1.8.0

- Implements [`#506`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/506): Support value formatting in expressions with `,<type>` (where `<type>` is one of `x` (hex), `d` (dec), `o` (oct), `t`/`b` (bin), `z` (zero-padded hex)).
- Implements [`#523`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/523): Send invalidate-variables event to the client when GDB `output-radix` changes.
- Fixes [`#512`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/512): Remove redundant `sendVarDelete` call that threw an exception when watching variables that share a name across lexical scopes.
- Fixes [`#521`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/521): Restrict support for terminate request to `gdbtarget` (remote) sessions only.
- Fixes [`#522`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/522): Use `detach` command for disconnection from a remote target.

## 1.7.1

- Fixes [`#507`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/507): Execution of GDB commands with quotes or backslashes (e.g. Windows paths) in the Debug Console. If you have previously added inexplicable extra backslashes to commands to work around this, you need to stop doing that now.
- Fixes [`#513`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/513): Ensure consistent use of Source.path as full name of source.
- Fixes [`#516`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/516): Make sure error response is sent on failed setInstructionBreakpointsRequest.

## 1.7.0

- Implements [`#432`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/432)/[`#476`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/476): Add `preConnectCommands` which executes GDB commands before attaching to inferior (`gdb` type) / before attaching to target (`gdbtarget` type).
- Implements [`#482`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/482): Add `updateThreadInfo` option to control when thread info is retrieved.
- Fixes [`#483`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/483): `detach` request still occasionally getting stuck on exited program.
- Fixes [`#485`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/485): Read Memory request error message is not comprehensive enough.
- Fixes [`#487`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/487): Uncaught exception caused by async Promise executor in `startGDBServer`.
- Notable code changes:
    - Changed behavior
    - Overridable `initializeSessionArguments` method is now also called from `attachOrLaunchRequest` on `GDBDebugSessionBase`, not only from `attachOrLaunchRequest` on `GDBTargetDebugSession`.
    - Overridden `validateRequestArguments` method on `GDBTargetDebugSession` now also calls base class (`GDBDebugSessionBase`) implementation.

## 1.6.0

- Fixes [`#421`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/421): Using "commands" command for breakpoints locks up debugger.
- Fixes [`#469`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/469): Issue with setting Program Counter ($PC$) register on Windows via GDB 12.1 using -var-assign.
- Fixes [`#473`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/473): Confusing error pop-ups without additional user value in some corner cases.
- chore [`#474`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/474): Patch yarn.lock to resolve to newer glob v10.5.0.
- Notable code changes:
    - New features:
        - Adds `frameRef` argument to `sendVarCreate`.
        - Adds `GDBBackend` specific error classes.
        - New protected methods on `GDBDebugSessionBase` that can be used to check if requests can proceed and if errors shall be reported:
          `canRequestProceed`, `shouldReportError`.

## 1.5.0

- Fixes [`#463`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/463): Cannot use custom reset while CPU is running.
- Fixes [`#465`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/465): UTF-8 'Failed to decode cstring' errors for GDB with CP1252 support only.
- Fixes [`#467`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/467): Skip pausing target at startup if request has no breakpoints
- Notable code changes:
    - New Features:
        - Adds `MIParser.hostCharset` getter/setter methods to configure host character set for decode of non-ASCII characters in c-strings.
        - Adds `sendCommandToGdb` and `sendCommandToOtherGdbs` to `GDBDebugSessionBase` to refactor GDB CLI command processing, and to synchronize use of selected GDB CLI commands between main and auxiliary GDB.
        - Adds `GDBDebugSessionBase.pauseIfRunning` to pause a running target without expectation of a subsequent continue operation.

## 1.4.1

- Fixes [`#400`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/400): Evaluation of variables to support RTOS Views extension.

## 1.4.0

- Implements [`#442`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/442): Support auxiliary GDB connections to allow selected operations while CPU running.
- Completes [`#422`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/422): Support data breakpoints for complex data types.
- Fixes [`#439`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/439): Missing thread names when attaching to targets that don’t stop on attach.
- Fixes [`#440`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/440): Automatically disable async mode in adapter if debug target does not support it.
- Notable code changes:
    - API changes:
        - `GDBTargetDebugSession.startGDBAndAttachToTarget` and `GDBDebugSessionBase.attachOrLaunchRequest`
          now call new protected methods `IGDBBackend.confirmAsyncMode`,`GDBDebugSessionBase.warnAsyncDisabled`, and
          `GDBDebugSessionBase.validateRequestArguments` to validate launch/attach arguments.
        - `GDBDebugSessionBase` has methods with changed signatures: `evaluateRequestGdbCommand`, `getFullPathExpression`, and
          `getAddr`.
    - New features:
        - New `NamedLogger` class which adds a prefix to log messages. Used in `MIParser` and `GDBBackend`.
        - Optional `name` argument for `IGDBBackendFactory.createBackend` that is passed through to `NamedLogger`
          instances.
        - New protected members on `GDBDebugSessionBase` that can be set/used by derived debug session classes:
          `auxGdb`, `isRemote`, `missingThreadNames`.

## 1.3.0

- Implements [`#422`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/422): Initial support for data breakpoints.
  **Note**: Initially supports global symbols with simple datatypes.
- Fixes [`#402`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/402): Better handle setting too many breakpoints.
- Fixes [`#407`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/407): Getting stuck on concurrent breakpoint setup on targets that don’t stop on attach.
- Fixes [`#408`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/408): Avoid unnecessary ThreadInfoRequests.
- Fixes [`#420`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/420): Disabling evaluate request error messages when hovering over comments.
- Fixes [`#427`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/427): Breakpoint source code reference to module disappears when breakpoint is hit.
- Fixes [`#428`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/428): User experience issues in step operations on slow sessions.
- Fixes [`#437`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/437): `detach` request getting stuck on exited program.
- Fixes [`#444`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/444): Adding more robustness to warning messages of the evaluateRequest.

## 1.2.0

- Fixes [cdt-gdb-vscode `#173`](https://github.com/eclipse-cdt-cloud/cdt-gdb-vscode/issues/173): Add `target`>`watchServerProcess` setting to ignore early exit of `server` executable, e.g. if a launcher for actual gdbserver.
- Fixes [`#330`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/330) / [cdt-gdb-vscode `#151`](https://github.com/eclipse-cdt-cloud/cdt-gdb-vscode/issues/151): Cannot remove breakpoint when debugging (Windows, Theia).
- Fixes [`#362`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/362): Cannot execute CLI commands like `> interrupt` from Debug Console while CPU is running.  
  **Note**: Depends on whether a blocking command was executed from CLI before.
- Fixes [`#367`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/367): Debugging with `gdbtarget` fails if `program` is omitted, despite user doc claiming it's optional.
- Fixes [`#398`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/398): Give gdbserver time to gracefully disconnect before terminating it.
- Enhancement: Improve error message if setting more HW breakpoints than supported by target.
- Enhancement: Improve error message on `-target-select` timeout on Windows.

## 1.1.0

- Fixes [`#361`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/361): Fixes and robustness around remote target GDB connect, disconnect, and unexpected connection loss/termination of gdb and gdbserver.
- Enhancement [PR `#384`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/384): Error handling for missing remote configuration like port.
- Implements [`#381`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/381): Update NPM dependencies, Node and Python requirements, and Typescript version. Code changes as required for this.

## 1.0.11

- Feature Request [`#388`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/388): Adding Instruction Breakpoints Support for the debug adapter. This enables breakpoints in Disassembly View.

## 1.0.10

- Refactor [`#362`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/362): Cannot execute CLI commands like > interrupt from Debug Console while CPU is running
- Feature Request [`#385`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/pull/385): Setting a warning for enable/disable breakpoint commands

## 1.0.9

- Implements [`#360`](https://github.com/eclipse-cdt-cloud/cdt-gdb-adapter/issues/360): Support GDB/MI breakpoint notifications.
