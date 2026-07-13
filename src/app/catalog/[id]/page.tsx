'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import ProductWorkspace from '@/components/ProductWorkspace';

export default function EditPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [product, setProduct] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/products/${id}`).then(r => r.json())
      .then(d => setProduct(d.product)).finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="p-8">Loading…</div>;
  if (!product) return <div className="p-8">Not found.</div>;

  const hasListing = !!product.listing_title;

  return (
    <div className="max-w-3xl mx-auto p-8">
      <Link href="/catalog" className="text-sm text-blue-600 hover:underline">← Back to catalog</Link>
      <h1 className="text-2xl font-bold mt-4 mb-6">{product.product_name}</h1>
      <ProductWorkspace
        productId={product.id}
        initialProduct={{
          upc: product.upc ?? '',
          product_name: product.product_name ?? '',
          brand: product.brand ?? '',
          category: product.category ?? '',
          pack_size: product.pack_size ?? '',
          key_tags: product.key_tags ?? [],
          target_audience: product.target_audience ?? '',
          special_notes: product.special_notes ?? '',
          image_url: product.image_url ?? null,
        }}
        initialListing={hasListing ? {
          listing_title: product.listing_title,
          bullet_points: product.bullet_points ?? [],
          search_tags: product.search_tags ?? [],
          consumer_tag_1: product.consumer_tag_1 ?? '',
          consumer_tag_2: product.consumer_tag_2 ?? '',
        } : null}
        dataSource={product.data_source ?? 'manual'}
        onSaved={() => router.push('/catalog')}
      />
    </div>
  );
}