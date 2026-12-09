import { create } from 'zustand';
import type { AssetEntry, RecentFileEntry, SnapshotEntry } from '../types/desktop';

export type ActiveModal =
  | null
  | 'new-doc'
  | 'camera-raw'
  | 'export-as'
  | 'batch';

export type RightToolTab = 'none' | 'luts' | 'assets' | 'snapshots';

export interface DocumentInfo {
  hasDoc: boolean;
  name: string;
  width: number;
  height: number;
  activeLayer: string | null;
}

interface EditorState {
  photopeaReady: boolean;
  showHome: boolean;
  activeModal: ActiveModal;
  rightTab: RightToolTab;
  workspacePreset: 'Essentials' | 'Photography' | 'Graphic & Web';
  statusText: string;
  currentFilePath: string | null;
  docInfo: DocumentInfo;
  recentFiles: RecentFileEntry[];
  snapshots: SnapshotEntry[];
  assets: AssetEntry[];
  autoSaveMinutes: number;

  setPhotopeaReady: (ready: boolean) => void;
  setShowHome: (show: boolean) => void;
  setActiveModal: (modal: ActiveModal) => void;
  setRightTab: (tab: RightToolTab) => void;
  setWorkspacePreset: (preset: 'Essentials' | 'Photography' | 'Graphic & Web') => void;
  setStatusText: (text: string) => void;
  setCurrentFilePath: (path: string | null) => void;
  setDocInfo: (info: DocumentInfo) => void;
  setRecentFiles: (files: RecentFileEntry[]) => void;
  setSnapshots: (snapshots: SnapshotEntry[]) => void;
  setAssets: (assets: AssetEntry[]) => void;
  setAutoSaveMinutes: (mins: number) => void;
}

export const useEditorStore = create<EditorState>((set) => ({
  photopeaReady: false,
  showHome: true,
  activeModal: null,
  rightTab: 'none',
  workspacePreset: 'Essentials',
  statusText: 'Initializing Photopea engine...',
  currentFilePath: null,
  docInfo: {
    hasDoc: false,
    name: 'Untitled-1',
    width: 1920,
    height: 1080,
    activeLayer: null,
  },
  recentFiles: [],
  snapshots: [],
  assets: [],
  autoSaveMinutes: 5,

  setPhotopeaReady: (photopeaReady) => set({ photopeaReady }),
  setShowHome: (showHome) => set({ showHome }),
  setActiveModal: (activeModal) => set({ activeModal }),
  setRightTab: (rightTab) => set({ rightTab }),
  setWorkspacePreset: (workspacePreset) => set({ workspacePreset }),
  setStatusText: (statusText) => set({ statusText }),
  setCurrentFilePath: (currentFilePath) => set({ currentFilePath }),
  setDocInfo: (docInfo) => set({ docInfo }),
  setRecentFiles: (recentFiles) => set({ recentFiles }),
  setSnapshots: (snapshots) => set({ snapshots }),
  setAssets: (assets) => set({ assets }),
  setAutoSaveMinutes: (autoSaveMinutes) => set({ autoSaveMinutes }),
}));
