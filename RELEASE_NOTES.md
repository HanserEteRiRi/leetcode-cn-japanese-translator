# 力扣日语翻译 v1.0.0

在力扣中国站的「题目描述」里添加「翻译成日语」按钮。译文采用日本 IT 企业编程测验和 AtCoder 的常见表达，可随时切回原文。

- 支持自定义 OpenAI Chat Completions 兼容 API 地址、模型 ID 和 API Key。
- 翻译标题、题干、示例说明和约束，保留代码、公式、图片及示例值。
- 支持站内切题，换题后不会应用上一题尚未返回的译文。

## 安装

下载 `leetcode-ja-edge-1.0.0.zip` 后解压。在 Windows 或 macOS 版 Microsoft Edge 中打开 `edge://extensions`，开启「开发人员模式」，点击「加载解压缩的扩展」，选择包含 `manifest.json` 的 `extension` 文件夹。安装后打开扩展选项配置 API，再刷新力扣题面。[Microsoft Edge 本地安装说明](https://learn.microsoft.com/en-us/microsoft-edge/extensions/getting-started/extension-sideloading)

## 验证范围

已在 Windows Edge 中对解压后的安装包运行回归测试，使用题面样本和本地模拟 API。macOS 兼容性已按微软公布的扩展 API 支持情况核对，尚未在 Mac 上运行实测。[Microsoft Edge 扩展 API 支持](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/api-support)
