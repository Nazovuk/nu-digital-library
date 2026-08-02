// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { computeEvidenceScore } from '@/lib/services/bookshelf/evidence-scoring';

describe('Bookshelf Work Classification & Same-Work Semantics Test Suite', () => {
  it('1. returns classificationOutcome = "new_work" when item is not in library and has no ambiguous duplicate collision', () => {
    const evidence = computeEvidenceScore("Outliers", "Malcolm Gladwell", null, 95, false, false);
    expect(evidence.classificationOutcome).toBe('new_work');
  });

  it('2. returns classificationOutcome = "already_in_library" when item is already in user library', () => {
    const evidence = computeEvidenceScore("The Personal MBA", "Josh Kaufman", null, 95, true, false);
    expect(evidence.classificationOutcome).toBe('already_in_library');
  });

  it('3. returns classificationOutcome = "needs_decision" ONLY when isAmbiguousDuplicate is true', () => {
    const evidenceAmbiguous = computeEvidenceScore("Dune", "Frank Herbert", null, 95, false, true);
    expect(evidenceAmbiguous.classificationOutcome).toBe('needs_decision');

    const evidenceWeakMatch = computeEvidenceScore("Random Low Conf", "Unknown", null, 30, false, false);
    expect(evidenceWeakMatch.corroborationCategory).toBe('needs_review');
    expect(evidenceWeakMatch.classificationOutcome).toBe('new_work'); // Weak match is NOT same-work decision!
  });
});
