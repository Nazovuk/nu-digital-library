import { sanitizeDescription } from './normalization';

export function isWeakMetadataDescription(value: string | null | undefined): boolean {
  const description = sanitizeDescription(value);
  return !description
    || /^.+ - .+\s*\([^)]+,\s*\d{4}\)$/.test(description)
    || (/^.+ by [^.\n]+$/.test(description) && description.length < 80)
    || /^(no description|no synopsis|n\/a|none|unknown)$/i.test(description);
}
