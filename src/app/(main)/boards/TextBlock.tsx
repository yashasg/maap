'use client';

export function TextBlock({ text }: { text?: string }) {
  if (!text) {
    return null;
  }

  return <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{text}</span>;
}
