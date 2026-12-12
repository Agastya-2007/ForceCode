import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiProblemStatement } from '../types';

export interface ExtensionPrefillResult {
  ok: boolean;
  code?: string | null;
  error?: string | null;
  selectedCompiler?: string | null;
  actualHandle?: string | null;
  expectedHandle?: string | null;
  availableCompilers?: string[] | null;
}

export interface ExtensionImportedSourcePayload {
  submission_id: number;
  problem_id: string;
  contest_id: number | null;
  author_handle: string;
  programming_language: string;
  source_code: string;
  source_url: string;
}

export interface SubmissionDetectedEvent {
  intentId: string;
  officialSubmissionId: number;
  browserHandle: string | null;
}

interface PendingRequest<T> {
  resolve: (value: T) => void;
  reject: (err: Error) => void;
  timer: number;
}

export function useExtensionBridge(
  onSubmissionDetected?: (evt: SubmissionDetectedEvent) => void,
) {
  const [extensionReady, setExtensionReady] = useState(false);
  const [extensionVersion, setExtensionVersion] = useState<string | null>(null);
  const pendingImportsRef = useRef<Map<string, PendingRequest<ApiProblemStatement>>>(new Map());
  const pendingSubmitsRef = useRef<Map<string, PendingRequest<ExtensionPrefillResult>>>(new Map());
  const pendingSourceImportsRef = useRef<
    Map<string, PendingRequest<ExtensionImportedSourcePayload>>
  >(new Map());
  const onDetectedRef = useRef(onSubmissionDetected);

  useEffect(() => {
    onDetectedRef.current = onSubmissionDetected;
  }, [onSubmissionDetected]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || data.source !== 'forcecode-extension') return;

      if (data.type === 'FORCECODE_EXTENSION_READY') {
        setExtensionReady(true);
        setExtensionVersion(typeof data.version === 'string' ? data.version : '0.2.0');
        return;
      }

      if (data.type === 'FORCECODE_IMPORT_RESULT' && typeof data.requestId === 'string') {
        const entry = pendingImportsRef.current.get(data.requestId);
        if (!entry) return;
        window.clearTimeout(entry.timer);
        pendingImportsRef.current.delete(data.requestId);
        if (data.ok && data.statement) {
          entry.resolve(data.statement as ApiProblemStatement);
        } else {
          entry.reject(new Error(data.error || 'Extension statement import failed.'));
        }
        return;
      }

      if (
        data.type === 'FORCECODE_PREPARE_SUBMISSION_RESULT' &&
        typeof data.requestId === 'string'
      ) {
        const entry = pendingSubmitsRef.current.get(data.requestId);
        if (!entry) return;
        window.clearTimeout(entry.timer);
        pendingSubmitsRef.current.delete(data.requestId);
        entry.resolve({
          ok: Boolean(data.ok),
          code: data.code ?? null,
          error: data.error ?? null,
          selectedCompiler: data.selectedCompiler ?? null,
          actualHandle: data.actualHandle ?? null,
          expectedHandle: data.expectedHandle ?? null,
          availableCompilers: data.availableCompilers ?? null,
        });
        return;
      }

      if (
        data.type === 'FORCECODE_IMPORT_SUBMISSION_SOURCE_RESULT' &&
        typeof data.requestId === 'string'
      ) {
        const entry = pendingSourceImportsRef.current.get(data.requestId);
        if (!entry) return;
        window.clearTimeout(entry.timer);
        pendingSourceImportsRef.current.delete(data.requestId);
        if (data.ok && data.payload) {
          entry.resolve(data.payload as ExtensionImportedSourcePayload);
        } else {
          entry.reject(new Error(data.error || 'Extension submission source import failed.'));
        }
        return;
      }

      if (
        data.type === 'FORCECODE_SUBMISSION_DETECTED' &&
        typeof data.intentId === 'string' &&
        typeof data.officialSubmissionId === 'number'
      ) {
        onDetectedRef.current?.({
          intentId: data.intentId,
          officialSubmissionId: data.officialSubmissionId,
          browserHandle: typeof data.browserHandle === 'string' ? data.browserHandle : null,
        });
      }
    };

    window.addEventListener('message', handleMessage);
    window.postMessage(
      { source: 'forcecode-web', type: 'FORCECODE_PING' },
      window.location.origin,
    );

    return () => {
      window.removeEventListener('message', handleMessage);
      pendingImportsRef.current.forEach((entry) => window.clearTimeout(entry.timer));
      pendingSubmitsRef.current.forEach((entry) => window.clearTimeout(entry.timer));
      pendingSourceImportsRef.current.forEach((entry) => window.clearTimeout(entry.timer));
      pendingImportsRef.current.clear();
      pendingSubmitsRef.current.clear();
      pendingSourceImportsRef.current.clear();
    };
  }, []);

  const importViaExtension = useCallback(
    (problemId: string, url: string): Promise<ApiProblemStatement> => {
      const requestId = `fc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      return new Promise((resolve, reject) => {
        const timer = window.setTimeout(() => {
          pendingImportsRef.current.delete(requestId);
          reject(
            new Error(
              'Timed out waiting for ForceCode Companion extension. Verify it is enabled and reload.',
            ),
          );
        }, 25000);

        pendingImportsRef.current.set(requestId, { resolve, reject, timer });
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

  const prepareSubmissionViaExtension = useCallback(
    (payload: {
      intentId: string;
      expectedHandle: string;
      problemId: string;
      contestId: number | null;
      problemIndex: string;
      languageId: string;
      languageLabel: string;
      targetMode: string;
      submitUrl: string;
      sourceCode: string;
    }): Promise<ExtensionPrefillResult> => {
      const requestId = `fcsub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      return new Promise((resolve, reject) => {
        const timer = window.setTimeout(() => {
          pendingSubmitsRef.current.delete(requestId);
          reject(
            new Error(
              'ForceCode Companion extension did not respond. Update/reload the extension from extension/ and refresh this tab.',
            ),
          );
        }, 25000);

        pendingSubmitsRef.current.set(requestId, { resolve, reject, timer });
        window.postMessage(
          {
            source: 'forcecode-web',
            type: 'FORCECODE_PREPARE_SUBMISSION',
            requestId,
            payload,
          },
          window.location.origin,
        );
      });
    },
    [],
  );

  const importSubmissionSourceViaExtension = useCallback(
    (payload: {
      submissionId: number;
      problemId: string;
      contestId: number | null;
      expectedHandle: string;
      submissionUrl: string;
    }): Promise<ExtensionImportedSourcePayload> => {
      const requestId = `fcsrc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      return new Promise((resolve, reject) => {
        const timer = window.setTimeout(() => {
          pendingSourceImportsRef.current.delete(requestId);
          reject(
            new Error(
              'Timed out waiting for ForceCode Companion while reading submission page.',
            ),
          );
        }, 25000);

        pendingSourceImportsRef.current.set(requestId, { resolve, reject, timer });
        window.postMessage(
          {
            source: 'forcecode-web',
            type: 'FORCECODE_IMPORT_SUBMISSION_SOURCE',
            requestId,
            payload,
          },
          window.location.origin,
        );
      });
    },
    [],
  );

  return {
    extensionReady,
    extensionVersion,
    importViaExtension,
    prepareSubmissionViaExtension,
    importSubmissionSourceViaExtension,
  };
}
