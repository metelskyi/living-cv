import { NextResponse } from 'next/server';
import { createClient } from 'redis';
import { getClientIp } from '@/lib/utils';
import { createHash } from 'crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function getRedis() {
  const url = process.env.KV_URL || process.env.REDIS_URL;
  if (!url) return null;
  try {
    const c = createClient({ url });
    c.on('error', () => {});
    await c.connect();
    return c;
  } catch {
    return null;
  }
}

function hashIP(ip: string): string {
  return createHash('sha256').update(ip).digest('hex');
}

export async function GET() {
  const redis = await getRedis();
  if (!redis) {
    return NextResponse.json({
      totalVisits: 0,
      uniqueVisitors: 0,
      debug: { kv_url: !!process.env.KV_URL, redis_url: !!process.env.REDIS_URL },
    });
  }

  try {
    const [total, uniqueCount] = await Promise.all([
      redis.get('visits:total'),
      redis.sCard('visits:uniques'),
    ]);
    return NextResponse.json({
      totalVisits: total ? Number(total) : 0,
      uniqueVisitors: uniqueCount ?? 0,
    });
  } catch {
    return NextResponse.json({ totalVisits: 0, uniqueVisitors: 0 });
  }
}

export async function POST(req: Request) {
  const redis = await getRedis();
  if (!redis) {
    return NextResponse.json({
      totalVisits: 0,
      uniqueVisitors: 0,
      debug: { kv_url: !!process.env.KV_URL, redis_url: !!process.env.REDIS_URL },
    });
  }

  try {
    const total = await redis.incr('visits:total');
    const ip = getClientIp(req.headers);
    const h = hashIP(ip);
    await redis.sAdd('visits:uniques', h);
    const uniqueCount = await redis.sCard('visits:uniques');
    return NextResponse.json({
      totalVisits: total,
      uniqueVisitors: uniqueCount,
    });
  } catch {
    return NextResponse.json({ totalVisits: 0, uniqueVisitors: 0 });
  }
}
