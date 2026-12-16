import type { ToolComponentProps } from '../../types/tool';
import { SocialCanvasWorkspace } from './m7-2-canvas-ui';

export default function BatchM72Ui({ initialFile, onClearInitialFile }: ToolComponentProps) {
  return (
    <SocialCanvasWorkspace
      toolKind="og-image-maker"
      initialFile={initialFile}
      onClearInitialFile={onClearInitialFile}
    />
  );
}
