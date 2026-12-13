import { NextResponse } from 'next/server';

// Dev-only endpoint to forward browser console logs to the terminal
// Only active in development mode

const COLORS: Record<string, string> = {
  log:   '\x1b[36m',  // cyan
  info:  '\x1b[34m',  // blue
  warn:  '\x1b[33m',  // yellow
  error: '\x1b[31m',  // red
  debug: '\x1b[35m',  // magenta
};
const RESET = '\x1b[0m';
const BOLD  = '\x1b[1m';
const DIM   = '\x1b[2m';

export async function POST(req: Request) {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json({ ok: false }, { status: 404 });
  }

  try {
    const { level = 'log', args, tag } = await req.json();
    const color = COLORS[level] || COLORS.log;
    const timestamp = new Date().toTimeString().slice(0, 8);
    const prefix = `${DIM}[${timestamp}]${RESET} ${color}${BOLD}[browser${tag ? '/' + tag : ''}]${RESET}`;

    const message = args
      .map((a: any) => (typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)))
      .join(' ');

    if (level === 'error') {
      console.error(`${prefix} ${message}`);
    } else if (level === 'warn') {
      console.warn(`${prefix} ${message}`);
    } else {
      console.log(`${prefix} ${message}`);
    }
  } catch {
    // ignore malformed requests
  }

  return NextResponse.json({ ok: true });
}
