/**
 * Android does not reliably draw a <Modal> opened from inside another <Modal> (it exists in the
 * accessibility tree but renders behind the parent dialog). Sheets therefore provide an overlay host:
 * components that need a popup (Select, ConfirmDialog) render it through `useOverlay()` as an absolute
 * layer inside the sheet's own window; outside a sheet they fall back to their own <Modal>.
 */
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { KeyboardAvoidingView, StyleSheet } from 'react-native';

const OverlayContext = createContext(null);

export function OverlayHost({ children }) {
  const [layers, setLayers] = useState({});
  const show = useCallback((id, element) => setLayers((prev) => ({ ...prev, [id]: element })), []);
  const hide = useCallback(
    (id) =>
      setLayers((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      }),
    []
  );
  const value = useMemo(() => ({ show, hide }), [show, hide]);
  const entries = Object.entries(layers);
  return (
    <OverlayContext.Provider value={value}>
      {children}
      {entries.map(([id, el]) => (
        <KeyboardAvoidingView key={id} behavior="height" style={[StyleSheet.absoluteFill, { zIndex: 100, elevation: 100 }]}>
          {el}
        </KeyboardAvoidingView>
      ))}
    </OverlayContext.Provider>
  );
}

/** null when not inside a Sheet. */
export function useOverlay() {
  return useContext(OverlayContext);
}
