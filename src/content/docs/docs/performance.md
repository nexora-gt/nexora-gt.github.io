---
title: 性能とサイジング
description: Nexora と Nexora Relay のアイドル時メモリ・容量の実測例、小規模 VPS の目安、PostgreSQL とデータディレクトリの容量特性、再現可能な計測スクリプト。
---

このページでは、Nexora / Nexora Relay を小規模 VPS で運用するときの目安と、自分の環境で計測するための手順をまとめます。数値は特定の環境での参考値であり、保証値ではありません。

## 前提: データベースは PostgreSQL のみ

Nexora は **PostgreSQL 18+** を使います。SQLite バックエンドは提供していません。軽量さは「単一 Go バイナリ + PostgreSQL + Git CLI で、Redis やメッセージブローカーを必要としない」という構成によるものです。

Nexora Relay はデータベース不要の単一バイナリです。

## 開発環境での実測例（アイドル時）

2026-12-21 に、開発用インスタンスで計測した参考値です。

- 環境: Windows 11 x64、Nexora 開発ビルド（Go 1.27）、PostgreSQL 18 を同一ホストで実行
- データ: 小さな公開リポジトリ 2 件、`nexora_dev` データベース 11 MB、Git リポジトリ 863 KB
- 状態: 起動後のアイドル状態。`/healthz` を 1 秒間隔で取得

| 対象 | 実測値（参考） |
|---|---|
| Nexora 本体プロセス | Working Set 26.0 MB / Private Memory 55.6 MB |
| Nexora Relay プロセス | Working Set 50.9 MB / Private Memory 49.6 MB |
| PostgreSQL プロセス群 | プライベートメモリ合計 72.5 MB（既定の `shared_buffers` 128 MB は別途共有メモリとしてマップ） |
| PostgreSQL データベース | 11 MB（メタデータのみ。Git オブジェクトは含まない） |
| `data_dir/repos` | 863 KB |
| `/healthz`（同一ホストの `curl`） | 約 0.8–1.0 ms |

注意:

- Windows の Working Set は OS によってトリムされるため、Private Memory も併記しています。Linux では RSS が異なる場合があります
- PostgreSQL の Working Set をプロセス間で合計すると共有メモリを複数回計上します。メモリの目安にはプライベートメモリと `shared_buffers` を分けて考えてください
- **負荷時のスループットやレイテンシの公式ベンチマークは、現時点では公開していません。** 上記はアイドル時のサイジング目安です。負荷試験の方法は下記の「負荷試験の進め方」を参照してください

## 小規模 VPS の目安

最初の目安として、次の構成から始められます。実際の必要量はリポジトリサイズ、Git LFS、連合イベント量、アクセス数、CI の有無で変わります。

| 用途 | vCPU | メモリ | ディスク | 備考 |
|---|---|---|---|---|
| 個人・小規模チーム（〜10 人程度） | 1 | 1 GB | 10–20 GB SSD | Nexora と PostgreSQL を同一ホストで実行。OS ＋ PostgreSQL を含めて 1 GB が下限の目安 |
| チーム（〜50 人程度、中規模リポジトリ） | 2 | 2–4 GB | 50 GB SSD 以上 | 連合配送や監査ログが増える場合は余裕を確保。バックアップは別ディスク / 別ホストへ |
| Nexora Relay のみ | 1 | 256 MB | 1 GB SSD | アイドル時 50 MB 前後。帯域と同時接続数が主な制約 |

補足:

- 1 GB プランでは、他のサービスを同居させず、PostgreSQL の `shared_buffers` などをホストのメモリに合わせて調整してください。余裕がない場合は 2 GB を選ぶ方が安全です
- Git の clone / push、LFS 転送、大量の連合イベントは CPU・ディスク I/O・ネットワークを使います。リポジトリが大きい場合はディスク容量と帯域を優先してください
- 大規模リポジトリを GitHub / Gitea から移行するときは、移行元を `git clone --mirror` するための一時ディスクも必要です（[移行ガイド](/docs/import/)）
- リレーは TLS 終端やエッジの保護をリバースプロキシ / Cloudflare Tunnel に任せられます。リレー本体は長いポーリング接続を保持するため、接続数と帯域を見積もってください

## 容量の伸び方

### PostgreSQL

PostgreSQL には、リポジトリのメタデータ、ユーザー・権限、Issue / PR / コメント / レビュー、リリース情報、通知、Webhook 配信履歴、Commit Status、監査ログ、連合の Outbox / Inbox / 配信キュー、プライベートイベントキャッシュなどが入ります。**Git のコミットやファイル内容はデータベースに入りません**（Git オブジェクトは `data_dir/repos` 側です）。

小さなリポジトリ 2 件の開発環境で 11 MB でした。Issues / PR / 監査ログ / 連合イベント / 配信履歴の量に応じて増加します。現在のサイズは次のように確認できます。

```bash
psql "$NEXORA_DATABASE_URL" -c \
  "SELECT pg_size_pretty(pg_database_size(current_database())) AS database_size;"

# サイズの大きいテーブルを確認する
psql "$NEXORA_DATABASE_URL" -c \
  "SELECT relname, pg_size_pretty(pg_total_relation_size(relid)) AS total_size
     FROM pg_catalog.pg_statio_user_tables
    ORDER BY pg_total_relation_size(relid) DESC
    LIMIT 10;"
```

### データディレクトリ（`data_dir`）

| パス | 内容 |
|---|---|
| `<data_dir>/repos/` | bare Git リポジトリ。コミット履歴・tree・blob・隠し PR ref など |
| `<data_dir>/lfs/objects/` | Git LFS オブジェクト |
| `<data_dir>/release-assets/` | リリース添付ファイル（1 ファイル最大 100 MB） |
| `<data_dir>/spool/` | 一時ファイル / バンドルなど |
| `<data_dir>/master.key` | マスターキー / キーリング。**必ずバックアップ** |

```bash
du -sh "$NEXORA_DATA_DIR"/repos "$NEXORA_DATA_DIR"/lfs \
       "$NEXORA_DATA_DIR"/release-assets "$NEXORA_DATA_DIR"/spool 2>/dev/null
```

Git 履歴と LFS オブジェクトはリポジトリの内容に比例して増えます。Release Assets はアップロードした分だけ増えます。バックアップは **PostgreSQL と `data_dir` の両方**が必要です（[バックアップと鍵の管理](/docs/operations/)）。

### リレー

Nexora Relay の状態は `<data_dir>/instances.json` だけです（トークンは SHA-256 ハッシュで保存）。データベースはありません。管理画面で CPU / RAM / ネットワーク / 参加インスタンスを確認できます。

## 計測スクリプト

Nexora リポジトリには、ローカルで動いているプロセスのメモリ・CPU と `/healthz` の応答を一定時間サンプリングするスクリプトがあります。

- Linux: [`scripts/benchmark.sh`](https://github.com/nexora-gt/Nexora/blob/main/scripts/benchmark.sh)
- Windows PowerShell: [`scripts/benchmark.ps1`](https://github.com/nexora-gt/Nexora/blob/main/scripts/benchmark.ps1)

Nexora 本体を計測する:

```bash
# Linux
./scripts/benchmark.sh

# Windows PowerShell
powershell -ExecutionPolicy Bypass -File .\scripts\benchmark.ps1 -ProcessName nexora -DurationSeconds 30
```

Nexora Relay を計測する:

```bash
# Linux
BASE_URL=http://127.0.0.1:19090 PROCESS_NAME=nexora-relay ./scripts/benchmark.sh

# Windows PowerShell
powershell -ExecutionPolicy Bypass -File .\scripts\benchmark.ps1 `
  -BaseUrl http://127.0.0.1:19090 -ProcessName nexora-relay -DurationSeconds 30
```

PostgreSQL のように複数プロセスがある場合は、`PIDS` で対象 PID を明示できます（Linux）。PowerShell 版は同じ名前のプロセスを合計します。

スクリプトが出力するもの:

- 対象 URL / プロセス / 計測時間 / サンプル数
- `/healthz` の成功・失敗回数とクライアント側レイテンシ（最小・平均・最大）
- Working Set / Private Memory（または RSS）の最小・平均・最大
- 計測中の CPU 秒数と平均コア使用率

注意:

- これは **アイドル / 軽いヘルスチェック負荷** を測る補助スクリプトです。スループットや同時接続数の負荷試験ではありません
- PowerShell の HTTP クライアントは起動・処理のオーバーヘッドを含むため、レイテンシは `curl` より大きく出ます。正確なレイテンシは、同一ホストの `curl` や別ホストの負荷生成器で測ってください
- 結果を共有するときは、ハードウェア、OS、Nexora / PostgreSQL / Git のバージョン、リポジトリ数とサイズ、同時実行数を併記してください

## 負荷試験の進め方

本格的な負荷試験では、次の観点を分けて計測することをおすすめします。

1. **API / Web**: リポジトリ一覧、Issue / PR の閲覧、コメント作成、検索
2. **Git**: clone / fetch / push の大小リポジトリ、同時接続数
3. **LFS**: アップロード / ダウンロードのスループット
4. **連合**: Outbox の配送レート、Inbox 処理、リレー経由のレイテンシ
5. **リレー**: 長いポーリング接続数、トンネル経由リクエストのレイテンシと帯域

記録する指標は、リクエスト成功率、スループット、p50 / p95 / p99 レイテンシ、Nexora と PostgreSQL の CPU / RSS、PostgreSQL の接続数、ディスク使用量、リレーの送受信量です。負荷生成器は対象ホストと別のマシンで動かし、測定条件を固定して比較してください。

## 関連ページ

- [Nexora の立ち位置と使いどころ](/docs/positioning/)
- [バックアップと鍵の管理](/docs/operations/)
- [アーキテクチャ](/docs/architecture/)
- [開発・コントリビュート](/docs/development/)
