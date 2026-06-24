# 📚 Study with AI

スマホで教科書や問題集を**写真に撮って、その場でAI（Claude）に質問できる**学習アプリ。
「写真を撮る → Macに送る → jpegにする → 聞く」の手間をなくすために作りました。

## 特徴

- 📷 カメラで撮影 → そのまま質問
- 💬 会話の継続（チャット履歴つき、端末に保存）
- 📱 スマホ最適化UI（セーフエリア対応・ダークテーマ）
- ⚡ ストリーミング応答
- 🔒 APIキーはサーバー側だけで保持（ブラウザに露出しない）

## 技術構成

- Next.js 15 (App Router) + React 19 + TypeScript
- Anthropic Claude API（`@anthropic-ai/sdk`、画像対応モデル）
- Vercel へデプロイ想定

## セットアップ（ローカル）

```bash
npm install
cp .env.example .env.local   # ANTHROPIC_API_KEY を記入
npm run dev
```

ブラウザで http://localhost:3000 を開く。

### 同じWi-Fiのスマホから確認する

```bash
npm run dev
```

ターミナルに表示される `Network: http://192.168.x.x:3000` にスマホでアクセス。

## Vercel へのデプロイ

1. Vercel でこのリポジトリを Import
2. 環境変数に `ANTHROPIC_API_KEY` を登録（任意で `ANTHROPIC_MODEL`）
3. Deploy。以降は GitHub に push すると自動デプロイ

## 環境変数

| 変数 | 必須 | 説明 |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | ✅ | https://console.anthropic.com/ で発行 |
| `ANTHROPIC_MODEL` | - | 既定: `claude-sonnet-4-6` |
