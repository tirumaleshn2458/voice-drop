// RivalarcUI/components/RBottomSheet/RBottomSheetProvider.js
import React, { createContext, useCallback, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

const Ctx = createContext(null);

/**
 * Overlay provider that renders portal entries ABOVE navigation.
 * Mount this ONCE at app root (above NavigationContainer).
 */
export const RBottomSheetProvider = ({ children }) => {
  const idRef = useRef(0);
  const [entries, setEntries] = useState({}); // id -> node

  const mount = useCallback((node) => {
    const id = String(++idRef.current);
    setEntries((prev) => ({ ...prev, [id]: node }));
    return id;
  }, []);

  const update = useCallback((id, node) => {
    setEntries((prev) => {
      if (!prev[id]) return prev;
      if (prev[id] === node) return prev;
      return { ...prev, [id]: node };
    });
  }, []);

  const unmount = useCallback((id) => {
    setEntries((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const value = useMemo(() => ({ mount, update, unmount }), [mount, update, unmount]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {/* Overlay layer above everything */}
      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        {Object.keys(entries).map((k) => (
          <React.Fragment key={k}>{entries[k]}</React.Fragment>
        ))}
      </View>
    </Ctx.Provider>
  );
};

export const useRBottomSheetPortal = () => {
  return React.useContext(Ctx);
};
