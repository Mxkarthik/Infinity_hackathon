const financialService = require("../finance/financialService");
const { randomUUID } = require("node:crypto");

// Candidate evaluation is internal only. Public operations still lack route candidates.
function createOptimizationService(dependencies = {}) {
  const finance = dependencies.financialService ?? financialService;
  function evaluate(request) {
    return {
      simulationId: randomUUID(),
      requestId: request.requestId,
      schemaVersion: "1.0.0-phase04",
      dataMode: request.dataMode,
      status: "insufficient_data",
      statusMessage: "The decision engine is not available. No strategies were evaluated.",
      recommendedStrategy: null,
      alternatives: [],
      rejectedCandidates: [],
      financialSummary: null,
      constraintResults: [],
      decisionExplanation: null,
      assumptions: [],
      warnings: [],
      metadata: {
        generatedAtIso: new Date().toISOString(),
        // The frontend has no unevaluated mode. Never imply a live provider was used.
        evaluationMode: "controlled_demo",
        isSyntheticFinancialFixture: false,
        tieBreakingRule: "not_applicable",
        sourceLabel: "Request validation only",
      },
    };
  }

  return {
    evaluate,
    reevaluate: evaluate,
    evaluateVehicle: (input) => finance.evaluateVehicle(input),
  };
}

module.exports = { createOptimizationService };
