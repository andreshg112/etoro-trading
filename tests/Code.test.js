/**
 * Unit tests for Code.js — executeDecision and main pipeline logic
 *
 * To run this file alone: node tests/Code.test.js
 */

import {
    describe,
    it,
    assert,
    assertEqual,
    assertContains,
    printSummary,
    loadSourceFiles,
    installGasMocks,
} from './testUtils.js'

const { capturedRequests, logOutput, getLogText, resetMocks, registerMockResponse } =
    installGasMocks({ captureLog: true })

loadSourceFiles('Config.js', 'Validator.js', 'EtoroApi.js', 'GeminiApi.js', 'Code.js')

// ── Tests ──────────────────────────────────────────────────────────────────

function runTests() {
    describe('executeDecision — no actions', () => {
        resetMocks()

        it('Should log holding message when actions is empty', () => {
            executeDecision({ analysis: 'Markets stable', actions: [] }, [], {})
            var log = getLogText()
            assertContains(log, 'No actions recommended')
        })

        it('Should log analysis when provided', () => {
            logOutput.length = 0
            executeDecision({ analysis: 'Sideways market', actions: [] }, [], {})
            var log = getLogText()
            assertContains(log, 'Sideways market')
        })

        it('Should handle null decision gracefully', () => {
            logOutput.length = 0
            executeDecision(null, [], {})
            var log = getLogText()
            assertContains(log, 'No actions recommended')
        })

        it('Should handle undefined decision gracefully', () => {
            logOutput.length = 0
            executeDecision(undefined, [], {})
            var log = getLogText()
            assertContains(log, 'No actions recommended')
        })

        it('Should handle decision with missing actions', () => {
            logOutput.length = 0
            executeDecision({ analysis: 'Test' }, [], {})
            var log = getLogText()
            assertContains(log, 'No actions recommended')
        })
    })

    describe('executeDecision — BUY action', () => {
        resetMocks()
        registerMockResponse('demo/market-open-orders', 200, { orderForOpen: { orderID: 12345 } })

        it('Should log BUY action details', () => {
            executeDecision(
                {
                    analysis: 'Bullish trend on VOO',
                    actions: [
                        {
                            type: 'BUY',
                            symbol: 'VOO',
                            instrumentId: 1234,
                            amount: 500,
                            stopLossRate: 480,
                            takeProfitRate: 520,
                            reason: 'Strong uptrend',
                        },
                    ],
                },
                [],
                { VOO: 1234 },
                10000,
                { rates: [{ instrumentID: 1234, ask: 500, bid: 499.5, lastExecution: 499.8 }] },
            )
            var log = getLogText()
            assertContains(log, 'BUY')
            assertContains(log, 'VOO')
            assertContains(log, 'Strong uptrend')
        })

        it('Should call open position endpoint', () => {
            var openReqs = capturedRequests.filter(function (r) {
                return r.url.includes('market-open-orders')
            })
            assert(openReqs.length > 0, 'Should have called open orders endpoint')
        })

        it('Should pass stopLossRate and takeProfitRate to open position', () => {
            var openReqs = capturedRequests.filter(function (r) {
                return r.url.includes('market-open-orders')
            })
            var payload = JSON.parse(openReqs[0].options.payload)
            assertEqual(payload.StopLossRate, 480)
            assertEqual(payload.TakeProfitRate, 520)
        })

        it('Should log the analysis', () => {
            var log = getLogText()
            assertContains(log, 'Bullish trend on VOO')
        })
    })

    describe('executeDecision — SELL_CLOSE action (symbol-based)', () => {
        resetMocks()
        registerMockResponse('market-close-orders/positions/9001', 200, {
            orderForClose: { orderID: 555 },
        })

        it('Should log SELL_CLOSE action details', () => {
            executeDecision(
                {
                    analysis: 'Take profit on JNJ',
                    actions: [
                        {
                            type: 'SELL_CLOSE',
                            symbol: 'JNJ',
                            reason: 'Target reached',
                        },
                    ],
                },
                [{ positionId: 9001, instrumentId: 7777 }],
                { JNJ: 7777 },
            )
            var log = getLogText()
            assertContains(log, 'SELL_CLOSE')
            assertContains(log, 'JNJ')
            assertContains(log, 'Target reached')
        })

        it('Should call close position endpoint with positionId', () => {
            var closeReqs = capturedRequests.filter(function (r) {
                return r.url.includes('market-close-orders/positions/9001')
            })
            assert(closeReqs.length > 0, 'Should have called close orders endpoint with positionId')
        })

        it('Should send InstrumentId in close payload', () => {
            var closeReqs = capturedRequests.filter(function (r) {
                return r.url.includes('market-close-orders/positions/9001')
            })
            var payload = JSON.parse(closeReqs[0].options.payload)
            assertEqual(payload.InstrumentId, 7777)
        })
    })

    describe('executeDecision — unknown action type', () => {
        resetMocks()

        it('Should log unknown action type', () => {
            executeDecision(
                {
                    analysis: 'Test',
                    actions: [
                        {
                            type: 'SHORT',
                            symbol: 'AAPL',
                            reason: 'Test',
                        },
                    ],
                },
                [],
                {},
            )
            var log = getLogText()
            assertContains(log, 'Unknown action type')
        })
    })

    describe('executeDecision — multiple actions', () => {
        resetMocks()
        registerMockResponse('demo/market-open-orders', 200, { orderForOpen: { orderID: 111 } })
        registerMockResponse('market-close-orders/positions/9001', 200, {
            orderForClose: { orderID: 556 },
        })

        it('Should process all actions in sequence', () => {
            executeDecision(
                {
                    analysis: 'Rebalancing',
                    actions: [
                        {
                            type: 'SELL_CLOSE',
                            symbol: 'JNJ',
                            reason: 'Sell',
                        },
                        {
                            type: 'BUY',
                            symbol: 'VOO',
                            instrumentId: 1234,
                            amount: 200,
                            stopLossRate: 480,
                            takeProfitRate: 520,
                            reason: 'Buy the dip',
                        },
                    ],
                },
                [{ positionId: 9001, instrumentId: 7777 }],
                { JNJ: 7777, VOO: 1234 },
                10000,
                { rates: [{ instrumentID: 1234, ask: 500, bid: 499.5, lastExecution: 499.8 }] },
            )
            var log = getLogText()
            assertContains(log, 'SELL_CLOSE')
            assertContains(log, 'BUY')
        })

        it('Should make requests for both actions', () => {
            var closeReqs = capturedRequests.filter(function (r) {
                return r.url.includes('market-close-orders')
            })
            var openReqs = capturedRequests.filter(function (r) {
                return r.url.includes('market-open-orders')
            })
            assert(closeReqs.length > 0, 'Should have close request')
            assert(openReqs.length > 0, 'Should have open request')
        })
    })

    describe('executeDecision — execution error handling', () => {
        resetMocks()
        registerMockResponse('demo/market-open-orders', 400, '{"error": "Insufficient funds"}')

        it('Should log execution error without crashing', () => {
            executeDecision(
                {
                    analysis: 'Test error handling',
                    actions: [
                        {
                            type: 'BUY',
                            symbol: 'VOO',
                            instrumentId: 1234,
                            amount: 500,
                            stopLossRate: 480,
                            takeProfitRate: 520,
                            reason: 'Should fail at eToro API',
                        },
                    ],
                },
                [],
                { VOO: 1234 },
                10000,
                { rates: [{ instrumentID: 1234, ask: 500, bid: 499.5, lastExecution: 499.8 }] },
            )
            var log = getLogText()
            assertContains(log, 'EXECUTION ERROR')
        })
    })

    describe('executeDecision — BUY risk guards', () => {
        it('Should block BUY exceeding 10% of available cash without calling eToro', () => {
            resetMocks()
            registerMockResponse('demo/market-open-orders', 200, { orderForOpen: { orderID: 999 } })

            executeDecision(
                {
                    analysis: 'Aggressive bet',
                    actions: [
                        {
                            type: 'BUY',
                            symbol: 'VOO',
                            instrumentId: 1234,
                            amount: 1500,
                            stopLossRate: 480,
                            takeProfitRate: 520,
                            reason: '15% allocation violates 10% cap',
                        },
                    ],
                },
                [],
                { VOO: 1234 },
                10000,
                { rates: [{ instrumentID: 1234, ask: 500, bid: 499.5, lastExecution: 499.8 }] },
            )

            var openReqs = capturedRequests.filter(function (r) {
                return r.url.includes('market-open-orders')
            })
            assertEqual(openReqs.length, 0)
            var log = getLogText()
            assertContains(log, 'EXECUTION ERROR')
            assertContains(log, 'RISK GUARD REJECTED')
        })

        it('Should block BUY with invalid SL/TP bracket against live ask', () => {
            resetMocks()
            registerMockResponse('demo/market-open-orders', 200, { orderForOpen: { orderID: 999 } })

            executeDecision(
                {
                    analysis: 'Bad bracket',
                    actions: [
                        {
                            type: 'BUY',
                            symbol: 'VOO',
                            instrumentId: 1234,
                            amount: 500,
                            stopLossRate: 505,
                            takeProfitRate: 520,
                            reason: 'SL above live ask 500',
                        },
                    ],
                },
                [],
                { VOO: 1234 },
                10000,
                { rates: [{ instrumentID: 1234, ask: 500, bid: 499.5, lastExecution: 499.8 }] },
            )

            assertEqual(capturedRequests.length, 0)
            assertContains(getLogText(), 'must be below live ask')
        })

        it('Should block BUY for unmapped symbol/instrumentId', () => {
            resetMocks()
            registerMockResponse('demo/market-open-orders', 200, { orderForOpen: { orderID: 999 } })

            executeDecision(
                {
                    analysis: 'Hallucinated asset',
                    actions: [
                        {
                            type: 'BUY',
                            symbol: 'FAKE',
                            instrumentId: 8888,
                            amount: 500,
                            stopLossRate: 90,
                            takeProfitRate: 110,
                            reason: 'Not in watchlist',
                        },
                    ],
                },
                [],
                { VOO: 1234 },
                10000,
                { rates: [] },
            )

            assertEqual(capturedRequests.length, 0)
            assertContains(getLogText(), 'Instrument mismatch or unmapped symbol')
        })

        it('Should block BUY when live marketRate is missing for instrument', () => {
            resetMocks()
            registerMockResponse('demo/market-open-orders', 200, { orderForOpen: { orderID: 999 } })

            executeDecision(
                {
                    analysis: 'Missing rate',
                    actions: [
                        {
                            type: 'BUY',
                            symbol: 'VOO',
                            instrumentId: 1234,
                            amount: 500,
                            stopLossRate: 480,
                            takeProfitRate: 520,
                            reason: 'Rate omitted',
                        },
                    ],
                },
                [],
                { VOO: 1234 },
                10000,
                { rates: [] },
            )

            assertEqual(capturedRequests.length, 0)
            assertContains(getLogText(), 'Missing or invalid live market ask rate')
        })

        it('Should track cumulative remainingCash across sequential BUYs', () => {
            resetMocks()
            registerMockResponse('demo/market-open-orders', 200, { orderForOpen: { orderID: 999 } })

            var elevenBuys = []
            for (var i = 0; i < 11; i++) {
                elevenBuys.push({
                    type: 'BUY',
                    symbol: 'VOO',
                    instrumentId: 1234,
                    amount: 1000,
                    stopLossRate: 480,
                    takeProfitRate: 520,
                    reason: 'Sequential 10% buy #' + (i + 1),
                })
            }

            executeDecision(
                { analysis: 'Batch of 11 buys', actions: elevenBuys },
                [],
                { VOO: 1234 },
                10000,
                { rates: [{ instrumentID: 1234, ask: 500, bid: 499.5, lastExecution: 499.8 }] },
            )

            var openReqs = capturedRequests.filter(function (r) {
                return r.url.includes('market-open-orders')
            })
            assertEqual(openReqs.length, 10)
            assertContains(getLogText(), 'exceeds remaining available cash')
        })
    })

    describe('executeDecision — symbol-based SELL_CLOSE close-all', () => {
        resetMocks()
        registerMockResponse('market-close-orders/positions/111111111', 200, {
            orderForClose: { orderID: 601 },
        })
        registerMockResponse('market-close-orders/positions/222222222', 200, {
            orderForClose: { orderID: 602 },
        })

        it('Should close ALL positions matching the symbol', () => {
            executeDecision(
                {
                    analysis: 'Sell recommendation',
                    actions: [
                        {
                            type: 'SELL_CLOSE',
                            symbol: 'TSLA',
                            reason: 'Take profit',
                        },
                    ],
                },
                [
                    { positionId: 111111111, instrumentId: 5000 },
                    { positionId: 222222222, instrumentId: 5000 },
                ],
                { TSLA: 5000 },
            )
            var log = getLogText()
            assertContains(log, 'Found 2 position(s) to close for TSLA')
            assertContains(log, 'Position 111111111 closed')
            assertContains(log, 'Position 222222222 closed')
        })

        it('Should call close endpoint for each matching position', () => {
            var closeReqs = capturedRequests.filter(function (r) {
                return r.url.includes('market-close-orders/positions/')
            })
            assert(closeReqs.length >= 2, 'Should have 2 close requests')
        })

        it('Should send InstrumentId in each close payload', () => {
            var closeReqs = capturedRequests.filter(function (r) {
                return r.url.includes('market-close-orders/positions/')
            })
            closeReqs.forEach(function (req) {
                var payload = JSON.parse(req.options.payload)
                assertEqual(payload.InstrumentId, 5000)
            })
        })

        it('Should log message when no positions match the symbol', () => {
            resetMocks()
            executeDecision(
                {
                    analysis: 'Sell recommendation',
                    actions: [
                        {
                            type: 'SELL_CLOSE',
                            symbol: 'TSLA',
                            reason: 'Take profit',
                        },
                    ],
                },
                [{ positionId: 123456789, instrumentId: 9999 }],
                { TSLA: 5000 },
            )
            var log = getLogText()
            assertContains(log, 'No open positions found to close for symbol: TSLA')
        })

        it('Should fail when symbol is not in instrumentMap', () => {
            resetMocks()
            executeDecision(
                {
                    analysis: 'Sell recommendation',
                    actions: [
                        {
                            type: 'SELL_CLOSE',
                            symbol: 'UNKNOWN',
                            reason: 'Take profit',
                        },
                    ],
                },
                [{ positionId: 123456789, instrumentId: 5000 }],
                { TSLA: 5000 },
            )
            var log = getLogText()
            assertContains(log, 'Symbol not found in instrumentMap: UNKNOWN')
        })

        it('Should close single position when only one matches', () => {
            resetMocks()
            registerMockResponse('market-close-orders/positions/123456789', 200, {
                orderForClose: { orderID: 603 },
            })
            executeDecision(
                {
                    analysis: 'Sell recommendation',
                    actions: [
                        {
                            type: 'SELL_CLOSE',
                            symbol: 'TSLA',
                            reason: 'Take profit',
                        },
                    ],
                },
                [{ positionId: 123456789, instrumentId: 5000 }],
                { TSLA: 5000 },
            )
            var log = getLogText()
            assertContains(log, 'Found 1 position(s) to close for TSLA')
            assertContains(log, 'Position 123456789 closed')
        })

        it('Should handle per-position close error without crashing', () => {
            resetMocks()
            registerMockResponse(
                'market-close-orders/positions/111111111',
                400,
                '{"error": "Market closed"}',
            )
            registerMockResponse('market-close-orders/positions/222222222', 200, {
                orderForClose: { orderID: 604 },
            })
            executeDecision(
                {
                    analysis: 'Sell recommendation',
                    actions: [
                        {
                            type: 'SELL_CLOSE',
                            symbol: 'TSLA',
                            reason: 'Take profit',
                        },
                    ],
                },
                [
                    { positionId: 111111111, instrumentId: 5000 },
                    { positionId: 222222222, instrumentId: 5000 },
                ],
                { TSLA: 5000 },
            )
            var log = getLogText()
            assertContains(log, 'Failed to close position 111111111')
            assertContains(log, 'Position 222222222 closed')
        })
    })

    describe('main — skips when market is closed', () => {
        resetMocks()

        it('Should skip execution when market is closed', () => {
            global.Utilities.formatDate = () => 'Sat,12,00'
            main()
            var log = getLogText()
            assertContains(log, 'markets are currently closed')
            assertContains(log, 'Execution Complete')
        })

        it('Should not call any API endpoints when market is closed', () => {
            resetMocks()
            global.Utilities.formatDate = () => 'Sun,10,00'
            main()
            assertEqual(capturedRequests.length, 0)
        })
    })

    describe('main — full pipeline (integration)', () => {
        resetMocks()
        // Mock Utilities.formatDate to return a weekday during market hours
        global.Utilities.formatDate = () => 'Mon,10,00'

        // Mock searchInstrument for each watchlist symbol
        registerMockResponse('market-data/search', 200, {
            items: [{ instrumentId: 1234, internalSymbolFull: 'VOO' }],
            totalItems: 1,
        })

        // Mock market rates
        registerMockResponse('instruments/rates', 200, {
            rates: [{ instrumentID: 1234, ask: 500, bid: 499.5, lastExecution: 499.8 }],
        })

        // Mock historical candles
        registerMockResponse('history/candles', 200, {
            interval: 'OneDay',
            candles: [
                {
                    instrumentId: 1234,
                    candles: [
                        {
                            fromDate: '2026-02-20T00:00:00Z',
                            open: 498,
                            high: 502,
                            low: 497,
                            close: 500,
                        },
                    ],
                },
            ],
        })

        // Mock portfolio (includes bot-managed + non-bot positions)
        registerMockResponse('trading/info/demo/pnl', 200, {
            clientPortfolio: {
                credit: 10000,
                positions: [
                    {
                        positionId: 1,
                        instrumentId: 1234,
                        isBuy: true,
                        openRate: 498,
                        amount: 500,
                        units: 1,
                        leverage: 1,
                        pnL: 50,
                        stopLossRate: 480,
                        takeProfitRate: 520,
                    },
                    {
                        positionId: 2,
                        instrumentId: 9999,
                        isBuy: true,
                        openRate: 100,
                        amount: 200,
                        units: 2,
                        leverage: 1,
                        pnL: -20,
                        stopLossRate: 90,
                        takeProfitRate: 110,
                    },
                ],
                ordersForOpen: [],
            },
        })

        // Mock Gemini response
        registerMockResponse('generativelanguage.googleapis.com', 200, {
            id: 'int_mock_main',
            steps: [
                {
                    type: 'model_output',
                    status: 'done',
                    content: [
                        {
                            type: 'text',
                            text: JSON.stringify({
                                analysis: 'Market looks promising',
                                actions: [],
                            }),
                        },
                    ],
                },
            ],
        })

        it('Should run the full pipeline without errors', () => {
            main()
            var log = getLogText()
            assertContains(log, 'Execution Started')
            assertContains(log, 'Execution Complete')
        })

        it('Should log all 6 pipeline steps', () => {
            var log = getLogText()
            assertContains(log, 'Step 1/6')
            assertContains(log, 'Step 2/6')
            assertContains(log, 'Step 3/6')
            assertContains(log, 'Step 4/6')
            assertContains(log, 'Step 5/6')
            assertContains(log, 'Step 6/6')
        })

        it('Should not log CRITICAL ERROR', () => {
            var log = getLogText()
            assert(!log.includes('CRITICAL ERROR'), 'Should not have critical errors')
        })

        it('Should resolve instrument IDs', () => {
            var log = getLogText()
            assertContains(log, 'Resolving instrument IDs')
        })

        it('Should fetch portfolio data', () => {
            var log = getLogText()
            assertContains(log, 'Credit: $')
        })

        it('Should log total account positions vs bot-managed positions', () => {
            var log = getLogText()
            assertContains(log, 'Total open positions (Account): 2')
            assertContains(log, 'Open positions managed by Bot: 1')
        })

        it('Should request OneDay candles', () => {
            var candleReqs = capturedRequests.filter(function (r) {
                return r.url.includes('history/candles')
            })
            assert(candleReqs.length > 0, 'Should have candle requests')
            assertContains(candleReqs[0].url, 'OneDay')
        })
    })

    describe('main — handles API errors gracefully', () => {
        resetMocks()
        // Mock market as open so pipeline runs
        global.Utilities.formatDate = () => 'Mon,10,00'
        // Make all API calls fail
        registerMockResponse('market-data/search', 500, 'Server error')

        it('Should catch and log critical error', () => {
            main()
            var log = getLogText()
            // main() should not throw — it catches and logs
            assertContains(log, 'Execution Started')
        })
    })

    return printSummary()
}

runTests()
