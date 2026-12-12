import { useEffect, useRef } from 'react';
import { Compartment, EditorState, Extension, Prec } from '@codemirror/state';
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
  HighlightStyle,
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import { java } from '@codemirror/lang-java';
import { tags as t } from '@lezer/highlight';
import { LanguageId, ThemeMode } from '../types';

export interface CodeEditorProps {
  value: string;
  language: LanguageId;
  theme: ThemeMode;
  indentSize?: 2 | 4;
  fontSize?: number;
  readOnly?: boolean;
  lineWrapping?: boolean;
  ariaLabel?: string;
  onChange?: (next: string) => void;
  onRunShortcut?: () => void;
  className?: string;
}

export function getLanguageExtension(language: LanguageId): Extension {
  switch (language) {
    case 'python3':
    case 'pypy3':
      return python();
    case 'java21':
      return java();
    case 'cpp17':
    case 'cpp20':
    default:
      return cpp();
  }
}

export function getObsidianHighlightStyle(theme: ThemeMode): HighlightStyle {
  if (theme === 'light') {
    return HighlightStyle.define([
      { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.definitionKeyword], color: '#c55d0f', fontWeight: '600' },
      { tag: [t.typeName, t.className, t.namespace, t.macroName], color: '#0e7490' },
      { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#2563eb' },
      { tag: [t.string, t.special(t.string), t.character], color: '#15803d' },
      { tag: [t.number, t.bool, t.null, t.atom], color: '#b45309' },
      { tag: [t.comment, t.lineComment, t.blockComment], color: '#7c7e8c', fontStyle: 'italic' },
      { tag: [t.operator, t.punctuation, t.bracket], color: '#525460' },
      { tag: t.variableName, color: '#111217' },
    ]);
  }

  return HighlightStyle.define([
    { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.definitionKeyword], color: '#ff9a36', fontWeight: '600' },
    { tag: [t.typeName, t.className, t.namespace, t.macroName], color: '#ffdb9f' },
    { tag: [t.function(t.variableName), t.function(t.propertyName)], color: '#61b9d1' },
    { tag: [t.string, t.special(t.string), t.character], color: '#58b98a' },
    { tag: [t.number, t.bool, t.null, t.atom], color: '#ffb86d' },
    { tag: [t.comment, t.lineComment, t.blockComment], color: '#6d707d', fontStyle: 'italic' },
    { tag: [t.operator, t.punctuation, t.bracket], color: '#9ca0ad' },
    { tag: t.variableName, color: '#f4f3f5' },
  ]);
}

export function getObsidianEditorTheme(theme: ThemeMode, readOnly: boolean, fontSize = 12.5): Extension {
  const isLight = theme === 'light';
  return EditorView.theme(
    {
      '&': {
        height: readOnly ? 'auto' : '100%',
        maxHeight: readOnly ? '380px' : null,
        backgroundColor: isLight ? '#fcfcfa' : '#0a0b0f',
        color: isLight ? '#111217' : '#f4f3f5',
        fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
        fontSize: `${fontSize}px`,
      },
      '.cm-scroller': {
        overflow: 'auto',
        maxHeight: readOnly ? '380px' : null,
        fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
        lineHeight: '1.65',
      },
      '.cm-content': {
        padding: '12px 0',
        caretColor: isLight ? '#d96b16' : '#ff9a36',
      },
      '.cm-line': {
        padding: '0 14px 0 10px',
      },
      '.cm-gutters': {
        backgroundColor: isLight ? '#f4f2ee' : '#0d0e13',
        color: isLight ? '#828592' : '#5f6270',
        borderRight: `1px solid ${isLight ? 'rgba(16,17,22,0.08)' : 'rgba(255,255,255,0.07)'}`,
        userSelect: 'none',
      },
      '.cm-lineNumbers .cm-gutterElement': {
        padding: '0 10px 0 12px',
        minWidth: '38px',
        fontSize: '11px',
      },
      '.cm-foldGutter .cm-gutterElement': {
        padding: '0 4px',
        cursor: 'pointer',
        color: isLight ? '#9295a2' : '#656876',
      },
      '.cm-activeLine': {
        backgroundColor: isLight ? 'rgba(217, 107, 22, 0.05)' : 'rgba(255, 154, 54, 0.055)',
      },
      '.cm-activeLineGutter': {
        backgroundColor: isLight ? 'rgba(217, 107, 22, 0.08)' : 'rgba(255, 154, 54, 0.09)',
        color: isLight ? '#d96b16' : '#ff9a36',
      },
      '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
        backgroundColor: isLight ? 'rgba(217, 107, 22, 0.18)' : 'rgba(255, 154, 54, 0.22)',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: isLight ? '#d96b16' : '#ff9a36',
        borderLeftWidth: '1.8px',
      },
      '&.cm-focused': {
        outline: 'none',
      },
      '&.cm-focused .cm-matchingBracket, .cm-matchingBracket': {
        backgroundColor: isLight ? 'rgba(217, 107, 22, 0.16)' : 'rgba(255, 154, 54, 0.22)',
        outline: `1px solid ${isLight ? 'rgba(217, 107, 22, 0.45)' : 'rgba(255, 154, 54, 0.5)'}`,
        color: isLight ? '#111217' : '#ffdb9f',
      },
      '.cm-foldPlaceholder': {
        backgroundColor: isLight ? 'rgba(217, 107, 22, 0.12)' : 'rgba(255, 154, 54, 0.14)',
        border: `1px solid ${isLight ? 'rgba(217, 107, 22, 0.3)' : 'rgba(255, 154, 54, 0.35)'}`,
        color: isLight ? '#c55d0f' : '#ffdb9f',
        borderRadius: '4px',
        padding: '0 5px',
      },
    },
    { dark: !isLight },
  );
}

export function createBaseEditorExtensions(options: {
  indentSize: 2 | 4;
  readOnly: boolean;
  ariaLabel: string;
}): Extension[] {
  const { indentSize, readOnly, ariaLabel } = options;
  const spaces = ' '.repeat(indentSize);

  const base: Extension[] = [
    lineNumbers(),
    foldGutter(),
    bracketMatching(),
    EditorState.tabSize.of(indentSize),
    indentUnit.of(spaces),
    EditorView.contentAttributes.of({ 'aria-label': ariaLabel }),
  ];

  if (readOnly) {
    base.push(EditorState.readOnly.of(true), EditorView.editable.of(false));
  } else {
    base.push(
      highlightActiveLine(),
      highlightActiveLineGutter(),
      history(),
      indentOnInput(),
      closeBrackets(),
      keymap.of([
        ...closeBracketsKeymap,
        ...defaultKeymap,
        ...historyKeymap,
        ...foldKeymap,
        indentWithTab,
      ]),
    );
  }

  return base;
}

export function CodeEditor({
  value,
  language,
  theme,
  indentSize = 4,
  fontSize = 12.5,
  readOnly = false,
  lineWrapping = false,
  ariaLabel = 'Code editor',
  onChange,
  onRunShortcut,
  className = '',
}: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRunShortcut);
  const syncingRef = useRef(false);

  const langCompartment = useRef(new Compartment()).current;
  const themeCompartment = useRef(new Compartment()).current;
  const indentCompartment = useRef(new Compartment()).current;
  const wrapCompartment = useRef(new Compartment()).current;

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onRunRef.current = onRunShortcut;
  }, [onRunShortcut]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const extensions: Extension[] = [
      ...createBaseEditorExtensions({ indentSize, readOnly, ariaLabel }),
      langCompartment.of(getLanguageExtension(language)),
      themeCompartment.of([
        getObsidianEditorTheme(theme, readOnly, fontSize),
        syntaxHighlighting(getObsidianHighlightStyle(theme)),
      ]),
      indentCompartment.of([
        EditorState.tabSize.of(indentSize),
        indentUnit.of(' '.repeat(indentSize)),
      ]),
      wrapCompartment.of(lineWrapping ? EditorView.lineWrapping : []),
      Prec.highest(
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              onRunRef.current?.();
              return Boolean(onRunRef.current);
            },
          },
        ]),
      ),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && !syncingRef.current) {
          onChangeRef.current?.(update.state.doc.toString());
        }
      }),
    ];

    const state = EditorState.create({
      doc: value,
      extensions,
    });

    const view = new EditorView({
      state,
      parent: host,
    });

    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Re-create only on mount/readOnly change; language, theme, indentSize reconfigure dynamically
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly, ariaLabel]);

  // Dynamic reconfiguration for language
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: langCompartment.reconfigure(getLanguageExtension(language)),
    });
  }, [language, langCompartment]);

  // Dynamic reconfiguration for Obsidian dark/light theme & font size
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeCompartment.reconfigure([
        getObsidianEditorTheme(theme, readOnly, fontSize),
        syntaxHighlighting(getObsidianHighlightStyle(theme)),
      ]),
    });
  }, [theme, readOnly, fontSize, themeCompartment]);

  // Dynamic reconfiguration for indentation size (2 or 4 spaces)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: indentCompartment.reconfigure([
        EditorState.tabSize.of(indentSize),
        indentUnit.of(' '.repeat(indentSize)),
      ]),
    });
  }, [indentSize, indentCompartment]);

  // Dynamic reconfiguration for word wrap
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: wrapCompartment.reconfigure(lineWrapping ? EditorView.lineWrapping : []),
    });
  }, [lineWrapping, wrapCompartment]);

  // Sync external value changes (switching problems, switching languages, restoring snapshot)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const currentDoc = view.state.doc.toString();
    if (value !== currentDoc) {
      syncingRef.current = true;
      view.dispatch({
        changes: { from: 0, to: currentDoc.length, insert: value },
      });
      syncingRef.current = false;
    }
  }, [value]);

  return (
    <div
      ref={hostRef}
      className={`${readOnly ? 'w-full' : 'h-full w-full overflow-hidden'} ${className}`}
    />
  );
}
