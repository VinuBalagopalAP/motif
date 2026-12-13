import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const maxDuration = 15; // Extremely fast proxy

export async function POST(req: Request) {
  try {
    const { query } = await req.json();
    if (!query) {
      return NextResponse.json({ error: 'Query is required' }, { status: 400 });
    }

    const fetchPromises = [];

    if (process.env.GIPHY_API_KEY) {
      fetchPromises.push((async () => {
        try {
          const res = await fetch(`https://api.giphy.com/v1/stickers/search?api_key=${process.env.GIPHY_API_KEY}&q=${encodeURIComponent(query)}&limit=15&rating=pg-13`);
          const data = await res.json();
          return (data.data || []).map((d: any) => d.images.original.url);
        } catch(e: any) { console.error("Giphy API Error:", e); return []; }
      })());
    }

    if (process.env.KLIPY_API_KEY) {
      fetchPromises.push((async () => {
        try {
          const res = await fetch(`https://api.klipy.co/api/v1/${process.env.KLIPY_API_KEY}/stickers/search?q=${encodeURIComponent(query)}&limit=15`);
          const klipyData = await res.json();
          return (klipyData.data || []).map((d: any) => d.file?.md?.gif?.url).filter(Boolean);
        } catch(e: any) { console.error("Klipy API Error:", e); return []; }
      })());
    }

    if (process.env.API_LEAGUE_KEY) {
      fetchPromises.push((async () => {
        try {
          const res = await fetch(`https://api.apileague.com/search-gifs?query=${encodeURIComponent(query)}&number=15&api-key=${process.env.API_LEAGUE_KEY}`);
          const leagueData = await res.json();
          return (leagueData.images || []).map((d: any) => d.url);
        } catch(e: any) { console.error("API League Error:", e); return []; }
      })());
    }

    if (fetchPromises.length > 0) {
      const results = await Promise.allSettled(fetchPromises);
      let options: string[] = [];
      results.forEach(r => {
        if (r.status === 'fulfilled' && Array.isArray(r.value)) {
          options = options.concat(r.value);
        }
      });

      // Shuffle options and take top 15
      options = options.sort(() => Math.random() - 0.5).slice(0, 15);

      if (options.length > 0) {
        // Save to cache securely on the server
        supabase.from('cached_assets').insert([{
          query: query.toLowerCase(),
          asset_type: 'gif',
          data: options
        }]).then(undefined, (e: any) => console.error("Supabase Cache Error:", e));

        const randomUrl = options[Math.floor(Math.random() * options.length)];
        return NextResponse.json({ url: randomUrl, options });
      }
    }

    return NextResponse.json({ url: "", options: [] });
  } catch (error) {
    console.error('Meme proxy error', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
