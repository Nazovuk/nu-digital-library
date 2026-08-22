import path from 'node:path';

export const AUTH_STATE_PATH = path.join(process.cwd(), 'playwright', '.auth', 'prod-user.json');
export const SAFETY_SNAPSHOT_PATH = path.join(process.cwd(), 'test-results', 'production-readonly-safety.json');
