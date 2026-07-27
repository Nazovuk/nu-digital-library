'use client';

import React from 'react';
import { ShieldCheck, Info } from 'lucide-react';
import type { Dictionary } from '@/lib/utils/i18n';
import type { BookCandidateConfidence } from '@/lib/services/books/types';

interface MatchConfidenceBadgeProps {
  confidence: BookCandidateConfidence;
  matchReasons?: string[];
  dict: Dictionary;
}

export function MatchConfidenceBadge({ confidence, matchReasons = [], dict }: MatchConfidenceBadgeProps) {
  const isHigh = confidence === 'high';
  const isMedium = confidence === 'medium';

  const badgeText = isHigh
    ? dict.candidate.confidenceHigh
    : isMedium
    ? dict.candidate.confidenceMedium
    : dict.candidate.confidenceLow;

  const colorClass = isHigh
    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
    : isMedium
    ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
    : 'bg-slate-800/80 border-slate-700/50 text-slate-400';

  return (
    <div className="inline-flex items-center gap-1.5 group relative">
      <div
        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold transition-all ${colorClass}`}
        title={matchReasons.join(' • ')}
      >
        <ShieldCheck className="w-3.5 h-3.5" />
        <span>{badgeText}</span>
        {matchReasons.length > 0 && <Info className="w-3 h-3 opacity-60 ml-0.5" />}
      </div>

      {/* Tooltip for match reasons */}
      {matchReasons.length > 0 && (
        <div className="absolute left-0 bottom-full mb-2 hidden group-hover:block z-30 w-56 p-2 bg-slate-900 border border-slate-700/80 rounded-lg shadow-xl text-[11px] text-slate-300">
          <p className="font-semibold text-white mb-1">{dict.candidate.matchReasonsLabel}:</p>
          <ul className="list-disc list-inside space-y-0.5">
            {matchReasons.map((reason, idx) => (
              <li key={idx} className="truncate">
                {reason}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
