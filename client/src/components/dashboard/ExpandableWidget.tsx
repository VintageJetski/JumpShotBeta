import { ReactNode, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Maximize2, X } from 'lucide-react';

interface ExpandableWidgetProps {
  title: string;
  children: ReactNode;
  expandedContent?: ReactNode;
  onExpand?: () => void;
}

export default function ExpandableWidget({ title, children, expandedContent, onExpand }: ExpandableWidgetProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const handleExpand = () => {
    setIsExpanded(true);
    onExpand?.();
  };

  return (
    <>
      {/* Widget wrapper with expand button */}
      <div className="relative h-full">
        {/* Expand button in top-right corner */}
        <Button
          variant="ghost"
          size="icon"
          className="absolute top-3 right-3 h-8 w-8 z-10 opacity-60 hover:opacity-100 transition-opacity"
          onClick={handleExpand}
          data-testid="button-expand-widget"
        >
          <Maximize2 className="h-4 w-4" />
        </Button>

        {/* Original widget content */}
        {children}
      </div>

      {/* Expanded modal view */}
      <Dialog open={isExpanded} onOpenChange={setIsExpanded}>
        <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span>{title}</span>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setIsExpanded(false)}
                data-testid="button-close-expanded"
              >
                <X className="h-4 w-4" />
              </Button>
            </DialogTitle>
            <DialogDescription>
              Expanded view with detailed data and insights
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4">
            {expandedContent || children}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
