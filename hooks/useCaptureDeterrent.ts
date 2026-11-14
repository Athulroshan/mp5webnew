'use client';

import { useEffect, useRef } from 'react';

/**
 * Hook to deter casual screen capture and unauthorized copying of in-studio T-shirt previews.
 * 
 * IMPORTANT CODE COMMENT:
 * This mechanism only deters casual capture methods (such as browser printing, right-click saving,
 * element dragging, PrintScreen key presses, macOS screenshot hotkeys, and basic clipboard copying).
 * It cannot and does not claim to fully block OS-level screenshot tools, third-party screen grabbers,
 * or hardware capture devices.
 */
export function useCaptureDeterrent(containerRef: React.RefObject<HTMLElement | null>) {
  const restoreTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    // Apply basic deterrent styles to the preview container
    el.style.userSelect = 'none';
    (el.style as any).WebkitUserSelect = 'none';
    (el.style as any).WebkitUserDrag = 'none';

    const hidePreview = () => {
      if (!containerRef.current) return;
      containerRef.current.style.visibility = 'hidden';

      // Attempt to clear the system clipboard
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          navigator.clipboard.writeText('').catch(() => {});
        }
      } catch {
        // Ignore clipboard write restrictions
      }

      if (restoreTimerRef.current) {
        clearTimeout(restoreTimerRef.current);
      }

      // Restore preview visibility after ~1.5 seconds if tab is still active
      restoreTimerRef.current = setTimeout(() => {
        if (containerRef.current && !document.hidden) {
          containerRef.current.style.visibility = 'visible';
        }
      }, 1500);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key;

      // 1. PrintScreen key (Windows / Linux)
      if (key === 'PrintScreen') {
        hidePreview();
        return;
      }

      // 2. Cmd+Shift key combinations (macOS screen capture: Cmd+Shift+3, Cmd+Shift+4, Cmd+Shift+5)
      // and Ctrl+Shift screen capture combinations
      if ((e.metaKey || e.ctrlKey) && e.shiftKey) {
        hidePreview();
        return;
      }

      // 3. Ctrl+P / Cmd+P print combinations
      if ((e.ctrlKey || e.metaKey) && (key === 'p' || key === 'P')) {
        e.preventDefault();
        hidePreview();
        return;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || ((e.metaKey || e.ctrlKey) && e.shiftKey)) {
        hidePreview();
      }
    };

    const handleVisibilityChange = () => {
      if (!containerRef.current) return;
      if (document.hidden) {
        // Tab is hidden or user switched apps/windows
        containerRef.current.style.visibility = 'hidden';
      } else {
        containerRef.current.style.visibility = 'visible';
      }
    };

    const blockEvent = (e: Event) => {
      e.preventDefault();
    };

    // Global keyboard and visibility listeners
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Block context menu and dragging directly on the preview element
    el.addEventListener('contextmenu', blockEvent);
    el.addEventListener('dragstart', blockEvent);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      el.removeEventListener('contextmenu', blockEvent);
      el.removeEventListener('dragstart', blockEvent);
      if (restoreTimerRef.current) {
        clearTimeout(restoreTimerRef.current);
      }
    };
  }, [containerRef]);
}

