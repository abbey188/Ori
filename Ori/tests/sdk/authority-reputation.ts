import { expect } from "chai";

import {
  AUTHORITY_STATUS_BLACKLISTED,
  AUTHORITY_STATUS_CLEAN,
  AUTHORITY_STATUS_FLAGGED,
  SLASH_FREEZE,
  applyAuthoritySlash,
  canIssueForAuthority,
  derivePermittedActionClasses,
} from "../../sdk/src";

describe("AuthorityReputationAccount policy", () => {
  it("slash FREEZE flags authority after one severe slash", () => {
    const next = applyAuthoritySlash({
      authority_status: AUTHORITY_STATUS_CLEAN,
      total_slashes: 0,
      severe_slashes: 0,
    }, SLASH_FREEZE);

    expect(next.severe_slashes).to.equal(1);
    expect(next.authority_status).to.equal(AUTHORITY_STATUS_FLAGGED);
  });

  it("three FREEZE slashes blacklist authority and block issuance", () => {
    let state = {
      authority_status: AUTHORITY_STATUS_CLEAN,
      total_slashes: 0,
      severe_slashes: 0,
    };

    state = applyAuthoritySlash(state, SLASH_FREEZE);
    state = applyAuthoritySlash(state, SLASH_FREEZE);
    state = applyAuthoritySlash(state, SLASH_FREEZE);

    expect(state.severe_slashes).to.equal(3);
    expect(state.authority_status).to.equal(AUTHORITY_STATUS_BLACKLISTED);
    expect(canIssueForAuthority(state.authority_status, 1)).to.deep.equal({
      ok: false,
      error: "AuthorityBlacklisted",
    });
  });

  it("flagged authority cannot issue tier 3, but can issue tier 1", () => {
    expect(canIssueForAuthority(AUTHORITY_STATUS_FLAGGED, 3)).to.deep.equal({
      ok: false,
      error: "AuthorityFlaggedTierExceeded",
    });
    expect(canIssueForAuthority(AUTHORITY_STATUS_FLAGGED, 1)).to.deep.equal({ ok: true });

    expect(derivePermittedActionClasses(3, 0, AUTHORITY_STATUS_FLAGGED)).to.deep.equal([
      "read",
      "quote",
    ]);
  });
});
