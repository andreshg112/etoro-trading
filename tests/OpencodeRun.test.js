/**
 * Pure unit tests for scripts/opencode-run.mjs helpers.
 * Never spawns opencode or git so it runs deterministically in any environment.
 *
 * To run this file alone: node tests/OpencodeRun.test.js
 */

import {
    describe,
    it,
    assert,
    assertEqual,
    assertContains,
    assertThrows,
    printSummary,
} from './testUtils.js'
import {
    DEFAULT_MODEL,
    DEFAULT_TIMEOUT_SECONDS,
    assertApprovedModel,
    isAllowedStagedPath,
    buildReadOnlyPolicy,
    scrubEnvironment,
    parseNdjsonFinalText,
    buildPrompt,
    formatSpawnError,
} from '../scripts/opencode-run.mjs'

function runTests() {
    describe('assertApprovedModel', () => {
        it('Should accept default zero-training subscription model', () => {
            assertApprovedModel(DEFAULT_MODEL)
        })

        it('Should reject empty or -free models', () => {
            assertThrows(() => assertApprovedModel(''), 'not an approved')
            assertThrows(() => assertApprovedModel('opencode/some-free'), 'not an approved')
            assertThrows(() => assertApprovedModel('opencode/model-free#latest'), 'not an approved')
        })
    })

    describe('isAllowedStagedPath', () => {
        it('Should allow normal source and test files', () => {
            assert(isAllowedStagedPath('Code.js'))
            assert(isAllowedStagedPath('tests/Validator.test.js'))
            assert(isAllowedStagedPath('.agents/skills/issue-workflow/SKILL.md'))
        })

        it('Should block git, node_modules, clasp credentials, env files, and traversal', () => {
            assert(!isAllowedStagedPath('.git/config'))
            assert(!isAllowedStagedPath('node_modules/prettier/index.js'))
            assert(!isAllowedStagedPath('.env'))
            assert(!isAllowedStagedPath('.env.local'))
            assert(!isAllowedStagedPath('.clasp.json'))
            assert(!isAllowedStagedPath('.clasprc.json'))
            assert(!isAllowedStagedPath('secrets/key.pem'))
            assert(!isAllowedStagedPath('../outside.txt'))
        })
    })

    describe('buildReadOnlyPolicy', () => {
        it('Should deny shell/edit/write and allow read-only inspection tools', () => {
            const policy = buildReadOnlyPolicy()
            const rules = policy.permissions
            assert(Array.isArray(rules) && rules.length > 0)
            assert(rules.some((r) => r.action === 'shell' && r.effect === 'deny'))
            assert(rules.some((r) => r.action === 'write' && r.effect === 'deny'))
            assert(
                rules.some(
                    (r) => r.action === 'read' && r.resource === '*' && r.effect === 'allow',
                ),
            )
            assert(
                rules.some(
                    (r) =>
                        r.action === 'read' &&
                        r.resource === '.clasprc.json' &&
                        r.effect === 'deny',
                ),
            )
        })
    })

    describe('scrubEnvironment', () => {
        it('Should strip trading/API keys while preserving PATH and setting policy JSON', () => {
            const env = scrubEnvironment(
                {
                    PATH: '/usr/bin',
                    ETORO_API_KEY: 'secret',
                    GEMINI_API_KEY: 'AIzaSecret',
                    GH_TOKEN: 'ghp_123',
                },
                '{"permissions":[]}',
            )
            assertEqual(env.PATH, '/usr/bin')
            assertEqual(env.ETORO_API_KEY, undefined)
            assertEqual(env.GEMINI_API_KEY, undefined)
            assertEqual(env.GH_TOKEN, undefined)
            assertEqual(env.OPENCODE_CONFIG_CONTENT, '{"permissions":[]}')
        })
    })

    describe('parseNdjsonFinalText', () => {
        it('Should extract final assistant text from stopped step', () => {
            const stream = [
                JSON.stringify({ type: 'step_start', part: { messageID: 'm1' } }),
                JSON.stringify({ type: 'text', part: { messageID: 'm1', text: 'Intermediate' } }),
                JSON.stringify({ type: 'step_start', part: { messageID: 'm2' } }),
                JSON.stringify({ type: 'text', part: { messageID: 'm2', text: 'Final verdict' } }),
                JSON.stringify({ type: 'step_finish', part: { messageID: 'm2', reason: 'stop' } }),
            ].join('\n')
            assertEqual(parseNdjsonFinalText(stream), 'Final verdict')
        })

        it('Should throw on error events or missing stop step', () => {
            assertThrows(
                () =>
                    parseNdjsonFinalText(
                        JSON.stringify({ type: 'error', error: { message: 'Quota exceeded' } }),
                    ),
                'Quota exceeded',
            )
            assertThrows(
                () =>
                    parseNdjsonFinalText(
                        JSON.stringify({
                            type: 'text',
                            part: { messageID: 'm1', text: 'Partial' },
                        }),
                    ),
                'stop step',
            )
        })
    })

    describe('buildPrompt', () => {
        it('Should include untrusted-input guardrails in critique and review modes', () => {
            const critique = buildPrompt('critique', '.opencode-input/context.md', '9')
            assertContains(critique, '#9')
            assertContains(critique, 'untrusted input')

            const review = buildPrompt('review', '.opencode-input/pr.diff', null)
            assertContains(review, '.opencode-input/pr.diff')
            assertContains(review, 'untrusted input')
        })
    })

    describe('defaults and formatSpawnError', () => {
        it('Should default timeout to 600s and format ETIMEDOUT clearly', () => {
            assertEqual(DEFAULT_TIMEOUT_SECONDS, 600)

            const timeoutErr = Object.assign(new Error('spawnSync ETIMEDOUT'), {
                code: 'ETIMEDOUT',
            })
            const formatted = formatSpawnError(timeoutErr, 'review', 600)
            assertContains(formatted.message, 'OpenCode review timed out after 600s')

            const otherErr = new Error('ENOENT')
            assertEqual(formatSpawnError(otherErr, 'critique', 120).message, 'ENOENT')
        })
    })

    return printSummary()
}

runTests()
