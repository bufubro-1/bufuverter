import type { ToolComponentProps } from '../../types/tool';
import { WebcamPhotoTool } from './m10-2-capture';
import { GifFramesTool } from './m10-2-gif';

export default function BatchM102Ui({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  if (tool.slug === 'webcam-photo') return <WebcamPhotoTool />;
  return <GifFramesTool initialFile={initialFile} onClearInitialFile={onClearInitialFile} />;
}
