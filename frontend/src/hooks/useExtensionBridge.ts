import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiProblemStatement } from '../types';

interface PendingImport {
  resolve: (statement: ApiProblemStatement) => void;
  reject: (err: Error) => void;
  timer: number;
}

export function useExtensionBridge() {
  const [extensionReady, setExtensionReady] = useState(false);
  const [extensionVersion, setExtensionVersion] = useState<string | null>(null);
  const pendingRef = useRef<Map<string, PendingImport>>(new Map());

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || data.source !== 'forcecode-extension') return;

      if (data.type === 'FORCECODE_EXTENSION_READY') {
        setExtensionReady(true);
        setExtensionVersion(typeof data.version === 'string' ? data.version : '0.1.0');
        return;
      }

      if (data.type === 'FORCECODE_IMPORT_RESULT' && typeof data.requestId === 'string') {
        const entry = pendingRef.current.get(data.requestId);
        if (!entry) return;
        window.clearTimeout(entry.timer);
        pendingRef.current.delete(data.requestId);
        if (data.ok && data.statement) {
          entry.resolve(data.statement as ApiProblemStatement);
        } else {
          entry.reject(new Error(data.error || 'Extension statement import failed.'));
        }
      }
    };

    window.addEventListener('message', handleMessage);
    window.postMessage(
      { source: 'forcecode-web', type: 'FORCECODE_PING' },
      window.location.origin,
    );

    return () => {
      window.removeEventListener('message', handleMessage);
      pendingRef.current.forEach((entry) => window.clearTimeout(entry.timer));
      pendingRef.current.clear();
    };
  }, []);

  const importViaExtension = useCallback(
    (problemId: string, url: string): Promise<ApiProblemStatement> => {
      const requestId = `fc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      return new Promise((resolve, reject) => {
        const timer = window.setTimeout(() => {
          pendingRef.current.delete(requestId);
          reject(
            new Error(
              'Timed out waiting for ForceCode Companion extension. Verify it is enabled and reload.',
            ),
          );
        }, 25000);

        pendingRef.current.set(requestId, { resolve, reject, timer });
        window.postMessage(
          {
            source: 'forcecode-web',
            type: 'FORCECODE_IMPORT_PROBLEM',
            requestId,
            problemId,
            url,
          },
          window.location.origin,
        );
      });
    },
    [],
  );

  return { extensionReady, extensionVersion, importViaExtension };
}
