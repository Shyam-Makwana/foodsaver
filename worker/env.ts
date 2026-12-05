import type { Me } from '../shared/schema';

export type Env = {
  DB: D1Database;
  PHOTOS?: R2Bucket;
  ASSETS: Fetcher;
  APP_URL: string;
  MAIL_FROM: string;
  MAIL_REPLY_TO: string;
  PHOTO_CAP_BYTES: string;
  BREVO_API_KEY?: string;
};
export type AppEnv = { Bindings: Env; Variables: { user: Me | null } };
