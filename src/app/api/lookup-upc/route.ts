import { NextResponse } from 'next/server';
import { lookupUpc } from '@/lib/lookups';

// Basic UPC/EAN sanity check — digits only, 8-14 chars
function isValidUpc(upc: string): boolean {
  return /^\d{8,14}$/.test(upc);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const upc = String(body.upc ?? '').trim();

    if (!upc) {
      return NextResponse.json(
        { error: 'upc is required' },
        { status: 400 }
      );
    }

    if (!isValidUpc(upc)) {
      return NextResponse.json(
        { error: 'upc must be 8-14 digits' },
        { status: 400 }
      );
    }

    const result = await lookupUpc(upc);
    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[lookup-upc] error', err);
    return NextResponse.json(
      { error: 'internal_error', detail: err?.message ?? 'unknown' },
      { status: 500 }
    );
  }
}