import { NextResponse } from 'next/server';

export const maxDuration = 15; // Extremely fast proxy

export async function POST(req: Request) {
  try {
    const { prompt } = await req.json();
    if (!prompt) {
      return NextResponse.json({ error: 'Prompt is required' }, { status: 400 });
    }

    // Try Unsplash first
    if (process.env.UNSPLASH_ACCESS_KEY) {
      try {
        const unsplashRes = await fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(prompt)}&orientation=portrait&per_page=10`, {
          headers: { Authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}` },
          next: { revalidate: 3600 } // cache at Edge for 1 hour
        });
        if (unsplashRes.ok) {
          const unsplashData = await unsplashRes.json();
          if (unsplashData.results && unsplashData.results.length > 0) {
            const randomIndex = Math.floor(Math.random() * Math.min(5, unsplashData.results.length));
            return NextResponse.json({ url: unsplashData.results[randomIndex].urls.regular, prompt });
          }
        }
      } catch (e) {
        console.warn("Unsplash proxy fetch failed", e);
      }
    }

    // Fallback to Pollinations
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1080&height=1920&nologo=true&enhance=true`;
    return NextResponse.json({ url, prompt });
  } catch (error) {
    console.error('Image proxy error', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
