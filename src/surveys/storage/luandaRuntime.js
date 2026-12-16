// Shared singletons so the queue and the photo store use ONE Dexie instance
// (their transactions span both tables).
import { getAttachmentStore } from './luandaAttachmentStore.js';
import { createDraftStore } from './luandaDraftStore.js';
import { createQueueStore } from './luandaQueueStore.js';

let queue;
export function getQueueStore() {
  queue ||= createQueueStore(getAttachmentStore().db);
  return queue;
}
let drafts;
export function getDraftStore() {
  drafts ||= createDraftStore(getAttachmentStore().db);
  return drafts;
}
export { getAttachmentStore };
