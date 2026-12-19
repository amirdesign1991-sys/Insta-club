export async function shareMediaBlob(options: {
  blob: Blob;
  filename: string;
  title: string;
  text?: string;
}): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const { blob, filename, title, text } = options;
  const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });

  if (typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title,
        text: text || '',
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
