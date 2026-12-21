---
title: GitHub / Gitea から移行・インポートする
description: GitHub や Gitea のリポジトリを Git 履歴ごと Nexora へ移す手順、移行できるもの・できないもの、Git LFS と再同期の注意点。
---

Nexora には現時点で GitHub / Gitea 専用のインポータはありません。リポジトリの **Git 履歴・ブランチ・タグ** は標準の `git` コマンドで移行できます。Issues / PR / Wiki などは Git の外側のデータなので、REST API などで別途移行する必要があります。

## 移行できるもの・できないもの

| データ | 移行方法 |
|---|---|
| Git のコミット履歴・ブランチ・タグ | `git clone --mirror` → 明示的な refspec で push |
| Git LFS オブジェクト | mirror 内で `git lfs fetch --all`、Nexora へ `git lfs push --all` |
| Issues / PR / コメント / レビュー / ラベル / マイルストーン | 専用インポータなし。REST API で個別に移行 |
| Wiki | 専用インポータなし。Git リポジトリとして clone / push できる場合は Git として移行 |
| Releases（本文・アセット） | 専用インポータなし。Release API で個別に作成 |
| Stars / Watch / Webhooks / 権限 / CI シークレット | 移行対象外。Nexora 側で再設定 |

## 前提

- Nexora 側に空のリポジトリを作成しておきます。既定ブランチをソースと同じ名前にする場合は、作成時に `defaultBranch` を指定します（省略時は `main`）。
- Git の HTTPS push 用に、`git` スコープを持つ Personal Access Token を **Settings → Access tokens** で作成します。API から作成する場合は `api` スコープも必要です。
- 元リポジトリの読み取り権限（GitHub の場合は `repo` 相当）を用意します。

### Web UI で空リポジトリを作成する

ヘッダーのリポジトリ作成画面から、名前・公開範囲・既定ブランチを指定して作成します。

### API で空リポジトリを作成する

```bash
export NEXORA_URL='https://forge.example'
export NEXORA_USER='alice'
export NEXORA_TOKEN='<api scope を持つ PAT>'

curl -fsS -X POST "$NEXORA_URL/api/v1/repositories" \
  -H "Authorization: Bearer $NEXORA_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"project","visibility":"public","description":"Imported from GitHub","defaultBranch":"main"}'
```

Organization 所有にする場合は `"owner":"org-slug"` を追加します（Organization の owner / admin 権限が必要です）。

## Git 履歴を移行する

### 1. 元リポジトリを mirror clone する

```bash
git clone --mirror https://github.com/ORG/REPO.git repo.git
cd repo.git
```

Gitea の場合も clone URL を差し替えるだけです。認証が必要な場合は、元サービスのトークンを URL のユーザー名に含めるか、credential helper を使ってください。

### 2. Nexora へ branch と tag を push する

```bash
export NEXORA_URL='https://forge.example'
export NEXORA_USER='alice'
export NEXORA_TOKEN='<git scope を持つ PAT>'
export NEXORA_HOST="${NEXORA_URL#*://}"

# 初回移行。移行先は空のリポジトリを想定しています。
git push --prune "https://${NEXORA_USER}:${NEXORA_TOKEN}@${NEXORA_HOST}/${NEXORA_USER}/project.git" \
  'refs/heads/*:refs/heads/*' 'refs/tags/*:refs/tags/*'
```

`--prune` を付けると、Nexora 側にあって元リポジトリにない branch / tag を削除します。初回移行先を間違えないでください。`refs/nexora/*` は Nexora の内部用 PR ref なので、ミラー対象に含めないでください（上記の refspec は branch と tag だけを送ります）。

### 3. 既定ブランチを確認する

元リポジトリの既定ブランチが `master` など `main` 以外の場合は、Nexora のリポジトリ設定で既定ブランチを変更するか、空リポジトリ作成時に `defaultBranch` を指定してください。

### 4. clone して確認する

```bash
git clone "https://${NEXORA_USER}:${NEXORA_TOKEN}@${NEXORA_HOST}/${NEXORA_USER}/project.git" project-check
cd project-check
git branch -a
git tag
git log --oneline -5
```

## Git LFS を使っている場合

mirror clone だけでは LFS オブジェクトは取得されません。Nexora は Git LFS Batch API に対応しているので、LFS オブジェクトも移行できます。

```bash
cd repo.git
git lfs fetch --all

# LFS オブジェクトを先にアップロードし、その後に refs を push する
git remote add nexora "https://${NEXORA_USER}:${NEXORA_TOKEN}@${NEXORA_HOST}/${NEXORA_USER}/project.git"
git lfs push --all nexora
git push --prune nexora 'refs/heads/*:refs/heads/*' 'refs/tags/*:refs/tags/*'
```

Nexora は LFS オブジェクトを `data_dir/lfs/objects` に保存します。`git lfs push --all` で認証エラーになる場合は、git の credential helper に Nexora のユーザー名と PAT を設定するか、`git lfs env` で LFS のエンドポイントが Nexora を向いていることを確認してください。

移行後に通常の clone を作り、LFS ファイルが取得できることと `git lfs fsck` が通ることを確認してください。LFS ファイルロック（`git lfs lock`）の状態は移行されません。

## 再同期・段階的な移行

移行期間中に元リポジトリへ新しい push がある場合は、mirror を更新して再 push します。Nexora 側の既存 ref を上書きするため、強制更新になる点に注意してください。

```bash
cd repo.git
git remote update --prune
git push --force --prune nexora 'refs/heads/*:refs/heads/*' 'refs/tags/*:refs/tags/*'
```

再同期できるのは Git の ref だけです。Nexora 上で作成した Issues / PR / レビューや、Nexora 側だけを編集した履歴は元リポジトリには反映されません。移行期間中は、どちらを正本にするかを決めて運用してください。

## 移行後のチェックリスト

- [ ] 既定ブランチと branch / tag が揃っている
- [ ] LFS を使っている場合、ファイルが実体として取得できる
- [ ] ブランチ保護 / タグ保護を設定した
- [ ] Personal Access Token のスコープを最小限にした（`git` と必要な場合のみ `api`）
- [ ] 外部 CI を使う場合、Webhook と Commit Status を設定した（[CI/CD 連携](/docs/ci-cd/)）
- [ ] 必要なら既存サービスをミラーとして併用する（[立ち位置と使いどころ](/docs/positioning/)）

## 関連ページ

- [Nexora の立ち位置と使いどころ](/docs/positioning/)
- [CI/CD と外部連携（Webhook / Commit Status）](/docs/ci-cd/)
- [セキュリティ](/docs/security/)
