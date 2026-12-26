import { create } from 'zustand';

const SIDEBAR_STORAGE_KEY = 'pls_sidebar_collapsed';

function readStoredSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
}

interface AppUiState {
  initialized: boolean;
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
  searchOpen: boolean;
  setInitialized: (value: boolean) => void;
  toggleSidebarCollapsed: () => void;
  setMobileNavOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
}

export const useAppUiStore = create<AppUiState>((set, get) => ({
  initialized: true,
  sidebarCollapsed: readStoredSidebarCollapsed(),
  mobileNavOpen: false,
  searchOpen: false,
  setInitialized: (value) => set({ initialized: value }),
  toggleSidebarCollapsed: () => {
    const next = !get().sidebarCollapsed;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
    }
    set({ sidebarCollapsed: next });
  },
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
  setSearchOpen: (open) => set({ searchOpen: open }),
}));
