// Window events shared by the sync runner and the UI.
export const SYNC_CHANGED = 'luanda:sync-changed';
export const SYNC_NOW = 'luanda:sync-now';
// Reply from the runner: detail = { state: 'running' | 'idle' | 'offline', at }.
export const SYNC_STATE = 'luanda:sync-state';
