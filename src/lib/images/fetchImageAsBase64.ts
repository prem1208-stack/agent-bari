export async function fetchImageAsBase64(
    url: string
  ): Promise<{ data: string; mime: string } | null> {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) return null;
      const mime = res.headers.get('content-type') ?? 'image/jpeg';
      if (!mime.startsWith('image/')) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      // Guard against huge files
      if (buf.byteLength > 8 * 1024 * 1024) return null;
      return { data: buf.toString('base64'), mime };
    } catch {
      return null;
    }
  }