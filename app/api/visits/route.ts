import { NextResponse } from 'next/server';
import { kv } from '@vercel/kv';
import { getClientIp } from '@/lib/utils';
import { createHash } from 'crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function hashIP(ip: string): string {
  return createHash('sha256').update(ip).digest('hex');
}

const TOTAL_KEY = 'visits:total';
const UNIQUES_KEY = 'visits:uniques';

async function isKvConfigured(): Promise<boolean> {
  return !!(process.env.KV_URL || process.env.KV_REST_API_URL);
}

export async function GET() {
  if (!(await isKvConfigured())) {
    return NextResponse.json({ totalVisits: 0, uniqueVisitors: 0 });
  }

  try {
    const [total, uniqueCount] = await Promise.all([
      kv.get<number>(TOTAL_KEY),
      kv.scard(UNIQUES_KEY),
    ]);
    return NextResponse.json({
      totalVisits: total ?? 0,
      uniqueVisitors: uniqueCount ?? 0,
    });
  } catch {
    return NextResponse.json({ totalVisits: 0, uniqueVisitors: 0 });
  }
}

export async function POST(req: Request) {
  if (!(await isKvConfigured())) {
    return NextResponse.json({ totalVisits: 0, uniqueVisitors: 0 });
  }

  try {
    const total = await kv.incr(TOTAL_KEY);

    const ip = getClientIp(req.headers);
    const h = hashIP(ip);
    await kv.sadd(UNIQUES_KEY, h);
    const uniqueCount = await kv.scard(UNIQUES_KEY);

    return NextResponse.json({
      totalVisits: total,
      uniqueVisitors: uniqueCount,
    });
  } catch {
    return NextResponse.json({ totalVisits: 0, uniqueVisitors: 0 });
  }
}
