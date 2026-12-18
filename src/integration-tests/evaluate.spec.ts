/*********************************************************************
 * Copyright (c) 2019 Ericsson and others
 *
 * This program and the accompanying materials are made
 * available under the terms of the Eclipse Public License 2.0
 * which is available at https://www.eclipse.org/legal/epl-2.0/
 *
 * SPDX-License-Identifier: EPL-2.0
 *********************************************************************/

import * as path from 'path';
import { CdtDebugClient } from './debugClient';
import {
    expectRejection,
    fillDefaults,
    getScopes,
    isRemoteTest,
    resolveLineTagLocations,
    Scope,
    standardBeforeEach,
    testProgramsDir,
} from './utils';
import { expect } from 'chai';

describe('evaluate request', function () {
    let dc: CdtDebugClient;
    let scope: Scope;

    const evaluateProgram = path.join(testProgramsDir, 'evaluate');
    const evaluateSrc = path.join(testProgramsDir, 'evaluate.cpp');

    beforeEach(async function () {
        dc = await standardBeforeEach();
        await dc.hitBreakpoint(
            fillDefaults(this.currentTest, {
                program: evaluateProgram,
            }),
            {
                path: evaluateSrc,
                line: 2,
            }
        );
        scope = await getScopes(dc);
    });

    afterEach(async function () {
        await dc.stop();
    });

    it('should evaluate a simple literal expression', async function () {
        const res = await dc.evaluateRequest({
            context: 'repl',
            expression: '2 + 2',
            frameId: scope.frame.id,
        });

        expect(res.body.result).eq('4');
    });

    it('should reject evaluation of expression without a frame', async function () {
        if (isRemoteTest) {
            this.skip();
        }

        const err = await expectRejection(
            dc.evaluateRequest({
                context: 'repl',
                expression: '2 + 2',
            })
        );

        expect(err.message).eq(
            'Evaluation of expression without frameId is not supported.'
        );
    });

    it('should send an error when evaluating an invalid expression', async function () {
        const err = await dc.evaluateRequest({
            context: 'repl',
            expression: '2 +',
            frameId: scope.frame.id,
        });

        expect(err.body.result).eq('Error: could not evaluate expression');
    });

    it('should send a warning when evaluating an enable/disable breakpoint command is sent', async function () {
        const event = dc.waitForOutputEvent(
            'stdout',
            'warning: "enable" and "disable" commands cannot be reflected in the GUI'
        );
        await dc.evaluateRequest({
            context: 'repl',
            expression: '> enable',
            frameId: scope.frame.id,
        });
        await event;
    });

    it('should send a warning when the commands command is sent', async function () {
        const event = dc.waitForOutputEvent(
            'stdout',
            'warning: "commands" command is not supported via GDB/MI interface'
        );
        await dc.evaluateRequest({
            context: 'repl',
            expression: '> commands',
            frameId: scope.frame.id,
        });
        await event;
    });

    it('should send a warning when evaluating a delete instruction breakpoint command is sent', async function () {
        // set instruction breakpoint
        await dc.setInstructionBreakpointsRequest({
            breakpoints: [
                {
                    instructionReference: '0x71c',
                },
            ],
        });
        const event = dc.waitForOutputEvent(
            'stdout',
            'warning: "delete" command not working for IDE instruction breakpoints, please delete from GUI'
        );
        await dc.evaluateRequest({
            context: 'repl',
            expression: '> delete 2',
            frameId: scope.frame.id,
        });
        await event;
    });

    it('should not send a warning when evaluating an enable/disable command is sent', async function () {
        const event = dc.waitForOutputEvent(
            'stdout',
            'warning: "enable" and "disable" commands cannot be reflected in the GUI'
        );
        await dc.evaluateRequest({
            context: 'repl',
            expression: '> enable mem',
            frameId: scope.frame.id,
        });
        const output = await Promise.race([
            event,
            new Promise<undefined>((resolve) =>
                setTimeout(() => resolve(undefined), 1000)
            ),
        ]);
        expect(output).eq(undefined);
    });

    it('should be able to update the value of a variable named monitor and that variable has local scope', async function () {
        const res1 = await dc.evaluateRequest({
            context: 'repl',
            expression: 'monitor = 10',
            frameId: scope.frame.id,
        });

        expect(res1.body.result).eq('10');
        const res2 = await dc.evaluateRequest({
            context: 'repl',
            expression: 'monitor',
            frameId: scope.frame.id,
        });
        expect(res2.body.result).eq('10');
    });

    it('should be able to use GDB command', async function () {
        const res1 = await dc.evaluateRequest({
            context: 'repl',
            expression: '>help',
            frameId: scope.frame.id,
        });

        expect(res1.body.result).eq('\r');
        const res2 = await dc.evaluateRequest({
            context: 'repl',
            expression: '>-gdb-version',
            frameId: scope.frame.id,
        });

        expect(res2.body.result).matches(/^\{.*\}$/);
    });

    it('should reject entering an invalid MI command', async function () {
        const err = await expectRejection(
            dc.evaluateRequest({
                context: 'repl',
                expression: '>-a',
                frameId: scope.frame.id,
            })
        );

        expect(err.message).eq('Undefined MI command: a');
    });

    it('should evaluate an expression with format specifier', async function () {
        const res = await dc.evaluateRequest({
            context: 'repl',
            expression: '2 + 2,x',
            frameId: scope.frame.id,
        });
        expect(res.body.result).eq('0x4');
    });

    it('should evaluate an expression with a non-default format specifier', async function () {
        await dc.evaluateRequest({
            context: 'repl',
            expression: 'monitor = 10',
            frameId: scope.frame.id,
        });

        const defaultResponse = await dc.evaluateRequest({
            context: 'watch',
            expression: 'monitor',
            frameId: scope.frame.id,
        });

        const hexResponse = await dc.evaluateRequest({
            context: 'watch',
            expression: 'monitor,x',
            frameId: scope.frame.id,
        });

        const binaryResponse = await dc.evaluateRequest({
            context: 'watch',
            expression: 'monitor,b',
            frameId: scope.frame.id,
        });

        const anotherBinaryResponse = await dc.evaluateRequest({
            context: 'watch',
            expression: 'monitor,t',
            frameId: scope.frame.id,
        });

        const octalResponse = await dc.evaluateRequest({
            context: 'watch',
            expression: 'monitor,o',
            frameId: scope.frame.id,
        });

        const decimalResponse = await dc.evaluateRequest({
            context: 'watch',
            expression: 'monitor,d',
            frameId: scope.frame.id,
        });

        expect(binaryResponse.body.result).to.equal('1010');
        expect(anotherBinaryResponse.body.result).to.equal('1010');
        expect(defaultResponse.body.result).to.equal('10');
        expect(hexResponse.body.result).to.equal('0xa');
        expect(octalResponse.body.result).to.equal('012');
        expect(decimalResponse.body.result).to.equal('10');

        // Evaluate again without format specifier to check that the default format is not changed
        const defaultResponse2 = await dc.evaluateRequest({
            context: 'watch',
            expression: 'monitor',
            frameId: scope.frame.id,
        });
        expect(defaultResponse2.body.result).to.equal('10');
    });

    it('should return an error if an invalid format specifier is used', async function () {
        const err = await expectRejection(
            dc.evaluateRequest({
                context: 'repl',
                expression: 'monitor,q',
                frameId: scope.frame.id,
            })
        );

        expect(err.message).to.startWith('Unknown expression format specifier');
    });

    it('should not change the format of a variable in the variables view while evaluating the same variable with a format specifier in the watch view', async function () {
        await dc.evaluateRequest({
            context: 'repl',
            expression: 'monitor = 10',
            frameId: scope.frame.id,
        });

        const watchResponse = await dc.evaluateRequest({
            context: 'watch',
            expression: 'monitor,x',
            frameId: scope.frame.id,
        });
        expect(watchResponse.body.result).to.equal('0xa');

        const variableRequestResponse = await dc.variablesRequest({
            variablesReference: scope.scopes.body.scopes[0].variablesReference,
        });
        const monitorVariable = variableRequestResponse.body.variables.find(
            (variable) => variable.name === 'monitor'
        );
        expect(monitorVariable).to.not.be.undefined;
        expect(monitorVariable?.value).to.equal('10');
    });

    it('should send a custom event and an invalidate event when changing global radix through evaluate request', async function () {
        const event = dc.waitForEvent('invalidated');
        const customEvent = dc.waitForEvent('OutputRadixUpdated');
        await dc.evaluateRequest({
            context: 'repl',
            expression: '> set output-radix 16',
            frameId: scope.frame.id,
        });
        const invalidatedEvent = await event;
        const outputRadixUpdatedEvent = await customEvent;
        expect(invalidatedEvent).to.be.not.undefined;
        expect(outputRadixUpdatedEvent.body.radix).eq('16');
    });
});

describe('evaluate request global variables', function () {
    let dc: CdtDebugClient;
    let scope: Scope;

    const varsGlobalsProgram = path.join(testProgramsDir, 'vars_globals');
    const varsGlobalsSrc = path.join(testProgramsDir, 'vars_globals.c');
    const lineTags = {
        INITIAL_STOP: 0,
    };

    before(function () {
        resolveLineTagLocations(varsGlobalsSrc, lineTags);
    });

    beforeEach(async function () {
        dc = await standardBeforeEach();
        await dc.launchRequest(
            fillDefaults(this.currentTest, {
                program: varsGlobalsProgram,
            })
        );
        await dc.setBreakpointsRequest({
            source: { path: varsGlobalsSrc },
            breakpoints: [{ line: lineTags['INITIAL_STOP'] }],
        });
        await Promise.all([
            dc.waitForEvent('stopped'),
            dc.configurationDoneRequest(),
        ]);
        scope = await getScopes(dc);
    });

    afterEach(async function () {
        await dc.stop();
    });

    it('evaluates a global struct variable and creates sensible evaluate names for members', async function () {
        const arrayContent = 'char_array';
        const arrayLength = arrayContent.length + 1; // +1 for '\0'
        const resolvedExpression = await dc.evaluateRequest({
            context: 'hover',
            expression: 's0',
            frameId: scope.frame.id,
        });

        expect(resolvedExpression.body.result).to.equal('{...}');

        const children = await dc.variablesRequest({
            variablesReference: resolvedExpression.body.variablesReference,
        });
        expect(children.body.variables).lengthOf(3);
        const childrenContents = [
            { name: 'a', hasChildren: false },
            { name: 'b', hasChildren: false },
            { name: 'char_array', hasChildren: true },
        ];
        children.body.variables.forEach((variable, index) => {
            expect(variable.name).to.equal(childrenContents[index].name);
            expect(variable.evaluateName).to.equal(
                `s0.${childrenContents[index].name}`
            );
            if (childrenContents[index].hasChildren) {
                expect(variable.variablesReference).not.to.equal(0);
            } else {
                expect(variable.variablesReference).to.equal(0);
            }
        });

        const arrayChildren = await dc.variablesRequest({
            variablesReference: children.body.variables[2].variablesReference,
        });
        expect(arrayChildren.body.variables).lengthOf(arrayLength);
        arrayChildren.body.variables.forEach((variable, index) => {
            expect(variable.name).to.equal(`[${index}]`);
            expect(variable.evaluateName).to.equal(`s0.char_array[${index}]`);
            expect(variable.variablesReference).to.equal(0);
            const charCode =
                index === arrayLength - 1 ? 0 : arrayContent.charCodeAt(index);
            const charValue = `${charCode} '${charCode === 0 ? '\\000' : String.fromCharCode(charCode)}'`;
            expect(variable.value).to.equal(charValue);
        });
    });

    it('evaluates a pointer to a more complex struct variable and creates sensible evaluate names for members', async function () {
        const resolvedExpression = await dc.evaluateRequest({
            context: 'hover',
            expression: 's1',
            frameId: scope.frame.id,
        });

        expect(resolvedExpression.body.result).to.endWith('{...}');

        const members = await dc.variablesRequest({
            variablesReference: resolvedExpression.body.variablesReference,
        });
        expect(members.body.variables).lengthOf(4);
        const memberContents = [
            { name: 'm', hasChildren: false },
            { name: 'n', hasChildren: false },
            { name: 'child', hasChildren: true },
            { name: 'children', hasChildren: true },
        ];
        members.body.variables.forEach((variable, index) => {
            expect(variable.name).to.equal(memberContents[index].name);
            expect(variable.evaluateName).to.equal(
                `s1.${memberContents[index].name}`
            );
            if (memberContents[index].hasChildren) {
                expect(variable.variablesReference).not.to.equal(0);
            } else {
                expect(variable.variablesReference).to.equal(0);
            }
        });

        // Child
        const child = await dc.variablesRequest({
            variablesReference: members.body.variables[2].variablesReference,
        });
        expect(child.body.variables).lengthOf(2);
        child.body.variables.forEach((variable, index) => {
            const childName = index === 0 ? 'x' : 'y';
            expect(variable.name).to.equal(childName);
            expect(variable.evaluateName).to.equal(`s1.child.${childName}`);
            expect(variable.variablesReference).to.equal(0);
        });

        // Children
        const children = await dc.variablesRequest({
            variablesReference: members.body.variables[3].variablesReference,
        });
        expect(children.body.variables).lengthOf(2);
        children.body.variables.forEach(async (variable, index) => {
            expect(variable.name).to.equal(`[${index}]`);
            expect(variable.value).to.equal(`{...}`);
            expect(variable.evaluateName).to.equal(`s1.children[${index}]`);
            expect(variable.variablesReference).not.to.equal(0);
            // Grand children
            const grandChildren = await dc.variablesRequest({
                variablesReference: variable.variablesReference,
            });
            expect(grandChildren.body.variables).lengthOf(2);
            grandChildren.body.variables.forEach((gcVariable, gcIndex) => {
                const childName = gcIndex === 0 ? 'x' : 'y';
                expect(gcVariable.name).to.equal(childName);
                expect(gcVariable.evaluateName).to.equal(
                    `s1.children[${index}].${childName}`
                );
                expect(gcVariable.variablesReference).to.equal(0);
            });
        });
    });

    it('should be able to set a simple global variable and have that change reflected in the debuggee', async function () {
        // Read global_int using watch
        const watchRes = await dc.evaluateRequest({
            context: 'watch',
            expression: 'global_int',
            frameId: scope.frame.id,
        });
        expect(watchRes.body.result).to.equal('42');

        // Set global_int using setExpressionRequest
        const setRes = await dc.customRequest('setExpression', {
            expression: 'global_int',
            value: '100',
            frameId: scope.frame.id,
        });
        expect(setRes.body.value).to.equal('100');

        // Read global_int again to check updated value is returned
        const watchResUpdated = await dc.evaluateRequest({
            context: 'watch',
            expression: 'global_int',
            frameId: scope.frame.id,
        });
        expect(watchResUpdated.body.result).to.equal('100');
    });

    it('should be able to set a complex global variable and have that change reflected in the debuggee', async function () {
        // Read global variable using watch
        const watchResParent = await dc.evaluateRequest({
            context: 'watch',
            expression: 's1',
            frameId: scope.frame.id,
        });
        const watchResChild = await dc.evaluateRequest({
            context: 'watch',
            expression: 's1.m',
            frameId: scope.frame.id,
        });
        const parentValue = JSON.parse(watchResParent.body.result);
        expect(parentValue.m).to.equal(10);
        expect(parentValue.n).to.be.a('number');
        expect(parentValue.child).to.deep.equal({ x: 4, y: 5 });
        expect(parentValue.children).to.deep.equal([
            { x: 6, y: 7 },
            { x: 8, y: 9 },
        ]);
        expect(watchResChild.body.result).to.equal('10');

        // Set global variable using setExpressionRequest
        const setRes = await dc.customRequest('setExpression', {
            expression: 's1.m',
            value: '20',
            frameId: scope.frame.id,
        });
        expect(setRes.body.value).to.equal('20');

        // Read global variable again to check updated value is returned
        const watchResChildUpdated = await dc.evaluateRequest({
            context: 'watch',
            expression: 's1.m',
            frameId: scope.frame.id,
        });
        expect(watchResChildUpdated.body.result).to.equal('20');

        // Check updated value is reflected in the debuggee by evaluating an expression that uses the variable
        const evalRes = await dc.evaluateRequest({
            context: 'repl',
            expression: 's1.m + 5',
            frameId: scope.frame.id,
        });
        expect(evalRes.body.result).to.equal('25');
    });

    it('response for variables should include memory reference if the expression has an lvalue', async function () {
        // Read a global variable using evaluateRequest
        const watchRes = await dc.evaluateRequest({
            context: 'watch',
            expression: 'global_int',
            frameId: scope.frame.id,
        });
        expect(watchRes.body.memoryReference).to.not.be.undefined;
    });

    it('should not include memory reference if the expression does not have an lvalue', async function () {
        const watchRes = await dc.evaluateRequest({
            context: 'watch',
            expression: 'global_int + 1',
            frameId: scope.frame.id,
        });

        expect(watchRes.body.memoryReference).to.be.undefined;
    });
});

describe('evaluate request - watch local variable across lexical scope transition', function () {
    let dc: CdtDebugClient;
    let scope: Scope;

    const DEBUG = false;
    const program = path.join(testProgramsDir, 'watch_local_scope_transition');
    const src = path.join(testProgramsDir, 'watch_local_scope_transition.c');
    const lineTags = {
        FIRST_SCOPE: 0,
        SECOND_SCOPE: 0,
    };

    before(function () {
        resolveLineTagLocations(src, lineTags);
        if (DEBUG) {
            console.log('FIRST_SCOPE line:', lineTags.FIRST_SCOPE);
            console.log('SECOND_SCOPE line:', lineTags.SECOND_SCOPE);
        }
    });

    beforeEach(async function () {
        dc = await standardBeforeEach();

        await dc.launchRequest(
            fillDefaults(this.currentTest, {
                program,
            })
        );

        await dc.setBreakpointsRequest({
            source: { path: src },
            breakpoints: [
                { line: lineTags.FIRST_SCOPE },
                { line: lineTags.SECOND_SCOPE },
            ],
        });

        await Promise.all([
            dc.waitForEvent('stopped'),
            dc.configurationDoneRequest(),
        ]);

        scope = await getScopes(dc);
    });

    afterEach(async function () {
        await dc.stop();
    });

    it('should reevaluate a watched local variable when a same-named local is recreated in a new scope', async function () {
        // Evaluate "x" in the first lexical scope and cache/reuse the varobj.
        // With the buggy implementation, when that varobj later goes out of scope,
        // doEvaluateRequest() deletes it twice:
        //   1) indirectly via varManager.removeVar()
        //   2) directly via an extra mi.sendVarDelete()
        //
        // The second delete triggers the GDB/MI error "Variable object not found",
        // causing watch reevaluation to fail instead of recreating the varobj for
        // the new in-scope local variable in the second block.

        const first = await dc.evaluateRequest({
            context: 'watch',
            expression: 'x',
            frameId: scope.frame.id,
        });
        if (DEBUG) {
            console.log('first watch result:', first.body.result);
        }
        expect(first.body.result).to.equal('1');

        // Re-evaluate once more in the first scope to ensure the existing varobj
        // path is exercised before transitioning to the next scope.
        const firstAgain = await dc.evaluateRequest({
            context: 'watch',
            expression: 'x',
            frameId: scope.frame.id,
        });
        if (DEBUG) {
            console.log('firstAgain watch result:', firstAgain.body.result);
        }
        expect(firstAgain.body.result).to.equal('1');

        // Continue to the second block where a new local variable "x" is created.
        await Promise.all([
            dc.waitForEvent('stopped'),
            dc.continueRequest({ threadId: scope.thread.id }),
        ]);

        scope = await getScopes(dc);

        try {
            const locals = await dc.variablesRequest({
                variablesReference:
                    scope.scopes.body.scopes[0].variablesReference,
            });
            expect(
                locals.body.variables.find((variable) => variable.name === 'x')
                    ?.value
            ).to.equal('2');

            const second = await dc.evaluateRequest({
                context: 'watch',
                expression: 'x',
                frameId: scope.frame.id,
            });

            if (DEBUG) {
                console.log('second watch result:', second.body.result);
            }
            expect(second.body.result).to.equal('2');
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            if (DEBUG) {
                console.log(
                    'watch reevaluation failed after scope transition:',
                    msg
                );
            }
            expect.fail(
                `Expected watched expression "x" to reevaluate to "2" in the second scope, but evaluation failed: ${msg}`
            );
        }
    });
});
