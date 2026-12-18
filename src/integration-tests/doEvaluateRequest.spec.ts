/*********************************************************************
 * Copyright (c) 2026 Arm Limited and others
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 *********************************************************************/

import 'mocha';
import { expect } from 'chai';

import * as sinon from 'sinon';
import { DebugProtocol } from '@vscode/debugprotocol';

import { GDBDebugSessionBase } from '../gdb/GDBDebugSessionBase';
import { VarObjType } from '../varManager';
import * as miVar from '../mi/var';

class TestableSession extends GDBDebugSessionBase {
    constructor(backendFactory: any) {
        super(backendFactory);
    }

    public async callDoEvaluateRequest(
        response: DebugProtocol.EvaluateResponse,
        args: DebugProtocol.EvaluateArguments,
        alwaysAllowCliCommand: boolean
    ) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (this as any).doEvaluateRequest(
            response,
            args,
            alwaysAllowCliCommand
        );
    }

    public callGetChildElements(varobj: VarObjType, frameHandle: number) {
        return this.getChildElements(varobj, frameHandle);
    }

    public callConvertValue(variable: DebugProtocol.Variable) {
        return this.convertValue(variable);
    }
}

function makeEvaluateResponse(): DebugProtocol.EvaluateResponse {
    return {
        type: 'response',
        seq: 0,
        request_seq: 1,
        success: true,
        command: 'evaluate',
        body: {} as any,
    } as DebugProtocol.EvaluateResponse;
}

describe('doEvaluateRequest - MI var deletion single-owner invariant', function () {
    let session: TestableSession;
    let sandbox: sinon.SinonSandbox;

    let gdb: any;
    let varManager: {
        getVar: sinon.SinonStub;
        addVar: sinon.SinonStub;
        removeVar: sinon.SinonStub;
    };
    let backendFactory: any;

    beforeEach(function () {
        sandbox = sinon.createSandbox();

        varManager = {
            getVar: sandbox.stub(),
            addVar: sandbox.stub(),
            removeVar: sandbox.stub(),
        };

        gdb = { varManager };

        backendFactory = {
            create: sandbox.stub().returns(gdb),
            dispose: sandbox.stub(),
        };

        session = new TestableSession(backendFactory);
        (session as any).gdb = gdb;

        // Make frameId resolvable
        (session as any).frameHandles = new Map<number, any>([
            [111, { id: 'f1' }],
            [222, { id: 'f1' }],
            [333, { id: 'f1' }],
            [444, { id: 'f1' }],
        ]);

        sandbox.stub(session as any, 'canRequestProceed').returns(true);
        sandbox
            .stub(session as any, 'getFrameContext')
            .resolves([gdb, { id: 'f1' }, 0]);
        sandbox.stub(session as any, 'sendResponse').callsFake(() => {});
        sandbox.stub(session as any, 'sendErrorResponse').callsFake(() => {});

        // MI stubs
        sandbox.stub(miVar, 'sendVarCreate');
        sandbox.stub(miVar, 'sendVarUpdate');
        sandbox.stub(miVar, 'sendVarDelete');

        /*
         * Simulate the REAL contract:
         * removeVar() is the SINGLE OWNER of MI var deletion.
         *
         * This is what allows the tests to:
         *  - FAIL if doEvaluateRequest also deletes (duplicate delete)
         *  - FAIL if removeVar stops deleting
         *  - PASS only when exactly ONE delete occurs
         */
        varManager.removeVar = sandbox
            .stub()
            .callsFake(async (_frameRef, _depth, varname: string) => {
                await miVar.sendVarDelete(gdb, { varname });
            });
    });

    afterEach(function () {
        sandbox.restore();
    });

    it('out-of-scope: MI var must be deleted exactly once and recreated', async function () {
        varManager.getVar.returns({
            varname: 'v1',
            numchild: '0',
            type: 'int',
            value: '1',
        });

        (miVar.sendVarUpdate as sinon.SinonStub).resolves({
            changelist: [{ in_scope: 'false', name: 'v1', value: '?' }],
        });

        (miVar.sendVarCreate as sinon.SinonStub).resolves({});
        varManager.addVar.returns({
            varname: 'v2',
            numchild: '0',
            type: 'int',
            value: '2',
        });

        const response = makeEvaluateResponse();
        const args: DebugProtocol.EvaluateArguments = {
            expression: 'x',
            frameId: 111,
            context: 'watch',
        };

        await session.callDoEvaluateRequest(response, args, false);

        expect(
            (miVar.sendVarDelete as sinon.SinonStub).callCount,
            'MI var delete must occur exactly once'
        ).to.equal(1);
    });

    it('out-of-scope (another frame): MI var must be deleted exactly once and recreated', async function () {
        varManager.getVar.returns({
            varname: 'v1',
            numchild: '0',
            type: 'int',
            value: '1',
        });

        (miVar.sendVarUpdate as sinon.SinonStub).resolves({
            changelist: [{ in_scope: 'false', name: 'v1', value: '?' }],
        });

        (miVar.sendVarCreate as sinon.SinonStub).resolves({});
        varManager.addVar.returns({
            varname: 'v3',
            numchild: '0',
            type: 'int',
            value: '3',
        });

        const response = makeEvaluateResponse();
        const args: DebugProtocol.EvaluateArguments = {
            expression: 'x',
            frameId: 222,
            context: 'watch',
        };

        await session.callDoEvaluateRequest(response, args, false);

        expect(
            (miVar.sendVarDelete as sinon.SinonStub).callCount,
            'MI var delete must occur exactly once'
        ).to.equal(1);
    });

    it('in-scope: value updated without MI var deletion', async function () {
        varManager.getVar.returns({
            varname: 'v1',
            numchild: '0',
            type: 'int',
            value: '10',
        });

        (miVar.sendVarUpdate as sinon.SinonStub).resolves({
            changelist: [{ in_scope: 'true', name: 'v1', value: '99' }],
        });

        const response = makeEvaluateResponse();
        const args: DebugProtocol.EvaluateArguments = {
            expression: 'x',
            frameId: 333,
            context: 'watch',
        };

        await session.callDoEvaluateRequest(response, args, false);

        expect(
            (miVar.sendVarDelete as sinon.SinonStub).callCount,
            'MI var delete must not occur for in-scope updates'
        ).to.equal(0);
    });

    it('honors an explicit format for a watch with children', async function () {
        varManager.getVar.returns({
            varname: 'v1',
            numchild: '2',
            type: 'int *',
            value: '0x1234',
        });
        (miVar.sendVarUpdate as sinon.SinonStub).resolves({
            changelist: [],
        });

        const evaluateExpressionStub = sandbox
            .stub(miVar, 'sendVarEvaluateExpression')
            .resolves({ value: '4660' });
        const getChildElementsStub = sandbox
            .stub(session as any, 'getChildElements')
            .resolves('{"child": 1}');

        const response = makeEvaluateResponse();
        await session.callDoEvaluateRequest(
            response,
            {
                expression: 'pointer,d',
                frameId: 111,
                context: 'watch',
            },
            false
        );

        sinon.assert.calledWithMatch(evaluateExpressionStub, gdb, {
            varname: 'v1',
            format: 'decimal',
        });
        sinon.assert.notCalled(getChildElementsStub);
        expect(response.body.result).to.equal('4660');
    });

    it('keeps watch evaluation lazy when the variable has children', async function () {
        varManager.getVar.returns({
            varname: 'v1',
            numchild: '1000000',
            type: 'int [1000000]',
            value: '0x1234',
        });
        (miVar.sendVarUpdate as sinon.SinonStub).resolves({
            changelist: [],
        });
        const getChildElementsStub = sandbox
            .stub(session as any, 'getChildElements')
            .resolves('[1,2,3]');

        const response = makeEvaluateResponse();
        await session.callDoEvaluateRequest(
            response,
            {
                expression: 'largeArray',
                frameId: 111,
                context: 'watch',
            },
            false
        );

        sinon.assert.notCalled(getChildElementsStub);
        expect(response.body.result).to.equal('0x1234');
    });

    it('expands template objects with pointer type arguments in watches', async function () {
        const varobj = {
            varname: 'v1',
            numchild: '2',
            type: 'Box<int *>',
            value: '{...}',
        };
        varManager.getVar.returns(varobj);
        (miVar.sendVarUpdate as sinon.SinonStub).resolves({
            changelist: [],
        });
        const getChildElementsStub = sandbox
            .stub(session as any, 'getChildElements')
            .resolves('{"id": 1, "samples": [2, 3]}');

        const response = makeEvaluateResponse();
        await session.callDoEvaluateRequest(
            response,
            {
                expression: 'sample',
                frameId: 111,
                context: 'watch',
            },
            false
        );

        sinon.assert.calledOnceWithExactly(getChildElementsStub, varobj, 111);
        expect(response.body.result).to.equal('{"id": 1, "samples": [2, 3]}');
        expect(response.body.variablesReference).to.be.greaterThan(0);
    });

    it('keeps the pointer address visible and children expandable in a watch', async function () {
        varManager.getVar.returns({
            varname: 'v1',
            numchild: '2',
            type: 'Box<int> *',
            value: '0x1234',
        });
        (miVar.sendVarUpdate as sinon.SinonStub).resolves({
            changelist: [],
        });
        const getChildElementsStub = sandbox
            .stub(session as any, 'getChildElements')
            .resolves('{"field": 1}');

        const response = makeEvaluateResponse();
        await session.callDoEvaluateRequest(
            response,
            {
                expression: 'device',
                frameId: 111,
                context: 'watch',
            },
            false
        );

        sinon.assert.notCalled(getChildElementsStub);
        expect(response.body.result).to.equal('0x1234');
        expect(response.body.variablesReference).to.be.greaterThan(0);
    });

    it('no varobj: create new variable without MI var deletion', async function () {
        varManager.getVar.returns(undefined);

        (miVar.sendVarCreate as sinon.SinonStub).resolves({});
        varManager.addVar.returns({
            varname: 'v-new',
            numchild: '0',
            type: 'int',
            value: '111',
        });

        const response = makeEvaluateResponse();
        const args: DebugProtocol.EvaluateArguments = {
            expression: 'y',
            frameId: 444,
            context: 'watch',
        };

        await session.callDoEvaluateRequest(response, args, false);

        expect(
            (miVar.sendVarDelete as sinon.SinonStub).callCount,
            'MI var delete must not occur when creating new variables'
        ).to.equal(0);
    });
});

describe('getChildElements array type detection', function () {
    let session: TestableSession;
    let sandbox: sinon.SinonSandbox;

    beforeEach(function () {
        sandbox = sinon.createSandbox();
        session = new TestableSession({} as any);
        sandbox.stub(session as any, 'handleVariableRequestObject').resolves([
            {
                name: 'field1',
                value: '1',
                type: 'int',
                variablesReference: 0,
            },
            {
                name: 'field2',
                value: '2',
                type: 'int',
                variablesReference: 0,
            },
        ]);
    });

    afterEach(function () {
        sandbox.restore();
    });

    it('preserves struct fields when the type name contains digits', async function () {
        const varobj: VarObjType = {
            varname: 'root',
            expression: 'root',
            numchild: '2',
            children: [],
            value: '{...}',
            type: 'struct Foo2',
            isVar: false,
            isChild: false,
            varType: 'local',
        };

        const structValue = await session.callGetChildElements(varobj, 0);
        const arrayValue = await session.callGetChildElements(
            { ...varobj, type: 'int [2]' },
            0
        );

        expect(JSON.parse(structValue)).to.deep.equal({
            field1: 1,
            field2: 2,
        });
        expect(JSON.parse(arrayValue)).to.deep.equal([1, 2]);
    });

    it('expands nested structs instead of copying their placeholder values', async function () {
        const handleChildren = (session as any)
            .handleVariableRequestObject as sinon.SinonStub;
        handleChildren.resetBehavior();
        const nestedReference = (session as any).variableHandles.create({
            type: 'object',
            frameHandle: 0,
            varobjName: 'root.nested',
        });
        handleChildren.onCall(0).resolves([
            {
                name: 'nested',
                value: '{...}',
                type: 'struct Inner',
                variablesReference: nestedReference,
            },
            {
                name: 'count',
                value: '7',
                type: 'int',
                variablesReference: 0,
            },
        ]);
        handleChildren.onCall(1).resolves([
            {
                name: 'field',
                value: '42',
                type: 'int',
                variablesReference: 0,
            },
        ]);

        const varobj: VarObjType = {
            varname: 'root',
            expression: 'root',
            numchild: '2',
            children: [],
            value: '{...}',
            type: 'struct Outer',
            isVar: false,
            isChild: false,
            varType: 'local',
        };

        const result = await session.callGetChildElements(varobj, 0);

        expect(JSON.parse(result)).to.deep.equal({
            nested: { field: 42 },
            count: 7,
        });
    });

    it('keeps stale nested handles as summaries instead of failing evaluation', async function () {
        const handleChildren = (session as any)
            .handleVariableRequestObject as sinon.SinonStub;
        handleChildren.resetBehavior();
        const firstReference = (session as any).variableHandles.create({
            type: 'object',
            frameHandle: 0,
            varobjName: 'root.first',
        });
        const staleReference = (session as any).variableHandles.create({
            type: 'object',
            frameHandle: 0,
            varobjName: 'root.second',
        });
        handleChildren.onCall(0).resolves([
            {
                name: 'first',
                value: '{...}',
                type: 'struct Inner',
                variablesReference: firstReference,
            },
            {
                name: 'second',
                value: '{...}',
                type: 'struct Inner',
                variablesReference: staleReference,
            },
        ]);
        handleChildren.onCall(1).callsFake(async () => {
            (session as any).variableHandles.reset();
            return [
                {
                    name: 'field',
                    value: '1',
                    type: 'int',
                    variablesReference: 0,
                },
            ];
        });

        const varobj: VarObjType = {
            varname: 'root',
            expression: 'root',
            numchild: '2',
            children: [],
            value: '{...}',
            type: 'struct Outer',
            isVar: false,
            isChild: false,
            varType: 'local',
        };

        const result = await session.callGetChildElements(varobj, 0);

        expect(JSON.parse(result)).to.deep.equal({
            first: { field: 1 },
            second: '{...}',
        });
        sinon.assert.calledTwice(handleChildren);
    });

    it('expands nested array summaries and multidimensional array rows', async function () {
        const handleChildren = (session as any)
            .handleVariableRequestObject as sinon.SinonStub;
        handleChildren.resetBehavior();
        const samplesReference = (session as any).variableHandles.create({
            type: 'object',
            frameHandle: 0,
            varobjName: 'root.samples',
        });
        const matrixReference = (session as any).variableHandles.create({
            type: 'object',
            frameHandle: 0,
            varobjName: 'root.matrix',
        });
        const firstRowReference = (session as any).variableHandles.create({
            type: 'object',
            frameHandle: 0,
            varobjName: 'root.matrix[0]',
        });
        const secondRowReference = (session as any).variableHandles.create({
            type: 'object',
            frameHandle: 0,
            varobjName: 'root.matrix[1]',
        });
        handleChildren.onCall(0).resolves([
            {
                name: 'samples',
                value: '[2]',
                type: 'int [2]',
                variablesReference: samplesReference,
            },
            {
                name: 'matrix',
                value: '[2]',
                type: 'int [2][2]',
                variablesReference: matrixReference,
            },
        ]);
        handleChildren.onCall(1).resolves([
            {
                name: '[0]',
                value: '1',
                type: 'int',
                variablesReference: 0,
            },
            {
                name: '[1]',
                value: '2',
                type: 'int',
                variablesReference: 0,
            },
        ]);
        handleChildren.onCall(2).resolves([
            {
                name: '[0]',
                value: '[2]',
                type: 'int [2]',
                variablesReference: firstRowReference,
            },
            {
                name: '[1]',
                value: '[2]',
                type: 'int [2]',
                variablesReference: secondRowReference,
            },
        ]);
        handleChildren.onCall(3).resolves([
            {
                name: '[0]',
                value: '3',
                type: 'int',
                variablesReference: 0,
            },
            {
                name: '[1]',
                value: '4',
                type: 'int',
                variablesReference: 0,
            },
        ]);
        handleChildren.onCall(4).resolves([
            {
                name: '[0]',
                value: '5',
                type: 'int',
                variablesReference: 0,
            },
            {
                name: '[1]',
                value: '6',
                type: 'int',
                variablesReference: 0,
            },
        ]);

        const varobj: VarObjType = {
            varname: 'root',
            expression: 'root',
            numchild: '2',
            children: [],
            value: '{...}',
            type: 'struct Sample',
            isVar: false,
            isChild: false,
            varType: 'local',
        };

        const result = await session.callGetChildElements(varobj, 0);

        expect(JSON.parse(result)).to.deep.equal({
            samples: [1, 2],
            matrix: [
                [3, 4],
                [5, 6],
            ],
        });
    });

    it('keeps pointers with array template arguments as addresses', async function () {
        const handleChildren = (session as any)
            .handleVariableRequestObject as sinon.SinonStub;
        handleChildren.resetBehavior();
        const nextReference = (session as any).variableHandles.create({
            type: 'object',
            frameHandle: 0,
            varobjName: 'root.next',
        });
        handleChildren.onFirstCall().resolves([
            {
                name: 'next',
                value: '0x1234',
                type: 'Node<int [2]> *',
                variablesReference: nextReference,
            },
        ]);

        const varobj: VarObjType = {
            varname: 'root',
            expression: 'root',
            numchild: '1',
            children: [],
            value: '{...}',
            type: 'struct Node<int [2]>',
            isVar: false,
            isChild: false,
            varType: 'local',
        };

        const result = await session.callGetChildElements(varobj, 0);

        expect(JSON.parse(result)).to.deep.equal({ next: '0x1234' });
        sinon.assert.calledOnce(handleChildren);
    });
});

describe('convertValue integer precision', function () {
    const session = new TestableSession({} as any);

    it('preserves unsafe integers as strings and keeps safe integers numeric', function () {
        const largeInteger: DebugProtocol.Variable = {
            name: 'large',
            value: '9007199254740993',
            type: 'int',
            variablesReference: 0,
        };
        const safeInteger: DebugProtocol.Variable = {
            name: 'safe',
            value: '9007199254740991',
            type: 'int',
            variablesReference: 0,
        };

        expect(session.callConvertValue(largeInteger)).to.equal(
            '9007199254740993'
        );
        expect(session.callConvertValue(safeInteger)).to.equal(
            9007199254740991
        );
    });

    it('parses false and true boolean values explicitly', function () {
        const falseValue: DebugProtocol.Variable = {
            name: 'disabled',
            value: 'false',
            type: 'bool',
            variablesReference: 0,
        };
        const trueValue: DebugProtocol.Variable = {
            name: 'enabled',
            value: 'true',
            type: 'bool',
            variablesReference: 0,
        };

        expect(session.callConvertValue(falseValue)).to.equal(false);
        expect(session.callConvertValue(trueValue)).to.equal(true);
    });
});
