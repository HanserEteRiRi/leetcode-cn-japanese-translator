# 力扣日语翻译

这是一个 Microsoft Edge 扩展，用你配置的 AI API 将力扣中国站的题目标题和题面翻译成日语。提示词采用日本 IT 企业笔试和 AtCoder 常见的表达，例如「整数配列」「添字」「制約」「入力例」「出力例」。翻译会保留力扣题目原有的函数接口与示例数值。[力扣中国站](https://leetcode.cn/) · [AtCoder 题面示例](https://atcoder.jp/contests/abc079/tasks_print?lang=ja)

## 安装到 Windows 或 macOS 版 Edge

两个平台使用同一个 Manifest V3 安装包。扩展在 Edge 内运行，安装时直接加载解压后的 `extension` 文件夹即可。[Microsoft Edge 扩展 API 支持](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/api-support)

1. 在 GitHub 的 **Releases** 页面下载 `leetcode-ja-edge-1.0.1.zip`，然后解压。在 macOS 上可以双击 ZIP 用 Finder 解压。从源码安装时，使用仓库中的 `extension` 文件夹。
2. 打开 Edge 的 `edge://extensions` 页面，开启「开发人员模式」。
3. 点击「加载解压缩的扩展」，选择包含 `manifest.json` 的 `extension` 文件夹。
4. 已打开力扣题面时，刷新一次以启用扩展。保留刚才加载的文件夹，Edge 会从该位置读取扩展文件。[Microsoft Edge 本地安装说明](https://learn.microsoft.com/en-us/microsoft-edge/extensions/getting-started/extension-sideloading)

如果已有安装，更新原先加载的 `extension` 文件夹并在 `edge://extensions` 点击「重新加载」，然后刷新力扣题面。

## 配置 AI API

点击 Edge 工具栏里的「力扣日语翻译」图标，或从扩展管理页打开「扩展选项」。

| 设置 | 填写内容 |
| --- | --- |
| API 地址 | 完整的 OpenAI Chat Completions 兼容 URL，例如 `https://api.openai.com/v1/chat/completions`。自建服务可填 `http://127.0.0.1:8000/v1/chat/completions` 等本机回环地址。远程接口使用 HTTPS。 |
| 模型 ID | 填写 API 服务商或自建服务提供的模型 ID。 |
| API Key | 接口要求认证时填写。扩展会通过 `Authorization: Bearer …` 发送。无需认证时留空。 |

点击「保存设置」并允许扩展连接所填的 API 站点。扩展使用 `POST`、`model` 和 `messages` 请求非流式回复，并读取 `choices[0].message.content`。需要其他认证头或请求格式的服务可通过兼容网关接入。[Chat Completions 接口参考](https://platform.openai.com/docs/api-reference/chat/create)

## 翻译题面

1. 打开一题的「题目描述」标签，例如 [两数之和](https://leetcode.cn/problems/two-sum/description/)。
2. 点击题面中的「翻译成日语」。译文会显示在题面中，可随时切回原文。
3. 换题后，点击新题的翻译按钮。翻译失败时会显示原因，可在同一题重试。

每次请求按段落发送当前题目标题和题面中需要翻译的文本，保留元素的位置用 `null` 表示。代码、公式、示例值和页面样式由扩展在本地保留。API Key 保存于当前 Edge 配置文件的扩展本地存储，调用次数及费用由配置的 API 服务商决定。

## 在项目中运行回归测试

`tests/browser-smoke.cjs` 在临时浏览器配置下运行题面样本和本地模拟 API。安装 Playwright 后，在支持从命令行加载扩展的 Edge 上可直接运行测试。

```sh
npm install --no-save --package-lock=false playwright
node tests/browser-smoke.cjs
```

如果 Edge 的命令行限制阻止自动化测试加载扩展，可以用 Playwright 自带的 Chromium 运行。先执行 `npx playwright install chromium`，再按系统运行测试。[Playwright 扩展测试文档](https://playwright.dev/docs/chrome-extensions)

```sh
# macOS
LCJP_BROWSER=chromium node tests/browser-smoke.cjs
```

```powershell
# Windows PowerShell
$env:LCJP_BROWSER = 'chromium'
node tests/browser-smoke.cjs
```

## 制作 GitHub Release

在项目根目录运行 `python scripts/package_release.py`。macOS 可使用 `python3`。脚本从 `extension/manifest.json` 读取版本号，在 `dist/` 生成安装包和源码包。

| 文件 | 用途 |
| --- | --- |
| `dist/leetcode-ja-edge-1.0.1.zip` | 上传到 GitHub Release 的 Assets，供 Windows 和 macOS 用户下载。 |
| `dist/leetcode-ja-source-1.0.1.zip` | 解压后，将其中的目录和文件提交到 GitHub 仓库根目录。 |
| `RELEASE_NOTES.md` | 填入 Release 的说明栏，版本标签为 `v1.0.1`。 |

源码提交后，从仓库的 **Releases** 选择 **Draft a new release**，选择标签和目标分支，填写说明并添加安装包。[GitHub Releases 文档](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)
