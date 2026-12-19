import { useState } from 'react';
import { TOOL_DEFINITIONS, formatBytes } from '../data/seedData';
import type { DocItem, ToolDefinition } from '../types';
import { Icon } from '../components/DocBadges';
import { ToolWorkspaceModal } from '../components/ToolWorkspaceModal';

export function ToolsView({
  docs,
  allAnnotations,
  onAddDoc,
  onUpdateDoc,
  onMoveToTrash,
  onEmptyTrash,
  onOpenDoc,
  onToast,
}: {
  docs: DocItem[];
  allAnnotations: Record<string, import('../types').VectorAnnotation[]>;
  onAddDoc: (doc: DocItem, bytes?: Uint8Array | ArrayBuffer) => void | Promise<void>;
  onUpdateDoc: (docId: string, patch: Partial<DocItem>, newBytes?: Uint8Array | ArrayBuffer) => void | Promise<void>;
  onMoveToTrash: (docIds: string[]) => void;
  onEmptyTrash?: () => void;
  onOpenDoc: (docId: string) => void;
  onToast: (msg: string) => void;
}) {
  const [activeTool, setActiveTool] = useState<ToolDefinition | null>(null);
  const totalBytes = docs
    .filter((d) => !d.trashed)
    .reduce((sum, d) => sum + d.sizeBytes, 0);

  const pdfTools = TOOL_DEFINITIONS.filter((t) => t.section === 'pdf');
  const docTools = TOOL_DEFINITIONS.filter((t) => t.section === 'document');
  const utilities = TOOL_DEFINITIONS.filter((t) => t.section === 'utilities');

  const renderSection = (
    id: string,
    heading: string,
    tools: ToolDefinition[],
    tone: 'pdf' | 'doc' | 'util'
  ) => (
    <section className="flex flex-col gap-gutter-sm" aria-labelledby={id}>
      <h2 id={id} className="font-headline text-headline-md text-light-on-surface">
        {heading}
      </h2>

      <div className="bg-light-surface rounded-lg border border-light-outline-variant divide-y divide-light-outline-variant overflow-hidden lg:grid lg:grid-cols-2 lg:divide-y-0 lg:gap-px lg:bg-light-outline-variant">
        {tools.map((tool) => {
          const iconColors =
            tone === 'pdf'
              ? 'bg-doc-pdf-bg text-doc-pdf-fg'
              : tone === 'doc'
              ? 'bg-light-primary-container text-light-on-primary-container'
              : 'bg-light-surface-container text-light-on-surface-variant';
          const desc =
            tool.id === 'storage-manager'
              ? `${formatBytes(totalBytes)} used · Clear cache & large files`
              : tool.description;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => setActiveTool(tool)}
              className="w-full text-left bg-light-surface px-gutter-md py-gutter-md flex items-center gap-gutter-md hover:bg-light-surface-container-low transition-colors"
            >
              <span className={`w-10 h-10 rounded-DEFAULT ${iconColors} flex items-center justify-center shrink-0`}>
                <Icon name={tool.icon} size={20} />
              </span>
              <div className="flex flex-col min-w-0 flex-1">
                <span className="font-title text-title-sm text-light-on-surface">
                  {tool.title}
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                  {desc}
                </span>
              </div>
              <Icon name="chevron_right" size={20} className="text-light-outline shrink-0" />
            </button>
          );
        })}
      </div>
    </section>
  );

  return (
    <div className="flex flex-col gap-gutter-xl pt-gutter-lg px-page-margin lg:px-8 pb-8">
      <section className="flex flex-col gap-0.5">
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-light-on-surface">
          Tools
        </h1>
        <p className="font-body text-body-sm text-light-on-surface-variant">
          All processing runs locally on your device
        </p>
      </section>

      {renderSection('section-pdf-tools', 'PDF Tools', pdfTools, 'pdf')}
      {renderSection('section-doc-tools', 'Document Tools', docTools, 'doc')}
      {renderSection('section-utilities', 'Utilities', utilities, 'util')}

      <ToolWorkspaceModal
        tool={activeTool}
        docs={docs}
        allAnnotations={allAnnotations}
        onClose={() => setActiveTool(null)}
        onAddDoc={onAddDoc}
        onUpdateDoc={onUpdateDoc}
        onMoveToTrash={onMoveToTrash}
        onEmptyTrash={onEmptyTrash}
        onOpenDoc={onOpenDoc}
        onToast={onToast}
      />
    </div>
  );
}
