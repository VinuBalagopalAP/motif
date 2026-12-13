import { NextResponse } from 'next/server';
import { updateJobStatus, insertMessage, updateMessage } from '@/lib/jobs';

export const maxDuration = 10;

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get("Authorization");
    const token = authHeader?.split(" ")[1];
    
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { jobId, renderSpec, concept, foundUrl, assistantMessage, partialTarget } = await req.json();

    if (!jobId || !renderSpec) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (assistantMessage && assistantMessage.id) {
      if (partialTarget === 'background') {
        const variants = assistantMessage.variants || [];
        if (variants.length > 0) {
          variants[variants.length - 1].render_spec = renderSpec;
        } else {
          variants.push({ type: 'video', render_spec: renderSpec });
        }
        await updateMessage(assistantMessage.id, { type: 'video', variants }, token);
      } else {
        const variants = assistantMessage.variants || [];
        variants.push({ type: 'video', render_spec: renderSpec });
        await updateMessage(assistantMessage.id, { type: 'video', variants }, token);
      }
    } else {
      await insertMessage({
        job_id: jobId,
        role: 'assistant',
        type: 'video',
        variants: [{ type: 'video', render_spec: renderSpec }]
      }, token);
    }

    await updateJobStatus(jobId, {
      product_json: { name: concept?.productName || "Unknown Product", url: foundUrl || null },
      render_spec_json: renderSpec,
      status: 'done'
    }, token);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Finalize job error', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
