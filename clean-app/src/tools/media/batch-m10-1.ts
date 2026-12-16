import type { ToolDefinition } from '../../types/tool';

const loadUi = () => import('./batch-m10-1-ui');

const TOOLS: readonly ToolDefinition[] = [
  {
    slug: 'metronome',
    category: 'utilities',
    milestone: 'M10.1',
    keywords: ['metronome', 'bpm', 'tempo', 'tap', 'time signature', 'rhythm', 'click'],
    load: loadUi
  },
  {
    slug: 'noise-generator',
    category: 'utilities',
    milestone: 'M10.1',
    keywords: ['noise', 'white noise', 'pink noise', 'brown noise', 'masking', 'synth'],
    load: loadUi
  },
  {
    slug: 'tone-generator',
    category: 'utilities',
    milestone: 'M10.1',
    keywords: ['tone', 'sine', 'square', 'sawtooth', 'triangle', 'oscillator', 'hz'],
    featured: true,
    load: loadUi
  }
];

export default TOOLS;
