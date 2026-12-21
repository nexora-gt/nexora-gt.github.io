---
title: CI/CD と外部連携（Webhook / Commit Status）
description: Nexora には内蔵 CI ランナーやレジストリはありません。Webhooks と Commit Status API を使って外部 CI と連携する方法。
---

Nexora は **CI/CD ランナー、ワークフローエンジン、パッケージ / コンテナレジストリを標準搭載していません**。GitHub Actions 互換でもありません。その代わり、外部 CI と連携するための最小限の API を提供します。

- **Webhooks**: push、Issue、Pull Request、Release のイベントを外部 HTTP エンドポイントへ通知
- **Commit Status API**: 外部 CI がコミットごとのチェック結果（`pending` / `success` / `failure` / `error`）を報告
- **必須チェック**: ブランチ保護の `requiredChecks` と組み合わせて、PR のマージ条件にできる
- **自動マージ / マージキュー**: `success` の報告を契機にマージを試行できる

CI の実行環境、シークレット管理、ジョブ UI、ビルド成果物の保存は外部 CI 側の責務です。

## Webhook を設定する

Repository settings → Webhooks から設定するか、API を使います。リポジトリ管理者権限と `api` スコープの Personal Access Token が必要です。

```bash
curl -fsS -X POST "$NEXORA_URL/api/v1/repos/$NEXORA_OWNER/$NEXORA_REPO/webhooks" \
  -H "Authorization: Bearer $NEXORA_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://ci.example/hooks/nexora",
    "events": ["push", "pull_requests"],
    "secret": "replace-with-a-long-random-secret"
  }'
```

- `events` は `push`、`issues`、`pull_requests`、`releases`、または `*`
- `secret` を省略するとランダム生成され、作成レスポンスにだけ平文で返ります。保存してください
- Secret は保存時に暗号化されます。ローテーションは `PATCH .../webhooks/{id}` に `{"rotateSecret": true}` を送ると、新しい Secret がレスポンスに一度だけ返ります
- 配信履歴と手動再送は `GET .../webhooks/{id}/deliveries`、`POST .../webhooks/{id}/deliveries/{deliveryId}/retry`。疎通確認は `POST .../webhooks/{id}/ping`

### 配信リクエスト

Nexora は JSON を `POST` し、次のヘッダーを付けます。

| ヘッダー | 内容 |
|---|---|
| `X-Nexora-Event` | イベント名（例: `push`、`issue.create`、`pull_request.create`） |
| `X-Nexora-Delivery` | 配信ごとの一意な ID |
| `X-Nexora-Signature` | `sha256=` + HMAC-SHA256(secret, 生のリクエストボディ) の 16 進表現 |

Payload は共通の `event`、`deliveryId`、`createdAt`、`repository` に加えて、イベント固有のフィールドを持ちます。`push` は `actor` と `refUpdates`（`ref`、`oldSha`、`newSha`）を含みます。

### 署名を検証する

必ず **生のリクエストボディ** に対して HMAC-SHA256 を計算し、定数時間比較で検証してください。Python の例:

```python
import hashlib
import hmac


def verify_nexora_signature(secret: str, body: bytes, header: str) -> bool:
    expected = "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header)
```

### 配信の挙動と注意点

- 2xx を返すと配信成功です。5xx・408・429 は指数バックオフで再試行し、最大 6 回試行後にデッドレターになります。その他の 4xx は即座にデッドレターになります
- エンドポイントは 15 秒以内に応答してください。処理を待たせず、ジョブをキューに積んで即座に 2xx を返すのが安全です
- Webhook は SSRF 対策クライアントを使い、ローカル / プライベートネットワーク宛てを既定で拒否します。CI の受信用 URL は公開 HTTPS にしてください。開発・テスト時のみ `federation_allow_private_networks: true` で許可できますが、本番では有効にしないでください
- 失敗した配信は設定画面の Deliveries から内容を確認し、再送できます

## Commit Status を報告する

外部 CI は、テスト対象のコミット SHA に対して状態を報告します。`api` スコープの PAT とリポジトリへの write 権限が必要です。

```bash
curl -fsS -X POST \
  "$NEXORA_URL/api/v1/repos/$NEXORA_OWNER/$NEXORA_REPO/commits/$SHA/statuses" \
  -H "Authorization: Bearer $NEXORA_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "state": "success",
    "context": "ci/build",
    "description": "tests passed",
    "targetUrl": "https://ci.example/runs/42"
  }'
```

- `state`: `pending` | `success` | `failure` | `error`
- `context`: チェック名（1〜100 文字）。同じ `(sha, context)` への再報告は上書きされます
- `description`（任意、500 文字まで）と `targetUrl`（任意、http(s) URL、1000 文字まで）
- コミットがリポジトリに存在する必要があります。短い SHA は完全な SHA に解決されます

現在の状態は読み取り権限で取得できます。

```bash
curl -fsS "$NEXORA_URL/api/v1/repos/$NEXORA_OWNER/$NEXORA_REPO/commits/$SHA/status" \
  -H "Authorization: Bearer $NEXORA_TOKEN"
```

複合状態は、`failure` / `error` が 1 つでもあれば `failure`、`pending` があるかステータスが 0 件なら `pending`、それ以外は `success` です。PR の詳細レスポンスには `checks` と `checksState` が含まれます。

### CI から報告する最小スクリプト

```bash
#!/usr/bin/env bash
set -euo pipefail

: "${NEXORA_URL:?}" "${NEXORA_OWNER:?}" "${NEXORA_REPO:?}" "${NEXORA_TOKEN:?}"
SHA="${1:?commit sha required}"
CONTEXT="${CI_CONTEXT:-ci/build}"
RUN_URL="${CI_RUN_URL:-}"

report() {
  local state="$1" description="$2"
  curl -fsS -X POST \
    "$NEXORA_URL/api/v1/repos/$NEXORA_OWNER/$NEXORA_REPO/commits/$SHA/statuses" \
    -H "Authorization: Bearer $NEXORA_TOKEN" \
    -H "Content-Type: application/json" \
    --data "$(python3 -c 'import json,sys; d={"state":sys.argv[1],"context":sys.argv[2],"description":sys.argv[3]}; sys.argv[4] and d.update(targetUrl=sys.argv[4]); print(json.dumps(d))' \
      "$state" "$CONTEXT" "$description" "$RUN_URL")" >/dev/null
}

report pending "build started"
if ./scripts/test.sh; then
  report success "all tests passed"
else
  report failure "tests failed"
  exit 1
fi
```

`CI_RUN_URL` が空の場合、`targetUrl` は送信されません。

## ブランチ保護の必須チェックにする

リポジトリ管理者は、`requiredChecks` にチェック名を登録すると、PR の現在の head SHA ですべての必須チェックが `success` になるまでマージを拒否できます。

```bash
curl -fsS -X PUT \
  "$NEXORA_URL/api/v1/repos/$NEXORA_OWNER/$NEXORA_REPO/branch-protections" \
  -H "Authorization: Bearer $NEXORA_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "pattern": "main",
    "requiredApprovals": 1,
    "requiredChecks": ["ci/build"]
  }'
```

必須チェックが未完了の場合、マージ API は `409 required_checks_pending` を返します。必須チェックは承認数とは独立して判定されます。`success` の報告後、自動マージが有効な PR やマージキューの処理が試行されます。

## 外部 CI との組み合わせ例

- **GitHub Actions / Gitea・Forgejo Actions**: push を検知してリポジトリを clone し、テスト後に Commit Status API へ報告します。Nexora の Webhook から Actions を直接起動する仕組みはないため、`repository_dispatch` / `workflow_dispatch` を使う場合は小さなブリッジが必要です
- **Jenkins / Buildkite / 自前ランナー**: Webhook 受信用の小さな HTTP サービスを置き、`X-Nexora-Signature` を検証してジョブを投入します
- **ローカル / 社内 CI**: CI から Nexora の API へ到達できる必要があります。Nexora が公開 HTTPS でない場合は、CI 側から到達可能なリバースプロキシ / トンネルを用意してください

## Nexora が標準で提供しないもの

- ワークフロー定義（YAML）の実行エンジン、内蔵ランナー、ジョブ実行ログ
- GitHub Actions のワークフロー / Action との互換性
- パッケージレジストリ、コンテナレジストリ
- CI シークレットの管理機能
- GitHub / Gitea からの CI 設定の自動インポート

これらが必要な場合は、外部 CI サービスや別の forge を併用してください。Nexora の立ち位置は[こちら](/docs/positioning/)にまとめています。

## 関連ページ

- [Nexora の立ち位置と使いどころ](/docs/positioning/)
- [GitHub / Gitea から移行・インポートする](/docs/import/)
- [セキュリティ](/docs/security/)
- [バックアップと鍵の管理](/docs/operations/)
