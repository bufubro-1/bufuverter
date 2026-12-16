import type { ToolComponentProps } from '../../types/tool';
import { ColorScienceSuite } from './m7-1-color';
import { BackgroundsSuite } from './m7-1-backgrounds';
import { TypeLayoutSuite } from './m7-1-type-layout';
import { SvgSuite } from './m7-1-svg';

export default function BatchM71Ui({ tool, initialFile, onClearInitialFile }: ToolComponentProps) {
  const active = tool.slug;

  switch (active) {
    case 'color-tools':
    case 'contrast-checker':
    case 'color-blindness-simulator':
      return <ColorScienceSuite currentTool={active} />;

    case 'mesh-gradient-generator':
    case 'css-pattern-generator':
    case 'pattern-generator':
    case 'noise-texture-generator':
    case 'background-generator':
      return <BackgroundsSuite currentTool={active} />;

    case 'clamp-generator':
    case 'px-to-rem':
    case 'golden-ratio':
    case 'grid-calculator':
    case 'viewport-calculator':
      return <TypeLayoutSuite currentTool={active} />;

    case 'svg-to-png':
      return (
        <SvgSuite
          currentTool={active}
          initialFile={initialFile}
          onClearInitialFile={onClearInitialFile}
        />
      );

    default:
      return <ColorScienceSuite currentTool="color-tools" />;
  }
}
