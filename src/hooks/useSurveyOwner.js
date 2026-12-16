import { useMemo } from 'react';
import { useMsal } from '@azure/msal-react';

/**
 * Authoritative interviewer identity = the signed-in Entra account, never a
 * typed name. Returns null until an account is available.
 */
export function useSurveyOwner() {
  const { accounts } = useMsal();
  const account = accounts[0];
  return useMemo(() => {
    if (!account) return null;
    const ownerId = account.localAccountId || account.homeAccountId;
    const tenantId = account.tenantId || 'unknown-tenant';
    if (!ownerId) return null;
    return { ownerId, tenantId, displayName: account.name || account.username || '' };
  }, [account]);
}
