# 力扣日语翻译

一键把力扣中国站的题目标题和题面翻译成日语，采用日本 IT 企业编程测验和 AtCoder 的常见表达。支持 Windows 和 macOS 版 Microsoft Edge。

## 安装

1. 打开 [最新版下载页](https://github.com/HanserEteRiRi/leetcode-cn-japanese-translator/releases/latest)，在 **Assets** 下下载 `leetcode-ja-edge` 开头的 ZIP 安装包并解压。
2. 在 Edge 打开 `edge://extensions`，开启「开发人员模式」。
3. 点击「加载解压缩的扩展」，选择解压后的 `extension` 文件夹。保留这个文件夹供 Edge 使用。

## 配置与使用

在 Edge 的扩展菜单中点击「力扣日语翻译」，填写 API 设置。

| 设置 | 填写内容 |
| --- | --- |
| API 地址 | 服务商提供的完整 Chat Completions 地址。使用 OpenAI 时填 `https://api.openai.com/v1/chat/completions`。 |
| 模型 ID | API 服务商提供的模型 ID。 |
| API Key | 填写服务商提供的密钥。OpenAI 用户可在 [API Keys 页面](https://platform.openai.com/api-keys) 创建。无需认证的自建接口可留空。 |

点击「保存设置」，在 Edge 弹窗中点「允许」。打开或刷新力扣的 [题目描述页](https://leetcode.cn/problems/two-sum/description/)，点击「翻译成日语」。译文显示后，点击「显示原文」即可切回。

点击翻译时，题面文本会发送给你配置的 API。费用以服务商的计费规则为准。

## 更新

下载并解压新版安装包，将新 `extension` 文件夹里的文件覆盖到原先加载的目录。在 `edge://extensions` 点击「重新加载」，然后刷新力扣题面。
