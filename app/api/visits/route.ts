import { NextResponse } from 'next/server';
import { createClient } from 'redis';
import { getClientIp } from '@/lib/utils';
import { createHash } from 'crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

let client: ReturnType<typeof createClient> | null = null;
let connecting: Promise<unknown> | null = null;

async function getRedis() {
  const url = process.env.KV_URL || process.env.REDIS_URL;
  if (!url) return null;
  if (!client) {
    client = createClient({ url });
    client.on('error', () => { client = null; connecting = null; });
    connecting = client.connect();
  }
  if (connecting) {
    await connecting;
    connecting = null;
  }
  return client;
}

function hashIP(ip: string): string {
  return createHash('sha256').update(ip).digest('hex');
}

export async function GET() {
  const redis = await getRedis();
  if (!redis) {
    return NextResponse.json({ totalVisits: 0, uniqueVisitors: 0 });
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
    return NextResponse.json({ totalVisits: 0, uniqueVisitors: 0 });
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
