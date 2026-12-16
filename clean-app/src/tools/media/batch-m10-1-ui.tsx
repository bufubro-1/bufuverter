import type { ToolComponentProps } from '../../types/tool';
import { MetronomeTool, NoiseGeneratorTool, ToneGeneratorTool } from './m10-1-synth';

export default function BatchM101Ui({ tool }: ToolComponentProps) {
  switch (tool.slug) {
    case 'metronome':
      return <MetronomeTool />;
    case 'noise-generator':
      return <NoiseGeneratorTool />;
    default:
      return <ToneGeneratorTool />;
  }
}
