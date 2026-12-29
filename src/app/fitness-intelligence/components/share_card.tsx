import { ImageResponse } from 'next/og';

export const CARD = { size: { width: 1200, height: 630 }, contentType: 'image/png' };

/** The picture of a link to one of these pages: its title and up to three of its figures. */
export function shareCard(title: string, figures: { value: string; label: string }[]) {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: '#2B5069', padding: 64 }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 28, color: '#D5E1E9' }}>Massimino · Fitness Intelligence</div>
          <div style={{ display: 'flex', marginTop: 20, fontSize: title.length > 34 ? 60 : 72, lineHeight: 1.1, color: '#FFFDF8' }}>{title}</div>
        </div>
        <div style={{ display: 'flex', gap: 24 }}>
          {figures.map((figure) => (
            <div key={figure.label} style={{ display: 'flex', flexDirection: 'column', flex: 1, borderRadius: 24, background: '#FBF8F2', padding: 28 }}>
              <div style={{ display: 'flex', fontSize: 60, color: '#2B5069' }}>{figure.value}</div>
              <div style={{ display: 'flex', marginTop: 8, fontSize: 26, lineHeight: 1.25, color: '#44525C' }}>{figure.label}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    CARD.size,
  );
}
