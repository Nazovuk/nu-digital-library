export type ProviderLookupOptions = {
  throwOnUnavailable?: boolean;
};

export class ProviderUnavailableError extends Error {
  readonly provider: string;
  readonly reason: 'rate_limited' | 'timeout' | 'network' | 'http_error';

  constructor(
    provider: string,
    reason: ProviderUnavailableError['reason'],
    message = 'Metadata provider unavailable'
  ) {
    super(message);
    this.name = 'ProviderUnavailableError';
    this.provider = provider;
    this.reason = reason;
  }
}
