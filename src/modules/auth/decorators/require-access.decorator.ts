// [NEW] auth/decorators/require-access.decorator.ts
import { SetMetadata } from '@nestjs/common';

export const ACCESS_KEY = 'require_access';

/**
 * Controller / route par lagao. Koi ek id bhi role ke paas ho to allow.
 *   @RequireAccess('data.leads.leads')            -> tab access
 *   @RequireAccess('data.leads.leads#delete')     -> action access
 */
export const RequireAccess = (...ids: string[]) => SetMetadata(ACCESS_KEY, ids);
