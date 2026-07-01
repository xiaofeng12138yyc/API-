# SillyTavern API Manager

[SillyTavern](https://github.com/SillyTavern/SillyTavern) 扩展版 API Manager，用于在酒馆内部集中管理多个 OpenAI 兼容 API 渠道与 Key。数据格式与桌面版 `api_manager.exe` / `api_manager.py` 保持一致，可互相导入导出。

## 功能特性

- **多渠道管理**：添加、编辑、删除 API 渠道，支持名称、URL、分类、标签、备注。
- **多 Key 管理**：每个渠道下可保存多个 Key，并设置分类与备注。
- **快速检索**：API 列表支持按名称或备注搜索；Key 列表支持按 Key 值或备注搜索。
- **分类与标签**：自定义分类和标签，方便归类整理。
- **一键复制**：快速复制当前选中的 API URL 或完整 Key。
- **模型拉取**：使用当前 Key 拉取可用模型列表，点击模型 ID 即可复制。
- **数据导入/导出**：支持与桌面版 `api_manager.exe` 互相迁移的 JSON 格式。
- **酒馆原生集成**：通过左下角魔棒（扩展）菜单或斜杠命令 `/apimanager` 打开面板。

## 安装

1. 下载本仓库并解压。
2. 将整个 `sillytavern-api-manager` 文件夹复制到 SillyTavern 的 `extensions` 目录下。
3. 重启 SillyTavern 或刷新扩展。
4. 点击左下角魔棒（扩展）菜单，选择 **API Manager** 即可打开面板。

> 斜杠命令：`/apimanager`

## 使用说明

1. 打开面板后，左侧为 API 渠道列表，中间为选中渠道的 Key 列表，右侧为详情与操作区。
2. 选中某个 API 渠道和 Key 后，可点击「复制 URL」、「复制 Key」或「拉取模型」。
3. 所有数据保存在 SillyTavern 的扩展设置中，随酒馆配置一起持久化。

## 数据格式

导入/导出的 JSON 与桌面版完全兼容：

```json
{
  "apis": [
    {
      "name": "渠道名称",
      "url": "https://api.example.com/v1",
      "category": "默认",
      "remark": "备注",
      "tags": ["标签1"],
      "keys": [
        { "key": "sk-xxx", "category": "默认", "remark": "备注" }
      ]
    }
  ],
  "categories": ["默认"],
  "tags": []
}
```

## 文件结构

```
sillytavern-api-manager/
├── manifest.json   # 扩展配置
├── index.js        # 主要逻辑
├── style.css       # 界面样式
└── README.md       # 说明文档
```

## 兼容性

- SillyTavern 1.12.0+
- 同时支持新版 `SlashCommandParser` 与旧版 `registerSlashCommand` API

## 作者

by xiaofeng
