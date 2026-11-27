# StudyHub — 勉強記録・復習・提出物 統合PWA

「勉強記録」「固定プリセット忘却曲線復習（1日→3日→7日→14日後）」「提出物管理（`.ics` iOSカレンダー通知委譲）」を1つに統合した、ビルド不要の個人用PWAです。

## 主な特徴
- **静的ホスティング完結**: GitHub Pages 等にそのまま配置するだけで動作（ビルド不要）。
- **iOS・PCリアルタイム同期＋オフライン対応**: Firebase Cloud Firestore（Spark無料枠）のオフライン永続化＋Google 1タップ連携で、iPhoneとPCの両方からリアルタイム入力が可能。Firebase未設定でもローカルモードで即動作確認できます。
- **二重入力ゼロ連携**:
  - 勉強記録の保存と同時に翌日復習を自動予約
  - 復習完了1タップで次回予定日を更新＋勉強記録へ自動計上
  - 提出物の作業ログがそのまま勉強記録へ計上
- **OS標準カレンダー通知委譲**: 提出物登録直後に1タップで `.ics`（前日21:00・当日7:00アラーム付き）を書き出し、iOS標準カレンダーへ登録可能。

## GitHub Pages への公開手順（コピペ用）

解凍したフォルダ内で以下を実行し、GitHubリポジトリへプッシュしてください（`<username>` と `<repo-name>` は自分のものに変更）。

```bash
git init
git add .
git commit -m "Initial commit: StudyHub PWA"
git branch -M main
git remote add origin https://github.com/<username>/<repo-name>.git
git push -u origin main
```

プッシュ後、GitHubリポジトリの **Settings → Pages → Build and deployment** で Branch を `main`（`/ (root)`）に設定して保存すると、数分で `https://<username>.github.io/<repo-name>/` に公開されます。

## Firebase リアルタイム同期のセットアップ（約5分・無料）

1. [Firebase コンソール](https://console.firebase.google.com/) で新規プロジェクトを作成（Spark無料プランのまま）。
2. **Authentication** → ログイン方法で **Google** を有効化。
3. **Authentication → 設定 → 承認済みドメイン** に `<username>.github.io` を追加。
4. **Cloud Firestore** を作成（ロケーション: `asia-northeast1` 東京推奨）し、同封の `firestore.rules` の内容を「ルール」タブに貼り付けて公開。
5. **プロジェクト設定 → マイアプリ（ウェブ）** で発行される `firebaseConfig` の値を `js/firebase-config.js` に貼り付けて再度プッシュ。
6. iPhone Safariで公開URLを開き、**共有ボタン → ホーム画面に追加** したあと、アプリ内の「設定・データ」タブからGoogleアカウントで1タップ連携すれば同期完了です。
