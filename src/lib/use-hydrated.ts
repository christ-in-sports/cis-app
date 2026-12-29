'use client';

import { useSyncExternalStore } from 'react';

const noSubscription = () => () => {};

/** True once client controls can respond to input. */
export function useHydrated() {
  return useSyncExternalStore(noSubscription, () => true, () => false);
}
