import { supabase } from './supabase';

const BUCKET = 'product-images';

/**
 * Uploads a base64 image to Supabase Storage and returns its public URL.
 * Path: {productId}/{kind}_{timestamp}.png
 */
export async function uploadProductImage(
  productId: string,
  base64Data: string,
  kind: 'generated' | 'uploaded'
): Promise<{ path: string; publicUrl: string }> {
  const buffer = Buffer.from(base64Data, 'base64');
  const filename = `${kind}_${Date.now()}.png`;
  const path = `${productId}/${filename}`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, buffer, {
      contentType: 'image/png',
      upsert: false,
    });

  if (error) throw new Error(`Storage upload failed: ${error.message}`);

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { path, publicUrl: data.publicUrl };
}