import { dayInWords, type AtlasLayer } from '@/data/fitness/atlas_layers';

/** What to know about the figures of a page, and where they come from. */
export function SourceList({ layers, children }: { layers: AtlasLayer[]; children?: React.ReactNode }) {
  const sources = [...new Map(layers.map((layer) => [layer.source.name, layer.source])).values()];
  return (
    <div className="mt-4 space-y-1 text-xs text-muted-foreground">
      {[...new Set(layers.flatMap((layer) => layer.note ?? []))].map((note) => <p key={note}>{note}</p>)}
      {children}
      <p>
        {sources.length > 1 ? 'Sources: ' : 'Source: '}
        {sources.map((source, i) => (
          <span key={source.name}>
            {i > 0 && '; '}
            <a href={source.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{source.name}</a> ({source.year}, read on {dayInWords(source.readOn)})
          </span>
        ))}
        .
      </p>
    </div>
  );
}
