import { NextResponse } from 'next/server';

export const maxDuration = 15; // Extremely fast proxy

export async function POST(req: Request) {
  try {
    const { prompt, fallbackPrompt, minDuration = 6 } = await req.json();
    if (!prompt) {
      return NextResponse.json({ error: 'Prompt is required' }, { status: 400 });
    }

    const bgPromises: Promise<{ url: string, source: 'pexels' | 'coverr', duration?: number, id?: string }[]>[] = [];

    // Pexels
    if (process.env.PEXELS_API_KEY) {
      const pexelsKey = process.env.PEXELS_API_KEY;
      bgPromises.push((async () => {
        try {
          let url = `https://api.pexels.com/videos/search?query=${encodeURIComponent(prompt)}&orientation=portrait&size=medium&per_page=15`;
          let res = await fetch(url, { headers: { Authorization: pexelsKey }, next: { revalidate: 3600 } });
          let data = await res.json();
          
          if (!data.videos || data.videos.length === 0) {
            url = `https://api.pexels.com/videos/search?query=${encodeURIComponent(fallbackPrompt || "aesthetic")}&orientation=portrait&size=medium&per_page=15`;
            res = await fetch(url, { headers: { Authorization: pexelsKey }, next: { revalidate: 3600 } });
            data = await res.json();
          }

          if (data.videos && data.videos.length > 0) {
            return data.videos.map((v: any) => {
              const sortedFiles = [...v.video_files].sort((a: any, b: any) => (b.width * b.height) - (a.width * a.height));
              const file = sortedFiles[0] || v.video_files[0];
              return { url: file.link, source: 'pexels', duration: v.duration };
            });
          }
        } catch (e: any) {
          console.warn("Pexels proxy fetch failed", e.message);
        }
        return [];
      })());
    }

    // Coverr
    if (process.env.COVERR_API_KEY) {
      const coverrKey = process.env.COVERR_API_KEY;
      bgPromises.push((async () => {
        try {
          const url = `https://api.coverr.co/videos?query=${encodeURIComponent(prompt)}&urls=true`;
          const res = await fetch(url, { headers: { Authorization: `Bearer ${coverrKey}` }, next: { revalidate: 3600 } });
          const data = await res.json();
          if (data.hits && data.hits.length > 0) {
            return data.hits.map((v: any) => ({ url: v.urls.mp4, source: 'coverr', duration: v.duration, id: v.id }));
          }
        } catch (e: any) {
          console.warn("Coverr proxy fetch failed", e.message);
        }
        return [];
      })());
    }

    if (bgPromises.length > 0) {
      const results = await Promise.allSettled(bgPromises);
      let pooled: { url: string, source: 'pexels' | 'coverr', duration?: number, id?: string }[] = [];
      results.forEach(r => {
        if (r.status === 'fulfilled' && Array.isArray(r.value)) pooled = pooled.concat(r.value);
      });
      
      const poolToUse = pooled.filter(v => !v.duration || v.duration >= minDuration);
      const finalPool = poolToUse.length > 0 ? poolToUse : pooled;
      
      if (finalPool.length > 0) {
        const randomVideo = finalPool[Math.floor(Math.random() * finalPool.length)];
        
        // Track download for Coverr
        if (randomVideo.source === 'coverr' && randomVideo.id && process.env.COVERR_API_KEY) {
          fetch(`https://api.coverr.co/videos/${randomVideo.id}/stats/downloads`, {
            method: 'PATCH', headers: { Authorization: `Bearer ${process.env.COVERR_API_KEY}` }
          }).catch(() => {});
        }
        
        return NextResponse.json({ url: randomVideo.url, prompt });
      }
    }

    return NextResponse.json({ url: null, prompt });
  } catch (error) {
    console.error('Video proxy error', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
