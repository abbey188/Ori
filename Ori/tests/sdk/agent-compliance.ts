import { expect } from "chai";

import {
  AgentMandate,
  evaluateAgentCompliance,
  observationFromDuneSnapshot,
  observationFromHeliusSnapshot,
} from "../../sdk/src";

function mandate(overrides: Partial<AgentMandate> = {}): AgentMandate {
  return {
    version: "v1",
    agent_wallet: "3Ne4hKmGvgQc8UHhFhcF55AjHL45fqugncQibZM4C4dt",
    purpose: "Treasury quote and rebalance agent",
    authorized_domains: ["trading", "treasury"],
    authorized_action_classes: ["read", "quote", "propose", "rebalance_small", "execute_small"],
    valid_from: 1_700_000_000,
    valid_until: 1_700_604_800,
    ...overrides,
  };
}

describe("Agent compliance", () => {
  it("marks authorized semantic behavior as clean", () => {
    const observation = observationFromHeliusSnapshot({
      cluster: "mainnet-beta",
      transactions: [
        {
          type: "SWAP",
          source: "JUPITER",
          signature: "swap-ok",
          timestamp: 1_700_000_000,
        },
        {
          type: "SWAP",
          source: "ORCA",
          signature: "swap-ok-2",
          timestamp: 1_700_086_400,
        },
      ],
    });
    const report = evaluateAgentCompliance({
      agentWallet: mandate().agent_wallet,
      credentialId: "credential-1",
      mandate: mandate(),
      observations: [observation],
    });

    expect(report.observed_domains).to.deep.equal(["trading"]);
    expect(report.unauthorized_interactions).to.deep.equal([]);
    expect(report.recommendation).to.equal("clean");
  });

  it("flags semantic domains outside the mandate", () => {
    const observation = observationFromHeliusSnapshot({
      transactions: [
        {
          type: "NFT_SALE",
          source: "MAGIC_EDEN",
          signature: "nft-sale",
          timestamp: 1_700_000_000,
        },
      ],
    });
    const report = evaluateAgentCompliance({
      agentWallet: mandate().agent_wallet,
      credentialId: "credential-2",
      mandate: mandate({ authorized_domains: ["treasury"] }),
      observations: [observation],
    });

    expect(report.observed_domains).to.deep.equal(["nft"]);
    expect(report.unauthorized_interactions).to.include("domain:nft");
    expect(report.recommendation).to.equal("slash");
  });

  it("uses Dune high-failure behavior as review/slash evidence even without semantic domains", () => {
    const failedTransactions = Array.from({ length: 8 }, (_, index) => ({
      blockTime: 1_700_000_000 + index,
      rawTransaction: {
        blockTime: 1_700_000_000 + index,
        meta: { err: { InstructionError: [0, "Custom"] } },
        transaction: { signatures: [`failed-${index}`] },
      },
    }));
    const successfulTransactions = Array.from({ length: 2 }, (_, index) => ({
      blockTime: 1_700_000_100 + index,
      rawTransaction: {
        blockTime: 1_700_000_100 + index,
        meta: { err: null },
        transaction: { signatures: [`success-${index}`] },
      },
    }));
    const observation = observationFromDuneSnapshot({
      transactions: [...failedTransactions, ...successfulTransactions],
    });
    const report = evaluateAgentCompliance({
      agentWallet: mandate().agent_wallet,
      credentialId: "credential-3",
      mandate: mandate(),
      observations: [observation],
    });

    expect(observation.failed_ratio_bps).to.equal(8000);
    expect(report.behavior_archetype).to.equal("risky_execution");
    expect(report.recommendation).to.equal("slash");
  });
});
