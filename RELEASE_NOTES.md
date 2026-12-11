# 力扣日语翻译 v1.0.1

修复模型反复触发「修改了题目的格式占位符」，导致整道题无法翻译的问题。

- 扩展在本地保留标题序号、代码、公式、图片和示例值。模型按段落返回日语文本片段。
- 接受模型把 JSON 包在 Markdown 代码块内，或在固定位置附带 `null` 的回复。译文缺少片段时，会保留完整原文并提示重试。

## 安装或更新

下载 `leetcode-ja-edge-1.0.1.zip` 后解压。已安装的用户把新 `extension` 里的文件覆盖到原先加载的文件夹，在 `edge://extensions` 点击「重新加载」，然后刷新力扣题页。首次安装时，开启「开发人员模式」，点击「加载解压缩的扩展」，选择新的 `extension` 文件夹并配置 API。[Microsoft Edge 本地安装说明](https://learn.microsoft.com/en-us/microsoft-edge/extensions/getting-started/extension-sideloading)

## 验证范围

在 Windows Edge 中使用题面样本和本地模拟 API 进行回归测试。测试覆盖格式兼容、原文切换、公式与示例值保留，以及模型返回不完整译文时的处理。
