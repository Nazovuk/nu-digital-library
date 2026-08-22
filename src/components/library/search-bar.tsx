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
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted" aria-hidden="true" />
      <input
        type="text"
        name="q"
        value={value}
        onChange={handleChange}
        placeholder={dict.library.searchPlaceholder}
        aria-label={dict.library.searchPlaceholder}
        enterKeyHint="search"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="h-11 w-full rounded-control border border-line bg-surface pl-10 pr-11 text-sm text-content placeholder:text-content-muted transition-colors hover:border-line-strong focus:border-focus focus:outline-none"
        data-testid="search-input"
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={handleClear}
          className="absolute right-0 top-0 inline-flex h-11 w-11 items-center justify-center rounded-control text-content-muted transition-colors hover:text-content"
          aria-label={dict.library.clearSearch}
          data-testid="search-clear-button"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </form>
  );
}
