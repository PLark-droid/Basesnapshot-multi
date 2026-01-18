# Basesnapshot-multi セットアップガイド

デプロイ済みURL: https://basesnapshot-multi.vercel.app

## 残り設定項目

### 1. Vercel KV の設定

1. [Vercel Dashboard](https://vercel.com/plark-droids-projects/basesnapshot-multi) にアクセス
2. 「Storage」タブをクリック
3. 「Create Database」→「KV」を選択
4. 名前を入力（例: `basesnapshot-kv`）
5. 「Create」をクリック
6. 作成後、「Connect to Project」で`basesnapshot-multi`に接続

これにより以下の環境変数が自動設定されます:
- `KV_REST_API_URL`
- `KV_REST_API_TOKEN`

### 2. 環境変数の追加設定

Vercel Dashboard → Settings → Environment Variables で以下を追加:

| 変数名 | 値 | 説明 |
|--------|-----|------|
| `ENCRYPTION_KEY` | (32文字のランダム文字列) | テナントシークレット暗号化キー |
| `CLIENT_URL` | `https://basesnapshot-multi.vercel.app` | アプリのURL |
| `ADMIN_SECRET` | (任意の文字列) | 管理者API認証用 |

#### ENCRYPTION_KEY の生成方法

```bash
# macOS / Linux
openssl rand -base64 24 | tr -dc 'a-zA-Z0-9' | head -c 32

# または Node.js
node -e "console.log(require('crypto').randomBytes(24).toString('base64').slice(0,32))"
```

### 3. 再デプロイ

環境変数設定後、再デプロイが必要です:

```bash
cd /Users/hiroki-matsui/BaseSnapshot/Basesnapshot-multi
vercel --prod --yes
```

または、Vercel Dashboard から「Redeploy」をクリック。

## 使用方法

### テナント担当者の作業

1. **Larkアプリ作成**
   - [Lark Open Platform](https://open.larksuite.com/) でアプリ作成
   - 権限スコープ追加: `bitable:app`, `wiki:wiki:readonly`
   - アプリを公開

2. **テナント登録**
   - https://basesnapshot-multi.vercel.app にアクセス
   - 「Register New Tenant」をクリック
   - テナント名、App ID、App Secret を入力
   - 「Register Tenant」をクリック

3. **Redirect URI 設定**
   - 登録成功時に表示されるRedirect URIをコピー
   - Lark Open Platform → Security Settings → OAuth 2.0
   - Redirect URL に追加

4. **利用開始**
   - テナント一覧から自分のテナントを選択
   - 「Login with Lark」をクリック
   - Lark認証を許可
   - スナップショット機能を使用

## トラブルシューティング

### "Tenant not found" エラー
- Vercel KV が正しく接続されているか確認
- 環境変数が設定されているか確認

### "ENCRYPTION_KEY must be 32 characters" エラー
- `ENCRYPTION_KEY` が正確に32文字か確認

### 認証後に画面が変わらない
- `CLIENT_URL` が正しく設定されているか確認
- Lark側のRedirect URIが正しいか確認
