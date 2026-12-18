import type { CategoryId } from '../../types/tool';
import {
  Code2,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  Image as ImageIcon,
  Shield,
  Type,
  Video,
  Wrench
} from 'lucide-react';

export function CategoryIcon({
  category,
  className = 'w-4 h-4'
}: {
  category: CategoryId;
  className?: string;
}) {
  switch (category) {
    case 'images':
      return <ImageIcon className={className} aria-hidden="true" />;
    case 'pdf':
      return <FileText className={className} aria-hidden="true" />;
    case 'data':
      return <FileSpreadsheet className={className} aria-hidden="true" />;
    case 'developer':
      return <Code2 className={className} aria-hidden="true" />;
    case 'text':
      return <Type className={className} aria-hidden="true" />;
    case 'files':
      return <FolderArchive className={className} aria-hidden="true" />;
    case 'utilities':
      return <Wrench className={className} aria-hidden="true" />;
    case 'security':
      return <Shield className={className} aria-hidden="true" />;
    case 'video':
      return <Video className={className} aria-hidden="true" />;
  }
}
