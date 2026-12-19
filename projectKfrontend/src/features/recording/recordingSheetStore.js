import { create } from 'zustand';

export const useRecordingSheetStore = create((set) => ({
  openRequestId: 0,
  publishRevision: 0,
  publishedDrop: null,
  openRecordingSheet: () => set((state) => ({
    openRequestId: state.openRequestId + 1,
  })),
  notifyPublished: (publishedDrop) => set((state) => ({
    publishRevision: state.publishRevision + 1,
    publishedDrop: publishedDrop || null,
  })),
}));

export const openRecordingSheet = () => {
  useRecordingSheetStore.getState().openRecordingSheet();
};
