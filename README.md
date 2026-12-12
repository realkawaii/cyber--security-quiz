# 資通安全概論測驗

依資通安全概論第1～3天教材整理重點，並建立每份 40 題、共 120 題四選一題庫。

## 功能
- 勾選第1天／第2天／第3天範圍（可複選），每次隨機抽 10 題
- 交卷後顯示分數、錯題、正確答案與解析
- 記錄每一次測驗過程（時間、範圍、分數、錯題）
- 錯題可全選或勾選部分，再做複習測驗；超過 10 題自動分輪
- 重點整理分第1、2、3天閱讀
- 紀錄預設存在瀏覽器 localStorage；可匯出／匯入 JSON
- 跨裝置同步：用自己的 GitHub token（只需 gist 權限）把紀錄同步到 secret Gist，不寫入公開 repo

## 同步方式
1. 在網站「同步設定」建立只勾選 `gist` 權限的 token 並貼上
2. 按「建立並上傳同步」，記下產生的 Gist ID
3. 在其他裝置打開網站，貼上同一 token 與 Gist ID，按「下載合併」

Token 只存在該裝置瀏覽器的 localStorage，不會上傳到本 repo。請勿分享 token。

## 檔案
- `index.html` / `style.css` / `app.js`：網站
- `data/questions.json`：120 題題庫
- `summaries/day1.md`、`day2.md`、`day3.md`：三份教材重點整理
