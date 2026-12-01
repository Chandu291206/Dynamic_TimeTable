/**
 * Promise-based replacement for window.confirm():
 *   const [confirm, confirmDialog] = useConfirm();
 *   if (!(await confirm({ message: '…', danger: true }))) return;
 *   … render {confirmDialog} somewhere in the tree.
 */
import { useCallback, useRef, useState } from 'react';
import ConfirmDialog from '../components/ConfirmDialog';

export default function useConfirm() {
  const [state, setState] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback(
    (opts) =>
      new Promise((resolve) => {
        resolver.current = resolve;
        setState(typeof opts === 'string' ? { message: opts } : opts);
      }),
    []
  );

  const close = (result) => {
    resolver.current?.(result);
    resolver.current = null;
    setState(null);
  };

  const dialog = (
    <ConfirmDialog
      isOpen={!!state}
      title={state?.title || 'Are you sure?'}
      message={state?.message}
      confirmText={state?.confirmText || 'Confirm'}
      cancelText={state?.cancelText || 'Cancel'}
      danger={state?.danger}
      onConfirm={() => close(true)}
      onCancel={() => close(false)}
    />
  );

  return [confirm, dialog];
}
