import { updateJobStatus, insertMessage, updateMessage } from '../jobs';
import { extractProduct } from './extractProduct';
import { scrapeSite } from './scrapeSite';
import { generateConcept } from './generateConcepts';
import { logPipelineStep, logError } from './logger';

export async function runPipelineWorker(
  jobId: string, 
  message: string, 
  token?: string, 
  history: any[] = [], 
  classification?: any, 
  assistantMessage?: any, 
  partialTarget?: string, 
  existingRenderSpec?: any,
  bgType?: 'image' | 'video',
  bgPrompt?: string
) {
  try {
    // State: planning
    logPipelineStep(jobId, 'PLANNING', `Extracting product info from message and history...`);
    await updateJobStatus(jobId, { status: 'planning' }, token);

    let foundUrl = null;
    let productName = "Unknown Product";
    try {
      const productInfo = await extractProduct(message, history);
      foundUrl = productInfo.url || null;
      productName = productInfo.name || "Unknown Product";
    } catch (e: any) {
      logPipelineStep(jobId, 'PLANNING', `Failed to extract product info: ${e.message}`);
    }

    // State: scraping
    let scrapedData: { title: string; description: string; headings: string[]; bodyText: string; } = { title: "", description: "", headings: [], bodyText: "" };
    if (foundUrl && !partialTarget) {
      logPipelineStep(jobId, 'SCRAPING', `Scraping URL found in message: ${foundUrl}`);
      await updateJobStatus(jobId, { status: 'scraping' }, token);
      scrapedData = await scrapeSite(foundUrl);
      logPipelineStep(jobId, 'SCRAPING', `Successfully scraped site: ${scrapedData.title}`);
      await updateJobStatus(jobId, { scraped_data_json: scrapedData }, token);
    } else if (!partialTarget) {
      logPipelineStep(jobId, 'SCRAPING', 'No URL provided, skipping scraping step.');
    }

    // State: picking_assets
    logPipelineStep(jobId, 'ASSETS', `Generating creative concept for ${productName}...`);
    // NOTE: We don't set status to 'picking_assets' here yet, because the AI concept generation is still running.

    // If we are solely regenerating the background with a custom prompt, we skip the 8-second LLM concept generation entirely.
    let concept: any = null;
    
    if (partialTarget !== 'background') {
      // If partialTarget is present OR it's a full regeneration (assistantMessage is present), we FORCE BYPASS cache to get fresh new variations.
      const bypassCache = !!partialTarget || !!assistantMessage;
      concept = await generateConcept(
        message, 
        scrapedData, 
        productName, 
        history, 
        bypassCache,
        async (status) => {
          await updateJobStatus(jobId, { status: status as any }, token);
        }
      );
    } else {
      // For background regeneration, we reuse the concept from the existing render spec if available
      concept = { 
        durationSec: existingRenderSpec?.durationSec || 6,
        backgroundQuery: bgPrompt, // Override with the new prompt
      };
    }

    // PHASE 4: We STOP here! 
    // We pass the concept and all required data back to the database.
    // We set the status to 'picking_assets'. The client browser will intercept this, run pickAssets in the browser, and then finalize the job.
    logPipelineStep(jobId, 'ASSETS', `Concept ready. Handing off asset fetching to the client browser...`);
    
    await updateJobStatus(jobId, {
      product_json: { 
        chat_history: history, 
        name: concept?.productName || productName, 
        url: foundUrl,
        concept,
        bgType,
        bgPrompt,
        partialTarget,
        assistantMessage,
        existingRenderSpec
      },
      status: 'picking assets' as any // this triggers the frontend websocket to start fetching!
    }, token);

    // Worker successfully exits early, saving 10-40 seconds of Vercel compute!
  } catch (error: any) {
    logError(jobId, 'PIPELINE', error);
    let errorMessage = error instanceof Error ? error.message : "Unknown error";
    const lowerError = errorMessage.toLowerCase();

    if (lowerError.includes('429 too many requests') || lowerError.includes('quota') || lowerError.includes('404')) {
      errorMessage = "Your limit has ended, please try after few hours.";
    } else if (lowerError.includes('503') || lowerError.includes('service unavailable') || lowerError.includes('high demand')) {
      errorMessage = "The AI model is currently experiencing high demand. Please try again in a few minutes.";
    } else if (lowerError.includes('googlegenerativeai error')) {
      errorMessage = "The AI provider encountered an unexpected error. Please try again.";
    }

    await updateJobStatus(jobId, {
      status: 'error',
      error: errorMessage
    }, token);
  }
}
