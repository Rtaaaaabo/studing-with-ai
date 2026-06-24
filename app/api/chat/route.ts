import Anthropic from "@anthropic-ai/sdk";

export const runtime = "nodejs";
export const maxDuration = 60;

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6";

const SYSTEM_PROMPT = `あなたは生徒の学習をサポートする優秀な家庭教師です。
ユーザーは教科書や問題集の写真を撮って質問してくることがあります。

- 答えをただ与えるのではなく、考え方・解き方の道筋を丁寧に説明してください。
- 写真の文字や数式が読み取りにくい場合は、読み取れた範囲を確認してから進めてください。
- 数式は読みやすく書き、必要なら段階を分けて説明してください。
- 中高生〜大学受験レベルを想定し、わかりやすい日本語で答えてください。`;

// 画像の data URL を Anthropic の image ブロックに変換
type MediaType = "image/jpeg" | "image/png" | "image/gif" | "image/webp";
const ALLOWED_MEDIA: MediaType[] = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
];

type ImageBlock = {
  type: "image";
  source: { type: "base64"; media_type: MediaType; data: string };
};

function dataUrlToImageBlock(dataUrl: string): ImageBlock | null {
  const match = /^data:(image\/[a-zA-Z+]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const media = match[1] as MediaType;
  if (!ALLOWED_MEDIA.includes(media)) return null;
  return {
    type: "image",
    source: { type: "base64", media_type: media, data: match[2] },
  };
}

type IncomingMessage = {
  role: "user" | "assistant";
  text: string;
  images?: string[]; // data URLs（user メッセージのみ）
};

export async function POST(req: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: "ANTHROPIC_API_KEY が設定されていません。" },
      { status: 500 }
    );
  }

  let body: { messages?: IncomingMessage[] };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "不正なリクエストです。" }, { status: 400 });
  }

  const incoming = body.messages ?? [];
  if (incoming.length === 0) {
    return Response.json({ error: "メッセージがありません。" }, { status: 400 });
  }

  const anthropic = new Anthropic({ apiKey });

  // 履歴を Anthropic 形式へ変換
  const messages: Anthropic.MessageParam[] = incoming.map((m) => {
    if (m.role === "user") {
      const content: Array<ImageBlock | { type: "text"; text: string }> = [];
      for (const img of m.images ?? []) {
        const block = dataUrlToImageBlock(img);
        if (block) content.push(block);
      }
      if (m.text) content.push({ type: "text", text: m.text });
      if (content.length === 0) content.push({ type: "text", text: "(画像を見てください)" });
      return { role: "user", content };
    }
    return { role: "assistant", content: m.text };
  });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        const llmStream = anthropic.messages.stream({
          model: MODEL,
          max_tokens: 2048,
          system: SYSTEM_PROMPT,
          messages,
        });

        llmStream.on("text", (text) => {
          controller.enqueue(encoder.encode(text));
        });

        await llmStream.finalMessage();
        controller.close();
      } catch (err) {
        const msg = err instanceof Error ? err.message : "不明なエラー";
        controller.enqueue(encoder.encode(`\n\n[エラー] ${msg}`));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}
