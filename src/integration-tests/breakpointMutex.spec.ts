/*********************************************************************
 * Copyright (c) 2026 Renesas Electronics Corporation and others
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 *********************************************************************/

import { expect } from 'chai';
import * as sinon from 'sinon';
import { DebugProtocol } from '@vscode/debugprotocol';
import { GDBDebugSessionBase } from '../gdb/GDBDebugSessionBase';
import { IGDBBackend, IGDBBackendFactory } from '../types/gdb';
import { MIBreakpointInfo } from '../mi';

/**
 * Minimal subclass that only exists to make the protected breakpoint wrapper
 * handlers callable from test code. The `do*` implementations are replaced
 * per-test via sinon stubs so we can observe how the wrapper-level mutex
 * serializes them without coupling the test to a fixed class hierarchy.
 */
class TestSession extends GDBDebugSessionBase {
    constructor() {
        super({} as IGDBBackendFactory);
    }

    public callSetBreakPointsRequest(
        response: DebugProtocol.SetBreakpointsResponse,
        args: DebugProtocol.SetBreakpointsArguments
    ) {
        return this.setBreakPointsRequest(response, args);
    }

    public callSetInstructionBreakpointsRequest(
        response: DebugProtocol.SetInstructionBreakpointsResponse,
        args: DebugProtocol.SetInstructionBreakpointsArguments
    ) {
        return this.setInstructionBreakpointsRequest(response, args);
    }

    public callDoSetInstructionBreakpointsRequest(
        response: DebugProtocol.SetInstructionBreakpointsResponse,
        args: DebugProtocol.SetInstructionBreakpointsArguments
    ) {
        return this.doSetInstructionBreakpointsRequest(response, args);
    }
}

const emptyResponse = <T>() => ({ body: {} as never }) as T;

describe('breakpoint handler serialization', function () {
    let sandbox: sinon.SinonSandbox;
    let session: TestSession;
    let inFlight: number;
    let maxConcurrent: number;

    beforeEach(function () {
        sandbox = sinon.createSandbox();
        session = new TestSession();
        inFlight = 0;
        maxConcurrent = 0;

        const simulateWork = async () => {
            inFlight++;
            maxConcurrent = Math.max(maxConcurrent, inFlight);
            await new Promise((resolve) => setTimeout(resolve, 20));
            inFlight--;
        };

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const s = session as any;
        sandbox.stub(s, 'doSetBreakPointsRequest').callsFake(simulateWork);
        sandbox
            .stub(s, 'doSetFunctionBreakPointsRequest')
            .callsFake(simulateWork);
        sandbox.stub(s, 'doSetDataBreakpointsRequest').callsFake(simulateWork);
        sandbox
            .stub(s, 'doSetInstructionBreakpointsRequest')
            .callsFake(simulateWork);
    });

    afterEach(function () {
        sandbox.restore();
    });

    it('serializes two concurrent setBreakPointsRequest calls', async function () {
        await Promise.all([
            session.callSetBreakPointsRequest(
                emptyResponse<DebugProtocol.SetBreakpointsResponse>(),
                {
                    source: { path: 'a.c' },
                    breakpoints: [{ line: 1 }],
                }
            ),
            session.callSetBreakPointsRequest(
                emptyResponse<DebugProtocol.SetBreakpointsResponse>(),
                {
                    source: { path: 'a.c' },
                    breakpoints: [{ line: 2 }],
                }
            ),
        ]);

        expect(maxConcurrent).to.equal(1);
    });

    it('serializes setBreakPointsRequest with setInstructionBreakpointsRequest', async function () {
        await Promise.all([
            session.callSetBreakPointsRequest(
                emptyResponse<DebugProtocol.SetBreakpointsResponse>(),
                {
                    source: { path: 'a.c' },
                    breakpoints: [{ line: 1 }],
                }
            ),
            session.callSetInstructionBreakpointsRequest(
                emptyResponse<DebugProtocol.SetInstructionBreakpointsResponse>(),
                {
                    breakpoints: [{ instructionReference: '0x1000' }],
                }
            ),
        ]);

        expect(maxConcurrent).to.equal(1);
    });
});

describe('instruction breakpoint response order', function () {
    let sandbox: sinon.SinonSandbox;

    beforeEach(function () {
        sandbox = sinon.createSandbox();
    });

    afterEach(function () {
        sandbox.restore();
    });

    it('returns breakpoint results in request order when an earlier breakpoint already exists', async function () {
        const existingBreakpoints: MIBreakpointInfo[] = [
            {
                number: '1',
                enabled: 'y',
                disp: 'keep',
                type: 'breakpoint',
                times: '0',
                'original-location': '*0x2000',
            },
        ];
        const sendCommand = sandbox
            .stub()
            .callsFake(async (command: string) => {
                if (command === '-break-list') {
                    return {
                        BreakpointTable: { body: existingBreakpoints },
                    };
                }
                if (command.startsWith('-break-insert')) {
                    const breakpoint: MIBreakpointInfo = {
                        number: '2',
                        enabled: 'y',
                        disp: 'keep',
                        type: 'breakpoint',
                        times: '0',
                        'original-location': '*0x1000',
                    };
                    existingBreakpoints.push(breakpoint);
                    return { _class: 'done', bkpt: breakpoint };
                }
                return { _class: 'done' };
            });
        const gdb = {
            getBreakpointOptions: async (
                _location: unknown,
                options: unknown
            ) => options,
            isUseHWBreakpoint: () => false,
            sendCommand,
        } as unknown as IGDBBackend;
        const session = new TestSession();
        const s = session as unknown as {
            gdb: IGDBBackend;
            canRequestProceed: () => boolean;
            pauseIfNeeded: () => Promise<void>;
            continueIfNeeded: () => Promise<void>;
            sendResponse: () => void;
        };
        s.gdb = gdb;
        s.canRequestProceed = () => true;
        s.pauseIfNeeded = async () => {};
        s.continueIfNeeded = async () => {};
        s.sendResponse = () => {};

        const response = {
            body: {},
        } as DebugProtocol.SetInstructionBreakpointsResponse;
        await session.callDoSetInstructionBreakpointsRequest(response, {
            breakpoints: [
                { instructionReference: '0x1000' },
                { instructionReference: '0x2000' },
            ],
        });

        expect(response.body).to.not.be.undefined;
        expect(
            response.body?.breakpoints.map((breakpoint) => ({
                id: breakpoint.id,
                instructionReference: breakpoint.instructionReference,
            }))
        ).to.deep.equal([
            { id: 2, instructionReference: '0x1000' },
            { id: 1, instructionReference: '0x2000' },
        ]);
    });
});

describe('instruction breakpoint pause handling', function () {
    let sandbox: sinon.SinonSandbox;

    beforeEach(function () {
        sandbox = sinon.createSandbox();
    });

    afterEach(function () {
        sandbox.restore();
    });

    it('releases the temporary pause when breakpoint options reject and preserves earlier insertions', async function () {
        const existingBreakpoints: MIBreakpointInfo[] = [];
        const optionsError = new Error('Breakpoint options rejected');
        const getBreakpointOptions = sandbox.stub();
        getBreakpointOptions.onFirstCall().resolves({ hardware: false });
        getBreakpointOptions.onSecondCall().rejects(optionsError);
        const sendCommand = sandbox
            .stub()
            .callsFake(async (command: string) => {
                if (command === '-break-list') {
                    return {
                        BreakpointTable: { body: existingBreakpoints },
                    };
                }
                if (command.startsWith('-break-insert')) {
                    const breakpoint: MIBreakpointInfo = {
                        number: '1',
                        enabled: 'y',
                        disp: 'keep',
                        type: 'breakpoint',
                        times: '0',
                        'original-location': '*0x1000',
                    };
                    existingBreakpoints.push(breakpoint);
                    return { _class: 'done', bkpt: breakpoint };
                }
                return { _class: 'done' };
            });
        const gdb = {
            getBreakpointOptions,
            isUseHWBreakpoint: () => false,
            sendCommand,
        } as unknown as IGDBBackend;
        const session = new TestSession();
        const s = session as unknown as {
            gdb: IGDBBackend;
            pauseCount: number;
            canRequestProceed: () => boolean;
            pauseIfNeeded: () => Promise<void>;
            continueIfNeeded: () => Promise<void>;
            sendErrorResponse: (
                response: DebugProtocol.Response,
                code: number,
                message: string
            ) => void;
        };
        let resumeCount = 0;
        let errorMessage: string | undefined;
        s.gdb = gdb;
        s.pauseCount = 0;
        s.canRequestProceed = () => true;
        s.pauseIfNeeded = async () => {
            s.pauseCount++;
        };
        s.continueIfNeeded = async () => {
            s.pauseCount--;
            resumeCount++;
        };
        s.sendErrorResponse = (_response, _code, message) => {
            errorMessage = message;
        };

        await session.callDoSetInstructionBreakpointsRequest(
            { body: {} } as DebugProtocol.SetInstructionBreakpointsResponse,
            {
                breakpoints: [
                    { instructionReference: '0x1000' },
                    { instructionReference: '0x2000' },
                ],
            }
        );

        expect(errorMessage).to.equal(optionsError.message);
        expect(s.pauseCount).to.equal(0);
        expect(resumeCount).to.equal(1);
        expect(existingBreakpoints).to.have.lengthOf(1);
        expect(existingBreakpoints[0]['original-location']).to.equal('*0x1000');
    });
});
