import {
  Bold,
  Code2,
  Columns2,
  Eye,
  Heading2,
  Italic,
  Link as LinkIcon,
  List,
  Maximize2,
  Minimize2,
  Pencil,
  Quote,
  Table,
} from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';
import { Button, Input, cn } from '../../../components/ui';

export type EditorViewMode = 'edit' | 'split' | 'preview';

export interface MarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  title?: string;
  onTitleChange?: (title: string) => void;
  statusSlot?: ReactNode;
}

export function MarkdownEditor({
  value,
  onChange,
  placeholder = 'Write your note in Markdown...',
  title,
  onTitleChange,
  statusSlot,
}: MarkdownEditorProps) {
  const [mode, setMode] = useState<EditorViewMode>('split');
  const [fullscreen, setFullscreen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function handleToggleFullscreen() {
    const el = textareaRef.current;
    const selStart = el?.selectionStart ?? null;
    const selEnd = el?.selectionEnd ?? null;
    setFullscreen((prev) => !prev);
    if (selStart !== null && selEnd !== null) {
      requestAnimationFrame(() => {
        const target = textareaRef.current;
        if (target) {
          target.focus();
          target.setSelectionRange(selStart, selEnd);
        }
      });
    }
  }

  function insertSnippet(before: string, after = '', defaultText = '') {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${before}${defaultText}${after}`);
      return;
    }

    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || defaultText;
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    onChange(next);

    requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + before.length + selected.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  }

  return (
    <div
      className={cn(
        'flex flex-col overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-zinc-950',
        fullscreen ? 'fixed inset-0 z-50 rounded-none' : 'min-h-[420px]',
      )}
    >
      {/* Fullscreen title & save status header */}
      {fullscreen && (onTitleChange || statusSlot) ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 bg-white px-4 py-2.5 dark:border-zinc-800/80 dark:bg-zinc-950">
          {onTitleChange ? (
            <div className="min-w-0 flex-1">
              <Input
                aria-label="Fullscreen note title"
                value={title ?? ''}
                onChange={(e) => onTitleChange(e.target.value)}
                className="font-semibold"
              />
            </div>
          ) : null}
          {statusSlot ? <div className="flex shrink-0 items-center gap-2">{statusSlot}</div> : null}
        </div>
      ) : null}

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 bg-zinc-50/70 px-3 py-2 dark:border-zinc-800/80 dark:bg-zinc-900/70">
        <div className="flex flex-wrap items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => insertSnippet('## ', '', 'Heading')}
            aria-label="Insert heading"
            className="h-7 w-7"
          >
            <Heading2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => insertSnippet('**', '**', 'bold')}
            aria-label="Insert bold"
            className="h-7 w-7"
          >
            <Bold className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => insertSnippet('*', '*', 'italic')}
            aria-label="Insert italic"
            className="h-7 w-7"
          >
            <Italic className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => insertSnippet('- ', '', 'List item')}
            aria-label="Insert list"
            className="h-7 w-7"
          >
            <List className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => insertSnippet('> ', '', 'Quote')}
            aria-label="Insert blockquote"
            className="h-7 w-7"
          >
            <Quote className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => insertSnippet('[', '](https://example.com)', 'link text')}
            aria-label="Insert link"
            className="h-7 w-7"
          >
            <LinkIcon className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => insertSnippet('\n```ts\n', '\n```\n', 'const x = 1;')}
            aria-label="Insert code block"
            className="h-7 w-7"
          >
            <Code2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() =>
              insertSnippet('\n| Column A | Column B |\n| --- | --- |\n| Value 1 | Value 2 |\n')
            }
            aria-label="Insert table"
            className="h-7 w-7"
          >
            <Table className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="flex items-center gap-1">
          <div
            role="group"
            aria-label="Editor view mode"
            className="inline-flex rounded-md border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-950"
          >
            <button
              type="button"
              onClick={() => setMode('edit')}
              aria-label="Edit mode"
              aria-pressed={mode === 'edit'}
              className={cn(
                'inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium cursor-pointer',
                mode === 'edit'
                  ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400',
              )}
            >
              <Pencil className="h-3 w-3" />
              <span className="hidden sm:inline">Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('split')}
              aria-label="Split mode"
              aria-pressed={mode === 'split'}
              className={cn(
                'inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium cursor-pointer',
                mode === 'split'
                  ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400',
              )}
            >
              <Columns2 className="h-3 w-3" />
              <span className="hidden sm:inline">Split</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('preview')}
              aria-label="Preview mode"
              aria-pressed={mode === 'preview'}
              className={cn(
                'inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium cursor-pointer',
                mode === 'preview'
                  ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400',
              )}
            >
              <Eye className="h-3 w-3" />
              <span className="hidden sm:inline">Preview</span>
            </button>
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={handleToggleFullscreen}
            aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="h-7 w-7"
          >
            {fullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </div>

      {/* Editor & Preview Panes */}
      <div
        className={cn(
          'grid flex-1 divide-y divide-zinc-200/80 dark:divide-zinc-800/80',
          mode === 'split'
            ? 'grid-cols-1 md:grid-cols-2 md:divide-x md:divide-y-0'
            : 'grid-cols-1',
        )}
      >
        {mode !== 'preview' ? (
          <textarea
            ref={textareaRef}
            aria-label="Markdown content"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="h-full min-h-[340px] w-full resize-none bg-transparent p-4 font-mono text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
        ) : null}

        {mode !== 'edit' ? (
          <div
            data-testid="markdown-preview"
            className="markdown-preview h-full min-h-[340px] overflow-y-auto p-4"
          >
            {value.trim().length > 0 ? (
              <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
                {value}
              </ReactMarkdown>
            ) : (
              <p className="text-xs italic text-zinc-400">Nothing to preview yet.</p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
