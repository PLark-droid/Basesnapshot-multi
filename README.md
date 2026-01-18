# Basesnapshot Multi-tenant

マルチテナント対応の Lark Base スナップショットツール。

## 特徴

- **マルチテナント対応**: 複数のLarkテナントを1つのインスタンスでサポート
- **簡単セットアップ**: 他テナントはLarkアプリ作成と認証情報登録のみ
- **Vercel KV**: テナント認証情報のセキュアな保存

## アーキテクチャ

```
┌─────────────┐     ┌─────────────────────────────────┐
│ テナントA   │────▶│                                 │
└─────────────┘     │                                 │
                    │   Basesnapshot-multi            │
┌─────────────┐     │   (Vercel)                      │
│ テナントB   │────▶│                                 │
└─────────────┘     │                                 │
                    └────────────┬────────────────────┘
                                 │
                    ┌────────────▼────────────────────┐
                    │         Vercel KV               │
                    │  ┌─────────────────────────┐    │
                    │  │ tenant:abc123           │    │
                    │  │ - appId: cli_xxx        │    │
                    │  │ - appSecret: (encrypted)│    │
                    │  │ - name: "Company A"     │    │
                    │  └─────────────────────────┘    │
                    └─────────────────────────────────┘
```

## テナント担当者の作業

1. **Larkアプリ作成** - Lark Open Platformでアプリを作成
2. **権限設定** - `bitable:app`, `wiki:wiki:readonly` を有効化
3. **認証情報登録** - テナント登録ページでappId/appSecretを登録
4. **利用開始** - すぐにスナップショット機能が使える

## 開発

```bash
# 依存関係インストール
npm install

# 開発サーバー起動
npm run dev

# ビルド
npm run build
```

## 環境変数

| 変数名 | 説明 |
|--------|------|
| `KV_REST_API_URL` | Vercel KV REST API URL |
| `KV_REST_API_TOKEN` | Vercel KV REST API Token |
| `ENCRYPTION_KEY` | テナントシークレット暗号化キー（32文字） |
| `ADMIN_SECRET` | 管理者API認証用シークレット |

## ライセンス

MIT
