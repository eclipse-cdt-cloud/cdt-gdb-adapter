/*********************************************************************
 * Copyright (c) 2019 Kichwa Coders and others
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 *********************************************************************/

import * as cp from 'child_process';
import * as path from 'path';
import * as os from 'os';
import {
    TargetAttachRequestArguments,
    TargetAttachArguments,
} from '../types/session';
import { CdtDebugClient } from './debugClient';
import {
    standardBeforeEach,
    testProgramsDir,
    gdbServerPath,
    gdbAsync,
    fillDefaults,
    gdbNonStop,
    isRemoteTest,
} from './utils';
import { expect } from 'chai';
import { DebugProtocol } from '@vscode/debugprotocol';

describe('attach remote', function () {
    let dc: CdtDebugClient;
    let gdbserver: cp.ChildProcess;
    let port: string | undefined = undefined;
    const program = path.join(testProgramsDir, 'loopforever');
    const src = path.join(testProgramsDir, 'loopforever.c');

    beforeEach(async function () {
        dc = await standardBeforeEach('debugTargetAdapter.js');
        gdbserver = cp.spawn(
            gdbServerPath,
            [':0', program, 'running-from-spawn'],
            {
                cwd: testProgramsDir,
            }
        );
        port = undefined; // reset port
        port = await new Promise<string>((resolve, reject) => {
            const regex = new RegExp(/Listening on port ([0-9]+)\r?\n/);
            let accumulatedStderr = '';
            if (gdbserver.stderr) {
                gdbserver.stderr.on('data', (data) => {
                    if (!port) {
                        const line = String(data);
                        accumulatedStderr += line;
                        const m = regex.exec(accumulatedStderr);
                        if (m !== null) {
                            resolve(m[1]);
                        }
                    }
                });
            } else {
                reject(new Error('Missing stderr on spawned gdbserver'));
            }
        });
    });

    afterEach(async function () {
        if (gdbserver.exitCode === null && gdbserver.signalCode === null) {
            await new Promise<void>((resolve) => {
                gdbserver.once('exit', () => resolve());
                gdbserver.kill();
            });
        }
        await dc.stop();
    });

    it('can attach remote and hit a breakpoint', async function () {
        const attachArgs = fillDefaults(this.test, {
            program: program,
            target: {
                type: 'remote',
                parameters: [`localhost:${port}`],
            } as TargetAttachArguments,
        } as TargetAttachRequestArguments);
        await dc.attachHitBreakpoint(attachArgs, { line: 25, path: src });
        expect(await dc.evaluate('argv[1]')).to.contain('running-from-spawn');
    });

    function makeRunArgTest(runArg: string) {
        return async function (this: Mocha.Context) {
            if (!isRemoteTest) {
                // attach.spec.ts is the test for when !isRemoteTest
                this.skip();
            }
            if ((!gdbAsync || !gdbNonStop) && runArg === 'all') {
                // in sync mode when all threads are running we can't ask '-thread-info'
                this.skip();
            }

            const eventCounter = { stopped: 0, continued: 0 };
            dc.on('stopped', () => {
                eventCounter.stopped++;
            });
            dc.on('continued', () => {
                eventCounter.continued++;
            });

            const attachArgs = fillDefaults(this.test, {
                program: program,
                target: {
                    type: 'remote',
                    parameters: [`localhost:${port}`],
                } as TargetAttachArguments,
                run: runArg,
            } as TargetAttachRequestArguments);

            await Promise.all([
                dc
                    .waitForEvent('initialized')
                    .then(() => dc.configurationDoneRequest()),
                dc.initializeRequest().then(() => dc.attachRequest(attachArgs)),
            ]);

            const threadInfo = JSON.parse(
                (
                    await dc.evaluateRequest({
                        expression: '>-thread-info',
                        context: 'repl',
                    })
                ).body.result
            );
            const threadStates = threadInfo.threads.map((t: any) => t.state);
            if (runArg === 'all') {
                expect(threadStates).to.contain('running');
                expect(threadStates).not.to.contain('stopped');
            } else if (runArg === 'preserve') {
                expect(threadStates).to.contain('stopped');
            } else {
                expect(runArg).to.be.oneOf(['all', 'preserve']);
            }

            expect(eventCounter).to.deep.equal({
                stopped: runArg === 'all' ? 0 : 1,
                continued: 0,
            });

            // check that continue sends the right GDB commands
            // (always -exec-continue for attach;
            // first -exec-run, then -exec-continue for launch)
            if (runArg === 'preserve') {
                await dc.setBreakpointsRequest({
                    source: { path: src },
                    breakpoints: [{ line: 25 }],
                });
                await dc.continue({ threadId: -1 }, 'breakpoint', { line: 25 });
                await dc.setBreakpointsRequest({
                    source: { path: src },
                    breakpoints: [{ line: 26 }],
                });
                await dc.continue({ threadId: -1 }, 'breakpoint', { line: 26 });

                expect(eventCounter).to.deep.equal({
                    stopped: 3,
                    continued: 2,
                });
            }
        };
    }

    it('can attach and continue stopped threads', makeRunArgTest('all'));
    it(
        'can attach without continuing stopped threads',
        makeRunArgTest('preserve')
    );

    it('can attach remote and hit a breakpoint without a program', async function () {
        if (os.platform() === 'win32') {
            // win32 host does support this use case
            this.skip();
        }
        const attachArgs = fillDefaults(this.test, {
            target: {
                type: 'remote',
                parameters: [`localhost:${port}`],
            } as TargetAttachArguments,
        } as TargetAttachRequestArguments);
        await dc.attachHitBreakpoint(attachArgs, { line: 25, path: src });
        expect(await dc.evaluate('argv[1]')).to.contain('running-from-spawn');
    });

    it('can attach to a non-stopping target and concurrently set breakpoints', async function () {
        if (os.platform() === 'win32' && !gdbAsync) {
            // win32 host can only pause remote + mi-async targets
            this.skip();
        }
        const attachArgs = fillDefaults(this.test, {
            program: program,
            target: {
                type: 'remote',
                parameters: [`localhost:${port}`],
            } as TargetAttachArguments,
            initCommands: [
                // Simulate a target that does not stop on attaching, unlike
                // what gdbserver does when attaching to a Unix process.
                '-exec-continue --all',
            ],
        } as TargetAttachRequestArguments);

        // Check that we can deal with multiple breakpoint requests coming in at
        // once, as from Visual Studio Code.
        await Promise.all([
            dc
                .waitForEvent('initialized')
                .then(() =>
                    Promise.all([
                        dc.setBreakpointsRequest({
                            breakpoints: [{ line: 28 }],
                            source: { path: src },
                        }),
                        dc.setFunctionBreakpointsRequest({ breakpoints: [] }),
                        dc.setInstructionBreakpointsRequest({
                            breakpoints: [],
                        }),
                    ])
                )
                .then(() => dc.configurationDoneRequest()),
            dc.initializeRequest().then(() => dc.attachRequest(attachArgs)),
        ]);

        // If that seems to have worked, check that we ended up in a sane state.
        await Promise.all([
            dc.waitForEvent('stopped'),
            dc.pauseRequest({ threadId: 1 }),
        ]);
        await dc.evaluate('stop = 1');
        await Promise.all([
            dc.assertStoppedLocation('breakpoint', { line: 28 }),
            dc.continueRequest({ threadId: 1 }),
        ]);
        expect(await dc.evaluate('argv[1]')).to.contain('running-from-spawn');
    });

    it('can attach to a non-stopping target and has thread names from the beginning', async function () {
        if (!gdbNonStop) {
            // Over a remote connection, this functionality is currently only
            // available in non-stop mode.
            this.skip();
        }
        const attachArgs = fillDefaults(this.test, {
            program: program,
            target: {
                type: 'remote',
                parameters: [`localhost:${port}`],
            } as TargetAttachArguments,
            initCommands: [
                'thread name mythreadname',
                // Simulate a target that does not stop on attaching, unlike
                // what gdbserver does when attaching to a Unix process.
                '-exec-continue --all',
            ],
        } as TargetAttachRequestArguments);

        await Promise.all([
            dc
                .waitForEvent('initialized')
                .then(() => dc.configurationDoneRequest()),
            dc.initializeRequest().then(() => dc.attachRequest(attachArgs)),
        ]);

        const threadsResponse = await dc.threadsRequest();
        expect(threadsResponse.success).to.be.true;
        expect(threadsResponse.body.threads)
            .to.be.an('array')
            .that.satisfies((threads: DebugProtocol.Thread[]) =>
                threads.some((t) => t.name === 'mythreadname')
            );
    });

    it('can detach from a running program', async function () {
        const attachArgs = fillDefaults(this.test, {
            program: program,
            target: {
                type: 'remote',
                parameters: [`localhost:${port}`],
            } as TargetAttachArguments,
        } as TargetAttachRequestArguments);

        await Promise.all([
            dc
                .waitForEvent('initialized')
                .then(() => dc.configurationDoneRequest()),
            dc.initializeRequest().then(() => dc.attachRequest(attachArgs)),
        ]);

        // The program is started and running, nothing to do here anymore, what
        // we are testing is whether afterEach() can still disconnect after
        // having killed the gdbserver.
    });

    it('executes preConnectCommands before target connection and initCommands', async function () {
        // Capture all stdout output
        const stdOutput: string[] = [];
        dc.on('output', (event) => {
            if (event.body.category === 'stdout') {
                stdOutput.push(event.body.output);
            }
        });

        // Use unique markers to verify execution order
        const preMarker = 'pre?test?marker';
        const initMarker = 'init?test?marker';

        const attachArgs = fillDefaults(this.test, {
            program: program,
            openGdbConsole: false,
            preConnectCommands: ['echo pre\\?test\\?marker\\n'],
            initCommands: ['echo init\\?test\\?marker\\n'],
            target: {
                type: 'remote',
                parameters: [`localhost:${port}`],
            } as TargetAttachArguments,
        } as TargetAttachRequestArguments);

        await dc.attachHitBreakpoint(attachArgs, { line: 25, path: src });

        // Verify both commands produced output
        const allOutput = stdOutput.join('');
        expect(allOutput).to.include(preMarker);
        expect(allOutput).to.include(initMarker);

        // Verify order: preConnectCommands should appear before initCommands in the output
        const preConnectPos = allOutput.indexOf(preMarker);
        const initPos = allOutput.indexOf(initMarker);
        expect(preConnectPos).to.be.greaterThan(-1);
        expect(initPos).to.be.greaterThan(-1);
        expect(preConnectPos).to.be.lessThan(
            initPos,
            'preConnectCommands should execute before initCommands'
        );
    });
});
