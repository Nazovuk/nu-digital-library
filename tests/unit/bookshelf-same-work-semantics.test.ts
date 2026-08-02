// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { computeEvidenceScore } from '@/lib/services/bookshelf/evidence-scoring';

describe('Bookshelf Work Classification & Same-Work Semantics Test Suite', () => {
  it('1. returns classificationOutcome = "new_work" when item is not in library and has no ambiguous duplicate collision', () => {
    const { libraryPreflight } = computeEvidenceScore("Outliers", "Malcolm Gladwell", null, 95, false, false);
    expect(libraryPreflight.classification).toBe('new_work');
  });

  it('2. returns classificationOutcome = "already_in_library" when item is already in user library', () => {
    const { libraryPreflight } = computeEvidenceScore("The Personal MBA", "Josh Kaufman", null, 95, true, false);
    expect(libraryPreflight.classification).toBe('already_in_library');
  });

  it('3. returns classificationOutcome = "needs_decision" ONLY when isAmbiguousDuplicate is true', () => {
    const { libraryPreflight: preflightAmbiguous } = computeEvidenceScore("Dune", "Frank Herbert", null, 95, false, true);
    expect(preflightAmbiguous.classification).toBe('needs_same_work_decision');

    const { matchingEvidence: evidenceWeakMatch } = computeEvidenceScore("Random Low Conf", "Unknown", null, 30, false, false);
    expect(evidenceWeakMatch.corroborationCategory).toBe('needs_review');
  });
});
