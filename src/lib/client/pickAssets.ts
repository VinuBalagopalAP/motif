import trendPack from "../trend-pack.json";

export async function pickAssetsClient(concept: any, bgType: 'image' | 'video' = 'image', customBgPrompt?: string) {
  let gifUrl = "";
  
  const imagePromptText = customBgPrompt || concept.imagePrompt || concept.backgroundQuery;
  const videoPromptText = customBgPrompt || concept.backgroundQuery;

  // Fetch image background via proxy
  const fetchImageBackground = async (): Promise<{ url: string, prompt: string }> => {
    try {
      const res = await fetch('/api/assets/images', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: imagePromptText })
      });
      if (res.ok) {
        const data = await res.json();
        return { url: data.url, prompt: data.prompt };
      }
    } catch (e) {
      console.warn("Client image proxy fetch failed", e);
    }
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(imagePromptText)}?width=1080&height=1920&nologo=true&enhance=true`;
    return { url, prompt: imagePromptText };
  };

  // Fetch video background via proxy
  const fetchVideoBackground = async (): Promise<{ url: string, prompt: string } | null> => {
    try {
      const res = await fetch('/api/assets/videos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: videoPromptText, fallbackPrompt: concept.fallbackBackgroundQuery, minDuration: concept.durationSec || 6 })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.url) return { url: data.url, prompt: data.prompt };
      }
    } catch (e) {
      console.warn("Client video proxy fetch failed", e);
    }
    return null;
  };

  // Fetch meme gif via proxy
  const fetchMemeGif = async (): Promise<{ url: string, options: string[] }> => {
    const query = concept.gifQuery || "trending reaction meme";
    try {
      const res = await fetch('/api/assets/memes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.url) return { url: data.url, options: data.options };
      }
    } catch (e) {
      console.warn("Client meme proxy fetch failed", e);
    }

    if (query !== "trending reaction meme" && query !== "funny meme") {
      concept.gifQuery = "trending reaction meme";
      return fetchMemeGif();
    }
    return { url: "", options: [] };
  };

  // Fetch iTunes directly (CORS friendly, no API key needed)
  const fetchItunes = async () => {
    try {
      const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(concept.audioQuery || "lofi chill")}&entity=song&limit=15`);
      const data = await res.json();
      if (data.results && data.results.length > 0) {
        const randomTrack = data.results[Math.floor(Math.random() * data.results.length)];
        return randomTrack.previewUrl;
      }
    } catch {
      console.warn("iTunes fetch failed, falling back to local pack.");
    }
    return null;
  };

  const [fetchedImageBg, fetchedVideoBg, fetchedGifRes, fetchedAudio] = await Promise.all([
    fetchImageBackground(),
    fetchVideoBackground(),
    fetchMemeGif(),
    fetchItunes()
  ]);

  const activeBgType = bgType || 'image';
  const activeBackground = activeBgType === 'video' && fetchedVideoBg
    ? { type: 'video' as const, url: fetchedVideoBg.url, prompt: fetchedVideoBg.prompt }
    : { type: 'image' as const, url: fetchedImageBg.url, prompt: fetchedImageBg.prompt };

  let gifOptions = fetchedGifRes.options || [];
  gifUrl = fetchedGifRes.url || "";
  let audioUrl = fetchedAudio || "";

  if (!activeBackground.url) {
    const exactMatch = trendPack.backgrounds.find((b: any) => concept.backgroundQuery?.toLowerCase().includes((b.backgroundQuery || b.query || '').toLowerCase()));
    const bg = exactMatch || trendPack.backgrounds[Math.floor(Math.random() * trendPack.backgrounds.length)] as any;
    activeBackground.url = bg.url;
    activeBackground.type = 'video';
  }

  if (!gifUrl) {
    const query = concept.gifQuery || "trending";
    const gif = trendPack.gifs.find(g => g.query === query) || trendPack.gifs[0];
    gifUrl = gif.url;
    gifOptions = [gifUrl];
  }

  if (!audioUrl) {
    const exactAudioMatch = trendPack.audios.find(a => (concept.audioMood || concept.audioQuery || "").toLowerCase().includes(a.mood.toLowerCase()));
    const audio = exactAudioMatch || trendPack.audios[Math.floor(Math.random() * trendPack.audios.length)];
    audioUrl = audio.url;
  }

  return {
    durationSec: concept.durationSec || 6,
    aspectRatio: concept.aspectRatio || "9:16",
    background: activeBackground,
    background_image: { type: 'image' as const, url: fetchedImageBg.url, prompt: fetchedImageBg.prompt },
    background_video: fetchedVideoBg ? { type: 'video' as const, url: fetchedVideoBg.url, prompt: fetchedVideoBg.prompt } : null,
    overlayText: {
      ...concept.overlayText,
      style: {
        fontFamily: concept.overlayText?.style?.fontFamily || "system-ui, -apple-system, sans-serif",
        textColor: concept.overlayText?.style?.textColor || "white",
        backgroundColor: concept.overlayText?.style?.backgroundColor || "rgba(234, 40, 78, 0.95)",
        showBackground: concept.overlayText?.style?.showBackground !== undefined ? concept.overlayText.style.showBackground : true
      }
    },
    gifOverlay: {
      url: gifUrl,
      options: gifOptions,
      showGifLayer: true
    },
    audio: {
      url: audioUrl,
      mood: concept.audioQuery || "custom"
    }
  };
}
