/**
 * Architecture & Documentation Drift Gate.
 * Deterministically enforces AGENTS.md budgets, Markdown link integrity,
 * skill/runtime file mapping, script parity, secret exclusions, GAS V8 runtime
 * compatibility, Anti-Corruption Layer wiring, risk guards, and CI security.
 *
 * To run this file alone: npm run test:arch
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, assert, printSummary } from './testUtils.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

const readText = (relPath) => readFileSync(path.join(ROOT, relPath), 'utf8')
const fileLines = (relPath) =>
    readText(relPath)
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)

function getSkillDirs() {
    const skillsRoot = path.join(ROOT, '.agents', 'skills')
    if (!existsSync(skillsRoot)) return []
    return readdirSync(skillsRoot, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
        .sort()
}

function getRootRuntimeJsFiles() {
    return readdirSync(ROOT)
        .filter((name) => name.endsWith('.js') && name !== 'eslint.config.js')
        .sort()
}

/** Extracts top-level function blocks (`function name(...) { ... }`) by brace depth. */
function extractTopLevelFunctions(source) {
    const blocks = []
    const regex = /^function\s+([A-Za-z0-9_$]+)\s*\([^)]*\)\s*\{/gm
    let match
    while ((match = regex.exec(source)) !== null) {
        let depth = 1
        let idx = regex.lastIndex
        while (idx < source.length && depth > 0) {
            if (source[idx] === '{') depth++
            else if (source[idx] === '}') depth--
            idx++
        }
        blocks.push({ name: match[1], body: source.slice(match.index, idx) })
    }
    return blocks
}

function runTests() {
    describe('Arch — instruction context budget', () => {
        /*
         * Why 24,000 bytes?
         * 1. Hard IDE/CLI Parser Limit: AI IDEs and CLIs truncate rule files past 24-32 KB,
         *    silently dropping instructions at the bottom of AGENTS.md.
         * 2. LLM Attention Density: Concise always-on rules avoid instruction dilution on
         *    faster models; keep heavy runbooks in .agents/skills/ and enforce checks here.
         */
        const maxBytes = 24000
        for (const relPath of ['AGENTS.md', '.github/instructions/pr-review.instructions.md']) {
            it(`${relPath} should exist and stay <= ${maxBytes} bytes`, () => {
                const abs = path.join(ROOT, relPath)
                assert(existsSync(abs), `Missing instruction file: ${relPath}`)
                const bytes = statSync(abs).size
                assert(
                    bytes <= maxBytes,
                    `${relPath} is ${bytes} bytes (limit ${maxBytes}); move heavy runbooks to .agents/skills/`,
                )
            })
        }
    })

    describe('Arch — Markdown relative link integrity', () => {
        const docFiles = [
            'AGENTS.md',
            'README.md',
            '.github/instructions/pr-review.instructions.md',
            ...getSkillDirs().map((s) => `.agents/skills/${s}/SKILL.md`),
        ]

        it('All Markdown links in agent docs and README should resolve without file:// URIs', () => {
            const broken = []
            for (const relDoc of docFiles) {
                const absDoc = path.join(ROOT, relDoc)
                assert(existsSync(absDoc), `Missing doc file: ${relDoc}`)
                const stripped = readText(relDoc).replace(/```[\s\S]*?```/g, '')
                const linkRe = /\[[^\]]+\]\(([^)]+)\)/g
                let m
                while ((m = linkRe.exec(stripped)) !== null) {
                    const target = m[1].trim()
                    if (target.startsWith('file:///')) {
                        broken.push(`${relDoc} -> ${target} (machine-specific file:// URI)`)
                        continue
                    }
                    if (
                        !target ||
                        target.startsWith('http://') ||
                        target.startsWith('https://') ||
                        target.startsWith('mailto:') ||
                        target.startsWith('#')
                    ) {
                        continue
                    }
                    const filePart = target.split('#')[0]
                    const resolved = path.resolve(path.dirname(absDoc), filePart)
                    if (!existsSync(resolved)) {
                        broken.push(`${relDoc} -> ${target}`)
                    }
                }
            }
            assert(broken.length === 0, `Broken relative links:\n${broken.join('\n')}`)
        })
    })

    describe('Arch — skills, runtime files, and npm script parity', () => {
        const agentsMd = readText('AGENTS.md')
        const readmeMd = readText('README.md')
        const pkg = JSON.parse(readText('package.json'))
        const scripts = pkg.scripts || {}

        it('Every skill in .agents/skills/ should have SKILL.md and be mapped in AGENTS.md', () => {
            const skillDirs = getSkillDirs()
            assert(skillDirs.length > 0, 'Expected at least one skill in .agents/skills/')
            for (const skill of skillDirs) {
                const skillRel = `.agents/skills/${skill}/SKILL.md`
                assert(existsSync(path.join(ROOT, skillRel)), `Missing ${skillRel}`)
                assert(agentsMd.includes(skillRel), `AGENTS.md does not map ${skillRel}`)
            }
        })

        it('Every root GAS runtime JS file and types.d.ts should be documented in AGENTS.md', () => {
            const files = [...getRootRuntimeJsFiles(), 'types.d.ts']
            for (const f of files) {
                assert(agentsMd.includes(f), `AGENTS.md does not reference ${f}`)
            }
        })

        it('Every npm run <script> referenced in AGENTS.md and README.md should exist in package.json', () => {
            const combined = `${agentsMd}\n${readmeMd}`
            const matches = [...combined.matchAll(/`npm run ([a-zA-Z0-9:_-]+)/g)]
            assert(matches.length > 0, 'Expected npm run script references in docs')
            for (const match of matches) {
                const name = match[1]
                assert(Object.hasOwn(scripts, name), `Docs reference missing npm script: ${name}`)
            }
        })
    })

    describe('Arch — clasp and git secret exclusions', () => {
        it('.claspignore should exclude non-GAS directories, docs, tests, and local clasp credentials', () => {
            const lines = fileLines('.claspignore')
            for (const required of [
                '.agents/**',
                '.github/**',
                '.githooks/**',
                'scripts/**',
                'tests/**',
                'AGENTS.md',
                'README.md',
                '.clasp.json',
                '.clasprc.json',
                '.env',
                '.env.*',
            ]) {
                assert(lines.includes(required), `.claspignore missing exclusion: ${required}`)
            }
        })

        it('.gitignore should exclude .clasp.json, .clasprc.json, .env, and .env.*', () => {
            const lines = fileLines('.gitignore')
            for (const required of ['.clasp.json', '.clasprc.json', '.env', '.env.*']) {
                assert(lines.includes(required), `.gitignore missing exclusion: ${required}`)
            }
        })
    })

    describe('Arch — GAS V8 runtime & financial safety invariants', () => {
        it('Root runtime JS files should not use ESM, CommonJS, process.env, eval, hardcoded keys, or REAL default', () => {
            for (const file of getRootRuntimeJsFiles()) {
                const content = readText(file)
                assert(
                    !/^\s*(import|export)\s/m.test(content),
                    `${file} contains ESM import/export`,
                )
                assert(!/\brequire\s*\(/.test(content), `${file} contains require()`)
                assert(!/\bprocess\.env\b/.test(content), `${file} references process.env`)
                assert(!/\b(eval|Function)\s*\(/.test(content), `${file} uses eval/new Function`)
                assert(
                    !/AIza[0-9A-Za-z_-]{20,}/.test(content),
                    `${file} contains hardcoded Google API key`,
                )
                assert(
                    !/ACCOUNT_MODE[^\n]*\|\|\s*['"]REAL['"]/.test(content),
                    `${file} defaults ACCOUNT_MODE to REAL`,
                )
            }
        })
    })

    describe('Arch — Anti-Corruption Layer, risk guards & CI security', () => {
        it('Direct etoroFetch callers in EtoroApi.js should validate responses', () => {
            const funcs = extractTopLevelFunctions(readText('EtoroApi.js'))
            const fetchers = funcs.filter((f) => f.body.includes('etoroFetch('))
            assert(fetchers.length > 0, 'Expected etoroFetch callers in EtoroApi.js')
            for (const fn of fetchers) {
                assert(
                    /\bvalidate[A-Z]\w*\s*\(/.test(fn.body),
                    `EtoroApi.js::${fn.name} calls etoroFetch() without calling a validate* function`,
                )
            }
        })

        it('askGemini should validate decisions and executeBuy should enforce validateBuyRiskGuards', () => {
            const geminiFuncs = extractTopLevelFunctions(readText('GeminiApi.js'))
            const askGeminiFn = geminiFuncs.find((f) => f.name === 'askGemini')
            assert(askGeminiFn && askGeminiFn.body.includes('validateGeminiDecision('))

            const codeFuncs = extractTopLevelFunctions(readText('Code.js'))
            const executeBuyFn = codeFuncs.find((f) => f.name === 'executeBuy')
            assert(executeBuyFn && executeBuyFn.body.includes('validateBuyRiskGuards('))
        })

        it('Workflows should never use pull_request_target and agent docs should never instruct skip-CI', () => {
            const wfDir = path.join(ROOT, '.github', 'workflows')
            const wfFiles = readdirSync(wfDir).filter((f) => /\.ya?ml$/i.test(f))
            assert(wfFiles.length > 0, 'Expected at least one GitHub Actions workflow')
            for (const wf of wfFiles) {
                const content = readText(`.github/workflows/${wf}`)
                assert(
                    !content.includes('pull_request_target'),
                    `Workflow ${wf} must not use pull_request_target`,
                )
            }

            const docsToCheck = [
                'AGENTS.md',
                ...getSkillDirs().map((s) => `.agents/skills/${s}/SKILL.md`),
            ]
            for (const doc of docsToCheck) {
                assert(
                    !/\[(skip ci|ci skip|no ci|skip actions|actions skip)\]/i.test(readText(doc)),
                    `${doc} contains forbidden skip-CI directive`,
                )
            }
        })
    })

    return printSummary()
}

runTests()
