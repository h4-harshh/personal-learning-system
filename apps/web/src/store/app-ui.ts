import { create } from 'zustand';

interface AppUiState {
  initialized: boolean;
  setInitialized: (value: boolean) => void;
}

export const useAppUiStore = create<AppUiState>((set) => ({
  initialized: true,
  setInitialized: (value) => set({ initialized: value }),
}));
