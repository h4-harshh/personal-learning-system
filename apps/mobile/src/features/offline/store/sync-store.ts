import { create } from 'zustand';

interface SyncStoreState {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  failedCount: number;
  conflictCount: number;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  localSyncVersion: number;
  setOnline: (isOnline: boolean) => void;
  setSyncing: (isSyncing: boolean) => void;
  setCounts: (counts: { pending: number; failed: number; conflict: number }) => void;
  setLastSyncedAt: (iso: string | null) => void;
  setLastSyncError: (err: string | null) => void;
  bumpLocalVersion: () => void;
}

export const useSyncStore = create<SyncStoreState>((set) => ({
  isOnline: true,
  isSyncing: false,
  pendingCount: 0,
  failedCount: 0,
  conflictCount: 0,
  lastSyncedAt: null,
  lastSyncError: null,
  localSyncVersion: 0,
  setOnline: (isOnline) => set({ isOnline }),
  setSyncing: (isSyncing) => set({ isSyncing }),
  setCounts: (counts) =>
    set({
      pendingCount: counts.pending,
      failedCount: counts.failed,
      conflictCount: counts.conflict,
    }),
  setLastSyncedAt: (lastSyncedAt) => set({ lastSyncedAt }),
  setLastSyncError: (lastSyncError) => set({ lastSyncError }),
  bumpLocalVersion: () => set((s) => ({ localSyncVersion: s.localSyncVersion + 1 })),
}));
