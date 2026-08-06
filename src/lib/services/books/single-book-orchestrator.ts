import type { BookCandidate, SingleCoverIdentityEvidence, SingleCoverVisualAnalysis } from './types';
import { calculateQueryQualityScore, reconcileSingleCoverEvidence } from './normalization';
import { identifyBookFromCover } from './provider';

export type ResolutionConfidence = {
  identityConfidence: number;
  titleAgreement: number;
  authorAgreement: number;
  evidenceCompleteness: number;
  conflictDetected: boolean;
  conflictReason: string | null;
};

export type SingleBookResolutionTrace = {
  source: 'barcode' | 'cover';
  deterministicSteps: Array<{
    step: string;
    outcome: 'success' | 'miss' | 'ambiguous' | 'failed';
    reason: string;
  }>;
  deterministicConfidence: ResolutionConfidence | null;
  geminiInvoked: boolean;
  geminiReason: string | null;
  finalStrategy:
    | 'exact_isbn'
    | 'equivalent_isbn'
    | 'internal_work'
    | 'catalogue_work'
    | 'gemini_recovery'
    | 'manual_required';
};

export type VisionRecoveryInput = {
  base64Image?: string | null;
  ocrText?: string | null;
};

export type VisionRecoveryCallback = (
  input: VisionRecoveryInput
) => Promise<SingleCoverVisualAnalysis | null>;

/**
 * Calculates candidate identity evidence agreement and confidence score.
 * Formula: identityConfidence = titleAgreement * 0.45 + authorAgreement * 0.35 + evidenceCompleteness * 0.20
 */
export function evaluateResolutionConfidence(
  evidenceTitle: string | null,
  evidenceAuthor: string | null,
  candidates: BookCandidate[]
): ResolutionConfidence {
  if (!candidates || candidates.length === 0) {
    return {
      identityConfidence: 0,
      titleAgreement: 0,
      authorAgreement: 0,
      evidenceCompleteness: (evidenceTitle ? 50 : 0) + (evidenceAuthor ? 50 : 0),
      conflictDetected: false,
      conflictReason: null,
    };
  }

  const top = candidates[0];
  const tNormEvidence = (evidenceTitle || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const tNormCand = (top.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  let titleAgreement = 0;
  if (tNormEvidence && tNormCand) {
    if (tNormEvidence === tNormCand) {
      titleAgreement = 100;
    } else if (tNormCand.includes(tNormEvidence) || tNormEvidence.includes(tNormCand)) {
      titleAgreement = 85;
    } else {
      titleAgreement = 40;
    }
  }

  const aNormEvidence = (evidenceAuthor || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const aNormCand = (top.authors[0] || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  let authorAgreement = 0;
  if (aNormEvidence && aNormCand) {
    if (aNormEvidence === aNormCand) {
      authorAgreement = 100;
    } else if (aNormCand.includes(aNormEvidence) || aNormEvidence.includes(aNormCand)) {
      authorAgreement = 85;
    } else {
      authorAgreement = 30;
    }
  } else if (!aNormEvidence) {
    authorAgreement = 50; // Neutral if author not extracted
  }

  const evidenceCompleteness = (evidenceTitle ? 50 : 0) + (evidenceAuthor ? 50 : 0);

  let rawScore = titleAgreement * 0.45 + authorAgreement * 0.35 + evidenceCompleteness * 0.20;

  // Safety rule: title agreement below 60 -> capped at 40
  if (titleAgreement < 60 && evidenceTitle) {
    rawScore = Math.min(rawScore, 40);
  }

  // Safety rule: author conflict -> fails
  if (aNormEvidence && aNormCand && authorAgreement < 40) {
    rawScore = 0;
  }

  // Work-identity conflict check across top candidates
  let conflictDetected = false;
  let conflictReason: string | null = null;

  if (candidates.length >= 2) {
    const second = candidates[1];
    const topWorkKey = top.editionKey || top.title.toLowerCase();
    const secondWorkKey = second.editionKey || second.title.toLowerCase();

    if (topWorkKey !== secondWorkKey) {
      const topTitleMatch = tNormEvidence && (top.title || '').toLowerCase().includes(tNormEvidence);
      const secondTitleMatch = tNormEvidence && (second.title || '').toLowerCase().includes(tNormEvidence);

      if (topTitleMatch && secondTitleMatch) {
        conflictDetected = true;
        conflictReason = 'different_work_conflict';
      }
    }
  }

  return {
    identityConfidence: Math.round(rawScore),
    titleAgreement,
    authorAgreement,
    evidenceCompleteness,
    conflictDetected,
    conflictReason,
  };
}

/**
 * Orchestrates Single-Book Resolution in a strict Deterministic-First sequence.
 */
export async function resolveSingleBookOrchestrated(input: {
  source: 'barcode' | 'cover';
  ocrData?: {
    rawText: string;
    lines: string[];
    confidence: number;
  } | null;
  userCorrections?: {
    title?: string;
    author?: string;
    translator?: string;
  } | null;
  base64Image?: string | null;
  visionRecovery?: VisionRecoveryCallback;
}): Promise<{
  evidence: SingleCoverIdentityEvidence;
  candidates: BookCandidate[];
  trace: SingleBookResolutionTrace;
}> {
  const steps: SingleBookResolutionTrace['deterministicSteps'] = [];

  // Step 1: Deterministic Evidence Extraction & Reconciliation
  const reconciledOcr = reconcileSingleCoverEvidence({
    ocr: input.ocrData || null,
    userCorrections: input.userCorrections || null,
  });

  steps.push({
    step: 'deterministic_ocr_parsing',
    outcome: reconciledOcr.final.title ? 'success' : 'miss',
    reason: reconciledOcr.final.title
      ? `Extracted Title: "${reconciledOcr.final.title}", Author: "${reconciledOcr.final.author}"`
      : 'No valid title extracted from OCR',
  });

  // Step 2: Quality Gate Check
  const queryText = `${reconciledOcr.final.title || ''} ${reconciledOcr.final.author || ''}`.trim();
  const qualityScore = calculateQueryQualityScore(queryText);

  steps.push({
    step: 'query_quality_gate',
    outcome: qualityScore >= 50 ? 'success' : 'failed',
    reason: `OCR Quality Score: ${qualityScore} (Threshold: 50)`,
  });

  let candidates: BookCandidate[] = [];
  if (qualityScore >= 50 && (reconciledOcr.final.title || reconciledOcr.final.author)) {
    candidates = await identifyBookFromCover({
      ocrText: input.ocrData?.rawText,
      title: reconciledOcr.final.title,
      author: reconciledOcr.final.author,
    });
  }

  steps.push({
    step: 'deterministic_catalogue_search',
    outcome: candidates.length > 0 ? 'success' : 'miss',
    reason: `Retrieved ${candidates.length} candidates`,
  });

  // Step 3: Calibrated Confidence Evaluation
  const confidence = evaluateResolutionConfidence(
    reconciledOcr.final.title,
    reconciledOcr.final.author,
    candidates
  );

  // Step 4: Check Explicit Gemini Recovery Conditions
  let geminiInvoked = false;
  let geminiReason: string | null = null;

  if (!reconciledOcr.final.title) {
    geminiReason = 'missing_title';
  } else if (!reconciledOcr.final.author && !candidates.length) {
    geminiReason = 'missing_author';
  } else if (qualityScore < 50) {
    geminiReason = 'unusable_ocr';
  } else if (confidence.conflictDetected) {
    geminiReason = confidence.conflictReason || 'different_work_conflict';
  } else if (confidence.identityConfidence < 70 && input.base64Image) {
    geminiReason = 'decorative_or_unreadable_cover';
  }

  // Step 5: Execute Gemini Recovery ONLY if condition met and callback provided
  let finalEvidence = reconciledOcr;
  if (geminiReason && input.visionRecovery && input.base64Image) {
    geminiInvoked = true;
    const visual = await input.visionRecovery({
      base64Image: input.base64Image,
      ocrText: input.ocrData?.rawText,
    });

    if (visual) {
      finalEvidence = reconcileSingleCoverEvidence({
        visual,
        ocr: input.ocrData || null,
        userCorrections: input.userCorrections || null,
      });

      // Re-run standard Work resolver with enriched evidence
      if (finalEvidence.final.title || finalEvidence.final.author) {
        candidates = await identifyBookFromCover({
          ocrText: input.ocrData?.rawText,
          title: finalEvidence.final.title,
          author: finalEvidence.final.author,
        });
      }
    }
  }

  const finalStrategy = geminiInvoked
    ? 'gemini_recovery'
    : candidates.length > 0
    ? 'catalogue_work'
    : 'manual_required';

  const trace: SingleBookResolutionTrace = {
    source: input.source,
    deterministicSteps: steps,
    deterministicConfidence: confidence,
    geminiInvoked,
    geminiReason,
    finalStrategy,
  };

  return {
    evidence: finalEvidence,
    candidates,
    trace,
  };
}
