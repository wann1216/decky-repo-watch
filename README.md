# 开源更新查询 (Repo Watch)

Decky Loader 插件：监视开源仓库，有新提交 / 新版本时在 QAM 面板里提醒。

## 支持

GitHub · GitLab（含自建）· Gitee · Gitea / Forgejo

## 功能

- 粘贴仓库链接即可添加
- 显示最新版本号（release / tag）与最新提交
- 有新提交或新版本时卡片高亮（Vela 同款配色与焦点效果）
- 每天自动检查：加载时查一次，之后每小时判断是否满 24 小时

## 安装

```bash
git clone https://github.com/wann1216/decky-repo-watch
cd decky-repo-watch && npm i && npm run build
sudo cp -r . ~/homebrew/plugins/RepoWatch
sudo chown -R $USER:$USER ~/homebrew/plugins/RepoWatch
sudo systemctl restart plugin_loader
```

## 数据

`~/homebrew/settings/RepoWatch/repos.json`

## 踩过的坑

1. `DECKY_PLUGIN_SETTINGS_DIR` 在部分 decky 版本不是环境变量，写文件会落到错位置
2. decky 自带 Python 缺系统 CA，请求报 `CERTIFICATE_VERIFY_FAILED`，需显式指定证书包
3. `ButtonItem` 是整行组件，放进 flex 卡片会撑破 QAM 面板，改用 `DialogButton`
