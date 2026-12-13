import { NextRequest, NextResponse } from 'next/server';

// Edge-compatible ANSI codes (work in Node.js terminal via console.log)
const LEVEL_LABELS: Record<string, string> = {
  log:   '[LOG]',
  warn:  '[WARN]',
  error: '[ERR]',
};

export async function proxy(req: NextRequest) {
  // Handle browser log forwarding entirely in middleware so it doesn't
  // appear as a route hit in the Next.js dev access log.
  if (req.nextUrl.pathname === '/api/log') {
    if (process.env.NODE_ENV !== 'development') {
      return new NextResponse(null, { status: 404 });
    }

    try {
      const { level = 'log', args, tag } = await req.json();
      const label = LEVEL_LABELS[level] || '[LOG]';
      const timestamp = new Date().toTimeString().slice(0, 8);
      const prefix = `[${timestamp}] ${label} [browser${tag ? '/' + tag : ''}]`;
      const message = (args as any[])
        .map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a)))
        .join(' ');

      // console.log is available on Edge runtime and routes to terminal
      if (level === 'error') console.error(`${prefix} ${message}`);
      else if (level === 'warn') console.warn(`${prefix} ${message}`);
      else console.log(`${prefix} ${message}`);
    } catch {
      // ignore malformed requests
    }

    return new NextResponse(JSON.stringify({ ok: true }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/api/log'],
};
