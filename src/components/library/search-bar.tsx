'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, X } from 'lucide-react';
import type { Dictionary } from '@/lib/utils/i18n';

interface SearchBarProps {
  currentQuery: string;
  dict: Dictionary;
}

export function SearchBar({ currentQuery, dict }: SearchBarProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [value, setValue] = React.useState(currentQuery);
  const [prevQuery, setPrevQuery] = React.useState(currentQuery);
  const debounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  if (prevQuery !== currentQuery) {
    setPrevQuery(currentQuery);
    setValue(currentQuery);
  }

  const updateSearchUrl = (newQuery: string) => {
    const params = new URLSearchParams(searchParams.toString());
    const trimmed = newQuery.trim();
    if (trimmed) {
      params.set('q', trimmed);
    } else {
      params.delete('q');
    }
    router.push(`/library?${params.toString()}`);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    setValue(newValue);

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      updateSearchUrl(newValue);
    }, 300);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    updateSearchUrl(value);
  };

  const handleClear = () => {
    setValue('');
    if (debounceRef.current) clearTimeout(debounceRef.current);
    updateSearchUrl('');
  };

  return (
    <form
      onSubmit={handleSubmit}
      action="/library"
      method="GET"
      className="relative w-full"
      data-testid="search-bar"
      role="search"
    >
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 pointer-events-none" />
      <input
        type="text"
        name="q"
        value={value}
        onChange={handleChange}
        placeholder={dict.library.searchPlaceholder}
        enterKeyHint="search"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="w-full rounded-xl border border-slate-800 bg-slate-900/80 py-2.5 pl-10 pr-9 text-sm text-white placeholder-slate-500 transition-colors focus:border-amber-500/40 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
        data-testid="search-input"
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={handleClear}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white rounded-lg transition-colors"
          aria-label="Clear search query"
          data-testid="search-clear-button"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </form>
  );
}
